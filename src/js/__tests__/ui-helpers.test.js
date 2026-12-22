import {
  buildEventTelemetry,
  recordBattleTimeline,
  findNextRoundEndIndex,
} from '../ui/timeline.js';
import { getRoleKey, getWeaponKey } from '../arena/roles.js';
import { createDefaultPlayers, play } from '../game.js';
import { setLogListener, setConsoleLogging } from '../logger.js';
import {
  formatNumber,
  calculatePercent,
  getWeaponDamage,
  createPresetPlayers,
  formatEntryCount,
  resolveRolePalette,
} from '../ui/formatters.js';
import {
  resolveAbilityMeta,
  buildFighterMaps,
  mapEventToBeat,
  playSfxForBeat,
} from '../ui/playback.js';
import {
  Warrior,
  Archer,
  Mage,
  Dwarf,
  Crossbowman,
  Demiurge,
} from '../characters/index.js';

describe('arena/roles', () => {
  test('resolves roles and weapons from the default roster without browser assets', () => {
    const players = createDefaultPlayers();

    expect(players.map(getRoleKey)).toEqual([
      'warrior',
      'archer',
      'mage',
      'dwarf',
      'crossbowman',
      'demiurge',
    ]);
    expect(players.map((player) => getWeaponKey(player.weapon))).toEqual([
      'sword',
      'bow',
      'staff',
      'axe',
      'longBow',
      'stormStaff',
    ]);
  });

  test('supports descriptions, constructor names, keys and safe defaults', () => {
    expect(getRoleKey({ description: 'Гном' })).toBe('dwarf');
    expect(getRoleKey(Object.create(Crossbowman.prototype))).toBe('crossbowman');
    expect(getRoleKey('mage')).toBe('mage');
    expect(getRoleKey('constructor')).toBe('player');
    expect(getRoleKey(null)).toBe('player');
    expect(getWeaponKey('Нож')).toBe('knife');
    expect(getWeaponKey(undefined)).toBe('arm');
  });

  test('prefers the class name over a changed description', () => {
    const renamed = new Warrior(0, 'Ратибор');
    renamed.description = 'Маг';

    expect(getRoleKey(renamed)).toBe('warrior');
    expect(getRoleKey({ description: 'Арбалетчик' })).toBe('crossbowman');
  });
});

describe('ui/formatters', () => {
  test('formatNumber handles infinity, tiny positive health, integers, and decimals', () => {
    expect(formatNumber(Infinity)).toBe('∞');
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(0.0215)).toBe('<0.1');
    expect(formatNumber(0.05)).toBe('0.1');
    expect(formatNumber(12.34)).toBe('12.3');
    expect(formatNumber(25)).toBe('25');
  });

  test('calculatePercent clamps values and handles infinity and zero max', () => {
    expect(calculatePercent(Infinity, 100)).toBe(100);
    expect(calculatePercent(50, 0)).toBe(0);
    expect(calculatePercent(-10, 100)).toBe(0);
    expect(calculatePercent(150, 100)).toBe(100);
    expect(calculatePercent(25, 50)).toBe(50);
  });

  test('getWeaponDamage delegates to getDamage when available', () => {
    expect(getWeaponDamage({ attack: 10, getDamage: () => 5 })).toBe(5);
    expect(getWeaponDamage({ attack: 10 })).toBe(10);
  });

  test('createPresetPlayers builds expected rosters', () => {
    const base = createPresetPlayers('base');
    expect(base.map((player) => player.constructor)).toEqual([
      Warrior,
      Archer,
      Mage,
    ]);

    const advanced = createPresetPlayers('advanced');
    expect(advanced.map((player) => player.constructor)).toEqual([
      Dwarf,
      Crossbowman,
      Demiurge,
    ]);

    expect(createPresetPlayers('all')).toHaveLength(6);
  });

  test('formatEntryCount applies Russian plural forms', () => {
    expect(formatEntryCount(1)).toBe('1 запись');
    expect(formatEntryCount(2)).toBe('2 записи');
    expect(formatEntryCount(5)).toBe('5 записей');
    expect(formatEntryCount(11)).toBe('11 записей');
    expect(formatEntryCount(21)).toBe('21 запись');
    expect(formatEntryCount(24)).toBe('24 записи');
  });

  test('resolveRolePalette falls back safely for unknown role keys', () => {
    expect(resolveRolePalette('warrior').label).toBe('Воин');
    expect(resolveRolePalette('unknown').label).toBe('Игрок');
  });
});

describe('ui/playback', () => {
  const sampleSnapshot = [
    {
      id: 'f-1',
      name: 'Ратибор',
      roleKey: 'warrior',
      weaponKey: 'sword',
    },
    {
      id: 'f-2',
      name: 'Зоремир',
      roleKey: 'demiurge',
      weaponKey: 'stormStaff',
    },
  ];

  test('resolveAbilityMeta maps ability text and class fallbacks', () => {
    expect(resolveAbilityMeta('dwarf', 'уменьшает урон от шестого удара вдвое')).toEqual({
      auraType: 'iron',
      label: 'ЗАКАЛКА ×½',
    });
    expect(resolveAbilityMeta('demiurge', 'усиливает удар в полтора раза')).toEqual({
      auraType: 'storm',
      label: 'ШТОРМ ×1.5',
    });
    expect(resolveAbilityMeta('mage', 'тратит 12 маны')).toEqual({
      auraType: 'mana',
      label: 'ЩИТ МАНЫ',
    });
    expect(resolveAbilityMeta('dwarf', '')).toEqual({
      auraType: 'iron',
      label: 'ЗАКАЛКА ×½',
    });
    expect(resolveAbilityMeta('demiurge', '')).toEqual({
      auraType: 'storm',
      label: 'ШТОРМ ×1.5',
    });
    expect(resolveAbilityMeta('player', '')).toEqual({
      auraType: 'mana',
      label: 'УМЕНИЕ',
    });
  });

  test('resolveAbilityMeta prefers an explicit abilityKind over wording and role', () => {
    expect(resolveAbilityMeta('mage', 'усиливает удар в полтора раза', 'iron')).toEqual({
      auraType: 'iron',
      label: 'ЗАКАЛКА ×½',
    });
    expect(resolveAbilityMeta('dwarf', '', 'storm')).toEqual({
      auraType: 'storm',
      label: 'ШТОРМ ×1.5',
    });
    expect(resolveAbilityMeta('demiurge', 'любой текст', 'mana')).toEqual({
      auraType: 'mana',
      label: 'ЩИТ МАНЫ',
    });
    expect(resolveAbilityMeta('dwarf', '', 'unknown')).toEqual({
      auraType: 'iron',
      label: 'ЗАКАЛКА ×½',
    });
    expect(resolveAbilityMeta('constructor', '', null)).toEqual({
      auraType: 'mana',
      label: 'УМЕНИЕ',
    });
  });

  test('mapEventToBeat forwards abilityKind to the ability aura', () => {
    const maps = buildFighterMaps(sampleSnapshot);
    const tracker = {
      lastAttackDoubled: false,
      lastAttackTargetId: null,
    };
    const beat = mapEventToBeat({
      type: 'ability',
      actor: 'Ратибор',
      detail: 'новая формулировка',
      abilityKind: 'storm',
    }, sampleSnapshot, maps, tracker);

    expect(beat).toEqual({
      type: 'ability',
      actorId: 'f-1',
      auraType: 'storm',
      label: 'ШТОРМ ×1.5',
      snapshot: sampleSnapshot,
    });
  });

  test('mapEventToBeat converts events cleanly without unused block/weapon fields', () => {
    const maps = buildFighterMaps(sampleSnapshot);
    const tracker = {
      lastAttackDoubled: false,
      lastAttackTargetId: null,
    };

    expect(mapEventToBeat({ type: 'start' }, sampleSnapshot, maps, tracker)).toBeNull();
    expect(mapEventToBeat({ type: 'round', round: 2 }, sampleSnapshot, maps, tracker)).toEqual({
      type: 'round',
      round: 2,
      snapshot: sampleSnapshot,
    });

    const attackBeat = mapEventToBeat({
      type: 'attack',
      actor: 'Ратибор',
      target: 'Зоремир',
      damage: 20,
      doubled: true,
    }, sampleSnapshot, maps, tracker);
    expect(attackBeat.doubled).toBe(true);
    expect(attackBeat.weaponKey).toBe('sword');

    const damageBeat = mapEventToBeat({
      type: 'damage',
      actor: 'Зоремир',
      damage: 20,
    }, sampleSnapshot, maps, tracker);
    expect(damageBeat.doubled).toBe(true);

    const blockBeat = mapEventToBeat({
      type: 'block',
      actor: 'Ратибор',
      damage: 10,
      weapon: 'Меч',
    }, sampleSnapshot, maps, tracker);
    expect(blockBeat).toEqual({
      type: 'block',
      actorId: 'f-1',
      damage: 10,
      snapshot: sampleSnapshot,
    });

    const weaponBeat = mapEventToBeat({
      type: 'weapon',
      actor: 'Ратибор',
      oldWeapon: 'Меч',
      newWeapon: 'Нож',
    }, sampleSnapshot, maps, tracker);
    expect(weaponBeat).toEqual({
      type: 'weapon',
      actorId: 'f-1',
      newWeapon: 'Нож',
      snapshot: sampleSnapshot,
    });

    expect(mapEventToBeat({ type: 'winner', winner: 'Ратибор' }, sampleSnapshot, maps, tracker)).toEqual({
      type: 'winner',
      winnerId: 'f-1',
      winnerName: 'Ратибор',
      snapshot: sampleSnapshot,
    });
  });

  test('playSfxForBeat dispatches the matching sound method for each beat type', () => {
    const sfx = {
      playStep: jest.fn(),
      playArrow: jest.fn(),
      playMagic: jest.fn(),
      playSlash: jest.fn(),
      playBlock: jest.fn(),
      playDodge: jest.fn(),
      playAbility: jest.fn(),
      playHit: jest.fn(),
      playWeaponBreak: jest.fn(),
      playDeath: jest.fn(),
      playVictory: jest.fn(),
    };

    playSfxForBeat(sfx, null);
    playSfxForBeat(sfx, { type: 'move' });
    playSfxForBeat(sfx, { type: 'attack', weaponKey: 'bow' });
    playSfxForBeat(sfx, { type: 'attack', weaponKey: 'staff' });
    playSfxForBeat(sfx, { type: 'attack', weaponKey: 'stormStaff' });
    playSfxForBeat(sfx, { type: 'attack', weaponKey: 'axe' });
    playSfxForBeat(sfx, { type: 'block' });
    playSfxForBeat(sfx, { type: 'dodge' });
    playSfxForBeat(sfx, { type: 'ability' });
    playSfxForBeat(sfx, { type: 'damage', doubled: true });
    playSfxForBeat(sfx, { type: 'weapon' });
    playSfxForBeat(sfx, { type: 'death' });
    playSfxForBeat(sfx, { type: 'winner' });

    expect(sfx.playStep).toHaveBeenCalledTimes(1);
    expect(sfx.playArrow).toHaveBeenCalledTimes(1);
    expect(sfx.playMagic).toHaveBeenNthCalledWith(1, false);
    expect(sfx.playMagic).toHaveBeenNthCalledWith(2, true);
    expect(sfx.playSlash).toHaveBeenCalledWith(true);
    expect(sfx.playBlock).toHaveBeenCalledTimes(1);
    expect(sfx.playDodge).toHaveBeenCalledTimes(1);
    expect(sfx.playAbility).toHaveBeenCalledTimes(1);
    expect(sfx.playHit).toHaveBeenCalledWith(true);
    expect(sfx.playWeaponBreak).toHaveBeenCalledTimes(1);
    expect(sfx.playDeath).toHaveBeenCalledTimes(1);
    expect(sfx.playVictory).toHaveBeenCalledTimes(1);
  });
});

describe('ui/timeline telemetry', () => {
  const actor = {
    name: 'Воин',
    roleKey: 'warrior',
    position: 0,
    attack: 12,
    weaponDamage: 8,
    weaponName: 'Меч',
    weaponRange: 2,
    luck: 10,
    agility: 12,
    speed: 2,
  };
  const target = { name: 'Маг', position: 2 };
  const attack = {
    type: 'attack',
    actor: actor.name,
    target: target.name,
    damage: 8,
  };

  test('uses the current positions and weapon power to recover melee luck', () => {
    const previous = [actor, { ...target, position: 1 }];

    expect(buildEventTelemetry(attack, previous, [actor, target])).toEqual({
      kind: 'attack',
      summary: 'Воин → Маг: Меч, дистанция 2 из 2, урон 8',
      luckRoll: 0.8,
      luckThreshold: null,
    });
  });

  test.each(['archer', 'crossbowman'])('uses ranged scaling for %s and falls back to the previous target', (roleKey) => {
    const shooter = {
      ...actor,
      roleKey,
      weaponName: 'Лук',
      weaponRange: 6,
    };

    expect(buildEventTelemetry({ ...attack, damage: 5.555 }, [target], [shooter])).toMatchObject({
      summary: 'Воин → Маг: Лук, дистанция 2 из 6, урон 5.6',
      luckRoll: 0.83,
    });

    expect(buildEventTelemetry(attack, [target], [{ ...shooter, weaponRange: 0 }]).luckRoll).toBeNull();
  });

  test('accounts for Storm only directly after the same fighter used the ability', () => {
    const caster = {
      ...actor,
      roleKey: 'demiurge',
      weaponName: 'Посох Бури',
    };
    const ability = {
      type: 'ability',
      actor: actor.name,
      detail: 'усиливает удар в ПОЛТОРА раза',
    };
    const strike = { ...attack, damage: 12 };

    expect(buildEventTelemetry(strike, [], [caster, target], ability)).toMatchObject({
      luckRoll: 0.8,
      summary: 'Воин → Маг: Посох Бури, дистанция 2 из 2, урон 12, шторм ×1.5',
    });

    const otherAbility = { ...ability, actor: target.name };
    expect(buildEventTelemetry(strike, [], [caster, target], otherAbility).luckRoll).toBe(1.2);
  });

  test('detects Storm from abilityKind even when the wording changes', () => {
    const caster = {
      ...actor,
      roleKey: 'demiurge',
      weaponName: 'Посох Бури',
    };
    const strike = { ...attack, damage: 12 };
    const storm = {
      type: 'ability',
      actor: actor.name,
      detail: 'призывает бурю',
      abilityKind: 'storm',
    };
    const shield = { ...storm, abilityKind: 'mana' };

    expect(buildEventTelemetry(strike, [], [caster, target], storm)).toEqual({
      kind: 'attack',
      summary: 'Воин → Маг: Посох Бури, дистанция 2 из 2, урон 12, шторм ×1.5',
      luckRoll: 0.8,
      luckThreshold: null,
    });
    expect(buildEventTelemetry(strike, [], [caster, target], shield)).toMatchObject({
      summary: 'Воин → Маг: Посох Бури, дистанция 2 из 2, урон 12',
      luckRoll: 1.2,
    });
  });

  test('uses distance one before knockback and combines critical and Storm multipliers', () => {
    const samePosition = [actor, { ...target, position: 0 }];
    const critical = {
      ...attack,
      damage: 30,
      doubled: true,
    };
    const storm = {
      actor: actor.name,
      type: 'ability',
      detail: 'в полтора раза',
    };

    expect(buildEventTelemetry(critical, [], samePosition)).toMatchObject({
      luckRoll: 0.75,
      summary: 'Воин → Маг: Меч, дистанция 0 из 2, урон 30, крит ×2',
    });
    expect(buildEventTelemetry(critical, [], samePosition, storm)).toMatchObject({
      luckRoll: 0.5,
      summary: 'Воин → Маг: Меч, дистанция 0 из 2, урон 30, крит ×2, шторм ×1.5',
    });
  });

  test('clamps luck and handles missing fighters and zero power', () => {
    const snapshot = [actor, target];
    const unarmed = {
      ...actor,
      attack: 0,
      weaponDamage: 0,
    };

    expect(buildEventTelemetry({ ...attack, damage: 999 }, [], snapshot).luckRoll).toBe(2.5);
    expect(buildEventTelemetry({ ...attack, damage: -1 }, [], snapshot).luckRoll).toBe(0);
    expect(buildEventTelemetry(attack, [], [unarmed, target]).luckRoll).toBeNull();
    expect(buildEventTelemetry(attack, [], [actor])).toMatchObject({
      summary: 'Воин → Маг: урон 8',
      luckRoll: null,
    });
  });

  test('computes block and dodge thresholds, with safe missing actor summaries', () => {
    const block = {
      type: 'block',
      actor: actor.name,
      weapon: 'Меч',
      damage: 10.25,
    };
    const dodge = { type: 'dodge', actor: actor.name };

    expect(buildEventTelemetry(block, [actor], [])).toEqual({
      kind: 'block',
      summary: 'Воин блокирует удар (удача > 0.90), Меч −10.3 прочн.',
      luckRoll: null,
      luckThreshold: 0.9,
    });
    expect(buildEventTelemetry(dodge, [], [actor])).toEqual({
      kind: 'dodge',
      summary: 'Воин уклоняется от удара (удача > 0.82)',
      luckRoll: null,
      luckThreshold: 0.82,
    });

    expect(buildEventTelemetry(block)).toMatchObject({
      summary: 'Воин блокирует удар, Меч −10.3 прочн.',
      luckThreshold: null,
    });
    expect(buildEventTelemetry(dodge)).toMatchObject({
      summary: 'Воин уклоняется от удара',
      luckThreshold: null,
    });
  });

  test.each([
    [
      { type: 'ability', detail: 'тратит ману' },
      'Маг тратит ману',
    ],
    [
      {
        type: 'damage',
        damage: 3.14,
        life: 0.02,
      },
      'Маг теряет 3.1 здоровья, осталось <0.1',
    ],
    [
      {
        type: 'weapon',
        oldWeapon: 'Посох',
        newWeapon: 'Нож',
      },
      'Маг меняет «Посох» на «Нож»',
    ],
    [
      { type: 'death' },
      'Маг выбывает из боя',
    ],
    [
      {
        type: 'move',
        from: 2,
        to: 3,
      },
      'Маг переходит с клетки 2 на 3',
    ],
    [
      { type: 'round', round: 7 },
      'Раунд 7',
    ],
    [
      { type: 'start', playersCount: 6 },
      'Бой начался, участников: 6',
    ],
    [
      { type: 'winner', winner: 'Маг' },
      'Победил Маг',
    ],
    [
      { type: 'winner', winner: null },
      'Бой завершился вничью',
    ],
    [
      { type: 'other', message: 'Сигнал' },
      'Сигнал',
    ],
  ])('formats %j without luck readings', (entry, summary) => {
    expect(buildEventTelemetry({ actor: 'Маг', ...entry })).toEqual({
      kind: entry.type,
      summary,
      luckRoll: null,
      luckThreshold: null,
    });
  });

  test('returns null for the initial frame', () => {
    expect(buildEventTelemetry(null)).toBeNull();
  });
});

function captureSnapshot(players) {
  return players.map((player, index) => ({
    id: `fighter-${index}`,
    name: player.name,
    roleKey: getRoleKey(player),
    weaponKey: getWeaponKey(player.weapon),
    weaponName: player.weapon.name,
    weaponDamage: getWeaponDamage(player.weapon),
    weaponRange: player.weapon.range,
    position: player.position,
    attack: player.attack,
    luck: player.luck,
    agility: player.agility,
    speed: player.speed,
    life: player.life,
    isDead: player.isDead(),
  }));
}

describe('ui/timeline recording', () => {
  test('records an entire live battle with aligned snapshots, log boundaries and cues', () => {
    const players = createDefaultPlayers();
    const initial = captureSnapshot(players);
    const rawEvents = [];
    let actualWinner;

    function runCapturedBattle() {
      setConsoleLogging(false);

      try {
        setLogListener((entry) => rawEvents.push({ entry, snapshot: captureSnapshot(players) }));
        actualWinner = play(players);
        return { winner: actualWinner, rawEvents };
      } finally {
        setLogListener(null);
        setConsoleLogging(true);
      }
    }

    const { frames, entries, winner, totalRounds } = recordBattleTimeline(initial, runCapturedBattle);

    expect(frames[0]).toEqual({
      index: 0,
      round: 0,
      entry: null,
      snapshot: initial,
      beat: null,
      activeActorId: null,
      targetId: null,
      damagedActorId: null,
      tacticalCue: null,
      telemetry: null,
      logEndIndex: 0,
    });
    expect(frames).toHaveLength(rawEvents.length + 1);
    expect(entries).toEqual(rawEvents.map(({ entry }) => entry));
    expect(winner).toBe(actualWinner);
    expect(totalRounds).toBe(entries.filter((entry) => entry.type === 'round').length);
    expect(totalRounds).toBeGreaterThan(0);
    expect(frames[1].beat).toBeNull();
    expect(frames.at(-1)).toMatchObject({
      entry: { type: 'winner', winner: winner?.name ?? null },
      round: totalRounds,
      tacticalCue: null,
    });

    rawEvents.forEach(({ entry, snapshot }, i) => {
      const frame = frames[i + 1];

      expect(frame.index).toBe(i + 1);
      expect(frame.logEndIndex).toBe(i + 1);
      expect(frame.entry).toBe(entry);
      expect(frame.snapshot).toBe(snapshot);
      expect(frame.telemetry.kind).toBe(entry.type);
      expect(frame.telemetry.summary).toBeTruthy();
      expect(frame.damagedActorId).toBe(entry.type === 'damage' ? frame.beat.actorId : null);
    });

    const strike = frames.find((frame) => frame.entry?.type === 'attack');
    expect(strike.tacticalCue).toEqual({
      activeActorId: initial.find((fighter) => fighter.name === strike.entry.actor).id,
      targetId: initial.find((fighter) => fighter.name === strike.entry.target).id,
      doubled: strike.entry.doubled,
      kind: 'attack',
    });
    expect(strike.telemetry.luckRoll).toEqual(expect.any(Number));
  });

  test.each([
    'block',
    'dodge',
    'damage',
  ])('links %s to the attacker across knockback and clears the link afterwards', (type) => {
    const snapshot = captureSnapshot(createDefaultPlayers());
    const [actor, target] = snapshot;
    const entries = [
      {
        type: 'attack',
        actor: actor.name,
        target: target.name,
        doubled: true,
        damage: 30,
      },
      {
        type: 'move',
        actor: target.name,
        from: 0,
        to: 1,
      },
      {
        type,
        actor: target.name,
        damage: 30,
        life: 0,
        weapon: 'Лук',
      },
    ];

    if (type === 'damage') {
      entries.push({ type: 'death', actor: target.name });
    }

    entries.push({ type: 'dodge', actor: target.name });
    const rawEvents = entries.map((entry) => ({ entry, snapshot }));
    const { frames, winner } = recordBattleTimeline(snapshot, () => ({ rawEvents }));

    expect(winner).toBeNull();
    expect(frames[2].tacticalCue).toEqual({
      activeActorId: target.id,
      targetId: null,
      doubled: false,
      kind: 'move',
    });
    expect(frames[3]).toMatchObject({
      activeActorId: actor.id,
      targetId: target.id,
      damagedActorId: type === 'damage' ? target.id : null,
      tacticalCue: {
        activeActorId: actor.id,
        targetId: target.id,
        doubled: type === 'damage',
        kind: type,
      },
    });
    expect(frames.at(-1).tacticalCue).toEqual({
      activeActorId: target.id,
      targetId: null,
      doubled: false,
      kind: 'dodge',
    });
  });

  test('jumps to the end of the next round and stops at the last frame', () => {
    const frames = [
      null,
      'start',
      'round',
      'move',
      'attack',
      'round',
      'move',
      'round',
      'attack',
      'winner',
    ].map((type) => ({ entry: type ? { type } : null }));

    expect(findNextRoundEndIndex(frames, 0)).toBe(4);
    expect(findNextRoundEndIndex(frames, 3)).toBe(6);
    expect(findNextRoundEndIndex(frames, 6)).toBe(9);
    expect(findNextRoundEndIndex(frames, 9)).toBe(9);
    expect(findNextRoundEndIndex([], 0)).toBe(0);
  });
});
