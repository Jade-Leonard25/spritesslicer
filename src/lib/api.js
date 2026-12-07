const productionApiUrl = "https://edit-slicer.dashboard-slicer.workers.dev";

export function getProcessApiUrl() {
  const url =
    import.meta.env.VITE_PROCESS_API_URL ||
    (import.meta.env.DEV ? "http://localhost:8787" : productionApiUrl);
  return url.replace(/\/+$/, "");
}
