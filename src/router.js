import { createRouter, createWebHashHistory } from "vue-router";
import FrameSliceView from "./App.vue";

function hasSession() {
  try {
    const session = JSON.parse(localStorage.getItem("frameslice.session") || "null");
    return typeof session?.email === "string" && typeof session?.name === "string";
  } catch {
    localStorage.removeItem("frameslice.session");
    return false;
  }
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", redirect: "/login" },
    { path: "/login", name: "login", component: FrameSliceView },
    { path: "/register", name: "register", component: FrameSliceView },
    {
      path: "/game-engine",
      name: "game-engine",
      redirect: { name: "studio", params: { workspace: "game-engine" } },
    },
    {
      path: "/studio/:workspace",
      name: "studio",
      component: FrameSliceView,
      meta: { requiresAuth: true },
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});

router.beforeEach((to) => {
  const authenticated = hasSession();
  if (to.meta.requiresAuth && !authenticated) return { name: "login" };
  if ((to.name === "login" || to.name === "register") && authenticated) {
    return { name: "studio", params: { workspace: "slicer" } };
  }
  if (to.name === "studio" && !["slicer", "sprite", "animation", "map", "background", "game-engine"].includes(to.params.workspace)) {
    return { name: "studio", params: { workspace: "slicer" } };
  }
  return true;
});

export default router;
