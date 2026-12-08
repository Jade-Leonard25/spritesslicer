export function logEditorMessage(context, message) {
  context.output.value = [...context.output.value.slice(-39), message];
}
