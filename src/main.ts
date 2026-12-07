import { createApp } from "vue";
import { createHead } from "@unhead/vue/client";
import RouterRoot from "./RouterRoot.vue";
import router from "./router.js";

const app = createApp(RouterRoot);
const head = createHead();

app.use(head);
app.use(router);
app.mount("#app");
