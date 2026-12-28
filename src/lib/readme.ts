// Renders the README of a package. The Markdown is whatever its author
// committed, so it is treated as untrusted: it is sanitized by the rules GitHub
// renders user content by, which is also what its author wrote it against.

import type { Element, Root } from 'hast';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import rehypeShiki from '@shikijs/rehype';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import darkPlus from '@shikijs/themes/dark-plus';
import lightPlus from '@shikijs/themes/light-plus';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';

import flixGrammar from '../grammars/flix.tmLanguage.json';

// Sanitizing puts this in front of every id a README declares, so that none can
// collide with an id of the page around it. The ids given to headings below,
// and the links that point at either kind, are prefixed to match.
const ID_PREFIX = 'user-content-';

// "https:", "mailto:", and so on: a link that already says where it goes.
const ABSOLUTE = /^[a-z][a-z0-9+.-]*:/i;

// The themes flix.dev highlights with, so that Flix code looks the same on both
// sites. Each is its Plus theme with every keyword in the one magenta, where
// the theme itself colours `keyword` and `storage` blue; see CodeSnippet.astro
// in flix/flix.dev for why the selectors are what they are.
const unifyKeywords = (base: typeof lightPlus, foreground: string) => ({
  ...base,
  name: `${base.name}-flix`,
  tokenColors: [
    ...(base.tokenColors ?? []),
    {
      scope: ['keyword', 'storage', 'storage.modifier'],
      settings: { foreground },
    },
  ],
});

const themes = {
  light: unifyKeywords(lightPlus, '#AF00DB'),
  dark: unifyKeywords(darkPlus, '#C586C0'),
};

/** Where the README was read from. */
export interface ReadmeSource {
  /** "<owner>/<repo>". */
  id: string;
  /** The tag it was read at, e.g. "v1.2.3". */
  tag: string;
  /** Its path in the repository, e.g. "README.md". */
  path: string;
}

/**
 * Points the relative links and images of a README back at the repository, at
 * the tag it was read from. On GitHub they resolve against the file; here they
 * would resolve against the package page and find nothing.
 */
function rehypeResolveURLs({ id, tag, path }: ReadmeSource) {
  const directory = path.slice(0, path.lastIndexOf('/') + 1);
  // A link goes to the page GitHub renders for the file, an image to the file.
  const pages = `https://github.com/${id}/blob/${tag}/`;
  const files = `https://raw.githubusercontent.com/${id}/${tag}/`;

  const resolve = (url: string, root: string): string => {
    if (url.startsWith('#')) return `#${ID_PREFIX}${url.slice(1)}`;
    if (ABSOLUTE.test(url) || url.startsWith('//')) return url;
    try {
      // A leading slash means the root of the repository, as it does on GitHub.
      return url.startsWith('/')
        ? new URL(url.slice(1), root).href
        : new URL(url, root + directory).href;
    } catch {
      return url;
    }
  };

  return (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      const { href, src } = node.properties;
      if (node.tagName === 'a' && typeof href === 'string') {
        node.properties.href = resolve(href, pages);
      }
      if (node.tagName === 'img' && typeof src === 'string') {
        node.properties.src = resolve(src, files);
      }
    });
  };
}

/**
 * Returns the README `markdown` as HTML that is safe to put on a page.
 */
export async function renderReadme(markdown: string, source: ReadmeSource): Promise<string> {
  const html = await unified()
    .use(remarkParse)
    // Tables, task lists, strikethrough, footnotes, bare links.
    .use(remarkGfm)
    // No prefix on footnote ids: sanitizing adds it, like to every other id.
    .use(remarkRehype, { allowDangerousHtml: true, clobberPrefix: '' })
    // A README may hold HTML -- a centred logo, a <details> -- and this parses
    // it into the tree, which is what lets the next step judge it.
    .use(rehypeRaw)
    // Everything a README could do to the page stops here. The steps after it
    // only add what this file wrote itself.
    .use(rehypeSanitize)
    .use(rehypeResolveURLs, source)
    .use(rehypeSlug, { prefix: ID_PREFIX })
    .use(rehypeShiki, {
      themes,
      defaultColor: 'light',
      // Flix up front, and anything else Shiki knows loaded when a README
      // first uses it, rather than all two hundred grammars for every build.
      langs: [flixGrammar as never],
      lazy: true,
      // A block in a language Shiki has no grammar for is shown uncoloured. It
      // must not stop the build: any author can write any name after a fence.
      defaultLanguage: 'text',
      fallbackLanguage: 'text',
    })
    .use(rehypeStringify)
    .process(markdown);

  return String(html);
}
