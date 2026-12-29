/** Centre-square crop maths for photos resized in the browser. */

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
