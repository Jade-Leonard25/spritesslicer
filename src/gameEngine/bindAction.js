export function bindAction(action, context) {
  return (...args) => action(context, ...args);
}
