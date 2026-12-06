export function getProcessApiUrl() {
  const url = import.meta.env.VITE_PROCESS_API_URL || (import.meta.env.DEV ? "http://localhost:8787" : "");
  if (!url) throw new Error("VITE_PROCESS_API_URL must be configured for the API.");
  return url.replace(/\/+$/, "");
}
