import { defineConfig } from 'astro/config';

import icon from 'astro-icon';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://packages.flix.dev',
  // Prefetch every internal link on hover, as flix.dev does.
  prefetch: {
    prefetchAll: true
  },
  integrations: [
    icon(),
    // The search page has nothing of its own to index: it is the results of
    // whatever query its address carries.
    sitemap({ filter: (page) => !page.endsWith('/search/') })
  ]
});
