import { useHead } from "@unhead/vue";

interface SeoOptions {
  title: string;
  description: string;
  path?: string;
  image?: string;
  schema?: Record<string, unknown>;
}

export function useSeo(options: SeoOptions) {
  const baseUrl = (import.meta.env.VITE_SITE_URL || "https://spritesslicer.dashboard-slicer.workers.dev").replace(/\/$/, "");
  const url = `${baseUrl}${options.path || "/"}`;
  const image = options.image || `${baseUrl}/icon-1024.png`;

  useHead({
    title: options.title,
    link: [{ rel: "canonical", href: url }],
    meta: [
      { name: "description", content: options.description },
      { property: "og:type", content: "website" },
      { property: "og:title", content: options.title },
      { property: "og:description", content: options.description },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: options.title },
      { name: "twitter:description", content: options.description },
      { name: "twitter:image", content: image },
    ],
    script: options.schema
      ? [{ type: "application/ld+json", innerHTML: JSON.stringify(options.schema) }]
      : [],
  });
}
