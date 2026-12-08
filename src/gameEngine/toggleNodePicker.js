export function toggleNodePicker(context, scope) {
  context.nodePickerScope.value = context.nodePickerScope.value === scope ? null : scope;
  if (!context.nodePickerScope.value) context.nodePlacementWorld.value = null;
}
