import { defineComponent, h, nextTick, ref, watch } from "vue";

const commonNodeMethods = ["addChild", "getParent", "getPath", "duplicate", "queueFree"];

export function createNodeComponent(type, options = {}) {
  const { methods = [], properties = [], ...metadata } = options;
  const component = defineComponent({
    name: `${type}SceneNode`,
    props: {
      node: { type: Object, required: true },
      selected: { type: Boolean, default: false },
      renaming: { type: Boolean, default: false },
      hasChildren: { type: Boolean, default: false },
      collapsed: { type: Boolean, default: false },
    },
    emits: ["select", "contextmenu", "rename", "rename-end", "toggle-branch"],
    setup(props, { emit }) {
      const editing = ref(false);
      const draftName = ref("");
      const nameInput = ref(null);

      function beginRename() {
        if (editing.value) return;
        draftName.value = props.node.name;
        editing.value = true;
        emit("select", props.node.id);
        nextTick(() => {
          nameInput.value?.focus();
          nameInput.value?.select();
        });
      }

      function startRename(event) {
        event.preventDefault();
        event.stopPropagation();
        beginRename();
      }

      function finishRename(commit) {
        if (!editing.value) return;
        editing.value = false;
        if (commit) emit("rename", props.node.id, draftName.value);
        emit("rename-end", props.node.id);
      }

      watch(
        () => props.renaming,
        (requested) => {
          if (requested) beginRename();
        },
      );

      return () =>
        h(
          "div",
          {
            class: ["tree-row", { selected: props.selected }],
            style: { paddingLeft: `${9 + props.node.depth * 16}px` },
            role: "treeitem",
            tabindex: props.selected || props.renaming ? 0 : -1,
            "data-node-id": props.node.id,
            "aria-selected": props.selected,
            onClick: () => emit("select", props.node.id),
            onDblclick: startRename,
            onKeydown: (event) => {
              if (event.key === "F2") startRename(event);
              else if (event.key === "Enter" || event.key === " ") emit("select", props.node.id);
            },
            onContextmenu: (event) => {
              event.preventDefault();
              event.stopPropagation();
              emit("contextmenu", props.node.id, event);
            },
          },
          [
            h(
              "span",
              {
                class: ["tree-branch", { expandable: props.hasChildren }],
                onClick: (event) => {
                  if (!props.hasChildren) return;
                  event.preventDefault();
                  event.stopPropagation();
                  emit("toggle-branch", props.node.id);
                },
              },
              props.hasChildren ? (props.collapsed ? "▸" : "⌄") : props.node.depth ? "↳" : "◇",
            ),
            h(
              "span",
              { class: ["tree-node-icon", { camera: type === "Camera2D" }] },
              type === "Camera2D" ? "◉" : "◇",
            ),
            editing.value
              ? h("input", {
                  ref: nameInput,
                  class: "tree-node-name-input",
                  value: draftName.value,
                  "aria-label": `Rename ${props.node.name}`,
                  onInput: (event) => {
                    draftName.value = event.target.value;
                  },
                  onClick: (event) => event.stopPropagation(),
                  onDblclick: (event) => event.stopPropagation(),
                  onPointerdown: (event) => event.stopPropagation(),
                  onKeydown: (event) => {
                    event.stopPropagation();
                    if (event.key === "Enter") {
                      event.preventDefault();
                      finishRename(true);
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      finishRename(false);
                    }
                  },
                  onBlur: () => finishRename(true),
                })
              : h("span", { class: "tree-node-label" }, props.node.name),
            props.node.scriptSource === undefined
              ? null
              : h("span", { class: "tree-script-indicator", title: "JavaScript script attached" }, "JS"),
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
