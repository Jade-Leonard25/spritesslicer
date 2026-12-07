import { createApp } from "vue";
import { createHead } from "@unhead/vue/client";
import RouterRoot from "./RouterRoot.vue";
import Drag from "./components/Drag.vue";
import router from "./router.js";

const app = createApp(RouterRoot);
const head = createHead();

app.use(head);
app.use(router);
app.component("Drag", Drag);
app.mount("#app");
