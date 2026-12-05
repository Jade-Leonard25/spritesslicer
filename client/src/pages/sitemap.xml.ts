import type { APIRoute } from 'astro';

const site = 'https://sprite-slicer-tools.netlify.app';

export const GET: APIRoute = () => {
	const urls = [
		{ path: '/', changefreq: 'weekly', priority: '1.0' },
		{ path: '/documentation/', changefreq: 'monthly', priority: '0.8' },
	];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
	.map(
		({ path, changefreq, priority }) => `  <url>
    <loc>${site}${path}</loc>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`,
	)
	.join('\n')}
</urlset>`;

	return new Response(body, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
		},
	});
};
