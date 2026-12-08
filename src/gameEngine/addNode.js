export async function addNode(context, type, position = { x: 0, y: 0 }) {
  if (!context.nodes.value.length) {
    await context.createRoot(type, position);
    return;
  }
  const parent = context.selectedNode.value ?? context.nodes.value[0];
  if (type === "CharacterController2D" && parent.type !== "CharacterBody2D") {
    context.log("Select a CharacterBody2D node before adding its CharacterController2D child.");
    return;
  }
  if (
    type === "CharacterController2D" &&
    context.nodes.value.some((node) => node.type === "CharacterController2D" && node.parentId === parent.id)
  ) {
    context.log(`${parent.name} already has a CharacterController2D child.`);
    return;
  }
  if (!(await context.ensureNodeRegistered(parent))) return;
  const node = {
    id: context.nextNodeId(),
    name: type,
    type,
    parentId: parent.id,
    x: position.x,
    y: position.y,
    rotation: 0,
    scale: 1,
    visible: true,
    ...(type === "CharacterController2D"
      ? {
          movementSpeed: 200,
          moveUp: "w",
          moveDown: "s",
          moveLeft: "a",
          moveRight: "d",
        }
      : {}),
  };
  if (!(await context.registerEditorNode(node))) return;
  context.nodes.value.push(node);
  context.selectedNodeId.value = node.id;
  context.nodePickerScope.value = null;
  context.nodeFilter.value = "";
  context.recordHistory(`Added ${type} to ${parent.name}`);
  context.log(`${type} added to ${parent.name}.`);
}
