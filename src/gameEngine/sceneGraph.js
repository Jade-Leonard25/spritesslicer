export function createSceneGraph(nodes) {
  const nodeById = new Map();
  const childrenByParent = new Map();
  const originalOrder = new Map();

  nodes.forEach((node, index) => {
    nodeById.set(node.id, node);
    originalOrder.set(node.id, index);
    const siblings = childrenByParent.get(node.parentId) ?? [];
    siblings.push(node);
    childrenByParent.set(node.parentId, siblings);
  });

  const childrenOf = (parentId) => childrenByParent.get(parentId) ?? [];

  const collectBranch = (rootId) => {
    const branchIds = new Set();
    const pending = [rootId];
    while (pending.length) {
      const nodeId = pending.pop();
      if (branchIds.has(nodeId)) continue;
      const node = nodeById.get(nodeId);
      if (!node) continue;
      branchIds.add(nodeId);
      for (const child of childrenOf(nodeId)) pending.push(child.id);
    }
    return nodes.filter((node) => branchIds.has(node.id));
  };

  const depthCache = new Map();
  const depthOf = (node) => {
    if (depthCache.has(node.id)) return depthCache.get(node.id) ?? 0;
    const path = [];
    const visited = new Set();
    let cursor = node;
    let depth = -1;
    while (cursor) {
      const cachedDepth = depthCache.get(cursor.id);
      if (cachedDepth !== undefined) {
        depth = cachedDepth;
        break;
      }
      if (visited.has(cursor.id)) break;
      visited.add(cursor.id);
      path.push(cursor);
      if (cursor.parentId === null) break;
      const parent = nodeById.get(cursor.parentId);
      if (!parent) {
        depth = 0;
        break;
      }
      cursor = parent;
    }
    for (let index = path.length - 1; index >= 0; index -= 1) {
      depth += 1;
      depthCache.set(path[index].id, depth);
    }
    return depthCache.get(node.id) ?? 0;
  };

  const visibleNodes = (collapsedNodeIds) => {
    const visibleIds = new Set();
    const roots = [...childrenOf(null)];
    for (const node of nodes) {
      if (node.parentId !== null && !nodeById.has(node.parentId)) roots.push(node);
    }
    const pending = roots.reverse();
    while (pending.length) {
      const node = pending.pop();
      if (!node || visibleIds.has(node.id)) continue;
      visibleIds.add(node.id);
      if (collapsedNodeIds.has(node.id)) continue;
      const children = childrenOf(node.id);
      for (let index = children.length - 1; index >= 0; index -= 1) {
        pending.push(children[index]);
      }
    }
    return nodes.filter((node) => visibleIds.has(node.id));
  };

  const sortNodes = () => {
    const ordered = [];
    const visit = (parentId) => {
      const children = [...childrenOf(parentId)].sort(
        (a, b) => (originalOrder.get(a.id) ?? 0) - (originalOrder.get(b.id) ?? 0),
      );
      for (const child of children) {
        ordered.push(child);
        visit(child.id);
      }
    };
    visit(null);
    return ordered.length === nodes.length ? ordered : nodes;
  };

  return {
    nodeById,
    childrenOf,
    hasChildren: (nodeId) => childrenOf(nodeId).length > 0,
    collectBranch,
    depthOf,
    visibleNodes,
    sortNodes,
  };
}
