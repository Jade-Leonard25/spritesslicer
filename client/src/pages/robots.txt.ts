import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
	const siteUrl = site ?? new URL('http://localhost:4321');
	const body = `User-agent: *
Allow: /
Disallow: /studio/
Disallow: /dashboard/
Disallow: /api/
Disallow: /auth/

Sitemap: ${new URL('/sitemap.xml', siteUrl).href}
`;

	return new Response(body, {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' },
	});
};
