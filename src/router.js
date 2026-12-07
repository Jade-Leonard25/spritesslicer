import { createRouter, createWebHistory } from "vue-router";
import AuthRedirectError from "./views/AuthRedirectErrorView.vue";
import Community from "./views/CommunityView.vue";
import Feedback from "./views/FeedbackView.vue";
import LegalPageView from "./views/LegalPageView.vue";
import LoginView from "./views/LoginView.vue";
import Main from "./views/Main.vue";
import ProfileView from "./views/ProfileView.vue";
import RegisterView from "./views/RegisterView.vue";
import StudioView from "./views/StudioView.vue";
import {
  completeSocialAuthHandoff,
  consumeDashboardReturnTo,
  getDashboardSession,
} from "./lib/dashboardSession.js";

const workspacePaths = new Set([
  "/dashboard",
  "/studio/slicer",
  "/studio/sprite",
  "/studio/animation",
  "/studio/map",
  "/studio/background",
  "/studio/game-engine",
]);

const SITE_URL = (import.meta.env.VITE_SITE_URL || "https://spritesslicer.dashboard-slicer.workers.dev").replace(/\/$/, "");

function setMeta(name, content, attribute = "name") {
  let meta = document.head.querySelector(`meta[${attribute}="${name}"]`);
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute(attribute, name);
    document.head.append(meta);
  }
  meta.content = content;
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/",
      name: "home",
      component: Main,
      meta: {
        title: "Free 2D Game Engine & Scene Editor | FrameSlice",
        description: "Build and preview 2D game scenes in FrameSlice, a free browser-based game engine. Arrange scene nodes, import sprite assets, and export your scene as JSON.",
        robots: "index, follow",
      },
    },
    {
      path: "/dashboard",
      name: "dashboard",
      component: StudioView,
      meta: { robots: "noindex, nofollow" },
    },
    { path: "/login", name: "login", component: LoginView, meta: { robots: "noindex, nofollow" } },
    { path: "/register", name: "register", component: RegisterView, meta: { robots: "noindex, nofollow" } },
    { path: "/profile", name: "profile", component: ProfileView, meta: { robots: "noindex, nofollow" } },
    {
      path: "/privacy-policy",
      name: "privacy-policy",
      component: LegalPageView,
      meta: {
        title: "Privacy Policy - FrameSlice",
        description: "Learn how FrameSlice handles account, community, and locally stored editor data.",
        robots: "index, follow",
      },
    },
    {
      path: "/terms-of-service",
      name: "terms-of-service",
      component: LegalPageView,
      meta: {
        title: "Terms of Service - FrameSlice",
        description: "Terms for using FrameSlice creative tools, accounts, and community features.",
        robots: "index, follow",
      },
    },
    {
      path: "/documentation",
      name: "documentation",
      component: () => import("./views/DocumentationView.vue"),
      meta: {
        title: "2D Game Engine Documentation | FrameSlice",
        description: "Learn to build 2D scenes, work with nodes, import image assets, and use the integrated game-development tools in FrameSlice.",
        robots: "index, follow",
      },
    },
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
        title: "FrameSlice 2D Game Development Community",
        description: "Share 2D game projects and artwork, ask questions, and get support from the FrameSlice game-development community.",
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
  const title = to.meta.title || "Free 2D Game Engine & Scene Editor | FrameSlice";
  const description = to.meta.description || "Build and preview 2D game scenes in FrameSlice. Compose scene nodes, import image assets, and export scene data as JSON.";
  const robots = to.meta.robots || "noindex, nofollow";
  const canonicalUrl = `${SITE_URL}${to.path === "/" ? "/" : to.path}`;

  document.title = title;
  setMeta("description", description);
  setMeta("robots", robots);
  setMeta("og:title", title, "property");
  setMeta("og:description", description, "property");
  setMeta("og:url", canonicalUrl, "property");
  setMeta("twitter:title", title);
  setMeta("twitter:description", description);

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.append(canonical);
  }
  canonical.href = canonicalUrl;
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
          returnTo === "/dashboard" ||
          returnTo === "/community" ||
          returnTo.startsWith("/community?") ||
          returnTo === "/profile" ||
          returnTo === "/feedback");
      return {
        path: allowedReturnTo ? returnTo : "/dashboard",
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
