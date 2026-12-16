// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // Used for the sitemap and OG URLs.
  site: 'https://ameya690.github.io',
  integrations: [sitemap()],
});
