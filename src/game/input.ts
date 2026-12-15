import * as THREE from 'three';
import { GamePhase, WEAPON_ORDER, WeaponId } from './types';

export interface InputHost {
  getPhase: () => GamePhase;
  getSectorIndex: () => number;
  getActiveWeapon: () => WeaponId;
  isWeaponOwned: (id: WeaponId) => boolean;
  getDomElement: () => HTMLCanvasElement;
  unlockAudio: () => void;
  setJetpackSound: (active: boolean) => void;
  toggleMute: () => void;
  startNewMission: (sectorIndex: number) => void;
  pauseGame: () => void;
  resumeGame: () => void;
  selectWeapon: (id: WeaponId) => void;
  tryThrowExtraPipeBomb: () => void;
  triggerMightyBoot: () => void;
  tryInteract: () => void;
  tryFireWeapon: () => void;
  toggleCrouch: () => void;
  toggleAutomap: () => void;
  cycleInventory: (dir: -1 | 1) => void;
  useActiveInventoryItem: () => void;
  onLookDelta: (dx: number, dy: number) => void;
  onPointerLockChange: (locked: boolean) => void;
  quickSave: () => void;
  quickLoad: () => void;
}

export class GameInputController {
  private host: InputHost;
  public readonly keysHeld = new Set<string>();
  public mouseDownLeft = false;
  public pointerLocked = false;
  private mouseDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(host: InputHost) {
    this.host = host;
  }

  public clearMovementAndMouse(): void {
    this.keysHeld.clear();
    this.mouseDownLeft = false;
    this.mouseDragging = false;
  }

  public requestPointerLockSafe(): void {
    try {
      const el = this.host.getDomElement();
      if (el.requestPointerLock && document.pointerLockElement !== el) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback drag / keyboard look stays active
    }
  }

  private onGlobalPointerDown = () => {
    this.host.unlockAudio();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.host.unlockAudio();
    const phase = this.host.getPhase();
    if (e.code === 'Space' && phase === 'playing') {
      e.preventDefault();
    }

    if (e.code === 'KeyM') {
      this.host.toggleMute();
      return;
    }

    if (phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.host.startNewMission(this.host.getSectorIndex());
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (phase === 'playing') {
        this.host.pauseGame();
      } else if (phase === 'paused' || phase === 'save_load' || phase === 'settings') {
        this.host.resumeGame();
      }
      return;
    }

    if (e.code === 'F5') {
      e.preventDefault();
      this.host.quickSave();
      return;
    }
    if (e.code === 'F9') {
      e.preventDefault();
      this.host.quickLoad();
      return;
    }

    if (phase !== 'playing') return;

    this.keysHeld.add(e.code);

    if (e.code === 'Digit1') this.host.selectWeapon('pistol');
    if (e.code === 'Digit2') this.host.selectWeapon('shotgun');
    if (e.code === 'Digit3') this.host.selectWeapon('chaingun');
    if (e.code === 'Digit4') this.host.selectWeapon('rpg');
    if (e.code === 'Digit5') this.host.selectWeapon('pipebomb');
    if (e.code === 'Digit6') this.host.selectWeapon('freezer');
    if (e.code === 'Digit7') this.host.selectWeapon('devastator');
    if (e.code === 'Digit8') this.host.selectWeapon('shrinker');
    if (e.code === 'Digit9') this.host.selectWeapon('tripbomb');
    if (e.code === 'KeyR' && this.host.getActiveWeapon() === 'pipebomb') {
      this.host.tryThrowExtraPipeBomb();
    }
    if (e.code === 'KeyF') this.host.triggerMightyBoot();
    if (e.code === 'KeyE') this.host.tryInteract();
    if (e.code === 'KeyC' && !e.repeat) this.host.toggleCrouch();
    if (e.code === 'BracketLeft' && !e.repeat) {
      e.preventDefault();
      this.host.cycleInventory(-1);
    }
    if (e.code === 'BracketRight' && !e.repeat) {
      e.preventDefault();
      this.host.cycleInventory(1);
    }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyG') && !e.repeat) {
      e.preventDefault();
      this.host.useActiveInventoryItem();
    }
    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) {
        this.host.toggleAutomap();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private onWindowBlur = () => {
    this.keysHeld.clear();
    this.mouseDownLeft = false;
    this.mouseDragging = false;
    this.host.setJetpackSound(false);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.host.getPhase() !== 'playing') return;
    if (e.target !== this.host.getDomElement()) return;
    this.host.unlockAudio();

    if (!this.pointerLocked) {
      this.requestPointerLockSafe();
    }

    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.mouseDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.host.tryFireWeapon();
    } else if (e.button === 2) {
      this.host.triggerMightyBoot();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.mouseDragging = false;
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.host.getPhase() !== 'playing') return;
    const sensitivity = 0.0023;
    if (this.pointerLocked) {
      const dx = e.movementX * sensitivity;
      const dy = e.movementY * sensitivity;
      this.host.onLookDelta(dx, dy);
    } else if (this.mouseDragging) {
      const dx = (e.clientX - this.lastPointerX) * 0.0045;
      const dy = (e.clientY - this.lastPointerY) * 0.0045;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.host.onLookDelta(dx, dy);
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.host.getPhase() !== 'playing') return;
    const ownedList = WEAPON_ORDER.filter((wid) => this.host.isWeaponOwned(wid));
    if (ownedList.length <= 1) return;
    const idx = ownedList.indexOf(this.host.getActiveWeapon());
    const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + ownedList.length) % ownedList.length;
    this.host.selectWeapon(ownedList[nextIdx]);
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.host.getPhase() === 'playing') {
      e.preventDefault();
    }
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.host.getDomElement();
    this.host.onPointerLockChange(this.pointerLocked);
  };

  public bind(): void {
    window.addEventListener('pointerdown', this.onGlobalPointerDown);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.host.getDomElement();
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.onGlobalPointerDown);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.host.getDomElement();
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
  }
}

export function clampPitch(pitch: number): number {
  return THREE.MathUtils.clamp(pitch, -1.25, 1.25);
}
