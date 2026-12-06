import { createRouter, createWebHashHistory } from "vue-router";
import FrameSliceView from "./App.vue";
import AuthRedirectError from "./components/auth/AuthRedirectError.vue";
import {
  beginDashboardSignIn,
  exchangeDashboardTicket,
  getDashboardSession,
} from "./lib/dashboardSession.js";

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", redirect: "/studio/slicer" },
    { path: "/login", name: "login", component: FrameSliceView },
    { path: "/register", name: "register", component: FrameSliceView },
    { path: "/auth/callback", name: "auth-callback", component: FrameSliceView },
    { path: "/auth/error", name: "auth-error", component: AuthRedirectError },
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

router.beforeEach(async (to) => {
  if (
    import.meta.env.DEV &&
    ["login", "register", "auth-callback", "auth-error"].includes(to.name)
  ) {
    return { name: "studio", params: { workspace: "slicer" }, replace: true };
  }

  if (to.name === "login" || to.name === "register") {
    beginDashboardSignIn(to.name === "register" ? "signup" : "login");
    return false;
  }

  if (to.name === "auth-callback") {
    try {
      const ticket = to.query.ticket;
      const state = to.query.state;
      if (typeof ticket !== "string" || typeof state !== "string") {
        throw new Error("The sign-in return is missing its ticket or state.");
      }
      await exchangeDashboardTicket(ticket, state);
      return { name: "studio", params: { workspace: "slicer" }, replace: true };
    } catch (error) {
      sessionStorage.setItem("frameslice.dashboard-auth-error", error.message);
      return { name: "auth-error", replace: true };
    }
  }

  if (to.name === "auth-error") return true;

  if (to.meta.requiresAuth) {
    let user;
    try {
      user = await getDashboardSession();
    } catch (error) {
      sessionStorage.setItem("frameslice.dashboard-auth-error", error.message);
      return { name: "auth-error", replace: true };
    }
    if (!user) {
      beginDashboardSignIn("login");
      return false;
    }
  }

  if (to.name === "studio" && !["slicer", "sprite", "animation", "map", "background", "game-engine"].includes(to.params.workspace)) {
    return { name: "studio", params: { workspace: "slicer" } };
  }
  return true;
});

export default router;
