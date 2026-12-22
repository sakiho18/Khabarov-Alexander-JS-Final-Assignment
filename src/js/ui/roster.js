import { getRoleKey } from '../arena/roles.js';
import { getPortraitUrl } from '../arena/assets.js';
import {
  calculatePercent,
  createElementWithClass,
  formatNumber,
  resolveRoleTrait,
} from './formatters.js';

function createTrack(modifier) {
  const track = createElementWithClass('div', 'meter-track');
  const fill = createElementWithClass('div', `meter-fill meter-fill--${modifier}`);
  track.append(fill);
  return { track, fill };
}

function createMeter(label, modifier) {
  const row = createElementWithClass('div', 'meter-row');
  const value = createElementWithClass('span', 'meter-value');
  const { track, fill } = createTrack(modifier);
  row.append(label, value, track);

  return {
    row,
    value,
    fill,
  };
}

function updateMeter(meter, current, max) {
  meter.value.textContent = `${formatNumber(current)} / ${formatNumber(max)}`;
  meter.fill.style.width = `${calculatePercent(current, max)}%`;
}

function createStats(container) {
  const list = createElementWithClass('dl', 'spotlight-stats');
  const labels = {
    speed: 'Скорость',
    attack: 'Атака',
    agility: 'Ловкость',
    luck: 'Удача',
  };
  const values = {};

  for (const [key, label] of Object.entries(labels)) {
    const cell = document.createElement('div');
    values[key] = document.createElement('dd');
    cell.append(createElementWithClass('dt', '', label), values[key]);
    list.append(cell);
  }

  container.append(list);
  return values;
}

function createSpotlight(container) {
  const meters = createElementWithClass('div', 'spotlight-meters');
  const healthMeter = createMeter('Здоровье', 'hp');
  const manaMeter = createMeter('Мана', 'mp');
  meters.append(healthMeter.row, manaMeter.row);

  const weapon = createElementWithClass('div', 'spotlight-weapon');
  const weaponName = createElementWithClass('span', 'weapon-name');
  const specs = createElementWithClass('span', 'weapon-specs');
  const durability = createElementWithClass('span', 'weapon-life');
  const { track, fill } = createTrack('durability');
  weapon.append(weaponName, specs, durability, track);
  container.append(meters, weapon);

  const stats = createStats(container);
  const trait = createElementWithClass('p', 'spotlight-trait');
  container.append(trait);

  return {
    portrait: container.querySelector('.spotlight-portrait'),
    name: container.querySelector('.spotlight-name'),
    meta: container.querySelector('.spotlight-meta'),
    healthMeter,
    manaMeter,

    weaponName,
    specs,
    durability,
    fill,
    stats,
    trait,
  };
}

function updateWeapon(refs, fighter) {
  const { weaponDurability: life, weaponInitDurability: max } = fighter;
  const finite = Number.isFinite(life) && Number.isFinite(max);
  const percent = finite ? calculatePercent(life, max) : 100;
  const amount = finite ? `${formatNumber(life)} / ${formatNumber(max)}` : '∞';

  refs.weaponName.textContent = fighter.weaponName;
  refs.specs.textContent = `Урон ${formatNumber(fighter.weaponDamage)}, дальность ${fighter.weaponRange}`;
  refs.durability.textContent = amount;
  refs.durability.title = `Прочность оружия: ${amount}`;
  refs.durability.setAttribute('aria-label', refs.durability.title);
  refs.fill.style.width = `${percent}%`;
  refs.fill.classList.toggle('is-worn', percent < 30);
}

function bindTile(tile, id, callbacks) {
  tile.addEventListener('mouseenter', () => callbacks.onHover(id));
  tile.addEventListener('mouseleave', () => callbacks.onLeave(id));
  tile.addEventListener('focus', () => callbacks.onHover(id));
  tile.addEventListener('blur', () => callbacks.onLeave(id));
  tile.addEventListener('click', () => callbacks.onPinToggle(id));

  tile.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      callbacks.onPinToggle(id);
    }
  });
}

function updateSelection(tile, selected, pinned) {
  tile.classList.toggle('is-selected', selected);
  tile.classList.toggle('is-pinned', pinned);
  tile.setAttribute('aria-pressed', String(pinned));
}

function updateRosterTile(refs, fighter, viewState) {
  const { tile, healthMeter, manaMeter, health } = refs;
  const { id, life, initLife, magic, initMagic } = fighter;
  updateSelection(tile, id === viewState.focusId, id === viewState.pinnedId);
  tile.classList.toggle('is-dead', fighter.isDead);
  tile.classList.toggle('is-acting', id === viewState.activeActorId);
  tile.classList.toggle('is-damaged', id === viewState.damagedActorId);

  health.textContent = formatNumber(life);
  healthMeter.fill.style.width = `${calculatePercent(life, initLife)}%`;
  manaMeter.fill.style.width = `${calculatePercent(magic, initMagic)}%`;
  const status = fighter.isDead ? 'пал' : `здоровье ${health.textContent} из ${initLife}, мана ${formatNumber(magic)} из ${initMagic}`;
  tile.setAttribute('aria-label', `${fighter.name}, ${fighter.description}, ${status}`);
}

export function createRosterView(rosterContainer, spotlightContainer, winnerBanner, callbacks) {
  const tileRefs = new Map();
  const spotlight = createSpotlight(spotlightContainer);

  function buildRosterTile(fighter, viewState) {
    const tile = createElementWithClass('article', 'roster-tile');
    tile.setAttribute('role', 'button');
    tile.title = 'Нажмите, чтобы закрепить бойца и его радиус';
    tile.tabIndex = 0;
    tile.dataset.playerId = fighter.id;

    const portrait = createElementWithClass('img', 'tile-portrait');
    portrait.width = 44;
    portrait.height = 44;
    portrait.alt = '';
    portrait.src = getPortraitUrl(fighter.roleKey);

    const name = createElementWithClass('h3', 'tile-name', fighter.name);
    const healthMeter = createTrack('hp');
    const manaMeter = createTrack('mp');
    const health = createElementWithClass('span', 'tile-health');
    tile.append(portrait, name, healthMeter.track, manaMeter.track, health);
    bindTile(tile, fighter.id, callbacks);

    const refs = {
      tile,
      healthMeter,
      manaMeter,
      health,
    };
    updateRosterTile(refs, fighter, viewState);
    return refs;
  }

  function rebuild(snapshot, viewState) {
    rosterContainer.textContent = '';
    tileRefs.clear();

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < snapshot.length; i += 1) {
      const fighter = snapshot[i];
      const refs = buildRosterTile(fighter, viewState);
      tileRefs.set(fighter.id, refs);
      fragment.append(refs.tile);
    }

    rosterContainer.append(fragment);
  }

  function sync(snapshot, viewState) {
    if (tileRefs.size !== snapshot.length) {
      rebuild(snapshot, viewState);
      return;
    }

    for (let i = 0; i < snapshot.length; i += 1) {
      const fighter = snapshot[i];
      const refs = tileRefs.get(fighter.id);

      if (!refs) {
        rebuild(snapshot, viewState);
        return;
      }

      updateRosterTile(refs, fighter, viewState);
    }
  }

  function syncSelection(focusId, pinnedId = null) {
    for (const [id, refs] of tileRefs) {
      updateSelection(refs.tile, id === focusId, id === pinnedId);
    }
  }

  function renderSpotlight(fighter) {
    spotlightContainer.hidden = !fighter;
    if (!fighter) {
      return;
    }

    spotlightContainer.classList.toggle('is-dead', fighter.isDead);
    if (spotlight.lastRoleKey !== fighter.roleKey) {
      spotlight.portrait.src = getPortraitUrl(fighter.roleKey);
      spotlight.lastRoleKey = fighter.roleKey;
    }

    spotlight.name.textContent = fighter.name;
    spotlight.meta.textContent = `${fighter.description}, клетка ${fighter.position}`;
    updateMeter(spotlight.healthMeter, fighter.life, fighter.initLife);
    updateMeter(spotlight.manaMeter, fighter.magic, fighter.initMagic);
    updateWeapon(spotlight, fighter);

    for (const [key, value] of Object.entries(spotlight.stats)) {
      value.textContent = formatNumber(fighter[key]);
    }
    spotlight.trait.textContent = resolveRoleTrait(fighter.roleKey);
  }

  function renderWinner(winner, roundNumber, isFinished) {
    if (!winnerBanner) {
      return;
    }

    if (!isFinished) {
      winnerBanner.hidden = true;
      winnerBanner.textContent = '';
      return;
    }

    winnerBanner.hidden = false;
    winnerBanner.textContent = '';

    if (!winner) {
      const title = createElementWithClass('h2', 'victory-title', 'Бой завершился вничью');
      const summary = createElementWithClass('div', 'victory-meta');
      summary.append(
        createElementWithClass('span', 'victory-stat', `Раундов: ${roundNumber}`),
      );
      winnerBanner.append(title, summary);
      return;
    }

    const winnerRoleKey = winner.roleKey || getRoleKey(winner);
    const heroWrap = createElementWithClass('div', 'victory-hero');
    const portrait = createElementWithClass('img', 'victory-portrait');
    portrait.alt = '';
    portrait.src = getPortraitUrl(winnerRoleKey);

    const title = createElementWithClass('h2', 'victory-title', `Победитель: ${winner.name}`);
    heroWrap.append(portrait, title);
    const health = `${formatNumber(winner.life)} / ${formatNumber(winner.initLife)}`;

    const summary = createElementWithClass('div', 'victory-meta');
    summary.append(
      createElementWithClass('span', 'victory-stat', `Раундов: ${roundNumber}`),
      createElementWithClass('span', 'victory-stat', `Здоровье: ${health}`),
      createElementWithClass('span', 'victory-stat', `Оружие: ${winner.weapon.name}`),
    );

    winnerBanner.append(heroWrap, summary);
  }

  return {
    rebuild,
    sync,
    syncSelection,
    renderSpotlight,
    renderWinner,
  };
}
