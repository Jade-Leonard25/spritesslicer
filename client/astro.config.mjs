
// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import netlify from '@astrojs/netlify';

const site = process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321';

export default defineConfig({
  output: 'server',

  adapter: netlify(),

  site,

  vite: {
    plugins: [tailwindcss()],
  },
});

