import * as THREE from 'three';
import { DEFAULT_BINDINGS, GameAction, KeyBindings } from './settings';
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
  cycleCrosshair: () => void;
  onLookDelta: (dx: number, dy: number) => void;
  onPointerLockChange: (locked: boolean) => void;
  onPointerLockError: () => void;
  quickSave: () => void;
  quickLoad: () => void;
  toggleDebugMenu: () => void;
  isMultiplayerActive?: () => boolean;
  isChatOpen?: () => boolean;
  onScoreboardHold?: (held: boolean) => void;
  onOpenChat?: () => void;
  onDetonatePipeBombs?: () => void;
}

export class GameInputController {
  private host: InputHost;
  public readonly keysHeld = new Set<string>();
  public mouseDownLeft = false;
  public pointerLocked = false;
  public readonly pointerLockSupported: boolean;
  private mouseDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private bindings: KeyBindings = { ...DEFAULT_BINDINGS };
  private mouseSensitivity = 1.0;
  private invertY = false;
  private rebindCaptureActive = false;

  constructor(host: InputHost) {
    this.host = host;
    this.pointerLockSupported =
      typeof document !== 'undefined' &&
      'pointerLockElement' in document &&
      typeof HTMLElement !== 'undefined';
  }

  public setBindings(bindings: KeyBindings): void {
    this.bindings = { ...bindings };
  }

  public setMouseOptions(sensitivity: number, invertY: boolean): void {
    this.mouseSensitivity = THREE.MathUtils.clamp(sensitivity, 0.2, 3.0);
    this.invertY = invertY;
  }

  public setRebindCaptureActive(active: boolean): void {
    this.rebindCaptureActive = active;
    if (active) {
      this.clearMovementAndMouse();
    }
  }

  public isActionHeld(action: GameAction): boolean {
    const code = this.bindings[action];
    if (code && this.keysHeld.has(code)) return true;
    // Convenient ArrowUp/ArrowDown fallback when unbound to other actions
    if (action === 'moveForward' && this.keysHeld.has('ArrowUp') && !this.isCodeBound('ArrowUp')) {
      return true;
    }
    if (action === 'moveBackward' && this.keysHeld.has('ArrowDown') && !this.isCodeBound('ArrowDown')) {
      return true;
    }
    return false;
  }

  private isCodeBound(code: string): boolean {
    const vals = Object.values(this.bindings);
    for (let i = 0; i < vals.length; i++) {
      if (vals[i] === code) return true;
    }
    return false;
  }

  public clearMovementAndMouse(): void {
    this.keysHeld.clear();
    this.mouseDownLeft = false;
    this.mouseDragging = false;
  }

  public requestPointerLockSafe(): void {
    if (!this.pointerLockSupported) {
      this.host.onPointerLockError();
      return;
    }
    try {
      const el = this.host.getDomElement();
      if (el.requestPointerLock && document.pointerLockElement !== el) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            this.host.onPointerLockError();
          });
        }
      }
    } catch {
      this.host.onPointerLockError();
    }
  }

  private onGlobalPointerDown = () => {
    this.host.unlockAudio();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.host.unlockAudio();

    if (this.rebindCaptureActive) {
      return;
    }

    const activeEl = document.activeElement as HTMLElement | null;
    if (
      activeEl &&
      (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')
    ) {
      if (e.code === 'Escape') {
        activeEl.blur();
      }
      return;
    }

    const phase = this.host.getPhase();
    const b = this.bindings;
    const isMp = this.host.isMultiplayerActive?.() ?? false;

    if (e.code === 'F10' && !e.repeat) {
      e.preventDefault();
      this.host.toggleDebugMenu();
      return;
    }

    if ((e.code === 'Space' || e.code === b.jump) && phase === 'playing') {
      e.preventDefault();
    }

    if (e.code === b.mute && !e.repeat) {
      this.host.toggleMute();
      return;
    }

    if (phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        if (
          activeEl &&
          (activeEl.tagName === 'BUTTON' ||
            activeEl.tagName === 'A' ||
            activeEl.getAttribute('role') === 'button')
        ) {
          return;
        }
        e.preventDefault();
        this.host.startNewMission(this.host.getSectorIndex());
      }
      return;
    }

    if (e.code === b.pause || e.code === 'Escape' || (e.code === 'KeyP' && !this.isCodeBound('KeyP'))) {
      if (!e.repeat) {
        if (phase === 'playing') {
          this.host.pauseGame();
        } else if (phase === 'paused' || phase === 'save_load' || phase === 'settings') {
          this.host.resumeGame();
        }
      }
      return;
    }

    if (e.code === b.quickSave && !e.repeat) {
      e.preventDefault();
      this.host.quickSave();
      return;
    }
    if (e.code === b.quickLoad && !e.repeat) {
      e.preventDefault();
      this.host.quickLoad();
      return;
    }

    if (phase !== 'playing') return;

    this.keysHeld.add(e.code);

    if (e.code === b.weapon1) this.host.selectWeapon('pistol');
    else if (e.code === b.weapon2) this.host.selectWeapon('shotgun');
    else if (e.code === b.weapon3) this.host.selectWeapon('chaingun');
    else if (e.code === b.weapon4) this.host.selectWeapon('rpg');
    else if (e.code === b.weapon5) this.host.selectWeapon('pipebomb');
    else if (e.code === b.weapon6) this.host.selectWeapon('freezer');
    else if (e.code === b.weapon7) this.host.selectWeapon('devastator');
    else if (e.code === b.weapon8) this.host.selectWeapon('shrinker');
    else if (e.code === b.weapon9) this.host.selectWeapon('tripbomb');

    if (e.code === b.pipebombThrow && this.host.getActiveWeapon() === 'pipebomb') {
      this.host.tryThrowExtraPipeBomb();
    }
    if (e.code === b.fireKey && !e.repeat) {
      this.host.tryFireWeapon();
    }
    if (e.code === b.kick && !e.repeat) {
      this.host.triggerMightyBoot();
    }
    if (e.code === b.interact && !e.repeat) {
      this.host.tryInteract();
    }
    if (e.code === b.crouchToggle && !e.repeat) {
      this.host.toggleCrouch();
    }
    if (e.code === b.inventoryPrev && !e.repeat) {
      e.preventDefault();
      this.host.cycleInventory(-1);
    }
    if (e.code === b.inventoryNext && !e.repeat) {
      e.preventDefault();
      this.host.cycleInventory(1);
    }

    if (isMp && (e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) {
      e.preventDefault();
      this.clearMovementAndMouse();
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
      this.host.onOpenChat?.();
      return;
    }

    if (
      (e.code === b.inventoryUse ||
        ((e.code === 'Enter' || e.code === 'NumpadEnter') && !this.isCodeBound(e.code))) &&
      !e.repeat
    ) {
      e.preventDefault();
      this.host.useActiveInventoryItem();
    }
    if (e.code === b.crosshairCycle && !e.repeat) {
      this.host.cycleCrosshair();
    }
    if (isMp) {
      if (e.code === 'Tab') {
        e.preventDefault();
        this.host.onScoreboardHold?.(true);
      } else if (e.code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        this.host.toggleAutomap();
      }
    } else if (e.code === b.automap) {
      e.preventDefault();
      if (!e.repeat) {
        this.host.toggleAutomap();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
    if (e.code === 'Tab' && (this.host.isMultiplayerActive?.() ?? false)) {
      this.host.onScoreboardHold?.(false);
    }
  };

  private onWindowBlur = () => {
    this.keysHeld.clear();
    this.mouseDownLeft = false;
    this.mouseDragging = false;
    this.host.setJetpackSound(false);
    if (this.host.isMultiplayerActive?.() ?? false) {
      this.host.onScoreboardHold?.(false);
    }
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
    const baseSens = 0.0023 * this.mouseSensitivity;
    const ySign = this.invertY ? -1 : 1;
    if (this.pointerLocked) {
      const dx = e.movementX * baseSens;
      const dy = e.movementY * baseSens * ySign;
      this.host.onLookDelta(dx, dy);
    } else if (this.mouseDragging) {
      const dragSens = 0.0045 * this.mouseSensitivity;
      const dx = (e.clientX - this.lastPointerX) * dragSens;
      const dy = (e.clientY - this.lastPointerY) * dragSens * ySign;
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

  private onPointerLockError = () => {
    this.pointerLocked = false;
    this.host.onPointerLockError();
  };

  public bind(): void {
    window.addEventListener('pointerdown', this.onGlobalPointerDown);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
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
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    const dom = this.host.getDomElement();
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
  }
}

export function clampPitch(pitch: number): number {
  return THREE.MathUtils.clamp(pitch, -1.25, 1.25);
}
