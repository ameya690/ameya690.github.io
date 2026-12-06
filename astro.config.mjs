// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // TODO: replace with the real domain once hosting is decided (used for sitemap + OG URLs).
  site: 'https://example.com',
  integrations: [sitemap()],
});
