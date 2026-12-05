export const GRID_LIMIT = 64;

export function evenGuides(count) {
  const safeCount = Math.max(1, Math.min(GRID_LIMIT, Number(count) || 1));
  return Array.from({ length: safeCount + 1 }, (_, index) => (index / safeCount) * 100);
}

export function createProject() {
  return {
    format: "frameslice-project",
    version: 1,
    name: "Untitled project",
    imageName: "",
    imageData: null,
    rows: 4,
    columns: 4,
    verticalLines: evenGuides(4),
    horizontalLines: evenGuides(4),
    zoom: 100,
  };
}

export function validateProject(value) {
  if (
    !value ||
    value.format !== "frameslice-project" ||
    value.version !== 1 ||
    typeof value.name !== "string" ||
    !Number.isInteger(value.rows) ||
    !Number.isInteger(value.columns) ||
    value.rows < 1 ||
    value.columns < 1 ||
    value.rows > GRID_LIMIT ||
    value.columns > GRID_LIMIT
  ) {
    throw new Error("This is not a supported FrameSlice project.");
  }
  const validateGuides = (guides, count) => {
    if (
      !Array.isArray(guides) ||
      guides.length !== count + 1 ||
      guides[0] !== 0 ||
      guides.at(-1) !== 100 ||
      guides.some((value, index) => !Number.isFinite(value) || (index > 0 && value <= guides[index - 1]))
    ) {
      throw new Error("The project contains invalid slice guides.");
    }
  };
  validateGuides(value.verticalLines, value.columns);
  validateGuides(value.horizontalLines, value.rows);
  if (value.imageData !== null && (typeof value.imageData !== "string" || !value.imageData.startsWith("data:image/"))) {
    throw new Error("The project image data is invalid.");
  }
  return {
    ...createProject(),
    ...value,
    imageName: typeof value.imageName === "string" ? value.imageName : "",
    imageData: value.imageData ?? null,
    zoom: Number.isFinite(value.zoom) ? Math.max(25, Math.min(200, value.zoom)) : 100,
  };
}

export function sliceRects(width, height, verticalLines, horizontalLines) {
  if (!width || !height || verticalLines.length < 2 || horizontalLines.length < 2) {
    throw new Error("Add at least one row and one column before exporting.");
  }
  if (verticalLines.length - 1 > width || horizontalLines.length - 1 > height) {
    throw new Error("There are more slices than pixels in the source image.");
  }
  const slices = [];
  for (let row = 0; row < horizontalLines.length - 1; row += 1) {
    const top = Math.round((horizontalLines[row] * height) / 100);
    const bottom = Math.round((horizontalLines[row + 1] * height) / 100);
    for (let column = 0; column < verticalLines.length - 1; column += 1) {
      const left = Math.round((verticalLines[column] * width) / 100);
      const right = Math.round((verticalLines[column + 1] * width) / 100);
      if (right <= left || bottom <= top) {
        throw new Error("Every slice must be at least one pixel wide and tall.");
      }
      slices.push({ row, column, x: left, y: top, width: right - left, height: bottom - top });
    }
  }
  return slices;
}

export function detectTransparentGuides(imageData) {
  const { data, width, height } = imageData;
  const axisGaps = (vertical) => {
    const length = vertical ? width : height;
    const crossLength = vertical ? height : width;
    const gaps = [];
    let start = -1;
    for (let position = 0; position <= length; position += 1) {
      let isGap = false;
      if (position < length) {
        let transparent = 0;
        for (let cross = 0; cross < crossLength; cross += 1) {
          const index = vertical ? (cross * width + position) * 4 + 3 : (position * width + cross) * 4 + 3;
          if (data[index] < 16) transparent += 1;
        }
        isGap = transparent / crossLength >= 0.96;
      }
      if (isGap) {
        if (start < 0) start = position;
      } else if (start >= 0) {
        const end = position - 1;
        const gapWidth = end - start + 1;
        if (start > 0 && end < length - 1 && gapWidth <= length * 0.08) {
          gaps.push(((start + end + 1) / 2 / length) * 100);
        }
        start = -1;
      }
    }
    return gaps;
  };
  const vertical = axisGaps(true);
  const horizontal = axisGaps(false);
  return {
    verticalLines: vertical.length > 0 && vertical.length < GRID_LIMIT ? [0, ...vertical, 100] : null,
    horizontalLines: horizontal.length > 0 && horizontal.length < GRID_LIMIT ? [0, ...horizontal, 100] : null,
  };
}

export function createMap(width = 30, height = 20, tileW = 32, tileH = 32) {
  return {
    version: 2,
    width,
    height,
    tileW,
    tileH,
    tilesets: [],
    layers: [{ id: "ground", name: "Ground", visible: true, data: Array(width * height).fill(-1) }],
  };
}

export function validateMap(value) {
  if (!value || !Number.isInteger(value.width) || !Number.isInteger(value.height)) {
    throw new Error("Invalid map file.");
  }
  const { width, height, tileW, tileH } = value;
  if (width < 1 || height < 1 || width > 500 || height > 500 || tileW < 1 || tileH < 1 || tileW > 512 || tileH > 512) {
    throw new Error("Map or tile dimensions exceed the supported limits.");
  }
  if (!Array.isArray(value.tilesets) || !Array.isArray(value.layers) || value.layers.length < 1 || value.layers.length > 64) {
    throw new Error("A map must contain at least one layer and a valid tileset list.");
  }
  const totalTiles = value.tilesets.reduce((total, tileset) => total + tileset.columns * tileset.rows, 0);
  if (totalTiles > 1_000_000) throw new Error("The map contains too many tiles.");
  for (const layer of value.layers) {
    if (!Array.isArray(layer.data) || layer.data.length !== width * height) {
      throw new Error(`Layer “${layer.name}” does not match the map dimensions.`);
    }
    if (layer.data.some((tile) => !Number.isInteger(tile) || tile < -1 || tile >= totalTiles)) {
      throw new Error(`Layer “${layer.name}” contains an invalid tile reference.`);
    }
  }
  return value;
}

export function drawMap(context, map, images) {
  const pixelWidth = map.width * map.tileW;
  const pixelHeight = map.height * map.tileH;
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  context.canvas.width = pixelWidth;
  context.canvas.height = pixelHeight;
  let offsets = [];
  let offset = 0;
  for (const tileset of map.tilesets) {
    offsets.push({ start: offset, end: offset + tileset.columns * tileset.rows, tileset });
    offset += tileset.columns * tileset.rows;
  }
  for (const layer of map.layers) {
    if (!layer.visible) continue;
    layer.data.forEach((tile, cell) => {
      if (tile < 0) return;
      const entry = offsets.find(({ start, end }) => tile >= start && tile < end);
      if (!entry) return;
      const image = images.get(entry.tileset.id);
      if (!image?.complete || !image.naturalWidth) return;
      const local = tile - entry.start;
      const sourceTileW = entry.tileset.tileW || map.tileW;
      const sourceTileH = entry.tileset.tileH || map.tileH;
      const sourceX = (local % entry.tileset.columns) * sourceTileW;
      const sourceY = Math.floor(local / entry.tileset.columns) * sourceTileH;
      const destX = (cell % map.width) * map.tileW;
      const destY = Math.floor(cell / map.width) * map.tileH;
      context.drawImage(image, sourceX, sourceY, sourceTileW, sourceTileH, destX, destY, map.tileW, map.tileH);
    });
  }
}

export function removeEdgeBackground(imageData, tolerance = 40, alphaCutoff = 180, trimFringe = false) {
  const { width, height, data } = imageData;
  const pixelCount = width * height;
  const histogram = new Map();
  const sample = (index) => {
    if (!data[index + 3]) return;
    const key = `${data[index]},${data[index + 1]},${data[index + 2]}`;
    histogram.set(key, (histogram.get(key) ?? 0) + 1);
  };
  for (let x = 0; x < width; x += 1) {
    sample(x * 4);
    sample(((height - 1) * width + x) * 4);
  }
  for (let y = 1; y < height - 1; y += 1) {
    sample(y * width * 4);
    sample((y * width + width - 1) * 4);
  }
  const dominant = [...histogram.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!dominant) throw new Error("Could not sample an opaque background color from the image edges.");
  const target = dominant.split(",").map(Number);
  const matches = (index) =>
    data[index + 3] > 0 &&
    Math.abs(data[index] - target[0]) <= tolerance &&
    Math.abs(data[index + 1] - target[1]) <= tolerance &&
    Math.abs(data[index + 2] - target[2]) <= tolerance;
  const queued = new Uint8Array(pixelCount);
  const stack = [];
  const add = (pixel) => {
    if (pixel < 0 || pixel >= pixelCount || queued[pixel]) return;
    const index = pixel * 4;
    if (!matches(index)) return;
    queued[pixel] = 1;
    stack.push(pixel);
  };
  for (let x = 0; x < width; x += 1) {
    add(x);
    add((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y += 1) {
    add(y * width);
    add(y * width + width - 1);
  }
  let removed = 0;
  while (stack.length) {
    const pixel = stack.pop();
    const index = pixel * 4;
    if (!matches(index)) continue;
    data[index + 3] = 0;
    removed += 1;
    const x = pixel % width;
    if (x > 0) add(pixel - 1);
    if (x + 1 < width) add(pixel + 1);
    if (pixel >= width) add(pixel - width);
    if (pixel + width < pixelCount) add(pixel + width);
  }
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    const index = pixel * 4 + 3;
    if (data[index] > 0) data[index] = data[index] < alphaCutoff ? 0 : 255;
  }
  if (trimFringe && width > 2 && height > 2) {
    const remove = [];
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const index = (y * width + x) * 4;
        if (data[index + 3] && Math.max(data[index], data[index + 1], data[index + 2]) < 45) {
          const neighbors = [index - 4, index + 4, index - width * 4, index + width * 4];
          if (neighbors.some((neighbor) => data[neighbor + 3] === 0)) remove.push(index + 3);
        }
      }
    }
    remove.forEach((index) => {
      data[index] = 0;
    });
  }
  return { imageData, removed, sampledColor: `#${target.map((value) => value.toString(16).padStart(2, "0")).join("")}` };
}

export function canvasBlob(canvas, type = "image/png", quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the canvas image."))), type, quality);
  });
}
