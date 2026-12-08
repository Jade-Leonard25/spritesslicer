export function updateSelectedFromInput(context, field, event) {
  if (event.target instanceof HTMLInputElement) {
    context.updateSelected(field, event.target.value);
  }
}
