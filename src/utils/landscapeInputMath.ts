/**
 * Pure coordinate transformation helpers for touch/pointer controls when an
 * element is inside a CSS 90-degree clockwise landscape fallback shell
 * (`[data-landscape-fallback="rotated"]`).
 *
 * Under `transform: rotate(90deg); transform-origin: top left; left: 100vw; top: 0`:
 *  - Moving a finger visually RIGHT (along the phone's long axis) increases viewport `clientY` (+dy)
 *  - Moving a finger visually DOWN increases viewport `-clientX` (-dx)
 * Therefore:
 *  - `localX = rawDy`
 *  - `localY = -rawDx`
 */

export interface Vec2 {
  x: number;
  y: number;
}

export function mapDeltaForLandscape(rawDx: number, rawDy: number, isRotated90Cw: boolean): Vec2 {
  if (!isRotated90Cw) {
    return { x: rawDx, y: rawDy };
  }
  return {
    x: rawDy,
    y: -rawDx,
  };
}

export function isInsideRotatedLandscapeShell(el: Element | null): boolean {
  if (!el || typeof el.closest !== 'function') return false;
  return Boolean(el.closest('[data-landscape-fallback="rotated"]'));
}
