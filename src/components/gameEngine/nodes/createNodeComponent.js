import { defineComponent, h } from "vue";

const commonNodeMethods = ["addChild", "getParent", "getPath", "duplicate", "queueFree"];

export function createNodeComponent(type, options = {}) {
  const { methods = [], properties = [], ...metadata } = options;
  const component = defineComponent({
    name: `${type}SceneNode`,
    props: {
      node: { type: Object, required: true },
      selected: { type: Boolean, default: false },
    },
    emits: ["select", "contextmenu"],
    setup(props, { emit }) {
      return () =>
        h(
          "button",
          {
            type: "button",
            class: ["tree-row", { selected: props.selected }],
            style: { paddingLeft: `${9 + props.node.depth * 16}px` },
            role: "treeitem",
            "aria-selected": props.selected,
            onClick: () => emit("select", props.node.id),
            onContextmenu: (event) => {
              event.preventDefault();
              event.stopPropagation();
              emit("contextmenu", props.node.id, event);
            },
          },
          [
            h("span", { class: "tree-branch" }, props.node.depth ? "↳" : "◇"),
            h(
              "span",
              { class: ["tree-node-icon", { camera: type === "Camera2D" }] },
              type === "Camera2D" ? "◉" : "◇",
            ),
            h("span", { class: "tree-node-label" }, props.node.name),
          ],
        );
    },
  });

  component.nodeDefinition = {
    type,
    baseType: "Node2D",
    ...metadata,
    methods: [...new Set([...commonNodeMethods, ...methods])],
    properties: [...new Set(["name", "position", "rotation", "scale", "visible", ...properties])],
  };
  return component;
}
