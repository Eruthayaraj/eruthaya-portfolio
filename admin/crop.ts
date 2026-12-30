/** Size maths for pictures resized in the browser: square crop for the photo, plain fit for certificates. */

export const PHOTO_SIZE = 1000;

export interface Crop {
  /** Source rectangle. */
  sx: number;
  sy: number;
  side: number;
  /** Width and height of the output; small pictures are never enlarged. */
  size: number;
}

export function squareCrop(width: number, height: number, max: number = PHOTO_SIZE): Crop {
  const side = Math.min(width, height);
  return {
    sx: Math.floor((width - side) / 2),
    sy: Math.floor((height - side) / 2),
    side,
    size: Math.min(side, max),
  };
}

export interface Fit {
  width: number;
  height: number;
}

/** Caps the long edge at `max`, keeps the shape and never enlarges. */
export function fitBox(width: number, height: number, max: number): Fit {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
