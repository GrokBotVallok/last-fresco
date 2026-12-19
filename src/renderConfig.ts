/**
 * Phaser game render configuration (#46, PLAN.md §1.3).
 *
 * Painterly style uses linear filtering: pixelArt is off and WebGL
 * antialiasing is on so painted textures scale smoothly. Textures keep
 * Phaser's default LINEAR filter (BootScene no longer forces NEAREST).
 * `roundPixels: true` stays in main.ts (#42 contract) so sprite positions
 * do not jitter.
 */
export const RENDER_CONFIG = {
  /** #46: painterly textures must smooth when the canvas scales, so pixelArt is off. */
  pixelArt: false,
  /** #46: enable WebGL antialiasing/smoothing for painted textures. */
  antialias: true,
  /** Existing screenshot/debug tooling relies on the drawing buffer. */
  preserveDrawingBuffer: true,
  /** Original prototype canvas clear colour kept from main.ts setup. */
  backgroundColor: '#0e1116',
} as const;
