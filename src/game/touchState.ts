export interface TouchControllerState {
  moveX: number;
  moveY: number;
  lookDx: number;
  lookDy: number;
  firePressed: boolean;
  usePressed: boolean;
  jumpPressed: boolean;
  crouchPressed: boolean;
  kickPressed: boolean;
  weaponCycle: boolean;
  automapPressed: boolean;
  pausePressed: boolean;
}

export const TOUCH_STATE: TouchControllerState = {
  moveX: 0,
  moveY: 0,
  lookDx: 0,
  lookDy: 0,
  firePressed: false,
  usePressed: false,
  jumpPressed: false,
  crouchPressed: false,
  kickPressed: false,
  weaponCycle: false,
  automapPressed: false,
  pausePressed: false,
};

export function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    // @ts-ignore
    (navigator.msMaxTouchPoints && navigator.msMaxTouchPoints > 0)
  );
}
