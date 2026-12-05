
// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import node from '@astrojs/node';

export default defineConfig({
  output: 'server',

  adapter: node({
    mode: 'standalone',
  }),

site: 'https://sprite-slicer-tools.netlify.app',

  vite: {
    plugins: [tailwindcss()],
  },
});

