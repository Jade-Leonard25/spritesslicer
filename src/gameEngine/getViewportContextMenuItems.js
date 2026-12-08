import { FolderOpen, Move, Plus } from "@lucide/vue";

export function getViewportContextMenuItems(context) {
  return [
    { label: "Add 2D Node Here…", action: "add-node-here", icon: Plus },
    { label: "Instantiate Scene Here…", action: "instantiate-scene-here", icon: FolderOpen },
    { separator: true },
    { label: "Move Node(s) Here", action: "move-node-here", icon: Move, disabled: !context.selectedNode.value },
  ];
}
