
// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import netlify from '@astrojs/netlify';

export default defineConfig({
  output: 'server',

  adapter: netlify(),

  site: 'https://sprite-slicer-tools.netlify.app',

  vite: {
    plugins: [tailwindcss()],
  },
});

