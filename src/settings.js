// All tweakable parameters live here.
// Each slider in the UI is generated from SLIDERS, so this file is the single
// source of truth for labels, ranges and default values.

export const SLIDERS = [
  { key: 'peel',            label: 'Peel',               min: 0,   max: 1,   step: 0.01, value: 0.25, digits: 2 },
  { key: 'wrinkleDepth',    label: 'Wrinkle depth',      min: 0,   max: 3,   step: 0.05, value: 0.1,  digits: 1 },
  { key: 'textureScale',    label: 'Texture scale',      min: 0.4, max: 3,   step: 0.05, value: 1,    digits: 1 },
  { key: 'metalness',       label: 'Metalness',          min: 0,   max: 1,   step: 0.01, value: 0.83, digits: 2 },
  { key: 'iridescence',     label: 'Iridescence',        min: 0,   max: 1,   step: 0.01, value: 0.09, digits: 2 },
  { key: 'textEmboss',      label: 'Text emboss',        min: -2,  max: 3,   step: 0.1,  value: -0.1, digits: 1 },
  { key: 'textMatte',       label: 'Text matte ink',     min: 0,   max: 1,   step: 0.01, value: 0.3,  digits: 2 },
  { key: 'backsideWrinkle', label: 'Backside wrinkles',  min: 0,   max: 1.5, step: 0.05, value: 0.9,  digits: 1 },
];

// Offset of the normal map in UV space, set with the 2D pad. Range: -0.5..0.5.
export const DEFAULT_TEXTURE_OFFSET = { x: -0.26, y: 0.28 };

// Sticker size in world units. The card under it has the same size.
export const CARD_WIDTH = 1.0;
export const CARD_HEIGHT = 1.25;
export const CORNER_RADIUS = 0.07;

// Grid resolution of the sticker mesh. More segments = smoother curl.
export const MESH_SEGMENTS_X = 80;
export const MESH_SEGMENTS_Y = 100;

// Peel geometry: the sticker curls around a cylinder of this radius,
// and after MAX_CURL_ANGLE radians the flap continues as a straight sheet.
export const CURL_RADIUS = 0.09;
export const MAX_CURL_ANGLE = 2.5;
// How far (in world units) the fold line travels when peel = 1.
export const MAX_PEEL_DISTANCE = 1.15;

// Resolution of the canvas textures (card art and text layer).
export const ART_WIDTH = 1024;
export const ART_HEIGHT = 1280;
