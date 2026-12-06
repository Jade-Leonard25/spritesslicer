import { createRouter, createWebHistory } from "vue-router";
import AuthRedirectError from "./views/AuthRedirectErrorView.vue";
import Community from "./views/CommunityView.vue";
import Feedback from "./views/FeedbackView.vue";
import LoginView from "./views/LoginView.vue";
import RegisterView from "./views/RegisterView.vue";
import StudioView from "./views/StudioView.vue";
import {
  completeSocialAuthHandoff,
  consumeDashboardReturnTo,
  getDashboardSession,
} from "./lib/dashboardSession.js";

const workspacePaths = new Set([
  "/studio/slicer",
  "/studio/sprite",
  "/studio/animation",
  "/studio/map",
  "/studio/background",
  "/studio/game-engine",
]);

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/studio/slicer" },
    { path: "/login", name: "login", component: LoginView, meta: { robots: "noindex, nofollow" } },
    { path: "/register", name: "register", component: RegisterView, meta: { robots: "noindex, nofollow" } },
    {
      path: "/auth/callback",
      name: "auth-callback",
      component: StudioView,
      meta: { robots: "noindex, nofollow" },
    },
    { path: "/auth/error", name: "auth-error", component: AuthRedirectError, meta: { robots: "noindex, nofollow" } },
    {
      path: "/community",
      name: "community",
      component: Community,
      meta: {
        title: "FrameSlice Community - Sprite Art, Tools, and Support",
        description: "Share sprite art, ask questions, and get support from the FrameSlice game-art community.",
        robots: "index, follow",
      },
    },
    {
      path: "/feedback",
      name: "feedback",
      component: Feedback,
      meta: { robots: "noindex, nofollow" },
    },
    {
      path: "/game-engine",
      name: "game-engine",
      redirect: { name: "studio", params: { workspace: "game-engine" } },
    },
    {
      path: "/studio/:workspace",
      name: "studio",
      component: StudioView,
      meta: { robots: "noindex, nofollow" },
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});

router.afterEach((to) => {
  document.title = to.meta.title || "FrameSlice - Sprite Studio";
  for (const [name, content] of [
    ["description", to.meta.description || "Create game sprites, animations, and maps with FrameSlice."],
    ["robots", to.meta.robots || "noindex, nofollow"],
  ]) {
    let meta = document.head.querySelector(`meta[name="${name}"]`);
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = name;
      document.head.append(meta);
    }
    meta.content = content;
  }
});

router.beforeEach(async (to) => {
  if (to.name === "auth-callback") {
    try {
      if (typeof to.query.error === "string") {
        throw new Error(`Social sign-in failed: ${to.query.error}`);
      }
      if (typeof to.query.handoff === "string") {
        await completeSocialAuthHandoff(to.query.handoff);
      }
      const user = await getDashboardSession(true);
      if (!user) throw new Error("The new session could not be verified.");
      const returnTo = consumeDashboardReturnTo();
      const allowedReturnTo =
        typeof returnTo === "string" &&
        (workspacePaths.has(returnTo) ||
          returnTo === "/community" ||
          returnTo.startsWith("/community?") ||
          returnTo === "/feedback");
      return {
        path: allowedReturnTo ? returnTo : "/studio/slicer",
        replace: true,
      };
    } catch (error) {
      sessionStorage.setItem("frameslice.dashboard-auth-error", error.message);
      return { name: "auth-error", replace: true };
    }
  }

  if (to.name === "auth-error") return true;

  if (to.name === "studio" && !workspacePaths.has(to.path)) {
    return { name: "studio", params: { workspace: "slicer" } };
  }
  return true;
});

export default router;
