export async function storeImageFile(context, file, source) {
  if (!context.isImageFile(file)) throw new Error(`${file.name} is not a supported image file.`);
  return context.saveProjectAsset({
    blob: file,
    name: file.name,
    kind: "image",
    details: { source },
  });
}
