import { InventoryItemId, InventoryItemSnapshot } from './types';

export const INVENTORY_ORDER: readonly InventoryItemId[] = [
  'medkit',
  'holo_decoy',
  'night_vision',
  'jetpack',
  'scuba',
];

export interface HoloDecoyState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  timer: number;
  maxTimer: number;
}

export interface InventoryUseCallbacks {
  health: number;
  maxHealth: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  playerYaw: number;
  healPlayer: (newHealth: number) => void;
  onDeployHolo: (x: number, y: number, z: number, yaw: number) => void;
  onNightVisionChanged: (active: boolean) => void;
  onJetpackToggled: (armed: boolean) => void;
  onScubaToggled: (active: boolean) => void;
  showToast: (msg: string) => void;
}

export type InventoryUseOutcome =
  | 'used'
  | 'toggled_on'
  | 'toggled_off'
  | 'empty'
  | 'no_need';

export class InventorySystem {
  public activeIndex = 0;

  // Charges / Counts (0..100 for battery/reserve/fuel, 0..5 for holo decoys)
  public medkitCharge = 50;
  public holoCount = 1;
  public nightVisionBattery = 100;
  public jetpackFuel = 100;
  public scubaCharge = 0;

  // Toggle states
  public nightVisionActive = false;
  public jetpackArmed = false;
  public scubaActive = false;

  // Active decoy state (mutated in-place — zero per-frame allocations)
  public readonly holoDecoy: HoloDecoyState = {
    active: false,
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    timer: 0,
    maxTimer: 10.0,
  };

  // Pre-allocated HUD snapshot array mutated in-place
  public readonly itemsSnapshot: InventoryItemSnapshot[] = [
    { id: 'medkit', name: 'Portable Medkit', shortTag: 'MEDKIT', charge: 50, maxCharge: 100, isCount: false, active: false },
    { id: 'holo_decoy', name: 'Holo-Duke Decoy', shortTag: 'HOLO', charge: 1, maxCharge: 5, isCount: true, active: false },
    { id: 'night_vision', name: 'Night Vision Goggles', shortTag: 'NVG', charge: 100, maxCharge: 100, isCount: false, active: false },
    { id: 'jetpack', name: 'Jetpack Thruster', shortTag: 'JETPK', charge: 100, maxCharge: 100, isCount: false, active: false },
    { id: 'scuba', name: 'Scuba Gear', shortTag: 'SCUBA', charge: 0, maxCharge: 100, isCount: false, active: false },
  ];

  public resetForNewMission(): void {
    this.activeIndex = 0;
    this.medkitCharge = 50;
    this.holoCount = 1;
    this.nightVisionBattery = 100;
    this.jetpackFuel = 100;
    this.scubaCharge = 0;
    this.nightVisionActive = false;
    this.jetpackArmed = false;
    this.scubaActive = false;
    this.holoDecoy.active = false;
    this.holoDecoy.timer = 0;
    this.syncSnapshots();
  }

  public resetForNextSector(): void {
    this.nightVisionActive = false;
    this.jetpackArmed = false;
    this.scubaActive = false;
    this.holoDecoy.active = false;
    this.holoDecoy.timer = 0;
    this.jetpackFuel = Math.max(this.jetpackFuel, 50);
    this.nightVisionBattery = Math.max(this.nightVisionBattery, 50);
    this.syncSnapshots();
  }

  public getActiveId(): InventoryItemId {
    return INVENTORY_ORDER[this.activeIndex] ?? 'medkit';
  }

  public cycle(dir: -1 | 1): InventoryItemId {
    const len = INVENTORY_ORDER.length;
    this.activeIndex = (this.activeIndex + dir + len) % len;
    this.syncSnapshots();
    return this.getActiveId();
  }

  public collectMedkitReserve(amount = 50): number {
    const prev = this.medkitCharge;
    this.medkitCharge = Math.min(100, this.medkitCharge + amount);
    this.syncSnapshots();
    return this.medkitCharge - prev;
  }

  public collectHoloDecoy(amount = 1): number {
    const prev = this.holoCount;
    this.holoCount = Math.min(5, this.holoCount + amount);
    this.syncSnapshots();
    return this.holoCount - prev;
  }

  public collectNightVisionBattery(amount = 60): number {
    const prev = this.nightVisionBattery;
    this.nightVisionBattery = Math.min(100, this.nightVisionBattery + amount);
    this.syncSnapshots();
    return this.nightVisionBattery - prev;
  }

  public collectJetpackFuel(amount = 50): number {
    const prev = this.jetpackFuel;
    this.jetpackFuel = Math.min(100, this.jetpackFuel + amount);
    this.syncSnapshots();
    return this.jetpackFuel - prev;
  }

  public collectScuba(amount = 100): number {
    const prev = this.scubaCharge;
    this.scubaCharge = Math.min(100, this.scubaCharge + amount);
    this.syncSnapshots();
    return this.scubaCharge - prev;
  }

  public useActive(cb: InventoryUseCallbacks): InventoryUseOutcome {
    const id = this.getActiveId();

    if (id === 'medkit') {
      if (this.medkitCharge <= 0) {
        cb.showToast('Portable Medkit reserve empty!');
        return 'empty';
      }
      if (cb.health >= cb.maxHealth) {
        cb.showToast('Health already at 100%!');
        return 'no_need';
      }
      const needed = cb.maxHealth - cb.health;
      const used = Math.min(needed, this.medkitCharge);
      this.medkitCharge -= used;
      cb.healPlayer(Math.min(cb.maxHealth, cb.health + used));
      cb.showToast(`Portable Medkit +${Math.round(used)} HP (${Math.round(this.medkitCharge)}% left)`);
      this.syncSnapshots();
      return 'used';
    }

    if (id === 'holo_decoy') {
      if (this.holoCount <= 0) {
        cb.showToast('No Holo-Decoys remaining!');
        return 'empty';
      }
      this.holoCount--;
      this.holoDecoy.active = true;
      this.holoDecoy.x = cb.playerX;
      this.holoDecoy.y = cb.playerY;
      this.holoDecoy.z = cb.playerZ;
      this.holoDecoy.yaw = cb.playerYaw;
      this.holoDecoy.timer = this.holoDecoy.maxTimer;
      cb.onDeployHolo(cb.playerX, cb.playerY, cb.playerZ, cb.playerYaw);
      cb.showToast(`Holo-Duke Decoy deployed! (10s distraction)`);
      this.syncSnapshots();
      return 'used';
    }

    if (id === 'night_vision') {
      if (!this.nightVisionActive) {
        if (this.nightVisionBattery <= 1) {
          cb.showToast('Night Vision battery depleted!');
          return 'empty';
        }
        this.nightVisionActive = true;
        cb.onNightVisionChanged(true);
        cb.showToast(`Night Vision ON (${Math.round(this.nightVisionBattery)}%)`);
        this.syncSnapshots();
        return 'toggled_on';
      } else {
        this.nightVisionActive = false;
        cb.onNightVisionChanged(false);
        cb.showToast('Night Vision OFF');
        this.syncSnapshots();
        return 'toggled_off';
      }
    }

    if (id === 'scuba') {
      if (!this.scubaActive) {
        if (this.scubaCharge <= 1) {
          cb.showToast('Scuba Gear air tank empty!');
          return 'empty';
        }
        this.scubaActive = true;
        cb.onScubaToggled(true);
        cb.showToast(`Scuba Gear ON (${Math.round(this.scubaCharge)}% O2)`);
        this.syncSnapshots();
        return 'toggled_on';
      } else {
        this.scubaActive = false;
        cb.onScubaToggled(false);
        cb.showToast('Scuba Gear OFF');
        this.syncSnapshots();
        return 'toggled_off';
      }
    }

    // Jetpack toggle
    if (!this.jetpackArmed) {
      if (this.jetpackFuel <= 2) {
        cb.showToast('Jetpack fuel tank empty!');
        return 'empty';
      }
      this.jetpackArmed = true;
      cb.onJetpackToggled(true);
      cb.showToast('Jetpack ON — Jump & hold SPACE to fly!');
      this.syncSnapshots();
      return 'toggled_on';
    } else {
      this.jetpackArmed = false;
      cb.onJetpackToggled(false);
      cb.showToast('Jetpack OFF');
      this.syncSnapshots();
      return 'toggled_off';
    }
  }

  public update(
    dt: number,
    grounded: boolean,
    thrustingJetpack: boolean,
    headSubmerged: boolean,
    onNightVisionDepleted: () => void,
    onHoloExpired: () => void,
    onJetpackDepleted: () => void,
    onScubaDepleted: () => void,
  ): void {
    // Night-vision battery drain (~8.5%/sec -> ~12s continuous charge)
    if (this.nightVisionActive) {
      this.nightVisionBattery = Math.max(0, this.nightVisionBattery - 8.5 * dt);
      if (this.nightVisionBattery <= 0) {
        this.nightVisionActive = false;
        onNightVisionDepleted();
      }
    }

    // Jetpack fuel drain when thrusting; gentle standby recharge when grounded & unarmed/idle
    if (thrustingJetpack) {
      this.jetpackFuel = Math.max(0, this.jetpackFuel - 34 * dt);
      if (this.jetpackFuel <= 0.5) {
        this.jetpackArmed = false;
        onJetpackDepleted();
      }
    } else if (grounded && this.jetpackFuel < 100) {
      this.jetpackFuel = Math.min(100, this.jetpackFuel + 8 * dt);
    }

    // Scuba tank drain only while head is submerged (~2.0%/sec -> 50s continuous dive time)
    if (headSubmerged && this.scubaActive && this.scubaCharge > 0) {
      this.scubaCharge = Math.max(0, this.scubaCharge - 2.0 * dt);
      if (this.scubaCharge <= 0.2) {
        this.scubaCharge = 0;
        this.scubaActive = false;
        onScubaDepleted();
      }
    }

    // Holo-Decoy countdown
    if (this.holoDecoy.active) {
      this.holoDecoy.timer -= dt;
      if (this.holoDecoy.timer <= 0) {
        this.holoDecoy.active = false;
        this.holoDecoy.timer = 0;
        onHoloExpired();
      }
    }

    this.syncSnapshots();
  }

  public syncSnapshots(): void {
    const s0 = this.itemsSnapshot[0];
    s0.charge = Math.round(this.medkitCharge);
    s0.active = false;

    const s1 = this.itemsSnapshot[1];
    s1.charge = this.holoCount;
    s1.active = this.holoDecoy.active;

    const s2 = this.itemsSnapshot[2];
    s2.charge = Math.round(this.nightVisionBattery);
    s2.active = this.nightVisionActive;

    const s3 = this.itemsSnapshot[3];
    s3.charge = Math.round(this.jetpackFuel);
    s3.active = this.jetpackArmed;

    const s4 = this.itemsSnapshot[4];
    s4.charge = Math.round(this.scubaCharge);
    s4.active = this.scubaActive;
  }

  public restoreFromSnapshot(snapshot: InventoryItemSnapshot[]): void {
    for (const item of snapshot) {
      if (item.id === 'medkit') {
        this.medkitCharge = item.charge;
      } else if (item.id === 'holo_decoy') {
        this.holoCount = item.charge;
        this.holoDecoy.active = item.active;
      } else if (item.id === 'night_vision') {
        this.nightVisionBattery = item.charge;
        this.nightVisionActive = item.active;
      } else if (item.id === 'jetpack') {
        this.jetpackFuel = item.charge;
        this.jetpackArmed = item.active;
      } else if (item.id === 'scuba') {
        this.scubaCharge = item.charge;
        this.scubaActive = item.active;
      }
    }
    this.syncSnapshots();
  }
}
