export type InteractivePropKind = 'light' | 'cola' | 'camera' | 'mirror' | 'water' | 'stadium';

export type QuipCategory =
  | 'kill'
  | 'freeze'
  | 'secret'
  | 'pickup_health'
  | 'pickup_weapon'
  | 'low_health'
  | 'reload_empty'
  | 'interact_light'
  | 'interact_cola'
  | 'interact_camera'
  | 'interact_mirror'
  | 'interact_water'
  | 'enter_level'
  | 'exit_level'
  | 'big_kill'
  | 'kick'
  | 'jetpack'
  | 'duck_vent'
  | 'shrink'
  | 'squish'
  | 'item_use'
  | 'item_empty'
  | 'boss_kill'
  | 'drowning'
  | 'save'
  | 'load'
  | 'stats_good'
  | 'stats_bad'
  | 'player_death'
  | 'stadium_enter'
  | 'interact_stadium'
  | 'boss_pre';

// Original hero quotes preserved verbatim from engine.ts & interactables.ts
export const KILL_QUIPS: readonly string[] = [
  'Hail to the king, baby.',
  'Come get some!',
  'Groovy.',
  'Eat lead, alien scum.',
  "Nuke 'em till they glow!",
  'Rest in pieces.',
  "Damn, I'm good.",
];

export const FREEZE_QUIPS: readonly string[] = [
  'Ice to see you!',
  'Chill out, freak!',
  'Stay frosty!',
];

export const SECRET_QUIPS: readonly string[] = [
  'Ooh, I needed that!',
  'Come to daddy!',
  'Groovy stash!',
];

export const ORIGINAL_PICKUP_WEAPON_QUIPS: readonly string[] = [
  'Blow it out your ass!',
  'New hardware. Time to break it in.',
  'Groovy! Come get some!',
];

export const ORIGINAL_ENTER_LEVEL_QUIPS: readonly string[] = [
  "It's time to kick ass and chew bubble gum.",
  "Let's rock!",
];

export const ORIGINAL_EXIT_LEVEL_QUIPS: readonly string[] = [
  'Your city just got saved. You are welcome.',
];

export const ORIGINAL_BIG_KILL_QUIPS: readonly string[] = [
  'MULTI-KILL! Hail to the king!',
];

// Full category registry: preserved originals + >= 6 new 90s action-hero lines per category
export const QUIP_BANK: Record<QuipCategory, readonly string[]> = {
  kill: [
    ...KILL_QUIPS,
    "Show's over, pal.",
    'Thanks for the warm welcome.',
    "That's gonna leave a mark.",
    'Next customer!',
    "Hope you've got insurance.",
    'Class dismissed, ugly.',
    'Wrong theater, wrong seat.',
  ],
  big_kill: [
    ...ORIGINAL_BIG_KILL_QUIPS,
    'Double feature, double carnage.',
    "Now that's a crowd pleaser.",
    'Cleanup in aisle dead.',
    'Big brain, bigger splat.',
    'Overtime cancelled, freaks.',
    'Who ordered extra splatter?',
  ],
  freeze: [
    ...FREEZE_QUIPS,
    'Chill out, buddy.',
    'Cool guy. Too cool.',
    'Ice to meet you.',
    'Keep it frosty.',
    'Brain freeze, huh?',
    'Hold that pose.',
    'Sub-zero, zero mercy.',
  ],
  kick: [
    'Boot to the face, no refunds.',
    'Size 12 delivery.',
    'Walk it off.',
    "Shoe's on the other foot.",
    'Knock, knock. Leather express.',
    'Consider yourself kicked out.',
  ],
  secret: [
    ...SECRET_QUIPS,
    "Well, well, what's behind door number two?",
    'Nobody saw that, right?',
    'Bingo. Jackpot.',
    'Hidden treasure, my favorite.',
    'Curiosity pays off.',
    'Management forgot to lock up.',
  ],
  pickup_health: [
    "Doctor's orders.",
    'Back in business.',
    'That hit the spot.',
    'Patch me up, baby.',
    'Good as almost new.',
    'Better than hospital food.',
  ],
  pickup_weapon: [
    ...ORIGINAL_PICKUP_WEAPON_QUIPS,
    "Now we're talking.",
    'Daddy likes.',
    'Bigger is better.',
    'Finally, some real firepower.',
    'Heavy metal, my favorite.',
    "Somebody's about to regret this.",
  ],
  low_health: [
    "I've had worse Mondays.",
    'Not dead yet, not even close.',
    'That stings.',
    'Bleeding style, still looking good.',
    "Just a flesh wound, pal.",
    'Running on fumes and attitude.',
  ],
  reload_empty: [
    'Out of ammo, still full of attitude.',
    'Time to improvise.',
    'Click. Awkward.',
    'Dry fire. Somebody bring snacks.',
    'Empty clip, loaded boot.',
    'No bullets? Plan B: violence.',
  ],
  interact_cola: [
    'Ice-cold and overpriced.',
    'Sugar rush, here I come.',
    'One for the road.',
    'Reactor-grade caffeine, just right.',
    'Shaken, not stirred, slightly radioactive.',
    'Beats metro tap water.',
  ],
  interact_light: [
    'Let there be light.',
    'Mood lighting, nice.',
    'Lights out, party on.',
    'Cinema ambiance, action ready.',
    'Saves on the electric bill.',
    'Darkness suits me better.',
  ],
  interact_mirror: [
    'Looking good, handsome.',
    'The hero never has a bad angle.',
    'Mirror, mirror… yeah, I know.',
    'Still sharper than a razor.',
    'Backstage lighting loves me.',
    "Damn, that's prime real estate.",
  ],
  interact_camera: [
    'Eyes in the sky, I like it.',
    "Big brother's watching, so is Daddy.",
    'Intel, nice.',
    "Spoiler alert: they're all doomed.",
    'Best seat in the house.',
    'Smile for the security tape.',
  ],
  interact_water: [
    'Hydration is key.',
    'Even heroes get thirsty.',
    'Tastes like lead and victory.',
    'Quick pit stop, no tip.',
    'Wash off the alien slime.',
    'City plumbing still works. Mostly.',
  ],
  enter_level: [
    ...ORIGINAL_ENTER_LEVEL_QUIPS,
    'Another day, another invasion.',
    'Time to clean house.',
    'Pack light, shoot heavy.',
    'Clocking in for pest control.',
    'Showtime on Hollywood Boulevard.',
    "Metro's delayed. Permanently.",
  ],
  exit_level: [
    ...ORIGINAL_EXIT_LEVEL_QUIPS,
    "That's one mess cleaned up.",
    'Mission accomplished, bring the next one.',
    'Roll credits.',
    'Encore? Not on my shift.',
    "Reactor cleared, tip jar's open.",
    'Leave the bill to management.',
  ],
  duck_vent: [
    "Cramped, but I'll manage.",
    'Tight squeeze, story of my life.',
    'Air duct express, VIP lane.',
    'Hope nobody dusted in here.',
    'Low profile, high caliber.',
    'Needs more legroom and explosions.',
  ],
  jetpack: [
    'Up, up, and away.',
    'Flying solo.',
    'Hold my beer.',
    'First class, no legroom.',
    'Airborne and heavily armed.',
    "Gravity's just a suggestion.",
  ],
  shrink: [
    'Honey, I shrunk the alien.',
    'Micro-wave delivery.',
    'Small fry, big problem.',
    'Down to size, scum.',
    'Compact and disposable.',
    'Short attention span, short life.',
  ],
  squish: [
    'Stepped on a bug.',
    'Size 12 extermination.',
    'Pest control complete.',
    'Squashed like a roach.',
    'That left a grease spot.',
    'Wiped off my boot.',
  ],
  item_use: [
    'Right tool for the job.',
    'Tactical advantage secured.',
    'Always pack the good gear.',
    'Field equipment online.',
    'Now you see me, now you bleed.',
    'High-tech, low mercy.',
  ],
  item_empty: [
    'Running on empty, pal.',
    'Nothing left in the tank.',
    'Gear is bone dry.',
    'Time to scavenge some supplies.',
    'Out of juice, not out of grit.',
    'Empty pocket, loaded shotgun.',
  ],
  boss_kill: [
    'Rest in pieces, big boy.',
    'The bigger they are, the harder they blow.',
    'Reactor cleared, alien filth evicted.',
    'Hail to the king, ugly! Nobody invades my city.',
    'You had the firepower, I had the attitude.',
    'Overtime cancelled, monster. Class dismissed.',
    "Looks like meat's back on the menu, boys.",
    'Nuked from orbit, just the way I like it.',
  ],
  drowning: [
    'Need air... fast!',
    'Not going down like a tourist!',
    'Where is that scuba gear?!',
    'Swimming with concrete boots sucks.',
    'Lungs burning... surface now!',
    'Too deep, even for a hero!',
  ],
  save: [
    'Game saved. Smart move.',
    'Locked in. Good luck erasing this.',
    'Progress secured. Let them come.',
    'Checkpoint locked and loaded.',
    'Saved. History is safe with me.',
    'Tactical backup complete. Back to business.',
    'On the record. Now where was I?',
  ],
  load: [
    'Back from the dead.',
    "Let's try that again.",
    'Rewinding time, baby.',
    'Reloading reality.',
    'Mission state restored.',
    'Round two. This time I brought extra lead.',
    'Deja vu with heavier firepower.',
  ],
  stats_good: [
    'Clean sweep. Somebody frame that scoreboard.',
    'Peak performance. Aliens never stood a chance.',
    "Now that's how you clear a city block!",
    'Fast, lethal, and barely a scratch.',
    'Give the projectionist a raise — five-star carnage.',
    'Record-breaking mayhem. Who wants an encore?',
  ],
  stats_bad: [
    'Sloppy work, but a win is a win.',
    'Left a few stragglers behind. Next time, no survivors.',
    'Took a beating, still standing. Mostly.',
    'Note to self: aim for the monsters, not the scenery.',
    'Missed half the secret stashes. Better check the vents next run.',
    'Not my prettiest performance, still got the job done.',
  ],
  player_death: [
    'Okay… that one definitely voided my warranty.',
    'Note to self: duck faster next time.',
    'They got lucky. Very, very lucky.',
    'Wait till I reload… somebody is paying for this.',
    'Lights out in Hollywood. Do not touch my shades.',
    'I was only resting my eyes. Hit quickload!',
    'Too much lead, not enough bubblegum.',
    'Even the king takes a knee sometimes. Reload!',
    'Tell my tailor to patch the kevlar.',
  ],
  stadium_enter: [
    'L.A. Memorial Stadium. Perfect venue for a massacre.',
    'I parked in the VIP zone. They better not tow my cruiser.',
    'Floodlights are dark. Time to flip the switch.',
    'Ah, grass and alien blood. Smells like victory.',
    "Let's see if these monsters can play football.",
    "Big arena, bigger explosions. Let's rock!",
  ],
  interact_stadium: [
    'Hotdogs, cold soda, and plasma fire. Great combo.',
    'Scoreboard says visitors 0, home team 999.',
    'Target practice? Piece of cake.',
    'Press box open. Time to give them a headline.',
    'Locker room smells like sweat and plasma.',
    'Turnstiles unlocked. Admission is free for alien scum.',
  ],
  boss_pre: [
    'End of the line, ugly. The championship game starts now!',
    'Roof is clear, time to drop the hammer.',
    'You want the crown? Come and take it.',
    'This stadium is officially closed for renovations.',
    'Last chance to surrender, freak.',
    'Hail to the stadium king, baby!',
  ],
};

export const PROP_KIND_TO_QUIP: Record<InteractivePropKind, QuipCategory> = {
  light: 'interact_light',
  cola: 'interact_cola',
  camera: 'interact_camera',
  mirror: 'interact_mirror',
  water: 'interact_water',
  stadium: 'interact_stadium',
};

export interface QuipTriggerOptions {
  force?: boolean;
  preferredLine?: string;
  toastText?: string;
  speechText?: string;
  cooldownMs?: number;
}

export class HeroQuipSystem {
  private readonly cooldownMs: number;
  private readonly historyLimit = 5;
  private recentHistory: string[] = [];
  private lastLine: string | null = null;
  private lastTriggerMs = -Infinity;
  private readonly onToast: (msg: string) => void;
  private readonly onSpeak: (text: string, force: boolean) => void;

  constructor(
    onToast: (msg: string) => void,
    onSpeak: (text: string, force: boolean) => void,
    cooldownMs = 4000,
  ) {
    this.onToast = onToast;
    this.onSpeak = onSpeak;
    this.cooldownMs = cooldownMs;
  }

  public reset(clearHistory = false): void {
    this.lastTriggerMs = -Infinity;
    if (clearHistory) {
      this.recentHistory = [];
      this.lastLine = null;
    }
  }

  public canTrigger(force = false, overrideCooldownMs?: number): boolean {
    if (force) return true;
    const now = performance.now();
    const minWait = overrideCooldownMs ?? this.cooldownMs;
    return now - this.lastTriggerMs >= minWait;
  }

  public pick(category: QuipCategory, preferredLine?: string): string {
    const pool = QUIP_BANK[category];
    if (preferredLine && preferredLine !== this.lastLine && !this.recentHistory.includes(preferredLine)) {
      this.record(preferredLine);
      return preferredLine;
    }

    const eligible = pool.filter(
      (line) => line !== this.lastLine && !this.recentHistory.includes(line),
    );
    const nonRepeating = eligible.length > 0 ? eligible : pool.filter((line) => line !== this.lastLine);
    const candidates = nonRepeating.length > 0 ? nonRepeating : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    this.record(chosen);
    return chosen;
  }

  public trigger(category: QuipCategory, options?: QuipTriggerOptions): string | null {
    const force = options?.force ?? false;
    if (!this.canTrigger(force, options?.cooldownMs)) {
      return null;
    }

    const line = this.pick(category, options?.preferredLine);
    this.lastTriggerMs = performance.now();

    const toast = options?.toastText ?? line;
    const speech = options?.speechText ?? line;
    this.onToast(toast);
    this.onSpeak(speech, force);
    return line;
  }

  public triggerProp(kind: InteractivePropKind, options?: QuipTriggerOptions): string | null {
    return this.trigger(PROP_KIND_TO_QUIP[kind], options);
  }

  private record(line: string): void {
    this.lastLine = line;
    this.recentHistory.push(line);
    if (this.recentHistory.length > this.historyLimit) {
      this.recentHistory.shift();
    }
  }
}
