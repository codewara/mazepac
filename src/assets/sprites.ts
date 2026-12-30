/**
 * Inline sprite bundle — every sprite is a data-URI SVG extracted READ-ONLY from
 * the portfolio sprites gallery (C:\code\projects\codewara → public/sprites/),
 * matching the Codewara logo palette (yellow Pac, red Blinky, blue vulnerable).
 * Consuming apps import this bundle; nothing is ever copied into public/.
 *
 * Sources (read-only):
 *  - public/sprites/pac.svg
 *  - public/sprites/pac-right.svg
 *  - public/sprites/pac-left.svg
 *  - public/sprites/blinky-right.svg
 *  - public/sprites/blinky-left.svg
 *  - public/sprites/vulnerable.svg
 *  - public/sprites/cherry.svg
 */

export type SpriteKey =
  | 'pac'
  | 'pac-right'
  | 'pac-left'
  | 'blinky-right'
  | 'blinky-left'
  | 'vulnerable'
  | 'cherry';

export interface SpriteBundle {
  /** Data-URI image for a sprite key. */
  get(key: SpriteKey): string;
}

const SVG: Record<SpriteKey, string> = {
  // pac.svg
  "pac": "<svg width=\"30\" height=\"30\" viewBox=\"0 0 30 30\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n<path d=\"M10 4V2H12H18H20V4H22H24V6H26V8V10H28V12V18V20H26V22V24H24V26H22H20V28H18H12H10V26H8H6V24H4V22V20H2V18V12V10H4V8V6H6V4H8H10Z\" fill=\"#FFFF00\"/>\n<path d=\"M10 2H12H18H20V4H22H24V6H26V8V10H28V12V18V20H26V22V24H24V26H22H20V28H18H12H10V26H8H6V24H4V22V20H2V18V12V10H4V8V6H6V4H8H10V2ZM2 4V8H0V12V18V22H2V26H4V28H8V30H12H18H22V28H26V26H28V22H30V18V12V8H28V4H26V2H22V0H18H12H8V2H4V4H2Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"black\"/>\n</svg>",
  // pac-right.svg
  "pac-right": "<svg width=\"28\" height=\"30\" viewBox=\"0 0 28 30\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n<path d=\"M20 4V2H10V4H6V6H4V10H2V20H4V24H6V26H10V28H20V26H24V24H26V20H22V18H16V16H10V14H16V12H22V10H26V6H24V4H20Z\" fill=\"#FFFF00\"/>\n<path d=\"M6 2V0H22V2H26V4H28V12H24V14H18V16H24V18H28V26H26V28H22V30H8V28H4V26H2V22H0V8H2V4H4V2H6ZM22 12V10H26V6H24V4H20V2H10V4H6V6H4V10H2V20H4V24H6V26H10V28H20V26H24V24H26V20H22V18H16V16H10V14H16V12H22Z\" fill=\"black\"/>\n</svg>",
  // pac-left.svg
  "pac-left": "<svg width=\"28\" height=\"30\" viewBox=\"0 0 28 30\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n<path d=\"M8 26L8 28L18 28L18 26L22 26L22 24L24 24L24 20L26 20L26 10L24 10L24 6L22 6L22 4L18 4L18 2L8 2L8 4L4 4L4 6L2 6L2 10L6 10L6 12L12 12L12 14L18 14L18 16L12 16L12 18L6 18L6 20L2 20L2 24L4 24L4 26L8 26Z\" fill=\"#FFFF00\"/>\n<path d=\"M22 28L22 30L6 30L6 28L2 28L2 26L3.49691e-07 26L1.04907e-06 18L4 18L4 16L10 16L10 14L4 14L4 12L1.57361e-06 12L2.27299e-06 4L2 4L2 2L6 2L6 -1.9233e-06L20 -6.99382e-07L20 2L24 2L24 4L26 4L26 8L28 8L28 22L26 22L26 26L24 26L24 28L22 28ZM6 18L6 20L2 20L2 24L4 24L4 26L8 26L8 28L18 28L18 26L22 26L22 24L24 24L24 20L26 20L26 10L24 10L24 6L22 6L22 4L18 4L18 2L8 2L8 4L4 4L4 6L2 6L2 10L6 10L6 12L12 12L12 14L18 14L18 16L12 16L12 18L6 18Z\" fill=\"black\"/>\n</svg>",
  // blinky-right.svg
  "blinky-right": "<svg width=\"32\" height=\"34\" viewBox=\"0 0 32 34\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M6 34H0V12H2V6H4V4H6V2H10V0H22V2H26V4H28V6H30V12H32V34H26V32H24V34H18V32H14V34H8V32H6V34ZM4 12V10V8H6V6H8V4H12V2H20V4H24V6H26V8H28V10V12V14H30V32H28V30H26V28H24V30H22V32H20V30H18V28H14V30H12V32H10V30H8V28H6V30H4V32H2V14H4V12Z\" fill=\"black\"/>\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M26 8V10H28V8H26Z\" fill=\"#FF0000\"/>\n<path d=\"M26 12H24V14V16H26H28V14V12H26Z\" fill=\"#3D4DA1\"/>\n<path d=\"M14 12H12V14V16H14H16V14V12H14Z\" fill=\"#3D4DA1\"/>\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M4 10V12V14H2V32H4V30H6V28H8V30H10V32H12V30H14V28H18V30H20V32H22V30H24V28H26V30H28V32H30V14H28V16H26V18H24H22V16H20V14V12V10H22V8H24H26V6H24V4H20V2H12V4H8V6H6V8H4V10ZM10 8H12H14V10H16V12V14V16H14V18H12H10V16H8V14V12V10H10V8Z\" fill=\"#FF0000\"/>\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M12 16V14V12H14H16V10H14V8H12H10V10H8V12V14V16H10V18H12H14V16H12Z\" fill=\"white\"/>\n<path d=\"M28 12V10H26V8H24H22V10H20V12V14V16H22V18H24H26V16H24V14V12H26H28Z\" fill=\"white\"/>\n</svg>",
  // blinky-left.svg
  "blinky-left": "<svg width=\"32\" height=\"34\" viewBox=\"0 0 32 34\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M4 12V10H6V8H10V10H12V16H10V18H6V16H4V14V12Z\" fill=\"#FF0000\"/>\n<path d=\"M16 10V12V16H18V18H22V16H24V10H22V8H18V10H16Z\" fill=\"white\"/>\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M4 12V10H6V8H10V10H12V16H10V18H6V16H8V12H4Z\" fill=\"white\"/>\n<path d=\"M4 12V14V16H6H8V12H4Z\" fill=\"#3D4DA1\"/>\n<path d=\"M16 12V16H18H20V12H16Z\" fill=\"#3D4DA1\"/>\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M4 14V16H6V18H10V16H12V10H10V8H6V6H8V4H12V2H20V4H24V6H26V8H28V14H30V32H28V30H26V28H24V30H22V32H20V30H18V28H14V30H12V32H10V30H8V28H6V30H4V32H2V14H4ZM16 10V12V16H18V18H22V16H24V10H22V8H18V10H16Z\" fill=\"#FF0000\"/>\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M6 10H4V8H6V10Z\" fill=\"#FF0000\"/>\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M6 34H0V12H2V6H4V4H6V2H10V0H22V2H26V4H28V6H30V12H32V34H26V32H24V34H18V32H14V34H8V32H6V34ZM4 12V10V8H6V6H8V4H12V2H20V4H24V6H26V8H28V14H30V32H28V30H26V28H24V30H22V32H20V30H18V28H14V30H12V32H10V30H8V28H6V30H4V32H2V14H4V12Z\" fill=\"black\"/>\n</svg>",
  // vulnerable.svg
  "vulnerable": "<svg width=\"32\" height=\"32\" viewBox=\"0 0 32 32\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n<path d=\"M2 14V30H4V28H6V26H8V28H10V30H14V26H18V30H22V28H24V26H26V28H28V30H30V14H28V8H26V6H24V4H20V2H12V4H8V6H6V8H4V14H2Z\" fill=\"#2121FF\"/>\n<path d=\"M18 24V22H22V20H26V22H28V24H26V22H22V24H18Z\" fill=\"#FABAB0\"/>\n<path d=\"M18 22H14V20H18V22Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"#FABAB0\"/>\n<path d=\"M10 24V22H14V24H10Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"#FABAB0\"/>\n<path d=\"M10 22H6V20H10V22Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"#FABAB0\"/>\n<path d=\"M6 24H4V22H6V24Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"#FABAB0\"/>\n<path d=\"M10 12H14V16H10V12Z\" fill=\"#FABAB0\"/>\n<path d=\"M18 12H22V16H18V12Z\" fill=\"#FABAB0\"/>\n<path d=\"M22 2V0H10V2H6V4H4V6H2V12H0V32H6V30H8V32H24V30H26V32H32V12H30V6H28V4H26V2H22ZM28 14H30V30H28V28H26V26H24V28H22V30H18V26H14V30H10V28H8V26H6V28H4V30H2V14H4V8H6V6H8V4H12V2H20V4H24V6H26V8H28V14Z\" fill=\"black\"/>\n</svg>",
  // cherry.svg
  "cherry": "<svg width=\"28\" height=\"28\" viewBox=\"0 0 28 28\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n<path d=\"M14 8H12V10H14V8Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"black\"/>\n<path d=\"M14 8H18V6H16H14V8Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"black\"/>\n<path d=\"M14 6H16H18V8H14V6Z\" fill=\"#6A3016\"/>\n<path d=\"M12 8H14V10H12V8Z\" fill=\"#6A3016\"/>\n<path d=\"M26 6H22V8V10H20V8V6H18V4H20H22V2H26V6Z\" fill=\"#6A3016\"/>\n<path d=\"M20 8V6H18V8H14V10H12V12H14V14H16V12H18V10H20V8Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"black\"/>\n<path d=\"M12 14H14V12H12V10H4V12H2V14V20H4V22H10V16H12V14ZM6 18H4V16H6V18ZM6 18H8V20H6V18Z\" fill=\"#ED2028\"/>\n<path d=\"M14 14V16H12V22V24H14V26H22V24H24V22V16H22V14H18H16H14ZM16 22H18V24H16V22ZM16 22H14V20H16V22Z\" fill=\"#ED2028\"/>\n<path d=\"M26 14V24V26H24V28H12V26H10V24H2V22H0V10H2V8H10V6H12V4H16V2H20V0H28V6V8H24V10V14H26ZM22 24V26H14V24H12V22V16H10V22H4V20H2V14V12H4V10H12V8H14V6H16H18V4H20H22V2H26V6H22V8V10H20V12H18V14H22V16H24V22V24H22Z\" fill-rule=\"evenodd\" clip-rule=\"evenodd\" fill=\"black\"/>\n<path d=\"M14 22H16V20H14V22Z\" fill=\"white\"/>\n<path d=\"M18 24V22H16V24H18Z\" fill=\"white\"/>\n<path d=\"M4 18H6V16H4V18Z\" fill=\"white\"/>\n<path d=\"M6 18V20H8V18H6Z\" fill=\"white\"/>\n<path d=\"M18 12H20V10H18V12Z\" fill=\"#6A3016\"/>\n<path d=\"M18 14V12H16V14H18Z\" fill=\"#6A3016\"/>\n<path d=\"M14 14H12V16H14V14Z\" fill=\"black\"/>\n</svg>",
};

const dataUri = (svg: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

export function createSpriteBundle(): SpriteBundle {
  const cache = new Map<SpriteKey, string>();
  return {
    get(key: SpriteKey): string {
      let uri = cache.get(key);
      if (uri === undefined) {
        uri = dataUri(SVG[key]);
        cache.set(key, uri);
      }
      return uri;
    },
  };
}
