export function recordEditorHistory(context, message) {
  context.history.value = [message, ...context.history.value].slice(0, 30);
}
