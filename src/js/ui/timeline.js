import { formatNumber } from './formatters.js';
import { buildFighterMaps, mapEventToBeat } from './playback.js';

function calculateLuckRoll(actor, damage, distance, multiplier) {
  const basePower = actor.attack + actor.weaponDamage;
  const ranged = actor.roleKey === 'archer' || actor.roleKey === 'crossbowman';

  if (!(basePower > 0) || (ranged && !(actor.weaponRange > 0))) {
    return null;
  }

  const roll = ranged
    ? (damage / multiplier) * actor.weaponRange / (basePower * distance)
    : (damage / multiplier) * distance / basePower;

  return Number.isNaN(roll) ? null : Number(Math.min(2.5, Math.max(0, roll)).toFixed(2));
}

function isStormBoosted(entry, previousEntry) {
  return previousEntry?.type === 'ability'
    && previousEntry.actor === entry.actor
    && (previousEntry.abilityKind === 'storm' || String(previousEntry.detail || '').toLowerCase().includes('полтора'));
}

function buildAttackTelemetry(entry, actor, target, previousEntry) {
  const hasStorm = isStormBoosted(entry, previousEntry);
  const strike = `${entry.actor} → ${entry.target}`;
  const damage = `урон ${formatNumber(entry.damage)}`;

  if (!actor || !target) {
    return { summary: `${strike}: ${damage}` };
  }

  const rawDistance = Math.abs(actor.position - target.position);
  const multiplier = (entry.doubled ? 2 : 1) * (hasStorm ? 1.5 : 1);
  const luckRoll = calculateLuckRoll(actor, entry.damage, rawDistance === 0 ? 1 : rawDistance, multiplier);
  const summary = `${strike}: ${actor.weaponName}, дистанция ${rawDistance} из ${actor.weaponRange}, ${damage}`
    + (entry.doubled ? ', крит ×2' : '')
    + (hasStorm ? ', шторм ×1.5' : '');

  return { summary, luckRoll };
}

function calculateDefenseThreshold(entry, actor) {
  if (!actor) {
    return null;
  }

  const threshold = entry.type === 'block'
    ? (100 - actor.luck) / 100
    : (100 - actor.agility - actor.speed * 3) / 100;

  return Number.isFinite(threshold) ? Number(threshold.toFixed(2)) : null;
}

function buildDefenseTelemetry(entry, actor) {
  const blocking = entry.type === 'block';
  const luckThreshold = calculateDefenseThreshold(entry, actor);
  const condition = luckThreshold === null ? '' : ` (удача > ${luckThreshold.toFixed(2)})`;
  const verb = blocking ? 'блокирует удар' : 'уклоняется от удара';
  const wear = blocking ? `, ${entry.weapon} −${formatNumber(entry.damage)} прочн.` : '';

  return {
    summary: `${entry.actor} ${verb}${condition}${wear}`,
    luckThreshold,
  };
}

const combatSummaries = {
  ability: (entry) => `${entry.actor} ${entry.detail}`,
  damage: (entry) => `${entry.actor} теряет ${formatNumber(entry.damage)} здоровья, осталось ${formatNumber(entry.life)}`,
  weapon: (entry) => `${entry.actor} меняет «${entry.oldWeapon}» на «${entry.newWeapon}»`,
  death: (entry) => `${entry.actor} выбывает из боя`,
  move: (entry) => `${entry.actor} переходит с клетки ${entry.from} на ${entry.to}`,
};

const flowSummaries = {
  round: (entry) => `Раунд ${entry.round}`,
  start: (entry) => `Бой начался, участников: ${entry.playersCount}`,
  winner: (entry) => (entry.winner ? `Победил ${entry.winner}` : 'Бой завершился вничью'),
};

const summaryBuilders = { ...combatSummaries, ...flowSummaries };

function describeEvent(entry) {
  if (Object.hasOwn(summaryBuilders, entry.type)) {
    return summaryBuilders[entry.type](entry);
  }

  return entry.message || '';
}

function findFighter(name, prevSnapshot, currSnapshot) {
  return currSnapshot?.find((fighter) => fighter.name === name)
    ?? prevSnapshot?.find((fighter) => fighter.name === name);
}

export function buildEventTelemetry(entry, prevSnapshot, currSnapshot, previousEntry) {
  if (!entry) {
    return null;
  }

  const actor = findFighter(entry.actor, prevSnapshot, currSnapshot);
  const telemetry = {
    kind: entry.type,
    summary: '',
    luckRoll: null,
    luckThreshold: null,
  };

  if (entry.type === 'attack') {
    const target = findFighter(entry.target, prevSnapshot, currSnapshot);
    return { ...telemetry, ...buildAttackTelemetry(entry, actor, target, previousEntry) };
  }

  if (entry.type === 'block' || entry.type === 'dodge') {
    return { ...telemetry, ...buildDefenseTelemetry(entry, actor) };
  }

  return { ...telemetry, summary: describeEvent(entry) };
}

function buildTacticalCue(beat, lastAttackActorId) {
  if (!beat || beat.type === 'round' || beat.type === 'winner') {
    return null;
  }

  const responding = beat.type === 'block' || beat.type === 'dodge' || beat.type === 'damage';
  const hasAttacker = responding && lastAttackActorId && lastAttackActorId !== beat.actorId;

  return {
    activeActorId: hasAttacker ? lastAttackActorId : beat.actorId || null,
    targetId: hasAttacker ? beat.actorId || null : beat.targetId || null,
    doubled: Boolean(beat.doubled),
    kind: beat.type,
  };
}

const attackEndTypes = new Set([
  'round',
  'start',
  'winner',
  'block',
  'dodge',
  'death',
]);

function createInitialFrame(snapshot) {
  return {
    index: 0,
    round: 0,
    entry: null,
    snapshot,

    beat: null,
    activeActorId: null,
    targetId: null,
    damagedActorId: null,

    tacticalCue: null,
    telemetry: null,
    logEndIndex: 0,
  };
}

function createFrame(index, round, entry, snapshot, beat, tacticalCue, telemetry) {
  return {
    index,
    round,
    entry,
    snapshot,
    beat,

    activeActorId: tacticalCue?.activeActorId ?? null,
    targetId: tacticalCue?.targetId ?? null,
    damagedActorId: beat?.type === 'damage' ? beat.actorId : null,

    tacticalCue,
    telemetry,
    logEndIndex: index,
  };
}

export function recordBattleTimeline(initialSnapshot, runCapturedBattle) {
  const { winner, rawEvents } = runCapturedBattle();
  const frames = [createInitialFrame(initialSnapshot)];
  const entries = [];
  const beatTracker = { lastAttackDoubled: false, lastAttackTargetId: null };
  let currentRound = 0;
  let lastAttackActorId = null;

  rawEvents.forEach(({ entry, snapshot }, i) => {
    if (entry.type === 'round' && Number.isInteger(entry.round)) {
      currentRound = entry.round;
    }

    const previous = frames[i];
    const beat = mapEventToBeat(entry, snapshot, buildFighterMaps(snapshot), beatTracker);
    const tacticalCue = buildTacticalCue(beat, lastAttackActorId);
    const telemetry = buildEventTelemetry(entry, previous.snapshot, snapshot, previous.entry);

    entries.push(entry);
    frames.push(createFrame(i + 1, currentRound, entry, snapshot, beat, tacticalCue, telemetry));

    if (entry.type === 'attack') {
      lastAttackActorId = beat.actorId;
    } else if (attackEndTypes.has(entry.type)) {
      lastAttackActorId = null;
    }
  });

  return {
    frames,
    entries,
    winner: winner || null,
    totalRounds: currentRound,
  };
}

export function findNextRoundEndIndex(frames, fromIndex) {
  let foundRound = false;

  for (let i = Math.max(0, fromIndex + 1); i < frames.length; i += 1) {
    if (frames[i].entry?.type === 'round') {
      if (foundRound) {
        return i - 1;
      }

      foundRound = true;
    }
  }

  return Math.max(0, frames.length - 1);
}
