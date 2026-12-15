import * as THREE from 'three';
import { WeaponId } from './types';

export interface CameraShakeOutput {
  offsetRight: number;
  offsetUp: number;
  offsetForward: number;
  pitch: number;
  yaw: number;
  roll: number;
  fovDelta: number;
}

/**
 * Multi-layer trauma + directional spring impulse camera shake system.
 * Uses smooth layered multi-frequency oscillators (no harsh white-noise jitter)
 * with squared trauma response so high-caliber weapons, explosions, and heavy
 * damage hits deliver unmistakable combat intensity while light fire stays crisp.
 */
export class CameraShakeSystem {
  // Core trauma channels (0..1) — squared when evaluated for non-linear impact punch
  private trauma = 0;
  private lowFreqTrauma = 0;
  private noiseClock = 0;

  // Damped directional spring impulses (kick + recoil + flinch)
  private impulsePitch = 0;
  private impulsePitchVel = 0;
  private impulseYaw = 0;
  private impulseYawVel = 0;
  private impulseRoll = 0;
  private impulseRollVel = 0;
  private impulseBack = 0;
  private impulseFov = 0;

  // Pre-allocated zero-GC output buffer
  public readonly output: CameraShakeOutput = {
    offsetRight: 0,
    offsetUp: 0,
    offsetForward: 0,
    pitch: 0,
    yaw: 0,
    roll: 0,
    fovDelta: 0,
  };

  public reset(): void {
    this.trauma = 0;
    this.lowFreqTrauma = 0;
    this.noiseClock = 0;
    this.impulsePitch = 0;
    this.impulsePitchVel = 0;
    this.impulseYaw = 0;
    this.impulseYawVel = 0;
    this.impulseRoll = 0;
    this.impulseRollVel = 0;
    this.impulseBack = 0;
    this.impulseFov = 0;
    this.output.offsetRight = 0;
    this.output.offsetUp = 0;
    this.output.offsetForward = 0;
    this.output.pitch = 0;
    this.output.yaw = 0;
    this.output.roll = 0;
    this.output.fovDelta = 0;
  }

  /**
   * Triggers calibrated camera recoil & trauma when firing any weapon.
   * High-caliber weapons (RPG, Riot Shotgun, Dual Devastator) impart strong
   * pitch kick, backward shoulder punch, and brief FOV impulse.
   */
  public addWeaponFire(weapon: WeaponId, baseShake: number, sideSign: -1 | 1 = 1): void {
    switch (weapon) {
      case 'rpg':
        // Heavy shoulder-fired rocket cannon backblast & kick!
        this.trauma = Math.min(1.0, this.trauma + 0.62);
        this.lowFreqTrauma = Math.min(1.0, this.lowFreqTrauma + 0.68);
        this.impulsePitchVel += 0.92;
        this.impulseRollVel += (Math.random() < 0.5 ? -1 : 1) * 0.42;
        this.impulseBack = Math.min(0.24, this.impulseBack + 0.16);
        this.impulseFov = Math.min(4.2, this.impulseFov + 2.8);
        break;
      case 'shotgun':
        // Punchy 12-gauge riot shotgun blast
        this.trauma = Math.min(0.9, this.trauma + 0.42);
        this.lowFreqTrauma = Math.min(0.75, this.lowFreqTrauma + 0.34);
        this.impulsePitchVel += 0.56;
        this.impulseRollVel += (Math.random() - 0.5) * 0.46;
        this.impulseBack = Math.min(0.18, this.impulseBack + 0.095);
        this.impulseFov = Math.min(3.0, this.impulseFov + 1.4);
        break;
      case 'devastator':
        // Rapid twin-pod micro-rocket punch alternating left/right roll!
        this.trauma = Math.min(0.82, this.trauma + 0.3);
        this.lowFreqTrauma = Math.min(0.68, this.lowFreqTrauma + 0.28);
        this.impulsePitchVel += 0.34;
        this.impulseRollVel += -sideSign * 0.32;
        this.impulseYawVel += sideSign * 0.14;
        this.impulseBack = Math.min(0.16, this.impulseBack + 0.065);
        this.impulseFov = Math.min(2.6, this.impulseFov + 0.85);
        break;
      case 'chaingun':
        // High-rate rotary barrel rattle (capped so sustained bursts stay controllable)
        this.trauma = Math.min(0.46, this.trauma + 0.17);
        this.impulsePitchVel += 0.15;
        this.impulseYawVel += (Math.random() - 0.5) * 0.24;
        this.impulseBack = Math.min(0.08, this.impulseBack + 0.025);
        break;
      case 'freezer':
        this.trauma = Math.min(0.38, this.trauma + 0.16);
        this.impulsePitchVel += 0.12;
        this.impulseBack = Math.min(0.07, this.impulseBack + 0.025);
        break;
      case 'shrinker':
        this.trauma = Math.min(0.34, this.trauma + 0.15);
        this.impulsePitchVel += 0.14;
        this.impulseBack = Math.min(0.06, this.impulseBack + 0.02);
        break;
      case 'pipebomb':
      case 'tripbomb':
        this.trauma = Math.min(0.32, this.trauma + 0.14);
        this.impulsePitchVel -= 0.14;
        break;
      default:
        // Pistol crisp tactical snap
        this.trauma = Math.min(0.35, this.trauma + Math.max(0.12, baseShake * 1.4));
        this.impulsePitchVel += 0.2;
        this.impulseBack = Math.min(0.06, this.impulseBack + 0.02);
        break;
    }
  }

  /**
   * Triggers damage-scaled, direction-aware camera flinch & trauma.
   * Significant hits (>= 12 dmg) add heavy rolling trauma, sharp directional head
   * snap away from the attacker/blast, and a brief concussive FOV pinch.
   */
  public addDamage(
    damageAmount: number,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    sourceX?: number,
    sourceZ?: number,
    heavyBonus = 0,
  ): void {
    const severity = THREE.MathUtils.clamp(damageAmount / 24, 0.22, 1.35);
    const isSignificant = damageAmount >= 12 || heavyBonus > 0;

    // Non-linear bump so big hits feel genuinely jarring
    const traumaAdd = (isSignificant ? 0.44 : 0.24) * severity + heavyBonus;
    this.trauma = Math.min(1.0, this.trauma + traumaAdd);
    this.lowFreqTrauma = Math.min(
      1.0,
      this.lowFreqTrauma + (isSignificant ? 0.52 * severity + heavyBonus : 0.18 * severity),
    );

    // Compute lateral direction of incoming hit relative to player's facing
    let rollDir = Math.random() < 0.5 ? -1 : 1;
    let pitchDir = 1;
    if (sourceX !== undefined && sourceZ !== undefined) {
      const toSrcX = sourceX - playerX;
      const toSrcZ = sourceZ - playerZ;
      const len = Math.hypot(toSrcX, toSrcZ);
      if (len > 0.05) {
        const nx = toSrcX / len;
        const nz = toSrcZ / len;
        const rightX = Math.cos(playerYaw);
        const rightZ = -Math.sin(playerYaw);
        const fwdX = -Math.sin(playerYaw);
        const fwdZ = -Math.cos(playerYaw);
        const sideDot = nx * rightX + nz * rightZ;
        const fwdDot = nx * fwdX + nz * fwdZ;
        if (Math.abs(sideDot) > 0.15) {
          // Hit from right -> snap camera roll left (away from impact)
          rollDir = sideDot > 0 ? 1 : -1;
        }
        // Hit from front snaps head back (+pitch); hit from behind nods head forward (-pitch)
        pitchDir = fwdDot >= -0.2 ? 1 : -0.75;
      }
    }

    const flinchMult = isSignificant ? 1.0 : 0.55;
    this.impulseRollVel += rollDir * (0.58 + 0.52 * severity) * flinchMult;
    this.impulsePitchVel += pitchDir * (0.38 + 0.42 * severity) * flinchMult;
    this.impulseYawVel += -rollDir * (0.22 + 0.24 * severity) * flinchMult;
    if (isSignificant) {
      // Brief concussive FOV squeeze on heavy damage
      this.impulseFov = Math.max(-4.5, this.impulseFov - (1.8 + 1.8 * severity));
    }
  }

  /**
   * Triggers a distance-attenuated concussive shockwave shake from explosions
   * (RPG impacts, Pipe Bombs, Nuke Barrels, Devastator rockets).
   */
  public addExplosion(
    blastX: number,
    blastY: number,
    blastZ: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    playerYaw: number,
    radius: number,
  ): void {
    const dist = Math.hypot(playerX - blastX, playerY + 1.0 - blastY, playerZ - blastZ);
    const reach = Math.max(16, radius * 3.4);
    const proximity = THREE.MathUtils.clamp(1 - dist / reach, 0.14, 1.0);
    const power = proximity * proximity * 0.72 + proximity * 0.28;

    this.trauma = Math.min(1.0, this.trauma + 0.24 + power * 0.76);
    this.lowFreqTrauma = Math.min(1.0, this.lowFreqTrauma + 0.32 + power * 0.72);

    // Directional shockwave roll away from blast epicenter
    const dx = blastX - playerX;
    const dz = blastZ - playerZ;
    const horizLen = Math.hypot(dx, dz);
    if (horizLen > 0.1) {
      const rightX = Math.cos(playerYaw);
      const rightZ = -Math.sin(playerYaw);
      const sideDot = (dx * rightX + dz * rightZ) / horizLen;
      this.impulseRollVel += sideDot * power * 0.85;
    }
    this.impulsePitchVel += power * 0.48;
    this.impulseFov = Math.min(4.5, this.impulseFov + power * 2.6);
  }

  /**
   * Triggers a crisp melee/breach impact thump (Mighty Boot, wall shatter, cryo shatter).
   */
  public addImpact(strength: number): void {
    const s = THREE.MathUtils.clamp(strength, 0.1, 1.0);
    this.trauma = Math.min(0.9, this.trauma + s * 0.55);
    this.lowFreqTrauma = Math.min(0.8, this.lowFreqTrauma + s * 0.42);
    this.impulsePitchVel += s * 0.36;
    this.impulseRollVel += (Math.random() < 0.5 ? -1 : 1) * s * 0.28;
  }

  public update(dt: number): CameraShakeOutput {
    // Advance smooth oscillator clock
    this.noiseClock += dt;

    // Decay trauma channels smoothly (low-frequency rumble lingers slightly longer)
    this.trauma = Math.max(0, this.trauma - dt * 1.85);
    this.lowFreqTrauma = Math.max(0, this.lowFreqTrauma - dt * 1.25);

    // Critically-damped spring integration for directional pitch/yaw/roll punch
    const stiffness = 175;
    const damping = 18;
    const subDt = Math.min(dt, 0.033);

    this.impulsePitchVel += (-stiffness * this.impulsePitch - damping * this.impulsePitchVel) * subDt;
    this.impulsePitch += this.impulsePitchVel * subDt;

    this.impulseYawVel += (-stiffness * this.impulseYaw - damping * this.impulseYawVel) * subDt;
    this.impulseYaw += this.impulseYawVel * subDt;

    this.impulseRollVel += (-145 * this.impulseRoll - 15 * this.impulseRollVel) * subDt;
    this.impulseRoll += this.impulseRollVel * subDt;

    this.impulseBack = THREE.MathUtils.damp(this.impulseBack, 0, 14, dt);
    this.impulseFov = THREE.MathUtils.damp(this.impulseFov, 0, 11, dt);

    // Squared trauma envelope for visceral non-linear curve
    const hiAmp = this.trauma * this.trauma;
    const loAmp = this.lowFreqTrauma * this.lowFreqTrauma;
    const t = this.noiseClock;

    // Layered coherent multi-frequency oscillators (organic shake, never static flicker)
    const nX = Math.sin(t * 47.3) * 0.6 + Math.sin(t * 79.1 + 1.4) * 0.4;
    const nY = Math.cos(t * 53.7 + 0.7) * 0.6 + Math.sin(t * 88.4 + 2.6) * 0.4;
    const nRoll = Math.sin(t * 21.5 + 0.5) * 0.65 + Math.cos(t * 37.9 + 1.9) * 0.35;
    const nPitch = Math.cos(t * 27.3 + 2.1) * 0.6 + Math.sin(t * 43.2) * 0.4;
    const nYaw = Math.sin(t * 31.1 + 3.0) * 0.65 + Math.cos(t * 51.8 + 0.4) * 0.35;

    this.output.offsetRight = nX * (hiAmp * 0.13 + loAmp * 0.06);
    this.output.offsetUp = nY * (hiAmp * 0.12 + loAmp * 0.065);
    this.output.offsetForward = -this.impulseBack;
    this.output.pitch =
      THREE.MathUtils.clamp(this.impulsePitch, -0.14, 0.16) +
      nPitch * (hiAmp * 0.036 + loAmp * 0.022);
    this.output.yaw =
      THREE.MathUtils.clamp(this.impulseYaw, -0.12, 0.12) +
      nYaw * (hiAmp * 0.03 + loAmp * 0.018);
    this.output.roll =
      THREE.MathUtils.clamp(this.impulseRoll, -0.16, 0.16) +
      nRoll * (hiAmp * 0.048 + loAmp * 0.034);
    this.output.fovDelta = this.impulseFov;

    return this.output;
  }
}
