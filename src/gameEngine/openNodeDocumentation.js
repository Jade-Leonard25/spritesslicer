export function openNodeDocumentation(context, node) {
  if (!node) return;
  const url = `${window.location.origin}/documentation#node-${encodeURIComponent(node.type)}`;
  const windowRef = window.open(url, "_blank", "noopener,noreferrer");
  if (!windowRef) {
    context.assetError.value = "The documentation tab was blocked by the browser.";
    context.log(`Could not open documentation for ${node.type}.`);
  }
}
