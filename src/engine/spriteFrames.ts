export interface SpriteFrameSettings {
  columns: number;
  rows: number;
  frame: number;
  marginLeft?: number;
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  spacingX?: number;
  spacingY?: number;
}

export interface SpriteFrameRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getSpriteFrameRect(
  imageWidth: number,
  imageHeight: number,
  settings: SpriteFrameSettings,
): SpriteFrameRect {
  const { columns, rows, frame } = settings;
  const marginLeft = settings.marginLeft ?? 0;
  const marginTop = settings.marginTop ?? 0;
  const marginRight = settings.marginRight ?? 0;
  const marginBottom = settings.marginBottom ?? 0;
  const spacingX = settings.spacingX ?? 0;
  const spacingY = settings.spacingY ?? 0;
  const values = [columns, rows, frame, marginLeft, marginTop, marginRight, marginBottom, spacingX, spacingY];

  if (values.some((value) => !Number.isInteger(value))) {
    throw new Error("Sprite frame values must be whole numbers.");
  }
  if (columns < 1 || rows < 1 || frame < 0 || frame >= columns * rows) {
    throw new Error("The selected sprite frame is outside the sheet.");
  }
  if ([marginLeft, marginTop, marginRight, marginBottom, spacingX, spacingY].some((value) => value < 0)) {
    throw new Error("Margins and spacing cannot be negative.");
  }

  const availableWidth = imageWidth - marginLeft - marginRight - spacingX * (columns - 1);
  const availableHeight = imageHeight - marginTop - marginBottom - spacingY * (rows - 1);
  if (availableWidth < columns || availableHeight < rows) {
    throw new Error("Margins and spacing leave too little room for the selected frame grid.");
  }

  const column = frame % columns;
  const row = Math.floor(frame / columns);
  const baseWidth = Math.floor(availableWidth / columns);
  const baseHeight = Math.floor(availableHeight / rows);
  const extraWidth = availableWidth % columns;
  const extraHeight = availableHeight % rows;
  return {
    x: marginLeft + column * baseWidth + Math.min(column, extraWidth) + column * spacingX,
    y: marginTop + row * baseHeight + Math.min(row, extraHeight) + row * spacingY,
    width: baseWidth + (column < extraWidth ? 1 : 0),
    height: baseHeight + (row < extraHeight ? 1 : 0),
  };
}
