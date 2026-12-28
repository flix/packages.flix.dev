// Builds src/data/packages.json: everything the site shows about the packages
// that packages.toml lists, read from GitHub. It runs before Astro does, so that
// the rest of the build is a function of the working tree and never touches the
// network.
//
// Unlike the grammar, this is fetched on every build: the point of rebuilding
// the site is to pick up new releases, stars, and download counts. Pass
// --if-missing to keep a file that is already there, which is what `npm run dev`
// does so that restarting the dev server does not spend requests.
//
// An entry that cannot be listed -- the repository is gone, it has no valid
// release, GitHub refused the request -- is skipped with a warning, and the site
// is built from the rest.
//
// Set GITHUB_TOKEN to a token with no scopes at all: it is only there to raise
// the rate limit, which is 60 requests an hour without one and 5,000 with. Each
// package costs three.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { parse } from 'smol-toml';

import { NAME, parseManifest } from './manifest.mjs';

const CONFIG = 'packages.toml';
const DEST = 'src/data/packages.json';

// Manifests of releases already seen. A release does not change once published,
// so each is downloaded once and then read from here, which keeps a build to
// three requests a package however many releases it has -- and keeps the site
// from adding to the download counts of the files it reports on.
const CACHE = '.cache/manifests';

// The two files of a release, under the fixed names `flix release` gives them.
const MANIFEST_ASSET = 'flix.toml';
const PACKAGE_ASSET = 'package.fpkg';

// How an entry of packages.toml is written.
const ENTRY = new RegExp(`^${NAME}/${NAME}$`);

// Only a release tagged as a version is one. A repository is free to tag
// anything else it likes.
const VERSION_TAG = /^v(\d+\.\d+\.\d+)$/;

// As many releases as GitHub returns at once, and how many times to ask.
const PER_PAGE = 100;
const MAX_PAGES = 10;

const token = process.env.GITHUB_TOKEN;

const message = (err) => (err instanceof Error ? err.message : String(err));

/**
 * Asks the GitHub API for `path`. Returns null if there is nothing there.
 */
async function github(path) {
  const url = `https://api.github.com${path}`;

  let res;
  try {
    res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch (err) {
    throw new Error(`could not reach ${url}: ${message(err)}`);
  }

  if (res.status === 404) return null;

  if (!res.ok) {
    // A used-up rate limit is answered with 403 or 429, the same as any other
    // refusal; the header is what tells them apart.
    if (res.headers.get('x-ratelimit-remaining') === '0') {
      const reset = new Date(Number(res.headers.get('x-ratelimit-reset')) * 1000);
      const when = Number.isFinite(reset.getTime()) ? ` until ${reset.toISOString()}` : '';
      const hint = token ? '' : '; set GITHUB_TOKEN to raise it';
      throw new Error(`the GitHub rate limit is used up${when}${hint}`);
    }
    throw new Error(`${url} answered ${res.status} ${res.statusText}`);
  }

  return res.json();
}

/**
 * Returns the text of the manifest published as `asset`.
 */
async function readManifest(id, version, asset) {
  // The asset id is part of the name so that a file deleted from a release and
  // uploaded again, which GitHub allows, is not mistaken for the one before it.
  const cached = `${CACHE}/${id}/${version}-${asset.id}.toml`;
  if (existsSync(cached)) return readFile(cached, 'utf8');

  let res;
  try {
    res = await fetch(asset.browser_download_url);
  } catch (err) {
    throw new Error(`its ${MANIFEST_ASSET} could not be downloaded: ${message(err)}`);
  }
  if (!res.ok) {
    throw new Error(`its ${MANIFEST_ASSET} could not be downloaded: ${res.status} ${res.statusText}`);
  }

  const body = Buffer.from(await res.arrayBuffer());

  // Checked before it is cached: what is written here is never fetched again.
  // Assets uploaded before GitHub began recording digests have none.
  if (asset.digest) {
    const digest = `sha256:${createHash('sha256').update(body).digest('hex')}`;
    if (digest !== asset.digest) {
      throw new Error(`its ${MANIFEST_ASSET} does not match the digest GitHub reports for it`);
    }
  }

  await mkdir(dirname(cached), { recursive: true });
  await writeFile(cached, body);
  return body.toString('utf8');
}

/**
 * Returns what the site shows of `release`, the release of `id` at `version`.
 * Throws an Error that says why the release cannot be depended on, phrased to
 * follow the name of the release.
 */
async function readRelease(id, version, release) {
  const assets = new Map((release.assets ?? []).map((asset) => [asset.name, asset]));
  const manifestAsset = assets.get(MANIFEST_ASSET);
  const packageAsset = assets.get(PACKAGE_ASSET);
  if (!manifestAsset) throw new Error(`has no ${MANIFEST_ASSET}`);
  if (!packageAsset) throw new Error(`has no ${PACKAGE_ASSET}`);

  let manifest;
  try {
    manifest = parseManifest(await readManifest(id, version, manifestAsset));
  } catch (err) {
    throw new Error(`has a manifest that is not usable: ${message(err)}`);
  }

  // The two promises of a manifest, which the compiler holds a release to when
  // it resolves it: that it is the version it was released as, and that it is
  // the package it was downloaded as.
  if (manifest.version !== version) {
    throw new Error(`has a manifest that declares version ${manifest.version}`);
  }
  if (manifest.repository !== id) {
    throw new Error(
      manifest.repository
        ? `has a manifest that declares the repository github:${manifest.repository}`
        : 'has a manifest that declares no repository',
    );
  }

  return {
    version,
    tag: release.tag_name,
    publishedAt: release.published_at,
    url: release.html_url,
    // Of the package file. The manifest is downloaded at every version a
    // dependency graph mentions, the package only at the one that is built, so
    // this is the closer of the two counts to "times used".
    size: packageAsset.size,
    downloads: packageAsset.download_count,
    flix: manifest.flix,
    dependencies: manifest.dependencies,
    mavenDependencies: manifest.mavenDependencies,
    jarDependencies: manifest.jarDependencies,
  };
}

/**
 * Returns the valid releases of `id`, newest version first.
 */
async function readReleases(id) {
  const listed = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = await github(`/repos/${id}/releases?per_page=${PER_PAGE}&page=${page}`);
    listed.push(...(batch ?? []));
    if (!batch || batch.length < PER_PAGE) break;
  }

  const releases = [];
  for (const release of listed) {
    const tag = VERSION_TAG.exec(release.tag_name ?? '');
    // A draft is only visible to a token that can push, and to no dependent.
    if (!tag || release.draft) continue;

    try {
      releases.push(await readRelease(id, tag[1], release));
    } catch (err) {
      // Not a warning: an old release that predates the current format is
      // expected, and stays that way for good.
      console.log(`  ${id} ${release.tag_name} is left out: it ${message(err)}`);
    }
  }

  const parts = (version) => version.split('.').map(Number);
  return releases.sort((a, b) => {
    const [x, y] = [parts(b.version), parts(a.version)];
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
  });
}

/**
 * Returns the README of `id` as it was at `tag`, or null if it has none.
 */
async function readReadme(id, tag) {
  const readme = await github(`/repos/${id}/readme?ref=${encodeURIComponent(tag)}`);
  if (!readme) return null;

  // Inlined up to 1 MB, which is every README there is. Beyond that the API
  // leaves the content out, and a page that long is not worth a fourth request.
  if (readme.encoding !== 'base64' || !readme.content) return null;

  return {
    // Kept because the links and images of a README are relative to it.
    path: readme.path,
    text: Buffer.from(readme.content, 'base64').toString('utf8'),
  };
}

// A repository's homepage is whatever its owner typed. Only a web address is
// passed on, since the site turns it into a link.
function webAddress(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Returns everything the site shows about the package published from `entry`.
 * Throws an Error that says why it cannot be listed.
 */
async function readPackage(entry) {
  const repo = await github(`/repos/${entry}`);
  if (!repo) throw new Error('there is no such public repository');

  // GitHub answers for a repository that was renamed or moved under its new
  // name. The new name is the package: it is what its releases declare.
  const id = repo.full_name;

  const releases = await readReleases(id);
  if (releases.length === 0) throw new Error('it has no valid release');

  return {
    id,
    owner: repo.owner.login,
    name: repo.name,
    description: repo.description || null,
    topics: repo.topics ?? [],
    homepage: webAddress(repo.homepage),
    // GitHub reports NOASSERTION for a licence file it does not recognise.
    license: repo.license && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : null,
    stars: repo.stargazers_count,
    archived: repo.archived,
    releases,
    // The README of the newest release, not of the default branch: it is the
    // one that describes what a dependent gets.
    readme: await readReadme(id, releases[0].tag),
  };
}

if (process.argv.includes('--if-missing') && existsSync(DEST)) {
  console.log(`${DEST} already exists, skipping fetch`);
  process.exit(0);
}

const config = parse(await readFile(CONFIG, 'utf8'));
if (!Array.isArray(config.packages)) {
  throw new Error(`${CONFIG} must declare \`packages\`, an array of "<owner>/<repo>"`);
}

// Keyed in lower case, as GitHub names are case-insensitive: two spellings of
// one repository are one package.
const packages = new Map();

for (const entry of config.packages) {
  if (typeof entry !== 'string' || !ENTRY.test(entry)) {
    console.warn(`warning: skipping ${JSON.stringify(entry)}: it is not of the form "<owner>/<repo>"`);
    continue;
  }

  try {
    const pkg = await readPackage(entry);
    const key = pkg.id.toLowerCase();
    if (packages.has(key)) {
      console.warn(`warning: skipping ${entry}: ${pkg.id} is already listed`);
      continue;
    }
    if (pkg.id !== entry) {
      console.warn(`warning: ${entry} is now ${pkg.id}; ${CONFIG} should say so`);
    }
    packages.set(key, pkg);
    console.log(`${pkg.id}: ${pkg.releases.length} releases, newest ${pkg.releases[0].version}`);
  } catch (err) {
    console.warn(`warning: skipping ${entry}: ${message(err)}`);
  }
}

// Skipping one entry is a package missing from the site. Skipping all of them
// is GitHub being unreachable or the rate limit being spent, and a site that
// lists nothing would replace one that lists everything. Stop instead, so that
// whatever was built last stays up.
if (config.packages.length > 0 && packages.size === 0) {
  console.error(`error: none of the ${config.packages.length} packages in ${CONFIG} could be read`);
  process.exit(1);
}

const registry = {
  generatedAt: new Date().toISOString(),
  packages: [...packages.values()].sort((a, b) => a.id.localeCompare(b.id)),
};

await mkdir(dirname(DEST), { recursive: true });
await writeFile(DEST, JSON.stringify(registry, null, 2) + '\n');
console.log(`Wrote ${DEST}: ${registry.packages.length} of ${config.packages.length} packages`);
