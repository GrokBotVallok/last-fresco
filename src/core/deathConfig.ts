/**
 * Death, corpse and blood decal contracts (#32).
 *
 * Sources: art bible §1.1 and §8 (5–6 death frames, last frame = hero corpse,
 * blood decals), 03 §4.10/§4.12 (90 ms per frame, gray cracked portrait),
 * план-х16.md «Мир, ×16» (corpses 384×256, decals 256×256, WebP #58).
 */

/** Blood decal textures painted in #58 (`public/art/world/blood_decal_01..03.webp`). */
export const BLOOD_DECAL_TEXTURE_KEYS = ['blood_decal_01', 'blood_decal_02', 'blood_decal_03'] as const;
export const BLOOD_DECAL_COUNT = BLOOD_DECAL_TEXTURE_KEYS.length;

/** Corpse texture name pattern: `hero_<id>_corpse` (#58). */
export const CORPSE_TEXTURE_PREFIX = 'hero_';
export const CORPSE_TEXTURE_SUFFIX = '_corpse';
/** World art directory shared by markers, corpses and blood decals (#58). */
export const WORLD_ART_DIR = 'art/world';

/** Death animation timing and look (art bible §1.1/§8, 03 §4.12). */
export const DEATH_ANIMATION = {
  /** 5–6 frames: five hero transition frames and the final corpse frame. */
  frames: 6,
  /** 03 §4.12 / PLAN §5.2: 90 ms per frame. */
  frameMs: 90,
  /** How far the body tips over before the corpse frame takes over. */
  fallAngleDeg: 80,
  /** Alpha of the last hero transition frame before the corpse appears. */
  endAlpha: 0.35,
  /** Gray veil opacity over a fallen portrait in battle. */
  fallenOverlayAlpha: 0.55,
} as const;

/** Texture key of a hero's corpse decal: `hero_<id>_corpse`. */
export function corpseTextureKey(heroId: string): string {
  return `${CORPSE_TEXTURE_PREFIX}${heroId}${CORPSE_TEXTURE_SUFFIX}`;
}

/** Boot/validator asset path of a hero's corpse WebP. */
export function corpseAssetUrl(heroId: string): string {
  return `${WORLD_ART_DIR}/${corpseTextureKey(heroId)}.webp`;
}

/** Texture key of a blood decal variant (clamped to the shipped 3 variants). */
export function bloodDecalTextureKey(index: number): string {
  const normalized = ((index % BLOOD_DECAL_COUNT) + BLOOD_DECAL_COUNT) % BLOOD_DECAL_COUNT;
  return BLOOD_DECAL_TEXTURE_KEYS[normalized] ?? BLOOD_DECAL_TEXTURE_KEYS[0];
}

/** Boot/validator asset path of a blood decal WebP. */
export function bloodDecalAssetUrl(textureKey: string): string {
  return `${WORLD_ART_DIR}/${textureKey}.webp`;
}
