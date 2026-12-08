export function downloadSceneBlob(blob, sceneName) {
  const url = URL.createObjectURL(blob);
  const download = document.createElement("a");
  download.href = url;
  download.download = sceneName;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
