# Flix Packages (packages.flix.dev)

An index of packages for the [Flix programming language](https://flix.dev/), built with [Astro](https://astro.build/) like [flix.dev](https://github.com/flix/flix.dev).

Flix has no central package registry: a package is published as a release of a GitHub repository and is named by that repository. This site lists such repositories and shows the README, versions, dependencies, and GitHub statistics of each. It has no database. The list of packages is a file in this repository, and everything else is read from GitHub when the site is built.

## Listing a Package

Add the repository to [`packages.toml`](packages.toml) and open a pull request:

```toml
packages = [
    "flix/extras",
    "<owner>/<repo>",
]
```

A repository is listed once it has a valid release: a GitHub release tagged `v<major>.<minor>.<patch>` that holds both `package.fpkg` and `flix.toml`, where the manifest declares the same version as the tag and the repository it is published from. That is what `flix release` publishes, as described in [Publishing a Package](https://doc.flix.dev/publishing-a-package.html).

## Development

Requires [Node.js](https://nodejs.org/) 24 or later.

```sh
npm install
npm run dev
```

The development server runs at [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Building

```sh
npm run build
```

Reads the packages from GitHub and builds the production site to the `dist/` folder. The site is only as current as its last build, so picking up new releases and download counts means building it again, e.g. once an hour.

```sh
npm run preview
```

Previews the production build locally before deploying.

```sh
npm run check
```

Type checks the project.

## Package Data

`build` first runs `npm run fetch-packages`, which reads every repository in `packages.toml` from GitHub and writes what the site shows to `src/data/packages.json`:

- the description, topics, licence, homepage, and stars of the repository
- its valid releases, with the size and download count of each `package.fpkg`
- the dependencies and the required version of Flix, from the `flix.toml` of each release
- the README at the tag of the newest release

A repository that cannot be read, or that has no valid release, is skipped with a warning and the site is built from the rest. If none can be read, the build fails rather than produce a site that lists nothing.

Each package costs three requests to the GitHub API, which allows 60 an hour without a token and 5,000 with one. Set `GITHUB_TOKEN` to raise the limit; a token that can read public repositories is enough:

```sh
GITHUB_TOKEN=<token> npm run build
```

The manifests of releases are kept in `.cache/`, since a release does not change once it is published. The folder can be deleted at any time; the next build downloads them again.

`dev` and `check` only fetch the packages if `src/data/packages.json` is missing, so that restarting the development server does not spend requests. To refresh the data, fetch it again:

```sh
npm run fetch-packages
```

## Syntax Highlighting

`dev`, `build`, and `check` also run `npm run fetch-grammar`, which downloads the Flix [TextMate grammar](https://github.com/flix/textmate) into `src/grammars/`. It is used to highlight Flix code in READMEs.

The grammar is pinned to a commit of [flix/textmate](https://github.com/flix/textmate), and the download is skipped if the file is already there. To update it, bump the SHA in `build-scripts/fetchGrammar.mjs` and delete the file:

```sh
rm -f src/grammars/flix.tmLanguage.json
npm run fetch-grammar
```

## Learn More

- [Projects and Packages](https://doc.flix.dev/build-and-packages.html) in Programming Flix
- [Astro documentation](https://docs.astro.build/)
- [Bootstrap 5 documentation](https://getbootstrap.com/docs/5.3/getting-started/introduction/) (used for styling)
