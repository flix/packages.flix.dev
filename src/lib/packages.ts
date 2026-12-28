// The packages the site lists, read out of the file that
// build-scripts/fetchPackages.mjs writes before Astro runs. Nothing here touches
// the network.

import data from '../data/packages.json';

export type SecurityContext = 'paranoid' | 'plain' | 'unrestricted';

/** A dependency on another Flix package, named "<owner>/<repo>". */
export interface FlixDependency {
  id: string;
  version: string;
  security: SecurityContext;
}

/** A dependency on a Java library, named "<group>:<artifact>". */
export interface MavenDependency {
  id: string;
  version: string;
}

/** A dependency on a JAR-file downloaded from a URL. */
export interface JarDependency {
  file: string;
  url: string;
}

export interface Release {
  version: string;
  tag: string;
  publishedAt: string;
  /** The release on GitHub. */
  url: string;
  /** Of package.fpkg, in bytes. */
  size: number;
  /** Of package.fpkg. */
  downloads: number;
  /** The oldest version of Flix that can build the release. */
  flix: string;
  dependencies: FlixDependency[];
  mavenDependencies: MavenDependency[];
  jarDependencies: JarDependency[];
}

export interface Package {
  /** "<owner>/<repo>": the name of the package, and under /p/ its path on the site. */
  id: string;
  owner: string;
  name: string;
  description: string | null;
  topics: string[];
  homepage: string | null;
  /** An SPDX identifier, e.g. "Apache-2.0". */
  license: string | null;
  stars: number;
  archived: boolean;
  /** Newest version first, and never empty: a package with no release is not listed. */
  releases: Release[];
  readme: { path: string; text: string } | null;
}

interface Registry {
  generatedAt: string;
  packages: Package[];
}

// Through unknown because the type TypeScript infers for the file is the shape
// of whatever was fetched last -- an empty list of topics is never[], a missing
// description is null and nothing else -- and not the shape it is written to.
const registry = data as unknown as Registry;

/** When the data was read from GitHub. */
export const generatedAt: string = registry.generatedAt;

/** Every listed package, by name. */
export const packages: Package[] = registry.packages;

/** The address of a package on GitHub. */
export const repositoryURL = (id: string) => `https://github.com/${id}`;

// Everything that is named after an owner lives under /p/. An owner can be
// called anything, and no other page of the site should have to avoid the name.

/** The address of a package on this site. */
export const packagePath = (id: string) => `/p/${id}/`;

/** The address of the page that lists the packages of an owner. */
export const ownerPath = (owner: string) => `/p/${owner}/`;

/** The newest release of `pkg`. */
export const latest = (pkg: Package): Release => pkg.releases[0]!;

/** How many times `pkg` has been downloaded, over all of its releases. */
export const totalDownloads = (pkg: Package): number =>
  pkg.releases.reduce((sum, release) => sum + release.downloads, 0);

// GitHub names are case-insensitive, and a manifest may spell a dependency
// differently from the repository it names.
const byId = new Map(packages.map((pkg) => [pkg.id.toLowerCase(), pkg]));

/** The listed package named `id`, if it is listed. */
export const findPackage = (id: string): Package | undefined => byId.get(id.toLowerCase());

/** The listed packages whose newest release depends on `pkg`. */
export const dependents = (pkg: Package): Package[] =>
  packages.filter((other) =>
    latest(other).dependencies.some((dep) => dep.id.toLowerCase() === pkg.id.toLowerCase()),
  );

/** Every topic a listed package carries, in alphabetical order. */
export const topics: string[] = [...new Set(packages.flatMap((pkg) => pkg.topics))].sort();

/**
 * Why `release` can only be built in the unrestricted security context, or null
 * if its manifest gives no reason.
 *
 * Null does not mean the release is safe to build as plain. A package that
 * imports a Java class in its source needs unrestricted as well, and only the
 * compiler can tell; this reads the manifest and nothing else. The two reasons
 * below are the ones a manifest can prove, because the compiler rejects both in
 * a package built as plain: a Java dependency of its own, and a dependency it
 * declares at a context above its own.
 */
export function unrestrictedReason(release: Release): string | null {
  if (release.mavenDependencies.length > 0) return 'it depends on Java libraries from Maven';
  if (release.jarDependencies.length > 0) return 'it depends on JAR-files';

  const unrestricted = release.dependencies.find((dep) => dep.security === 'unrestricted');
  if (unrestricted) return `it depends on ${unrestricted.id} as unrestricted`;

  return null;
}
