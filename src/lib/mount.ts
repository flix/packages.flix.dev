// The mount of a dependency: the name its modules are reached under, written
// before `::` in a `use`. The package page suggests one in the manifest entry it
// shows, by the rules `flix install` picks one by.

// A letter followed by letters, digits, and underscores. From Mountpoint.scala.
const VALID = /^[A-Za-z][A-Za-z0-9_]*$/;

// A keyword cannot be a mount: the lexer reads `type::` as `type`. These are the
// keywords of Flix 0.82.3 that are spelled like a name, from Lexer.scala. A
// keyword added since is missing here, which costs a wrong suggestion for a
// package named exactly that and nothing else.
const KEYWORDS = new Set([
  'Global', 'Univ', 'alias', 'and', 'as', 'case', 'catch', 'checked_cast',
  'checked_ecast', 'choose', 'def', 'discard', 'eff', 'else', 'ematch', 'enum',
  'false', 'fix', 'forA', 'forM', 'forall', 'force', 'foreach', 'from',
  'handler', 'if', 'import', 'inject', 'instance', 'instanceof', 'into', 'lazy',
  'let', 'match', 'mod', 'mut', 'new', 'not', 'null', 'open_variant',
  'open_variant_as', 'or', 'par', 'pquery', 'project', 'psolve', 'pub', 'query',
  'redef', 'region', 'restrictable', 'run', 'rvadd', 'rvand', 'rvnot', 'rvsub',
  'sealed', 'select', 'solve', 'spawn', 'static', 'struct', 'super', 'throw',
  'trait', 'true', 'try', 'type', 'unchecked_cast', 'unsafe', 'use', 'val',
  'where', 'with', 'xor', 'xvar', 'yield',
]);

const isMount = (s: string) => VALID.test(s) && !KEYWORDS.has(s);

/**
 * Returns the mount `flix install` would declare for the repository `name`, or
 * null if it would have to ask.
 *
 * The name itself when it can be one, and otherwise the name with its
 * separators removed and its parts capitalized: `museum-clerk` becomes
 * `MuseumClerk`. That is not always a mount either -- a name that begins with a
 * digit still does.
 */
export function suggestMount(name: string): string | null {
  if (isMount(name)) return name;

  const folded = name
    .split(/[-_]/)
    .filter((part) => part.length > 0)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join('');

  return isMount(folded) ? folded : null;
}
