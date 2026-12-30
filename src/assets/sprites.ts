/**
 * Sprite bundle stub — API shape only.
 *
 * Phase 1 ships placeholder data-URI SVGs so consumers can wire the full
 * pipeline now; real sprites arrive in Phase 2 (from the user) and only the
 * internals of `createSpriteBundle` will change.
 */

export type SpriteKey = 'pac' | 'ghost' | 'pellet' | 'powerPellet';

export type SpriteState = 'default' | 'mouthOpen' | 'mouthClosed' | 'frightened' | 'eyes';

export interface SpriteBundle {
  /** Data-URI image for a key/state pair. */
  get(key: SpriteKey, state: SpriteState): string;
}

const PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="none"/></svg>`,
  );

export function createSpriteBundle(): SpriteBundle {
  return {
    get(_key: SpriteKey, _state: SpriteState): string {
      return PLACEHOLDER;
    },
  };
}