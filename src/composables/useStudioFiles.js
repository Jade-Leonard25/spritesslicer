import { isTauri } from "@tauri-apps/api/core";
import { join } from "@tauri-apps/api/path";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { readFile, writeFile, writeTextFile } from "@tauri-apps/plugin-fs";
import {
  base64FromBytes,
  bytesToDataUrl,
  downloadBlob,
  fileNameFromPath,
  safeName,
} from "../lib/browserFiles.js";

export function useStudioFiles({ imagePicker, projectPicker, mapPicker, notify }) {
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
    const filters = {
      image: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "bmp"] }],
      project: [{ name: "FrameSlice project", extensions: ["slc"] }],
      map: [{ name: "FrameSlice map", extensions: ["slcmap"] }],
    }[kind];
    if (isTauri()) {
      const path = await openDialog({ multiple: false, filters });
      if (!path) return null;
      return { name: fileNameFromPath(path), bytes: await readFile(path), path };
    }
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

  async function saveTextFile(content, defaultName, extension, existingPath = "") {
    if (isTauri()) {
      const path = existingPath || await saveDialog({
        defaultPath: defaultName,
        filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
      });
      if (!path) return "";
      await writeTextFile(path, content);
      return path;
    }
    downloadBlob(new Blob([content], { type: "application/json" }), defaultName);
    return defaultName;
  }

  async function saveImageFile(blob, defaultName, extension) {
    if (isTauri()) {
      const path = await saveDialog({
        defaultPath: defaultName,
        filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
      });
      if (!path) return;
      await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    } else {
      downloadBlob(blob, defaultName);
    }
  }

  return {
    bytesToDataUrl,
    base64FromBytes,
    downloadBlob,
    fileNameFromPath,
    safeName,
    browserPick,
    pickFile,
    loadImage,
    saveTextFile,
    saveImageFile,
  };
}
