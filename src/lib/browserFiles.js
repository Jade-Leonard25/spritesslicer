export function base64FromBytes(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export function bytesToDataUrl(bytes, name) {
  const extension = name.split(".").at(-1)?.toLowerCase();
  const mime = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    bmp: "image/bmp",
  }[extension] ?? "application/octet-stream";
  return `data:${mime};base64,${base64FromBytes(bytes)}`;
}

export function fileNameFromPath(path) {
  return path.split(/[\\/]/).at(-1) || "image";
}

export function safeName(value) {
  return (value || "frameslice")
    .trim()
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/^[.-]+|[.-]+$/g, "") || "frameslice";
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
