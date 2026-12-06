import { defineComponent, h } from "vue";

export function createNodeComponent(type) {
  return defineComponent({
    name: `${type}SceneNode`,
    props: {
      node: { type: Object, required: true },
      selected: { type: Boolean, default: false },
    },
    emits: ["select"],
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
}
