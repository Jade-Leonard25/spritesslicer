import type { APIRoute } from 'astro';
import { tools } from '../data/tools';

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
	const siteUrl = site ?? new URL('http://localhost:4321');
	const lastmod = new Date().toISOString().slice(0, 10);
	const paths = ['/', ...tools.map((tool) => `/tools/${tool.slug}/`)];
	const urls = paths
		.map(
			(path) =>
				`  <url>\n    <loc>${new URL(path, siteUrl).href}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
		)
		.join('\n');

	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`,
		{
			headers: { 'Content-Type': 'application/xml; charset=utf-8' },
		},
	);
};
