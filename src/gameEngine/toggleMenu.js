export function toggleMenu(context, menu) {
  context.activeMenu.value = context.activeMenu.value === menu ? null : menu;
}
