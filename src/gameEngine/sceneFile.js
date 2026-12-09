import { NODE_DEFINITIONS } from "./nodeCatalog.js";
export const MAX_SCENE_NODES = 1e4;
export const MAX_EMBEDDED_ASSET_BYTES = 64 * 1024 * 1024;
export const MAX_SCENE_FILE_BYTES = 256 * 1024 * 1024;
export const MAX_NODE_SCRIPT_BYTES = 1024 * 1024;
export const MAX_SCENE_SCRIPT_BYTES = 64 * 1024 * 1024;
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readSceneNumber(record, key, fallback, integer = false, minimum = Number.NEGATIVE_INFINITY) {
  const value = record[key];
  if (value === undefined)
    return fallback;
  if (typeof value !== "number" || !Number.isFinite(value) || integer && !Number.isInteger(value) || value < minimum) {
    throw new Error(`Scene node has an invalid ${key} value.`);
  }
  return value;
}
function readMovementKey(record, key, fallback) {
  const value = record[key];
  if (value === undefined)
    return fallback;
  if (typeof value !== "string" || !value.trim() || value.trim().length > 20) {
    throw new Error(`Scene node has an invalid ${key} binding.`);
  }
  return value.trim();
}
export function scriptSlug(node) {
  const slug = node.type.toLowerCase().replace(/[^a-z0-9_$]+/g, "");
  if (!slug)
    return `node${node.id}`;
  return /^[a-z_$]/.test(slug) ? slug : `node_${slug}`;
}
export function nodeScriptFileName(node) {
  const fileSlug = node.name
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "") || `node-${node.id}`;
  return `${fileSlug}-${node.id}.js`;
}
export function defaultNodeScript(node) {
  const symbol = scriptSlug(node);
  return `import { Container } from "pixi.js";

const instance = new Container();
instance.label = ${JSON.stringify(node.name)};

export const ${symbol} = {
  instance,
  ready() {},
  update(delta) {},
};
`;
}
function readScriptSource(entry) {
  const source = entry.scriptSource;
  if (source === undefined)
    return;
  if (typeof source !== "string" || new TextEncoder().encode(source).byteLength > MAX_NODE_SCRIPT_BYTES) {
    throw new Error("Scene node script must be smaller than 1 MB.");
  }
  return source;
}
function readAnimationConnections(entry) {
  const connections = entry.animationConnections;
  if (connections === undefined)
    return [];
  if (!Array.isArray(connections)) {
    throw new Error("Scene node contains invalid or duplicate animation connections.");
  }
  const parsed = [];
  for (const connection of connections) {
    if (typeof connection !== "number" || !Number.isSafeInteger(connection)) {
      throw new Error("Scene node contains invalid or duplicate animation connections.");
    }
    parsed.push(connection);
  }
  if (new Set(parsed).size !== parsed.length) {
    throw new Error("Scene node contains invalid or duplicate animation connections.");
  }
  return parsed;
}
function parseSceneNodes(value) {
  if (!Array.isArray(value) || value.length > MAX_SCENE_NODES) {
    throw new Error(`Scene files must contain no more than ${MAX_SCENE_NODES} nodes.`);
  }
  const parsed = value.map((entry) => {
    if (!isRecord(entry))
      throw new Error("Scene file contains an invalid node.");
    const { id, name, type, parentId, assetId, visible, animationPlaying } = entry;
    let parsedParentId;
    if (parentId === null)
      parsedParentId = null;
    else if (typeof parentId === "number" && Number.isSafeInteger(parentId))
      parsedParentId = parentId;
    else
      throw new Error("Scene file contains a node with an invalid parent ID.");
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || typeof type !== "string" || !Object.prototype.hasOwnProperty.call(NODE_DEFINITIONS, type) || typeof name !== "string" || assetId !== undefined && assetId !== null && typeof assetId !== "string" || visible !== undefined && typeof visible !== "boolean" || animationPlaying !== undefined && typeof animationPlaying !== "boolean" || entry.scriptAssetId !== undefined && (typeof entry.scriptAssetId !== "string" || !entry.scriptAssetId)) {
      throw new Error("Scene file contains a node with invalid identity or hierarchy data.");
    }
    const scriptSource = readScriptSource(entry);
    const animationConnections = readAnimationConnections(entry);
    if (entry.scriptAssetId !== undefined && scriptSource === undefined) {
      throw new Error("A node script file must include its source in the scene.");
    }
    if (animationConnections.length && scriptSource === undefined) {
      throw new Error("A node must have a script before it can connect animation nodes.");
    }
    return {
      id,
      name: name.trim() || type,
      type,
      parentId: parsedParentId,
      x: readSceneNumber(entry, "x", 0),
      y: readSceneNumber(entry, "y", 0),
      rotation: readSceneNumber(entry, "rotation", 0),
      scale: readSceneNumber(entry, "scale", 1),
      assetId: typeof assetId === "string" ? assetId : undefined,
      visible: visible ?? true,
      columns: readSceneNumber(entry, "columns", 1, true, 1),
      rows: readSceneNumber(entry, "rows", 1, true, 1),
      frame: readSceneNumber(entry, "frame", 0, true, 0),
      marginLeft: readSceneNumber(entry, "marginLeft", 0, true, 0),
      marginTop: readSceneNumber(entry, "marginTop", 0, true, 0),
      marginRight: readSceneNumber(entry, "marginRight", 0, true, 0),
      marginBottom: readSceneNumber(entry, "marginBottom", 0, true, 0),
      spacingX: readSceneNumber(entry, "spacingX", 0, true, 0),
      spacingY: readSceneNumber(entry, "spacingY", 0, true, 0),
      animationFps: readSceneNumber(entry, "animationFps", 8, true, 1),
      animationPlaying: animationPlaying ?? false,
      ...type === "CharacterController2D" ? {
        movementSpeed: readSceneNumber(entry, "movementSpeed", 200, false, 1),
        moveUp: readMovementKey(entry, "moveUp", "w"),
        moveDown: readMovementKey(entry, "moveDown", "s"),
        moveLeft: readMovementKey(entry, "moveLeft", "a"),
        moveRight: readMovementKey(entry, "moveRight", "d")
      } : {},
      ...scriptSource !== undefined ? {
        scriptSource,
        scriptAssetId: typeof entry.scriptAssetId === "string" ? entry.scriptAssetId : undefined,
        animationConnections
      } : {}
    };
  });
  const totalScriptBytes = parsed.reduce((total, node) => total + (node.scriptSource ? new TextEncoder().encode(node.scriptSource).byteLength : 0), 0);
  if (totalScriptBytes > MAX_SCENE_SCRIPT_BYTES) {
    throw new Error("Scene scripts must total less than 64 MB.");
  }
  if (parsed.some((node) => node.type === "CharacterController2D" && (node.movementSpeed ?? 200) > 2000)) {
    throw new Error("Character controller speed must not exceed 2000 pixels per second.");
  }
  const byId = new Map;
  for (const node of parsed) {
    if (byId.has(node.id))
      throw new Error(`Scene file contains duplicate node ID ${node.id}.`);
    byId.set(node.id, node);
  }
  for (const node of parsed) {
    const connections = node.animationConnections ?? [];
    if (connections.length && node.scriptSource === undefined) {
      throw new Error(`Node "${node.name}" must have a script before it can connect animation nodes.`);
    }
    for (const targetId of connections) {
      const target = byId.get(targetId);
      if (targetId === node.id || !target || target.type !== "AnimatedSprite2D" || target.scriptSource === undefined) {
        throw new Error(`Node "${node.name}" has an invalid animation script connection.`);
      }
    }
  }
  for (const node of parsed) {
    if (node.parentId !== null && !byId.has(node.parentId)) {
      throw new Error(`Scene node "${node.name}" refers to a missing parent.`);
    }
    if (node.type === "CharacterController2D" && byId.get(node.parentId ?? -1)?.type !== "CharacterBody2D") {
      throw new Error("CharacterController2D must be a child of CharacterBody2D.");
    }
  }
  const controllerParents = new Set;
  for (const node of parsed) {
    if (node.type !== "CharacterController2D" || node.parentId === null)
      continue;
    if (controllerParents.has(node.parentId)) {
      throw new Error("A CharacterBody2D can only have one CharacterController2D child.");
    }
    controllerParents.add(node.parentId);
  }
  const depths = new Map;
  for (const node of parsed) {
    if (depths.has(node.id))
      continue;
    const path = [];
    const pathIds = new Set;
    let cursor = node;
    while (!depths.has(cursor.id)) {
      if (pathIds.has(cursor.id))
        throw new Error("Scene hierarchy contains a parent cycle.");
      pathIds.add(cursor.id);
      path.push(cursor);
      if (cursor.parentId === null) {
        depths.set(cursor.id, 0);
        path.pop();
        break;
      }
      const parent = byId.get(cursor.parentId);
      if (!parent)
        throw new Error(`Scene node "${cursor.name}" refers to a missing parent.`);
      cursor = parent;
    }
    let depth = depths.get(cursor.id) ?? 0;
    for (let index = path.length - 1;index >= 0; index -= 1) {
      depth += 1;
      depths.set(path[index].id, depth);
    }
  }
  return parsed.sort((a, b) => (depths.get(a.id) ?? 0) - (depths.get(b.id) ?? 0));
}
export function parseSceneFile(value) {
  if (!isRecord(value) || value.format !== "frameslice-2d-scene") {
    throw new Error("This file is not a FrameSlice 2D scene.");
  }
  if (value.version !== 1 && value.version !== 2 && value.version !== 3) {
    throw new Error("This scene file version is not supported.");
  }
  const nodes = parseSceneNodes(value.nodes);
  const embeddedAssets = [];
  if (value.version >= 2) {
    if (!Array.isArray(value.assets))
      throw new Error("Scene file is missing its embedded asset list.");
    const ids = new Set;
    for (const entry of value.assets) {
      if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id || typeof entry.name !== "string" || !entry.name.trim() || typeof entry.mimeType !== "string" || !entry.mimeType.startsWith("image/") || typeof entry.base64 !== "string" || ids.has(entry.id)) {
        throw new Error("Scene file contains an invalid embedded image.");
      }
      ids.add(entry.id);
      embeddedAssets.push({
        id: entry.id,
        name: entry.name,
        mimeType: entry.mimeType,
        base64: entry.base64
      });
    }
    for (const node of nodes) {
      if (node.assetId && !ids.has(node.assetId)) {
        throw new Error(`Scene image "${node.assetId}" is missing from the embedded assets.`);
      }
    }
  }
  return { version: value.version, nodes, assets: embeddedAssets };
}
export async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 32768;
  for (let offset = 0;offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}
export function base64ToBlob(base64, mimeType) {
  const maxEncodedLength = Math.ceil(MAX_EMBEDDED_ASSET_BYTES / 3) * 4 + 4;
  if (base64.length > maxEncodedLength) {
    throw new Error("An embedded scene image exceeds the 64 MB asset limit.");
  }
  let binary;
  try {
    binary = atob(base64);
  } catch {
    throw new Error("A scene image contains invalid base64 data.");
  }
  if (binary.length > MAX_EMBEDDED_ASSET_BYTES) {
    throw new Error("An embedded scene image exceeds the 64 MB asset limit.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0;index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType });
}
