// Pixel rectangles in the fallback atlas and their physical size in metres.
export const cats = { y: 0, w: 96, h: 144, cols: 21, span: 0.8, offset: 0.122 };
// A separate sheet lets low-memory devices keep both images below 2048.
export const bristles = { ...cats, cols: 18 };
export const skills = { ...cats, cols: 16 };
// Seven expressions for each of six coats fit beside the human poses.
export const expressions = { ...cats, x: 1344, y: 1152, cols: 7 };
export const person = { y: 1152, w: 168, h: 228, cols: 8, span: 1.68, offset: 0 };
// One row at the foot of the 2048-pixel atlas, four poses per arm.
export const reaching = { y: 1920, w: 168, h: 128, cols: 8, span: 1.68, offset: 0.136 };
export const items = { y: 1836, w: 84, h: 84, cols: 16, span: 0.526, offset: 0 };
export const kinds = [
  'tissue',
  'mug',
  'tin',
  'vase',
  'plates',
  'teapot',
  'cup',
  'apple',
  'ball',
  'football',
  'pencils',
  'basket',
  'radio',
  'slender',
  'vacuum',
  'fish',
];
export const itemSpan = (id) => (id === 14 ? 0.758 : id === 15 ? 0.345 : items.span);
