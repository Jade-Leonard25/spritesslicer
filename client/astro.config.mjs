// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
	site: 'https://sprite-slicer-tools.netlify.app',
	vite: {
		plugins: [tailwindcss()],
	},
});
