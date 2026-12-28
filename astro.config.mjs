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
    sitemap()
  ]
});
