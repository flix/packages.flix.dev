// Reads the flix.toml of a release: the manifest a dependent's build downloads
// before it downloads the package itself.
//
// This follows ManifestParser.scala in flix/flix for the parts the site shows,
// with one deliberate difference: a table or key this file does not know is
// ignored rather than rejected. The compiler rejects them, but the compiler and
// the site are released apart, and a key added there should not make every
// package that uses it vanish from here until this file catches up.

import { parse } from 'smol-toml';

// Flix versions are plain <major>.<minor>.<patch>: no pre-release, no build tag.
const VERSION = /^\d+\.\d+\.\d+$/;

// What an owner and a repository may be named, from PackageId.scala. Narrower
// than what GitHub allows: a `.` is out, since the name becomes part of a JVM
// package path.
export const NAME = '[A-Za-z0-9_-]+';

const PACKAGE_ID = new RegExp(`^github:(${NAME})/(${NAME})$`);

const SECURITY_CONTEXTS = ['paranoid', 'plain', 'unrestricted'];

// The context of a dependency that declares none.
const DEFAULT_SECURITY = 'plain';

const isTable = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);

function version(value, where) {
  if (typeof value !== 'string' || !VERSION.test(value)) {
    throw new Error(`${where} is not a version of the form x.y.z`);
  }
  return value;
}

// "github:flix/museum" as "flix/museum", which is how a package is named
// everywhere but in a manifest key.
function packageId(value, where) {
  const match = typeof value === 'string' ? PACKAGE_ID.exec(value) : null;
  if (!match) throw new Error(`${where} is not of the form "github:<owner>/<repo>"`);
  return `${match[1]}/${match[2]}`;
}

// A dependency is either its version alone or a table that may add a mount and
// a security context. The mount is not kept: it names the dependency inside the
// package that declares it, and means nothing to anyone else.
function flixDependencies(table) {
  if (table === undefined) return [];
  if (!isTable(table)) throw new Error('[dependencies] is not a table');

  return Object.entries(table)
    .map(([key, value]) => {
      const where = `the dependency "${key}"`;
      const id = packageId(key, where);

      if (typeof value === 'string') {
        return { id, version: version(value, where), security: DEFAULT_SECURITY };
      }
      if (!isTable(value)) throw new Error(`${where} is neither a version nor a table`);

      const security = value.security ?? DEFAULT_SECURITY;
      if (!SECURITY_CONTEXTS.includes(security)) {
        throw new Error(`${where} has an unknown security context`);
      }
      return { id, version: version(value.version, where), security };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

// "<group>:<artifact>" = "<version>". Maven does not enforce a version format,
// so the version is kept as written.
function mavenDependencies(table) {
  if (table === undefined) return [];
  if (!isTable(table)) throw new Error('[mvn-dependencies] is not a table');

  return Object.entries(table)
    .map(([id, value]) => {
      if (id.split(':').length !== 2 || typeof value !== 'string') {
        throw new Error(`the Maven dependency "${id}" is not "<group>:<artifact>" = "<version>"`);
      }
      return { id, version: value };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

// "<name>.jar" = "url:<address>".
function jarDependencies(table) {
  if (table === undefined) return [];
  if (!isTable(table)) throw new Error('[jar-dependencies] is not a table');

  return Object.entries(table)
    .map(([file, value]) => {
      if (typeof value !== 'string' || !value.startsWith('url:')) {
        throw new Error(`the JAR dependency "${file}" is not "<name>.jar" = "url:<address>"`);
      }
      return { file, url: value.slice('url:'.length) };
    })
    .sort((a, b) => a.file.localeCompare(b.file));
}

/**
 * Parses the text of a flix.toml. Throws an Error that says what is wrong with
 * it, phrased to follow "its manifest is not usable: ".
 *
 * @param {string} text
 */
export function parseManifest(text) {
  let toml;
  try {
    toml = parse(text);
  } catch (err) {
    // smol-toml's message is a paragraph with a code frame; the first line says
    // what and where, which is all a build log has room for.
    const reason = err instanceof Error ? err.message.split('\n')[0] : String(err);
    throw new Error(`it is not valid TOML (${reason})`);
  }

  if (!isTable(toml.package)) throw new Error('it has no [package] table');

  return {
    version: version(toml.package.version, 'package.version'),
    // The oldest version of the compiler that can build the package.
    flix: version(toml.package.flix, 'package.flix'),
    repository:
      toml.package.repository === undefined
        ? null
        : packageId(toml.package.repository, 'package.repository'),
    dependencies: flixDependencies(toml.dependencies),
    mavenDependencies: mavenDependencies(toml['mvn-dependencies']),
    jarDependencies: jarDependencies(toml['jar-dependencies']),
  };
}
