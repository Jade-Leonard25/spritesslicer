export function runMenuAction(context, action) {
  context.activeMenu.value = null;
  if (action === "new-project") context.fileSystemPanel.value?.openNewProjectDialog();
  else if (action === "open-project") context.fileSystemPanel.value?.openProjectPicker();
  else if (action === "new-scene") context.newScene();
  else if (action === "open-scene") context.scenePicker.value?.click();
  else if (action === "save-scene") context.saveScene();
  else if (action === "add-node") context.openNodePicker(context.nodes.value.length ? "child" : "root");
  else if (action === "run") context.togglePlay();
  else if (action === "settings") context.rightTab.value = "settings";
  else if (action === "inspector") context.rightTab.value = "inspector";
  else if (action === "grid") context.gridVisible.value = !context.gridVisible.value;
  else if (action === "reset-zoom") context.resetViewport();
  else if (action === "output") context.bottomTab.value = "output";
  else if (action === "debugger") context.bottomTab.value = "debugger";
  else if (action === "audio") context.bottomTab.value = "audio";
}
