import {
  base64FromBytes,
  bytesToDataUrl,
  downloadBlob,
  safeName,
} from "../lib/browserFiles.js";

export function useStudioFiles({ imagePicker, projectPicker, mapPicker }) {
  async function browserPick(inputRef) {
    return new Promise((resolve) => {
      const input = inputRef.value;
      if (!input) {
        resolve(null);
        return;
      }
      input.value = "";
      input.onchange = () => resolve(input.files?.[0] ?? null);
      input.click();
    });
  }

  async function pickFile(kind) {
    const input = kind === "project" ? projectPicker : kind === "map" ? mapPicker : imagePicker;
    const file = await browserPick(input);
    if (!file) return null;
    return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), file };
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("The selected image could not be decoded."));
      image.src = source;
    });
  }

  async function saveTextFile(content, defaultName) {
    downloadBlob(new Blob([content], { type: "application/json" }), defaultName);
    return defaultName;
  }

  async function saveImageFile(blob, defaultName) {
    downloadBlob(blob, defaultName);
  }

  return {
    bytesToDataUrl,
    base64FromBytes,
    downloadBlob,
    safeName,
    browserPick,
    pickFile,
    loadImage,
    saveTextFile,
    saveImageFile,
  };
}
