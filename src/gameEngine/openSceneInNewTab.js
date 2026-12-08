export async function openSceneInNewTab(context, blob, sourceName) {
  const previousTabId = context.activeSceneTabId.value;
  await context.newScene();
  const openedTabId = context.activeSceneTabId.value;
  if (openedTabId === previousTabId) {
    throw new Error("Could not create a scene tab for the opened scene.");
  }
  try {
    await context.loadSceneBlob(blob, sourceName);
  } catch (error) {
    await context.closeSceneTab(openedTabId);
    throw error;
  }
}
