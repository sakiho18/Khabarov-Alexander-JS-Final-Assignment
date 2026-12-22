import { createArenaAssetStore } from './assets.js';
import { ROLE_PALETTES } from './roles.js';

const durations = {
  round: 380,
  move: 280,
  attack: 360,
  block: 280,
  dodge: 260,

  ability: 320,
  damage: 320,
  weapon: 360,
  death: 420,
  winner: 650,
};

const braziers = [
  [0.144, 0.331],
  [0.380, 0.360],
  [0.621, 0.361],
  [0.859, 0.329],
];

const depths = [
  1, 4, 0, 5, 2, 3,
];
const rangedWeapons = new Set([
  'staff',
  'bow',
  'longBow',
]);

const tau = Math.PI * 2;
const brass = '#d4a84f';
const gold = '#ffda82';
const ivory = '#efe6d4';
const jade = '#63cdb0';
const crimson = '#ff5767';
const cyan = '#77eaff';
const ink = '#0b0c10';

const laneTop = 0.68;
const laneSpan = 0.14;
const victoryReach = 4;

function clamp(value, lower = 0, upper = 1) {
  return Math.max(lower, Math.min(upper, value));
}

function mix(from, to, phase) {
  return from + (to - from) * phase;
}

function sample(seed) {
  const value = Math.sin(seed * 71.31 + 1.73) * 43758.5453;
  return value - Math.floor(value);
}

function fillRect(ctx, left, top, width, height, color) {
  ctx.fillStyle = color;
  ctx.fillRect(left, top, width, height);
}

function strokePath(ctx, color, weight = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = weight;
  ctx.stroke();
}

function drawEllipse(ctx, centerX, centerY, radius, depth, color, weight = 1) {
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, radius, depth, 0, 0, tau);
  strokePath(ctx, color, weight);
}

function drawGlow(ctx, centerX, centerY, radius, color, ratio = 1) {
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(1, ratio);

  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'transparent');
  fillRect(ctx, -radius, -radius, radius * 2, radius * 2, glow);
  ctx.restore();
}

function drawDiamond(ctx, centerX, centerY, size, color) {
  ctx.beginPath();
  ctx.moveTo(centerX, centerY - size);
  ctx.lineTo(centerX + size * 0.65, centerY);
  ctx.lineTo(centerX, centerY + size);
  ctx.lineTo(centerX - size * 0.65, centerY);
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.fill();
}

function drawLabel(ctx, label, anchorX, anchorY, size, color, width, limit = width * 0.94) {
  ctx.save();
  ctx.font = `700 ${size}px 'Cormorant Garamond', Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.2);
  ctx.strokeStyle = '#07080bef';
  ctx.fillStyle = color;

  const inset = Math.min(width / 2, Math.min(limit, ctx.measureText(label).width) / 2 + 5);
  const left = clamp(anchorX, inset, width - inset);
  const top = Math.max(size, anchorY);
  ctx.strokeText(label, left, top, limit);
  ctx.fillText(label, left, top, limit);
  ctx.restore();
}

function collectLights(imageRect) {
  return braziers.map(([relativeX, relativeY]) => ({
    x: imageRect.x + relativeX * imageRect.width,
    y: imageRect.y + relativeY * imageRect.height,
  }));
}

function fillSlate(ctx, width, height) {
  const slate = ctx.createLinearGradient(0, 0, 0, height);
  slate.addColorStop(0, ink);
  slate.addColorStop(0.58, '#29313b');
  slate.addColorStop(1, '#12151a');
  fillRect(ctx, 0, 0, width, height, slate);
}

function fillMistAndVignette(ctx, width, height) {
  const mist = ctx.createLinearGradient(0, height * 0.52, 0, height * 0.90);
  mist.addColorStop(0, '#9ccacf00');
  mist.addColorStop(0.35, '#9ccacf0d');
  mist.addColorStop(1, '#04071366');
  fillRect(ctx, 0, 0, width, height, mist);

  ctx.scale(width, height);
  const vignette = ctx.createRadialGradient(0.5, 0.5, 0.32, 0.5, 0.5, 0.76);
  vignette.addColorStop(0, '#03050900');
  vignette.addColorStop(1, '#03050994');
  fillRect(ctx, 0, 0, 1, 1, vignette);
}

function createScenery(background, width, height, density) {
  const layer = document.createElement('canvas');
  layer.width = Math.round(width * density);
  layer.height = Math.round(height * density);

  const ctx = layer.getContext('2d');
  ctx.scale(density, density);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const scale = Math.max(width / 1440, height / 810);
  const imageRect = {
    x: (width - 1440 * scale) / 2,
    y: (height - 810 * scale) / 2,
    width: 1440 * scale,
    height: 810 * scale,
  };
  let lights = [];

  if (background.complete && background.naturalWidth) {
    ctx.drawImage(background, imageRect.x, imageRect.y, imageRect.width, imageRect.height);
    lights = collectLights(imageRect);
  } else {
    fillSlate(ctx, width, height);
  }

  fillMistAndVignette(ctx, width, height);
  return { layer, lights };
}

function drawAtmosphere(ctx, scenery, width, height, time) {
  ctx.drawImage(scenery.layer, 0, 0, width, height);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const light of scenery.lights) {
    const pulse = Math.sin(time * 9 + light.x) + Math.cos(time * 14 + light.y);
    const radius = height * (0.125 + pulse * 0.008);
    ctx.globalAlpha = 0.62 + pulse * 0.07;
    drawGlow(ctx, light.x, light.y, radius, '#ff80173d');
    drawGlow(ctx, light.x, light.y, radius * 0.30, '#ffac3950', 1.3);
    drawGlow(ctx, light.x, height * 0.71, radius * 1.25, '#ff98312b', 0.26);
  }

  for (let i = 0; i < 24; i++) {
    const phase = (sample(i) + time * (0.023 + sample(i + 8) * 0.04)) % 1;
    const emberX = width * sample(i + 54) + Math.sin(i + time * 0.95) * height * 0.023;
    const emberY = height * (0.84 - phase * 0.8);
    const size = 0.75 + sample(i + 20) * 1.15;
    ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.74;
    drawGlow(ctx, emberX, emberY, size * 3, '#ff86166a');
    drawDiamond(ctx, emberX, emberY, size, gold);
  }

  ctx.restore();
}

function getDepth(lanes, fighter) {
  return depths[lanes.get(fighter.id) % depths.length] / 5;
}

function getVisibleRoster(roster, frame) {
  if (!frame) {
    return roster;
  }

  return roster.filter((fighter) => fighter.position >= frame.first && fighter.position <= frame.last);
}

function getSceneHeroSize(living, height) {
  if (living.length <= 1) {
    return height * 0.36;
  }

  let maxCrowd = 1;

  for (let i = 0; i < living.length; i += 1) {
    const pos = living[i].position;
    const crowd = living.filter((other) => Math.abs(other.position - pos) <= 1).length;
    maxCrowd = Math.max(maxCrowd, crowd);
  }

  const crowdScale = maxCrowd >= 4 ? Math.max(0.82, 1 - 0.06 * (maxCrowd - 3)) : 1;
  return height * 0.285 * crowdScale;
}

function getActorSize(fighter, depth, sceneHeroSize, height) {
  if (fighter.isDead) {
    return Math.min(sceneHeroSize * 0.72, height * 0.20);
  }

  return sceneHeroSize * mix(0.92, 1.08, depth);
}

function getNeighborPitch(groups, index, lanes, width, height) {
  const { center, members, count } = groups[index];
  let pitch = Math.min(height * 0.35, 1.84 * Math.min(center, width - center) / count);

  for (const neighbor of [groups[index - 1], groups[index + 1]]) {
    if (neighbor) {
      const gap = 2 * Math.abs(center - neighbor.center) / (count + neighbor.count);
      const separation = count === 1 && neighbor.count === 1
        ? Math.abs(getDepth(lanes, members[0]) - getDepth(lanes, neighbor.members[0])) * height * laneSpan
        : 0;
      pitch = Math.min(pitch, gap + Math.min(gap * 0.32, separation * 0.38));
    }
  }

  return pitch;
}

function arrangeGroup(group, pitch, step, lanes, height) {
  const { members, count } = group;

  if (count <= 1) {
    return {
      members,
      pitch,
      columns: count,
    };
  }

  const sorted = [...members].sort((left, right) => getDepth(lanes, left) - getDepth(lanes, right));
  let bestPitch = Math.min(pitch, 0.92 * step / (count - 1));
  let columns = count;

  for (let span = 1; span < count; span++) {
    const offsets = sorted.slice(span).map((fighter, i) => getDepth(lanes, fighter) - getDepth(lanes, sorted[i]));
    const clearance = Math.min(...offsets) * height * laneSpan - 14;
    const candidate = Math.min(clearance / 1.1, 0.92 * step / Math.max(1, span - 1));

    if (candidate > bestPitch * 1.3) {
      bestPitch = candidate;
      columns = span;
    }
  }

  return {
    members: columns < count ? sorted : members,
    pitch: bestPitch,
    columns,
  };
}

function createActor(fighter, lanes, centerX, size, height) {
  return {
    fighter,
    laneIndex: lanes.get(fighter.id),

    x: centerX,
    y: height * (laneTop + laneSpan * getDepth(lanes, fighter)),
    size,
    life: fighter.life,
    magic: fighter.magic,
  };
}

function groupByPosition(visible, positions, lanes, origin, step) {
  return positions.map((position) => {
    const members = visible.filter((fighter) => fighter.position === position);
    members.sort((left, right) => lanes.get(left.id) - lanes.get(right.id));

    return {
      center: origin + position * step,
      members,
      count: members.length,
    };
  });
}

function buildLayout(roster, lanes, width, height, frame = null) {
  const visible = getVisibleRoster(roster, frame);
  const living = visible.filter((fighter) => !fighter.isDead);
  const positions = [...new Set(visible.map((fighter) => fighter.position))].sort((left, right) => left - right);
  const first = frame ? frame.first : (positions[0] ?? 0) - 1;
  const last = frame ? frame.last : (positions.at(-1) ?? 10) + 1;

  const padX = width * 0.06;
  const step = (width - 2 * padX) / (last - first + 1);
  const origin = padX + step / 2 - first * step;
  const groups = groupByPosition(visible, positions, lanes, origin, step);
  const sceneHeroSize = getSceneHeroSize(living, height);
  const actors = new Map();

  groups.forEach((group, index) => {
    const arrangement = arrangeGroup(group, getNeighborPitch(groups, index, lanes, width, height), step, lanes, height);
    const { members, pitch, columns } = arrangement;

    members.forEach((fighter, rank) => {
      const centerX = group.center + (rank % columns - (columns - 1) / 2) * pitch;
      const size = getActorSize(fighter, getDepth(lanes, fighter), sceneHeroSize, height);
      actors.set(fighter.id, createActor(fighter, lanes, centerX, size, height));
    });
  });

  return {
    actors,
    first,
    last,
    origin,
    step,
  };
}

const tweenKeys = [
  'x',
  'y',
  'size',
  'life',
  'magic',
];

function tweenLayout(layout, before, phase) {
  layout.origin = mix(before.origin, layout.origin, phase);
  layout.step = mix(before.step, layout.step, phase);
  layout.first = Math.min(before.first, layout.first);
  layout.last = Math.max(before.last, layout.last);

  for (const [id, actor] of layout.actors) {
    const previous = before.actors.get(id);

    if (previous) {
      for (const key of tweenKeys) {
        actor[key] = mix(previous[key], actor[key], phase);
      }
    }
  }
}

function drawLitCell(ctx, left, step, top, depth, height, selected) {
  const floor = ctx.createLinearGradient(0, height * 0.47, 0, top);
  floor.addColorStop(0, '#d4a84f00');
  floor.addColorStop(0.6, selected ? '#eeb74756' : '#52dbbe25');
  floor.addColorStop(1, selected ? '#ffc25970' : '#dfb3573d');

  fillRect(ctx, left, 0, step, top, floor);
  fillRect(ctx, left, top, step, depth, selected ? '#6d4b20' : '#22413f');
  fillRect(ctx, left, top, step, 2, selected ? gold : jade);
}

function drawDigits(ctx, digits, center, baseline, advance) {
  for (let i = 0; i < digits.length; i++) {
    ctx.fillText(digits[i], center + (i - (digits.length - 1) / 2) * advance, baseline, advance);
  }
}

function drawRulerFrame(ctx, top, depth, start, end) {
  const slate = ctx.createLinearGradient(0, top, 0, top + depth);
  slate.addColorStop(0, '#292d33');
  slate.addColorStop(0.16, '#1e2128');
  slate.addColorStop(1, '#0f1015');

  fillRect(ctx, start, top, end - start, depth, slate);
  fillRect(ctx, start, top, end - start, 1, '#ad925d');
  fillRect(ctx, start, top + depth - 1, end - start, 1, '#726043');
}

function drawRuler(ctx, layout, width, height, focus) {
  const { first, last, step, origin } = layout;
  const top = height * 0.855;
  const depth = height * 0.11;
  const start = width * 0.06;
  const end = width - start;

  ctx.save();
  ctx.beginPath();
  ctx.rect(start, 0, end - start, height);
  ctx.clip();
  drawRulerFrame(ctx, top, depth, start, end);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${clamp(height * 0.04, 12, 21)}px 'IBM Plex Sans', sans-serif`;
  const digitWidth = ctx.measureText('0').width;

  for (let position = first; position <= last; position++) {
    const center = origin + position * step;
    const left = center - step / 2;
    const selected = position === focus?.position;
    const lit = selected || (focus && Math.abs(position - focus.position) <= focus.weaponRange);
    const digits = String(position);

    if (lit) {
      drawLitCell(ctx, left, step, top, depth, height, selected);
    }

    fillRect(ctx, left, top + 1, 1, depth - 2, '#c7a36173');
    fillRect(ctx, left + 1, top + 1, 1, depth - 2, '#05060a99');
    fillRect(ctx, center - 0.5, top + 1, 1, depth * 0.13, lit ? gold : '#c9ae76aa');
    ctx.fillStyle = selected ? '#fff1be' : lit ? '#d4fff2' : ivory;
    drawDigits(ctx, digits, center, top + depth * 0.53, Math.min(digitWidth, step * 0.85 / digits.length));
  }

  fillRect(ctx, end - 1, top, 1, depth, '#a28a59');
  ctx.restore();
}

function drawRing(ctx, actor, time, targeted, doubled, layout, height) {
  const { x: centerX, y: footY, size, fighter } = actor;
  const radius = size * 0.39;
  const color = targeted ? crimson : jade;
  const guide = layout.origin + layout.step * fighter.position;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.moveTo(centerX, footY);
  ctx.lineTo(guide, footY + size * 0.14);
  ctx.lineTo(guide, height * 0.855);
  strokePath(ctx, color + '85');
  drawDiamond(ctx, guide, height * 0.855, 4, targeted && !doubled ? crimson : gold);

  drawGlow(ctx, centerX, footY, radius * 1.24, color + '64', 0.3);
  ctx.translate(centerX, footY);
  ctx.scale(1, 0.28);
  ctx.rotate(time * (targeted ? -0.32 : 0.44));

  if (targeted) {
    ctx.setLineDash([7, 4]);
  }

  drawEllipse(ctx, 0, 0, radius, radius, color, 2);

  if (!targeted || doubled) {
    drawEllipse(ctx, 0, 0, radius * 0.79, radius * 0.79, gold, 1.5);
  }

  if (!targeted) {
    for (let i = 0; i < 24; i++) {
      ctx.rotate(tau / 24);
      drawDiamond(ctx, 0, radius * 0.89, radius * (i % 3 ? 0.057 : 0.155), gold);
    }
  }

  ctx.restore();
}

function drawAim(ctx, active, target, doubled) {
  const start = active.y - active.size * 0.5;
  const end = target.y - target.size * 0.5;
  const deltaX = target.x - active.x;
  const direction = Math.sign(deltaX) || 1;

  const left = active.x + direction * active.size * 0.22;
  const right = target.x - direction * target.size * 0.22;
  const midX = (left + right) / 2 + (Math.abs(deltaX) < 1 ? active.size : 0);
  const midY = Math.max(4, Math.min(start, end) - 0.32 * Math.abs(deltaX) - active.size * 0.32);
  const color = doubled ? '#ff9c6a' : gold;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left, start);
  ctx.quadraticCurveTo(midX, midY, right, end);
  strokePath(ctx, '#100b0b99', 3);
  ctx.globalCompositeOperation = 'lighter';
  ctx.setLineDash([6, 5]);
  strokePath(ctx, color + '69', 4);
  strokePath(ctx, color, 1.5);

  ctx.translate(right, end);
  ctx.rotate(Math.atan2(end - midY, right - midX));
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.lineTo(-9, -4.5);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-9, 4.5);

  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function findNearestOpponent(actor, actors, width) {
  let opponent = null;
  let distance = Infinity;

  for (const other of actors.values()) {
    if (other === actor || other.fighter.isDead) {
      continue;
    }

    const gap = Math.abs(other.x - actor.x);
    const inward = Math.abs(other.x - width / 2) < Math.abs(actor.x - width / 2);

    if (gap < distance - 0.01 || (Math.abs(distance - gap) < 0.01 && inward)) {
      distance = gap;
      opponent = other;
    }
  }

  return opponent;
}

function getDirection(actor, actors, cue, beat, previousDirection, width) {
  const id = actor.fighter.id;

  if (beat?.type === 'move' && beat.actorId === id) {
    return Math.sign(beat.to - beat.from) || previousDirection || 1;
  }

  const opponentId = id === cue?.activeActorId ? cue.targetId : id === cue?.targetId ? cue.activeActorId : null;
  const cuedOpponent = actors.get(opponentId);

  if (cuedOpponent && cuedOpponent !== actor && Math.abs(cuedOpponent.x - actor.x) > 4) {
    return cuedOpponent.x < actor.x ? -1 : 1;
  }

  const nearest = findNearestOpponent(actor, actors, width);
  const delta = nearest ? nearest.x - actor.x : width / 2 - actor.x;

  if (previousDirection && Math.abs(delta) <= 24) {
    return previousDirection;
  }

  return delta < 0 ? -1 : 1;
}

function resolveActorPose(actor, beat, phase, reduced) {
  if (!beat || actor.fighter.isDead || actor.fighter.id !== beat.actorId) {
    return 'idle';
  }

  if (beat.type === 'attack' && (reduced || (phase >= 0.16 && phase <= 0.90))) {
    return 'attack';
  }

  if (beat.type === 'ability' && beat.auraType === 'storm' && (reduced || (phase >= 0.12 && phase <= 0.88))) {
    return 'attack';
  }

  return 'idle';
}

function applyMovePose(actor, phase, pulse) {
  actor.y -= actor.size * (0.055 * pulse + 0.03 * Math.abs(Math.sin(phase * tau)));
  actor.angle += 0.035 * Math.sin(phase * tau);
}

function applyAttackPose(actor, phase) {
  if (phase < 0.16) {
    const wind = Math.sin(Math.PI * (phase / 0.16));
    actor.x -= actor.facing * actor.size * 0.055 * wind;
    actor.scaleY *= 1 - 0.05 * wind;
    actor.scaleX *= 1 + 0.03 * wind;
    actor.angle -= 0.05 * wind;
    return;
  }

  const strike = clamp((phase - 0.16) / 0.74);
  const lunge = Math.sin(Math.PI * strike);
  actor.x += actor.facing * actor.size * 0.14 * lunge;
  actor.angle += 0.045 * lunge;
  actor.attackTrail = phase <= 0.52 ? Math.sin(Math.PI * clamp((phase - 0.16) / 0.36)) * 0.65 : 0;
}

function applyBlockPose(actor, phase, pulse) {
  actor.scaleY *= 1 - 0.07 * pulse;
  actor.scaleX *= 1 + 0.04 * pulse;
  actor.x -= actor.facing * actor.size * 0.05 * pulse;
}

function applyDodgePose(actor, phase, pulse) {
  actor.x -= actor.facing * actor.size * pulse * 0.31;
  actor.y -= actor.size * pulse * 0.08;
  actor.angle -= pulse * 0.13;
}

function applyDamagePose(actor, phase, pulse) {
  actor.flash = Math.max(0, 1 - phase * 1.8);
  actor.x += actor.size * (-actor.facing * pulse * 0.105 + 0.023 * Math.sin(phase * 41) * (1 - phase));
  actor.angle -= pulse * 0.08;
}

const poseHandlers = {
  move: applyMovePose,
  attack: applyAttackPose,
  block: applyBlockPose,
  dodge: applyDodgePose,
  damage: applyDamagePose,
};

function applyPose(actor, beat, phase, time, width) {
  const { size, fighter, laneIndex } = actor;
  const pose = beat?.actorId === fighter.id ? beat.type : 'idle';
  const pulse = Math.sin(phase * Math.PI);
  const breath = fighter.isDead ? 0 : 0.016 * Math.sin(time * 2.4 + laneIndex);
  const fallen = fighter.isDead ? (pose === 'damage' ? phase : 1) : 0;
  const pivotArc = actor.pivotArc || 0;

  actor.scaleX = (1 - 0.55 * breath) * (1 - 0.22 * fallen) * (1 + 0.025 * pivotArc);
  actor.scaleY = (1 + breath) * (1 - 0.38 * fallen) * (1 - 0.065 * pivotArc);
  actor.y -= size * 0.024 * pivotArc;
  actor.angle = -0.42 * fallen + 0.06 * pivotArc;
  actor.opacity = 1 - fallen * 0.66;
  actor.flash = 0;
  actor.attackTrail = 0;

  if (Object.hasOwn(poseHandlers, pose)) {
    poseHandlers[pose](actor, phase, pulse);
  }

  const inset = Math.min(width / 2, size * (0.5 + Math.abs(actor.angle) * 0.31));
  actor.x = clamp(actor.x, inset, width - inset);
  actor.head = actor.y - size * actor.scaleY * 0.96;
}

const crimsonSprites = new WeakMap();
const ivorySprites = new WeakMap();
const fallenSprites = new WeakMap();

const tintCaches = {
  crimson: {
    cache: crimsonSprites,
    fill: '#f52340c9',
  },
  ivory: {
    cache: ivorySprites,
    fill: '#fff2d6c8',
  },
  fallen: {
    cache: fallenSprites,
    fill: null,
  },
};

function getTintedSprite(image, mode = 'crimson') {
  const entry = tintCaches[mode] || tintCaches.crimson;

  if (!entry.cache.has(image)) {
    const layer = document.createElement('canvas');
    layer.width = image.naturalWidth;
    layer.height = image.naturalHeight;

    const ctx = layer.getContext('2d');

    if (mode === 'fallen') {
      ctx.filter = 'grayscale(90%) brightness(70%)';
    }

    ctx.drawImage(image, 0, 0);

    if (entry.fill) {
      ctx.globalCompositeOperation = 'source-atop';
      fillRect(ctx, 0, 0, layer.width, layer.height, entry.fill);
    }

    entry.cache.set(image, layer);
  }

  return entry.cache.get(image);
}

function drawFighter(ctx, actor, image, ghost) {
  if (!image.complete || !image.naturalWidth) {
    return;
  }

  const { x: centerX, y: footY, size, fighter, facing, flash } = actor;
  const top = -size * 368 / 384;
  ctx.save();
  ctx.translate(centerX, footY);
  ctx.scale(facing * actor.scaleX, actor.scaleY);
  ctx.rotate(actor.angle);

  if (ghost) {
    for (let i = 2; i > 0; i--) {
      ctx.globalAlpha = ghost * (3 - i) * 0.16;
      ctx.drawImage(image, -size / 2 + i * ghost * size * 0.15, top, size, size);
    }
  }

  const sprite = fighter.isDead && !flash ? getTintedSprite(image, 'fallen') : image;
  ctx.globalAlpha = actor.opacity;
  ctx.drawImage(sprite, -size / 2, top, size, size);

  if (flash) {
    ctx.globalAlpha = flash;
    const tintMode = flash > 0.72 ? 'ivory' : 'crimson';
    ctx.drawImage(getTintedSprite(image, tintMode), -size / 2, top, size, size);
  }

  ctx.restore();
}

function drawActiveMarker(ctx, markerX, markerY) {
  drawDiamond(ctx, markerX, markerY, 8, ink);
  drawDiamond(ctx, markerX, markerY, 6, gold);
  drawDiamond(ctx, markerX, markerY, 3, '#996021');
}

function drawHud(ctx, actor, focus, active, width, time) {
  const { fighter, x: centerX, y: footY, size, head } = actor;

  if (fighter.isDead) {
    return;
  }

  const accent = ROLE_PALETTES[fighter.roleKey]?.accent ?? brass;
  const span = Math.min(size * 0.68, clamp(size * 0.49, 37, 84));
  const left = centerX - span / 2;
  const top = head - 11;
  const unit = clamp(size * 0.021, 1.6, 3.8);
  const healthRatio = clamp(actor.life / (fighter.initLife || 1));
  const manaRatio = clamp(actor.magic / (fighter.initMagic || 1));

  fillRect(ctx, left - 2, top - 2, span + 4, unit * 2 + 5, '#06070afb');
  fillRect(ctx, left, top, span, unit, '#481c20');
  fillRect(ctx, left, top, span * healthRatio, unit, healthRatio < 0.3 ? '#ff4b3b' : '#dc5253');
  fillRect(ctx, left, top + unit + 1, span, unit, '#172643');
  fillRect(ctx, left, top + unit + 1, span * manaRatio, unit, '#609ce7');
  drawDiamond(ctx, left - 3, top + unit, unit + 2.5, brass);
  drawDiamond(ctx, left - 3, top + unit, unit + 0.6, accent);

  if (focus || active) {
    const font = clamp(size * 0.143, 13, 23);
    drawLabel(ctx, fighter.name, centerX, top - font * 0.82, font, focus ? gold : ivory, width, Math.min(width * 0.55, font * 9));

    if (active) {
      drawActiveMarker(ctx, centerX, Math.max(8, top - font * 1.65 - 6 + Math.sin(time * 3) * 1.7));
    }
  }

  if (fighter.roleKey !== 'player' && (fighter.weaponKey === 'knife' || fighter.weaponKey === 'arm')) {
    const knife = fighter.weaponKey === 'knife';
    const font = clamp(size * 0.11, 12, 16);
    drawLabel(ctx, knife ? 'Нож' : 'Рука', centerX, footY + font * 0.65, font, knife ? gold : '#bfceda', width, size);
  }
}

function drawDust(ctx, actor, phase, direction) {
  const { x: originX, y: originY, size } = actor;
  ctx.save();
  ctx.globalAlpha = Math.sin(phase * Math.PI);

  for (let i = 0; i < 9; i++) {
    const drift = (sample(i) + phase * 1.6) % 1;
    const left = originX - direction * drift * size * 0.59;
    drawGlow(ctx, left, originY - drift * size * sample(i + 5) * 0.17, size * (0.09 + drift * 0.09), '#dbb58644', 0.61);
  }

  ctx.restore();
}

function drawSpirit(ctx, spiritX, spiritY, size, tint) {
  drawGlow(ctx, spiritX, spiritY, size * 0.065, '#5dffd7ae');
  drawDiamond(ctx, spiritX, spiritY, 3, tint);
}

function drawShard(ctx, shardX, shardY, angle, size, tint) {
  ctx.save();
  ctx.translate(shardX, shardY);
  ctx.rotate(angle);
  drawDiamond(ctx, 0, 0, size, tint);
  ctx.restore();
}

function drawSpark(ctx, originX, originY, offsetX, offsetY, tint, weight) {
  ctx.beginPath();
  ctx.moveTo(originX + offsetX, originY + offsetY);
  ctx.lineTo(originX + offsetX * 0.78, originY + offsetY * 0.78);
  strokePath(ctx, tint, weight);
}

function drawBurst(ctx, originX, originY, size, phase, kind, color) {
  ctx.save();
  ctx.globalAlpha *= 1 - phase;

  for (let i = 0; i < 22; i++) {
    const angle = kind === 'block' ? (sample(i) - 0.5) * 2.8 : i * 2.4;
    const distance = (0.17 + sample(i + 11) * 0.57) * phase * size;
    const offsetX = Math.cos(angle) * distance;
    const offsetY = kind === 'death' ? -distance * 1.65 : Math.sin(angle) * distance + phase ** 2 * size * 0.27;
    const tint = i % 3 ? color : kind === 'weapon' ? gold : ivory;

    if (kind === 'death') {
      drawSpirit(ctx, originX + offsetX * 0.53, originY + offsetY, size, tint);
    } else if (kind === 'weapon') {
      drawShard(ctx, originX + offsetX, originY + offsetY, angle + phase * i, size * (0.02 + sample(i) * 0.065), tint);
    } else {
      drawSpark(ctx, originX, originY, offsetX, offsetY, tint, 1 + sample(i));
    }
  }

  ctx.restore();
}

function drawCrescent(ctx, radius, angle, color, heavy) {
  ctx.save();
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-radius, 0);
  ctx.quadraticCurveTo(0, -radius * 0.78, radius, 0);
  ctx.quadraticCurveTo(0, -radius * (heavy ? 0.37 : 0.53), -radius, 0);

  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 9;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-radius, 0);
  ctx.quadraticCurveTo(0, -radius * 0.78, radius, 0);
  strokePath(ctx, ivory, heavy ? 3 : 1.6);
  ctx.restore();
}

function getArcHeight(path, progress) {
  return mix(path.startY, path.endY, progress) - Math.sin(Math.PI * progress) * path.lift;
}

function drawProjectileTrail(ctx, path, size, magic, color) {
  ctx.save();

  for (let i = 1; i < 17; i++) {
    const trailPhase = Math.max(0, path.progress - i * 0.014);
    const left = mix(path.startX, path.endX, trailPhase);
    const top = getArcHeight(path, trailPhase);
    ctx.globalAlpha = (1 - i / 17) * 0.62;
    drawGlow(ctx, left, top, size * (magic ? 0.085 : 0.033), color);
    drawDiamond(ctx, left, top + Math.sin(i * 35) * i * 0.59, 1.7, ivory);
  }

  ctx.restore();
}

function drawOrb(ctx, size, phase, color) {
  drawGlow(ctx, 0, 0, size * 0.23, color);
  drawGlow(ctx, 0, 0, size * 0.11, '#bdeeff');

  for (let i = 0; i < 3; i++) {
    ctx.rotate(i + phase * 7);
    drawEllipse(ctx, 0, 0, size * 0.14, size * 0.05, cyan);
  }
}

function drawArrow(ctx, size, color) {
  ctx.shadowBlur = 9;
  ctx.shadowColor = color;
  fillRect(ctx, -size * 0.28, -1.2, size * 0.28, 2.4, color);

  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-8, -5);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 5);
  ctx.fillStyle = ivory;
  ctx.fill();
}

function drawProjectile(ctx, actor, target, key, phase) {
  const magic = key === 'staff';
  const color = magic ? '#487cff' : key === 'bow' ? gold : '#49edda';
  const size = actor.size;
  const startX = actor.x + actor.facing * size * 0.19;

  const path = {
    startX,
    startY: actor.y - size * 0.57,
    endX: target.x,
    endY: target.y - target.size * 0.51,
    lift: Math.abs(target.x - startX) * (key === 'longBow' ? 0.09 : 0.25),
    progress: clamp(phase / 0.55),
  };

  const headX = mix(path.startX, path.endX, path.progress);
  const headY = getArcHeight(path, path.progress);

  drawProjectileTrail(ctx, path, size, magic, color);
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(Math.atan2(path.endY - path.startY - Math.PI * path.lift * Math.cos(Math.PI * path.progress), path.endX - path.startX));

  if (magic) {
    drawOrb(ctx, size, phase, color);
  } else {
    drawArrow(ctx, size, color);
  }

  ctx.restore();
}

function drawBolt(ctx, fromX, fromY, toX, toY, jitter, seed, color) {
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);

  for (let i = 1; i < 12; i++) {
    const offset = (sample(seed + i) - 0.5) * jitter;
    ctx.lineTo(mix(fromX, toX, i / 12) + offset, mix(fromY, toY, i / 12) - offset * 0.35);
  }

  ctx.lineTo(toX, toY);
  strokePath(ctx, color + '42', 7);
  strokePath(ctx, color, 2.1);
  strokePath(ctx, '#ffffff', 0.8);
}

function drawLightning(ctx, target, phase, width, height) {
  const { x: strikeX, y: footY, size } = target;
  const seed = Math.floor(phase * 26);
  const start = strikeX + (sample(seed) - 0.5) * size;
  const middle = footY * 0.43;
  const top = mix(-10, footY, clamp((phase - 0.36) / 0.19));
  drawBolt(ctx, start, -10, strikeX, Math.min(top, middle), size * 0.32, seed, cyan);

  if (top > middle) {
    drawBolt(ctx, strikeX, middle, strikeX, top, size * 0.31, seed + 9, cyan);

    for (const sign of [-1, 1]) {
      drawBolt(ctx, strikeX, middle, strikeX + size * 0.57 * sign, top * 0.9, size * 0.22, seed + sign, '#7dbbff');
    }
  }

  ctx.globalAlpha *= clamp(1 - Math.abs(phase - 0.55) * 6);
  fillRect(ctx, 0, 0, width, height, '#39ceff34');
  drawGlow(ctx, strikeX, footY - size * 0.4, size * 0.85, '#5ddfffbb');
  drawEllipse(ctx, strikeX, footY, size * phase, size * phase * 0.28, cyan, 2);
}

function drawSlash(ctx, actor, target, beat, phase) {
  const axe = beat.weaponKey === 'axe';
  const arc = (phase - 0.55) * 1.42;
  const radius = target.size * (axe ? 0.65 : 0.56) * clamp((phase - 0.23) * 4);
  ctx.translate(target.x, target.y - target.size * 0.41);
  ctx.scale(actor.facing, 1);
  drawCrescent(ctx, radius, 0.73 + arc, beat.doubled ? crimson : axe ? '#ffa431' : '#9ad9ff', axe);

  if (beat.doubled) {
    drawCrescent(ctx, radius, -0.73 - arc, gold, true);
  }
}

function drawWeaponTrail(ctx, actor, target, beat, phase, width, height) {
  if (beat.weaponKey === 'stormStaff') {
    drawLightning(ctx, target, phase, width, height);
    return;
  }

  if (rangedWeapons.has(beat.weaponKey)) {
    if (phase <= 0.56) {
      drawProjectile(ctx, actor, target, beat.weaponKey, phase);
    }

    return;
  }

  if (phase > 0.23) {
    drawSlash(ctx, actor, target, beat, phase);
  }
}

function drawAttack(ctx, actor, target, beat, phase, width, height) {
  const impactX = target.x;
  const impactY = target.y - target.size * 0.51;
  const impact = clamp((phase - 0.50) * 2);
  const magic = beat.weaponKey === 'stormStaff' || beat.weaponKey === 'staff';

  ctx.save();
  ctx.globalAlpha = clamp((1 - phase) * 3) * (beat.doubled ? 0.72 : 0.93);
  drawWeaponTrail(ctx, actor, target, beat, phase, width, height);
  ctx.restore();

  if (impact > 0) {
    drawGlow(ctx, impactX, impactY, target.size * 0.45 * (1 - impact), magic ? '#60dfffdb' : '#ffba5ed6');
    drawBurst(ctx, impactX, impactY, target.size, impact, 'hit', magic ? cyan : '#ffae45');
  }
}

function traceHexagon(ctx, centerX, centerY, radius) {
  ctx.beginPath();

  for (let i = 0; i < 6; i++) {
    const angle = i * tau / 6;
    ctx.lineTo(centerX + Math.sin(angle) * radius, centerY - Math.cos(angle) * radius);
  }

  ctx.closePath();
}

function drawManaShield(ctx, radius) {
  drawGlow(ctx, 0, 0, radius, '#286aff55');
  traceHexagon(ctx, 0, 0, radius);
  ctx.fillStyle = '#207eff38';
  ctx.fill();
  strokePath(ctx, cyan, 2);
  ctx.clip();

  for (let row = -4; row <= 4; row++) {
    for (let col = -4; col <= 4; col++) {
      const left = (col + (row % 2) / 2) * radius * Math.sqrt(3) / 5;
      traceHexagon(ctx, left, row * radius * 0.3, radius / 5);
      strokePath(ctx, '#67bcff59', 0.75);
    }
  }
}

function drawIronAura(ctx, size, phase) {
  ctx.translate(0, size * 0.43);
  drawGlow(ctx, 0, 0, size, '#ffbb5299', 0.48);
  drawEllipse(ctx, 0, 0, size * phase, size * phase * 0.31, gold, 3);
  drawEllipse(ctx, 0, 0, size * phase * 0.84, size * phase * 0.26, ivory);
  drawBurst(ctx, 0, 0, size, phase, 'iron', gold);
}

function drawStormAura(ctx, size, radius, phase) {
  drawGlow(ctx, 0, 0, size * 0.72, '#8238ff85');

  for (let i = 0; i < 9; i++) {
    const angle = i * 1.29 + phase * tau;
    const top = size * (0.47 - i * 0.106);
    const left = Math.cos(angle) * radius;
    drawBolt(ctx, left, top, Math.cos(angle + 1.29) * radius, top - size * 0.106,
      size * 0.17, i + Math.floor(phase * 16), i % 2 ? '#b675ff' : cyan);
  }
}

function drawAbility(ctx, actor, kind, phase) {
  const radius = actor.size * 0.56;
  ctx.translate(actor.x, actor.y - actor.size * 0.45);
  ctx.globalAlpha = Math.sin(phase * Math.PI);

  if (kind === 'mana') {
    drawManaShield(ctx, radius);
  } else if (kind === 'iron') {
    drawIronAura(ctx, actor.size, phase);
  } else {
    drawStormAura(ctx, actor.size, radius, phase);
  }
}

function drawBlock(ctx, actor, phase) {
  const { x: centerX, y: footY, size, facing } = actor;
  ctx.translate(centerX + facing * size * 0.25, footY - size * 0.48);
  ctx.scale(facing, 1);
  drawGlow(ctx, 0, 0, size * 0.47, '#ffbf5180');

  ctx.beginPath();
  ctx.moveTo(0, -size * 0.29);
  ctx.lineTo(size * 0.17, -size * 0.2);
  ctx.quadraticCurveTo(size * 0.17, size * 0.17, 0, size * 0.3);
  ctx.quadraticCurveTo(-size * 0.17, size * 0.17, -size * 0.17, -size * 0.2);
  ctx.closePath();

  ctx.fillStyle = '#e5992548';
  ctx.fill();
  strokePath(ctx, gold, 2.5);
  drawDiamond(ctx, 0, 0, size * 0.09, ivory);
  drawBurst(ctx, size * 0.16, 0, size, phase, 'block', gold);
}

function drawVictoryCone(ctx, centerX, footY, size) {
  const coneWidth = Math.max(120, size * 1.1);
  const cone = ctx.createLinearGradient(centerX - coneWidth, 0, centerX + coneWidth, 0);
  cone.addColorStop(0, '#ffd97a00');
  cone.addColorStop(0.5, '#ffefab28');
  cone.addColorStop(1, '#ffd97a00');

  const verticalFade = ctx.createLinearGradient(0, 0, 0, footY + 24);
  verticalFade.addColorStop(0, '#ffefab24');
  verticalFade.addColorStop(0.55, '#ffd47614');
  verticalFade.addColorStop(1, '#ffc54200');

  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(centerX - coneWidth * 0.42, 0);
  ctx.lineTo(centerX + coneWidth * 0.42, 0);
  ctx.lineTo(centerX + coneWidth, footY + 24);
  ctx.lineTo(centerX - coneWidth, footY + 24);
  ctx.closePath();

  ctx.fill();
  ctx.fillStyle = verticalFade;
  ctx.fill();
}

function drawVictoryBeams(ctx, centerX, footY, size, time) {
  for (let i = -2; i <= 2; i++) {
    const start = centerX + size * (i * 0.22 + 0.08 * Math.sin(time * 0.8 + i));
    const spread = size * (0.28 + i * 0.09);
    const beam = ctx.createLinearGradient(0, 0, 0, footY);
    beam.addColorStop(0, '#ffefab1e');
    beam.addColorStop(1, '#ffc54200');
    ctx.fillStyle = beam;

    ctx.beginPath();
    ctx.moveTo(start - size * 0.07, 0);
    ctx.lineTo(start + size * 0.07, 0);
    ctx.lineTo(centerX + spread + size * 0.14, footY);
    ctx.lineTo(centerX + spread - size * 0.14, footY);
    ctx.closePath();
    ctx.fill();
  }
}

function drawVictorySparkles(ctx, width, height, time) {
  for (let i = 0; i < 48; i++) {
    const drift = (sample(i) + time * (0.055 + sample(i + 11) * 0.08)) % 1;
    const left = width * sample(i + 24) + Math.cos(i + time) * 15;
    ctx.globalAlpha = 1 - drift;
    drawDiamond(ctx, left, drift * height, 1 + sample(3 * i) * 3, gold);
  }
}

function drawCrown(ctx, crownX, crownY) {
  ctx.globalAlpha = 1;
  ctx.translate(crownX, crownY);

  ctx.beginPath();
  ctx.moveTo(-14, 8);
  ctx.lineTo(-19, -9);
  ctx.lineTo(-8, -1);
  ctx.lineTo(0, -14);
  ctx.lineTo(8, -1);
  ctx.lineTo(19, -9);
  ctx.lineTo(14, 8);
  ctx.closePath();

  strokePath(ctx, gold, 2);
  fillRect(ctx, -13, 11, 26, 1.5, ivory);
  drawDiamond(ctx, 0, -2, 4, ivory);
  drawDiamond(ctx, 0, -14, 3, gold);
}

function drawVictory(ctx, actor, width, height, time) {
  const { x: centerX, y: footY, size, head } = actor;
  const crownY = Math.max(24, head - 42 + Math.sin(time * 2.4) * 4);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawVictoryCone(ctx, centerX, footY, size);
  drawVictoryBeams(ctx, centerX, footY, size, time);

  drawGlow(ctx, centerX, footY - size * 0.45, size * 0.95, '#ffd47640');
  drawGlow(ctx, centerX, crownY, 38, '#ffc83166');
  drawVictorySparkles(ctx, width, height, time);
  drawCrown(ctx, centerX, crownY);
  ctx.restore();
}

function drawRound(ctx, round, width, height, phase) {
  const ribbonY = height * 0.155;
  const inset = width * 0.23;
  const depth = height * 0.10;
  ctx.save();
  ctx.globalAlpha = clamp(Math.min(phase, 1 - phase) * 7);

  const ribbon = ctx.createLinearGradient(inset, 0, width - inset, 0);
  ribbon.addColorStop(0, '#0b0c1000');
  ribbon.addColorStop(0.26, '#0b0c10ef');
  ribbon.addColorStop(0.74, '#0b0c10ef');
  ribbon.addColorStop(1, '#0b0c1000');
  fillRect(ctx, inset, ribbonY - depth / 2, width - inset * 2, depth, ribbon);

  for (const sign of [-1, 1]) {
    fillRect(ctx, width * 0.32, ribbonY + sign * depth / 2, width * 0.36, 1, brass);
    drawDiamond(ctx, width * (0.5 + sign * 0.18), ribbonY, 4, gold);
  }

  drawLabel(ctx, 'РАУНД ' + round, width / 2, ribbonY, depth * 0.58, ivory, width, width * 0.30);
  ctx.restore();
}

const staticPopups = {
  block: ['БЛОК', gold],
  dodge: ['УКЛОНЕНИЕ', cyan],
  death: ['ПОВЕРЖЕН', '#ff8482'],
};

function getPopup(beat) {
  if (beat.type === 'damage') {
    return ['−' + Number(beat.damage).toFixed(1), beat.doubled ? gold : '#ff8482'];
  }

  if (beat.type === 'weapon') {
    return ['СЛОМАНО → ' + String(beat.newWeapon).toUpperCase(), '#ffcd95'];
  }

  if (beat.type === 'ability') {
    return [beat.label || 'УМЕНИЕ', beat.auraType === 'iron' ? gold : cyan];
  }

  return Object.hasOwn(staticPopups, beat.type) ? staticPopups[beat.type] : null;
}

function drawBeatEffect(ctx, beat, actor, target, phase, width, height) {
  const { x: actorX, y: footY, size, facing } = actor;

  if (beat.type === 'attack' && target) {
    drawAttack(ctx, actor, target, beat, phase, width, height);
  } else if (beat.type === 'ability') {
    drawAbility(ctx, actor, beat.auraType, phase);
  } else if (beat.type === 'block') {
    drawBlock(ctx, actor, phase);
  }

  if (beat.type === 'weapon') {
    drawBurst(ctx, actorX + size * facing * 0.19, footY - size * 0.55, size, phase, 'weapon', '#b7cde5');
  } else if (beat.type === 'death') {
    drawBurst(ctx, actorX, footY - size * 0.33, size, phase, 'death', jade);
  }
}

function drawPopup(ctx, beat, actor, phase, width, height) {
  const popup = getPopup(beat);

  if (!popup) {
    return;
  }

  const font = clamp(height * (beat.type === 'damage' ? 0.076 : 0.055), 15, 36);
  const critical = beat.type === 'damage' && beat.doubled;
  const top = Math.max(font * (critical ? 2 : 1), actor.y - actor.size - 48 - font * (1 + phase * 1.4));
  ctx.save();
  ctx.globalAlpha = clamp((1 - phase) * 5);
  drawLabel(ctx, popup[0], actor.x, top, font, popup[1], width);

  if (critical) {
    drawLabel(ctx, 'КРИТ ×2!', actor.x, top - font, font * 0.72, gold, width);
  }

  ctx.restore();
}

function drawEffects(ctx, beat, actors, phase, width, height) {
  if (beat.type === 'round') {
    drawRound(ctx, beat.round, width, height, phase);
    return;
  }

  const actor = actors.get(beat.actorId);

  if (!actor) {
    return;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = clamp((1 - phase) * 4);
  drawBeatEffect(ctx, beat, actor, actors.get(beat.targetId), phase, width, height);
  ctx.restore();
  drawPopup(ctx, beat, actor, phase, width, height);
}

function buildBeatCue(beat, cue) {
  if (beat.actorId === null || beat.actorId === undefined) {
    return null;
  }

  if (cue?.kind === beat.type && cue.targetId === beat.actorId && beat.type !== 'attack') {
    return cue;
  }

  return {
    activeActorId: beat.actorId,
    targetId: beat.targetId ?? null,
    doubled: Boolean(beat.doubled),
    kind: beat.type,
  };
}

function isHeavyHit(beat) {
  return (beat?.type === 'damage' || beat?.type === 'attack') &&
    (beat.doubled || beat.damage >= 25 || beat.weaponKey === 'axe' || beat.weaponKey === 'stormStaff');
}

function getPhase(beat, progress) {
  if (!isHeavyHit(beat)) {
    return progress;
  }

  const impact = beat.type === 'attack' ? 0.55 : 0.14;
  const elapsed = progress - impact * 0.88;
  return (progress - clamp(elapsed, 0, 0.12)) / 0.88;
}

function applyShake(ctx, beat, progress, width, height) {
  const start = (beat.type === 'attack' ? 0.55 : 0.14) * 0.88;
  const phase = clamp((progress - start) / (1 - start));
  const strength = Math.min(5, height * 0.012) * (1 - phase);
  fillRect(ctx, 0, 0, width, height, ink);
  ctx.translate(strength * Math.sin(phase * 32), strength * 0.52 * Math.sin(phase * 47));
}

export class ArenaCanvasRenderer {
  #roster = [];
  #actors = [];
  #laneMap = new Map();
  #turns = new Map();

  #pending = null;
  #focus = null;
  #hover = null;
  #champion = null;
  #tacticalCue = null;

  #destroyed = false;
  #scenery = null;
  #frame = null;

  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;
    this.motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

    this.resize = () => this.#resize();
    this.move = (event) => this.#setHover(this.#hit(event));
    this.leave = () => this.#setHover(null);
    this.click = (event) => callbacks.onSelectFighter?.(this.#hit(event));
    this.tick = (now) => {
      this.#frame = null;
      this.#draw(now);
    };
    this.redraw = () => this.#draw(performance.now());

    this.assets = createArenaAssetStore(() => {
      this.#scenery = null;
      this.redraw();
    });

    canvas.addEventListener('mousemove', this.move);
    canvas.addEventListener('mouseleave', this.leave);
    canvas.addEventListener('click', this.click);
    window.addEventListener('resize', this.resize);
    this.motion?.addEventListener?.('change', this.redraw);

    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(this.resize);
      this.observer.observe(canvas);
    }

    this.resize();
  }

  #resize() {
    const bounds = this.canvas.getBoundingClientRect();
    this.density = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(bounds.width * this.density));
    const height = Math.max(1, Math.round(bounds.height * this.density));

    if (width !== this.canvas.width || height !== this.canvas.height || !this.#scenery) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.ctx.setTransform(this.density, 0, 0, this.density, 0, 0);
      this.ctx.imageSmoothingEnabled = true;
      this.ctx.imageSmoothingQuality = 'high';

      this.#scenery = null;
      this.redraw();
    }
  }

  #setHover(id) {
    if (id !== this.#hover) {
      this.#hover = id;
      this.canvas.style.cursor = id === null ? '' : 'pointer';
      this.callbacks.onHoverFighter?.(id);
      this.redraw();
    }
  }

  #hit(event) {
    const bounds = this.canvas.getBoundingClientRect();
    const pointerX = event.clientX - bounds.left;
    const pointerY = event.clientY - bounds.top;

    for (let i = this.#actors.length - 1; i >= 0; i--) {
      const actor = this.#actors[i];
      const withinX = Math.abs(pointerX - actor.x) <= actor.size * 0.46;

      if (withinX && pointerY >= actor.head - 12 && pointerY <= actor.y + 5) {
        return actor.fighter.id;
      }
    }

    return null;
  }

  #updateRoster(snapshot) {
    const ids = new Set(snapshot.map((fighter) => fighter.id));

    for (const id of this.#laneMap.keys()) {
      if (!ids.has(id)) {
        this.#laneMap.delete(id);
        this.#turns.delete(id);
      }
    }

    const used = new Set(this.#laneMap.values());
    let index = 0;

    for (const { id } of snapshot) {
      if (!this.#laneMap.has(id)) {
        while (used.has(index)) {
          index++;
        }

        this.#laneMap.set(id, index);
        used.add(index);
      }
    }

    this.#roster = snapshot;

    if (this.#hover !== null && !ids.has(this.#hover)) {
      this.#setHover(null);
    }
  }

  #turnActor(actor, actors, cue, beat, time, width, reduced) {
    const { id, isDead } = actor.fighter;
    const previous = this.#turns.get(id);
    const prevDirection = previous?.direction ?? 0;
    const direction = isDead && previous
      ? previous.direction
      : getDirection(actor, actors, cue, beat, prevDirection, width);
    const start = previous?.direction === direction ? previous.start : previous ? time : time - 1;
    const pivot = reduced ? 1 : clamp((time - start) / 0.16);

    actor.facing = direction;
    actor.pivotArc = pivot < 1 ? Math.sin(Math.PI * pivot) : 0;
    actor.pivotPhase = pivot < 1 ? pivot : 0;
    this.#turns.set(id, { direction, start });
  }

  #prepareActors(layout, cue, beat, phase, time, width, reduced) {
    const { actors } = layout;
    this.#actors = [...actors.values()].sort((lower, upper) => lower.y - upper.y);

    for (const actor of this.#actors) {
      this.#turnActor(actor, actors, cue, beat, time, width, reduced);
    }

    for (const actor of this.#actors) {
      applyPose(actor, reduced ? null : beat, phase, time, width);
    }
  }

  #getVictoryFrame() {
    const living = this.#roster.filter((fighter) => !fighter.isDead);

    if (living.length !== 1 || living[0].id !== this.#champion) {
      return null;
    }

    return {
      first: living[0].position - victoryReach,
      last: living[0].position + victoryReach,
    };
  }

  #draw(now) {
    if (this.#destroyed) {
      return;
    }

    const { canvas, density } = this;
    const width = canvas.width / density;
    const height = canvas.height / density;
    const reduced = Boolean(this.motion?.matches);
    const time = reduced ? 0 : now / 1000;

    const pending = this.#pending;
    const beat = pending?.beat;
    const cue = this.#tacticalCue;
    const progress = pending && !reduced ? clamp((now - pending.start) / pending.duration) : 1;
    const phase = getPhase(beat, progress);
    const layout = buildLayout(this.#roster, this.#laneMap, width, height, this.#getVictoryFrame());

    if (progress < 1) {
      const before = buildLayout(pending.before, this.#laneMap, width, height);
      tweenLayout(layout, before, phase * phase * (3 - 2 * phase));
    }

    this.#prepareActors(layout, cue, beat, phase, time, width, reduced);
    this.#paintScene({
      layout,
      cue,
      beat,
      phase,

      time,
      width,
      height,
      reduced,
    }, progress);

    if (!reduced && this.#frame === null) {
      this.#frame = window.requestAnimationFrame(this.tick);
    }
  }

  #paintScene(view, progress) {
    const { ctx } = this;
    const { layout, beat, time, width, height, reduced } = view;
    const focus = layout.actors.get(this.#hover ?? this.#focus);
    const champion = layout.actors.get(this.#champion);

    ctx.save();

    if (!reduced && isHeavyHit(beat)) {
      applyShake(ctx, beat, progress, width, height);
    }

    this.#scenery ??= createScenery(this.assets.background, width, height, this.density);
    drawAtmosphere(ctx, this.#scenery, width, height, time);
    drawRuler(ctx, layout, width, height, focus?.fighter);

    if (champion) {
      drawVictory(ctx, champion, width, height, time);
    }

    this.#paintShadows(focus, time);
    this.#paintFighters(view, focus);
    ctx.restore();
  }

  #paintShadows(focus, time) {
    const pulse = 0.11 + 0.03 * Math.sin(time * 7.2);

    for (const actor of this.#actors) {
      drawGlow(this.ctx, actor.x, actor.y, actor.size * 0.48, 'rgba(4, 5, 10, 0.55)', 0.23);

      if (!actor.fighter.isDead) {
        drawGlow(this.ctx, actor.x - actor.size * 0.06, actor.y, actor.size * 0.36, `rgba(218, 128, 48, ${pulse})`, 0.22);
      }

      if (actor === focus) {
        drawGlow(this.ctx, actor.x, actor.y, actor.size * 0.45, '#eab25272', 0.25);
      }
    }
  }

  #paintSprites(beat, phase, reduced) {
    for (const actor of this.#actors) {
      const acting = !reduced && actor.fighter.id === beat?.actorId;

      if (acting && beat.type === 'move') {
        drawDust(this.ctx, actor, phase, Math.sign(beat.to - beat.from));
      } else if (!reduced && actor.pivotPhase > 0) {
        drawDust(this.ctx, actor, actor.pivotPhase, -actor.facing);
      }

      const pose = resolveActorPose(actor, beat, phase, reduced);
      const ghost = acting && beat.type === 'dodge' ? Math.sin(phase * Math.PI) : (actor.attackTrail || 0);
      drawFighter(this.ctx, actor, this.assets.getSprite(actor.fighter.roleKey, pose), ghost);
    }
  }

  #paintFighters(view, focus) {
    const { ctx } = this;
    const { layout, cue, beat, phase, time, width, height, reduced } = view;
    const active = layout.actors.get(cue?.activeActorId);
    const target = layout.actors.get(cue?.targetId);
    const showActive = active && !active.fighter.isDead;
    const showTarget = target && target !== active;

    if (showActive) {
      drawRing(ctx, active, time, false, false, layout, height);
    }

    if (showTarget) {
      drawRing(ctx, target, time, true, cue.doubled, layout, height);
    }

    this.#paintSprites(beat, phase, reduced);

    if (showActive && showTarget) {
      drawAim(ctx, active, target, cue.doubled);
    }

    if (beat) {
      drawEffects(ctx, beat, layout.actors, reduced ? 0.55 : phase, width, height);
    }

    for (const actor of this.#actors) {
      drawHud(ctx, actor, actor === focus, actor === active, width, time);
    }
  }

  #finish() {
    if (this.#pending) {
      clearTimeout(this.#pending.timer);
      this.#pending.resolve();
      this.#pending = null;
    }
  }

  syncRoster(fighterStates, tacticalCue = null) {
    this.#finish();
    this.#tacticalCue = tacticalCue;
    const living = fighterStates.filter((fighter) => !fighter.isDead);

    if (living.length !== 1 || living[0].id !== this.#champion || fighterStates.length === 1) {
      this.#champion = null;
    }

    this.#updateRoster(fighterStates);
    this.redraw();
  }

  setFocusedFighter(idOrNull) {
    this.#focus = idOrNull?.id ?? idOrNull;
    this.redraw();
  }

  setTacticalCue(tacticalCue = null) {
    this.#tacticalCue = tacticalCue;
    this.redraw();
  }

  #captureBefore(beat, snapshot) {
    const previous = new Map(this.#roster.map((fighter) => [fighter.id, fighter]));

    return snapshot.map((fighter) => {
      const state = previous.get(fighter.id) ?? fighter;
      return beat.type === 'move' && fighter.id === beat.actorId ? { ...state, position: beat.from } : state;
    });
  }

  playBeat(beat, speedMultiplier = 1) {
    if (this.#destroyed || !beat) {
      return Promise.resolve();
    }

    this.#finish();
    this.#tacticalCue = buildBeatCue(beat, this.#tacticalCue);
    const duration = (durations[beat.type] ?? 320) / Math.max(0.25, speedMultiplier);
    const snapshot = beat.snapshot ?? this.#roster;
    const before = this.#captureBefore(beat, snapshot);

    this.#updateRoster(snapshot);
    this.#champion = beat.type === 'winner' ? beat.winnerId ?? snapshot.find((fighter) => fighter.name === beat.winnerName)?.id : null;

    return new Promise((resolve) => {
      const start = performance.now();
      const timer = setTimeout(() => {
        this.#finish();
        this.redraw();
      }, duration);

      this.#pending = {
        beat,
        before,
        start,
        duration,
        resolve,
        timer,
      };

      this.#draw(start);
    });
  }

  flushAnimations(finalSnapshot = this.#roster, tacticalCue = null) {
    this.#champion = null;
    this.syncRoster(finalSnapshot, tacticalCue);
  }

  triggerVictory(winnerId, winnerName) {
    this.#champion = winnerId ?? this.#roster.find((fighter) => fighter.name === winnerName)?.id;
    this.redraw();
  }

  destroy() {
    this.#destroyed = true;
    this.#finish();
    window.cancelAnimationFrame(this.#frame);
    this.observer?.disconnect();
    this.motion?.removeEventListener?.('change', this.redraw);

    window.removeEventListener('resize', this.resize);
    this.canvas.removeEventListener('mousemove', this.move);
    this.canvas.removeEventListener('mouseleave', this.leave);
    this.canvas.removeEventListener('click', this.click);
    this.canvas.style.cursor = '';
  }
}
