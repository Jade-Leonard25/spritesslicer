import { createApp } from "vue";
import RouterRoot from "./RouterRoot.vue";
import router from "./router.js";

createApp(RouterRoot).use(router).mount("#app");
