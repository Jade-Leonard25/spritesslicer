import {
  CircleHelp,
  ClipboardPaste,
  Code2,
  Copy,
  FilePlus2,
  FileText,
  Grid2X2,
  Layers,
  PanelLeft,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Trash2,
} from "@lucide/vue";
import { createSceneGraph } from "./sceneGraph.js";

export function getContextMenuItems(context) {
  const targetId = context.contextMenu.value?.targetId;
  if (targetId === null || targetId === undefined) {
    return [
      { label: "Create 2D Scene", action: "create-2d-root", icon: Grid2X2 },
      { label: "Create UI Root", action: "create-ui-root", icon: PanelLeft },
      { separator: true },
      { label: "Other Node…", action: "create-other-root", icon: Plus },
    ];
  }
  const graph = createSceneGraph(context.nodes.value);
  const node = graph.nodeById.get(targetId);
  const methods = node ? context.nodeDefinitions[node.type]?.methods ?? [] : [];
  const hasChildren = graph.hasChildren(targetId);
  const isCollapsed = context.collapsedNodeIds.value.has(targetId);
  return [
    { label: "Add Child Node…", action: "add-child", icon: Plus, shortcut: "Ctrl+A", disabled: !methods.includes("addChild") },
    { label: "Instantiate Child Scene…", action: "instantiate-child-scene", icon: FilePlus2, shortcut: "Ctrl+Shift+A" },
    { label: `${isCollapsed ? "Expand" : "Collapse"} Branch`, action: "toggle-branch", icon: Layers, disabled: !hasChildren },
    { separator: true },
    { label: "Cut", action: "cut", icon: Scissors, shortcut: "Ctrl+X" },
    { label: "Copy", action: "copy", icon: Copy, shortcut: "Ctrl+C" },
    {
      label: "Paste",
      action: "paste",
      icon: ClipboardPaste,
      shortcut: "Ctrl+V",
      disabled: !context.nodeBranchClipboard.value?.nodes.length,
    },
    { separator: true },
    { label: node?.scriptSource === undefined ? "Add Script…" : "Edit Script…", action: "script", icon: Code2 },
    { label: "Rename", action: "rename", icon: Pencil, shortcut: "F2" },
    {
      label: "Change Type…",
      action: "change-type",
      icon: RefreshCw,
      disabled: true,
      title: "Changing node types in-place is not supported yet.",
    },
    { separator: true },
    {
      label: "Save Branch as Scene…",
      action: "save-branch",
      icon: Save,
      disabled: node?.type === "CharacterController2D",
      title: node?.type === "CharacterController2D" ? "Save its CharacterBody2D parent branch instead." : undefined,
    },
    { label: "Copy Node Path", action: "copy-path", icon: FileText, shortcut: "Ctrl+Shift+C" },
    { label: "Open Documentation", action: "documentation", icon: CircleHelp },
    { separator: true },
    { label: "Delete", action: "delete", icon: Trash2, shortcut: "Delete", danger: true, disabled: !methods.includes("queueFree") },
  ];
}
