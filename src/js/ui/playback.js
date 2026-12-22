const ABILITY_META = {
  iron: { auraType: 'iron', label: 'ЗАКАЛКА ×½' },
  storm: { auraType: 'storm', label: 'ШТОРМ ×1.5' },
  mana: { auraType: 'mana', label: 'ЩИТ МАНЫ' },
};

const ROLE_ABILITY_KINDS = {
  dwarf: 'iron',
  demiurge: 'storm',
};

function detectAbilityKind(detailText) {
  const normalizedText = String(detailText || '').toLowerCase();

  if (normalizedText.includes('шестого')) {
    return 'iron';
  }

  if (normalizedText.includes('полтора')) {
    return 'storm';
  }

  return normalizedText.includes('маны') || normalizedText.includes('вдвое') ? 'mana' : null;
}

export function resolveAbilityMeta(roleKey, detailText, abilityKind = null) {
  const kind = [
    abilityKind,
    detectAbilityKind(detailText),
    ROLE_ABILITY_KINDS[roleKey],
  ].find((candidate) => Object.hasOwn(ABILITY_META, candidate ?? ''));

  if (kind) {
    return { ...ABILITY_META[kind] };
  }

  return {
    auraType: 'mana',
    label: 'УМЕНИЕ',
  };
}

export function buildFighterMaps(snapshot) {
  const idByName = new Map();
  const snapshotById = new Map();

  for (let i = 0; i < snapshot.length; i += 1) {
    const fighter = snapshot[i];
    idByName.set(fighter.name, fighter.id);
    snapshotById.set(fighter.id, fighter);
  }

  return {
    idByName,
    snapshotById,
  };
}

export function mapEventToBeat(entry, snapshot, fighterMaps, beatTracker) {
  const entryType = entry.type;

  if (!entryType || entryType === 'start') {
    return null;
  }

  const actorId = entry.actor ? (fighterMaps.idByName.get(entry.actor) || null) : null;
  const targetId = entry.target ? (fighterMaps.idByName.get(entry.target) || null) : null;

  if (entryType === 'round') {
    beatTracker.lastAttackDoubled = false;
    beatTracker.lastAttackTargetId = null;

    return {
      type: 'round',
      round: entry.round,
      snapshot,
    };
  }

  if (entryType === 'move') {
    return {
      type: 'move',
      actorId,
      from: entry.from,
      to: entry.to,
      snapshot,
    };
  }

  if (entryType === 'attack') {
    const actorSnapshot = actorId ? fighterMaps.snapshotById.get(actorId) : null;
    const weaponKey = actorSnapshot ? actorSnapshot.weaponKey : 'arm';
    const doubled = Boolean(entry.doubled);

    beatTracker.lastAttackDoubled = doubled;
    beatTracker.lastAttackTargetId = targetId;

    return {
      type: 'attack',
      actorId,
      targetId,

      weaponKey,
      damage: entry.damage,
      doubled,
      snapshot,
    };
  }

  if (entryType === 'block') {
    beatTracker.lastAttackDoubled = false;
    beatTracker.lastAttackTargetId = null;

    return {
      type: 'block',
      actorId,
      damage: entry.damage,
      snapshot,
    };
  }

  if (entryType === 'dodge') {
    beatTracker.lastAttackDoubled = false;
    beatTracker.lastAttackTargetId = null;

    return {
      type: 'dodge',
      actorId,
      snapshot,
    };
  }

  if (entryType === 'ability') {
    const actorSnapshot = actorId ? fighterMaps.snapshotById.get(actorId) : null;
    const roleKey = actorSnapshot ? actorSnapshot.roleKey : 'player';
    const abilityMeta = resolveAbilityMeta(roleKey, entry.detail, entry.abilityKind);

    return {
      type: 'ability',
      actorId,
      auraType: abilityMeta.auraType,
      label: abilityMeta.label,
      snapshot,
    };
  }

  if (entryType === 'damage') {
    const matchesTarget = !beatTracker.lastAttackTargetId || beatTracker.lastAttackTargetId === actorId;
    const doubled = beatTracker.lastAttackDoubled && matchesTarget;

    beatTracker.lastAttackDoubled = false;
    beatTracker.lastAttackTargetId = null;

    return {
      type: 'damage',
      actorId,
      damage: entry.damage,
      doubled,
      snapshot,
    };
  }

  if (entryType === 'weapon') {
    return {
      type: 'weapon',
      actorId,
      newWeapon: entry.newWeapon,
      snapshot,
    };
  }

  if (entryType === 'death') {
    return {
      type: 'death',
      actorId,
      snapshot,
    };
  }

  if (entryType === 'winner') {
    const winnerId = entry.winner ? (fighterMaps.idByName.get(entry.winner) || null) : null;

    return {
      type: 'winner',
      winnerId,
      winnerName: entry.winner || null,
      snapshot,
    };
  }

  return null;
}

export function playSfxForBeat(sfx, beat) {
  if (!beat) {
    return;
  }

  if (beat.type === 'move') {
    sfx.playStep();
    return;
  }

  if (beat.type === 'attack') {
    if (beat.weaponKey === 'bow' || beat.weaponKey === 'longBow') {
      sfx.playArrow();
      return;
    }

    if (beat.weaponKey === 'staff') {
      sfx.playMagic(false);
      return;
    }

    if (beat.weaponKey === 'stormStaff') {
      sfx.playMagic(true);
      return;
    }

    sfx.playSlash(beat.weaponKey === 'axe');
    return;
  }

  if (beat.type === 'block') {
    sfx.playBlock();
    return;
  }

  if (beat.type === 'dodge') {
    sfx.playDodge();
    return;
  }

  if (beat.type === 'ability') {
    sfx.playAbility();
    return;
  }

  if (beat.type === 'damage') {
    sfx.playHit(Boolean(beat.doubled));
    return;
  }

  if (beat.type === 'weapon') {
    sfx.playWeaponBreak();
    return;
  }

  if (beat.type === 'death') {
    sfx.playDeath();
    return;
  }

  if (beat.type === 'winner') {
    sfx.playVictory();
  }
}
