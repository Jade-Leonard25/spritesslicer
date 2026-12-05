export function useStudioShell({
  activeMenu,
  sidebarCollapsed,
  statusMessage,
  toast,
  sourceImage,
  animationSourceImage,
  animationSlices,
  getAnimationSlices,
  workspace,
  router,
  renderActiveWorkspace,
}) {
  let toastTimer;

  function notify(message) {
    statusMessage.value = message;
    toast.value = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.value = "";
    }, 3200);
  }

  function closeMenu() {
    activeMenu.value = "";
  }

  function toggleMenu(name) {
    activeMenu.value = activeMenu.value === name ? "" : name;
  }

  function toggleSidebar() {
    sidebarCollapsed.value = !sidebarCollapsed.value;
  }

  function switchWorkspace(name) {
    closeMenu();
    if (name === "animation") {
      animationSourceImage.value = sourceImage.value?.src ?? "";
      animationSlices.value = getAnimationSlices();
    }
    router.push({ name: "studio", params: { workspace: name } });
  }

  function renderWorkspace() {
    renderActiveWorkspace();
  }

  function runMenuAction(action) {
    closeMenu();
    if (action === "new") return "new";
    if (action === "open") return "open";
    if (action === "save") return "save";
    if (action === "save-as") return "save-as";
    if (action === "png") return "png";
    if (action === "jpg") return "jpg";
    if (action === "zoom-in") return "zoom-in";
    if (action === "zoom-out") return "zoom-out";
    if (action === "exit") return "exit";
  }

  return {
    notify,
    closeMenu,
    toggleMenu,
    toggleSidebar,
    switchWorkspace,
    renderWorkspace,
    runMenuAction,
  };
}
