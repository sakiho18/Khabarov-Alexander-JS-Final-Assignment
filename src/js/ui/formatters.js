import {
  Warrior,
  Archer,
  Mage,
  Dwarf,
  Crossbowman,
  Demiurge,
} from '../characters/index.js';
import { createDefaultPlayers } from '../game.js';
import { ROLE_PALETTES } from '../arena/roles.js';

export const ROLE_TRAITS = {
  warrior: 'При здоровье ниже 50% и удаче выше 0.8 урон уходит в ману.',
  archer: 'Урон растёт вместе с расстоянием до цели.',
  mage: 'При мане выше 50% получает вдвое меньше урона за 12 маны.',
  dwarf: 'Каждый шестой удар слабее вдвое при удаче выше 0.5.',
  crossbowman: 'Урон растёт с дистанцией, высокая ловкость для уклонения.',
  demiurge: 'При ненулевой мане и удаче выше 0.6 бьёт в 1.5 раза сильнее.',
  player: 'Сражается без классового умения.',
};

const FALLBACK_PALETTE = {
  primary: '#d4a84f',
  accent: '#f0cf82',
  label: 'Боец',
};

export function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return '∞';
  }

  if (value > 0 && value < 0.05) {
    return '<0.1';
  }

  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function calculatePercent(currentValue, maxValue) {
  if (!Number.isFinite(currentValue) || !Number.isFinite(maxValue)) {
    return 100;
  }

  if (maxValue <= 0) {
    return 0;
  }

  const rawPercent = (currentValue / maxValue) * 100;
  return Math.max(0, Math.min(100, rawPercent));
}

export function getWeaponDamage(weapon) {
  if (typeof weapon.getDamage === 'function') {
    return weapon.getDamage();
  }

  return weapon.attack;
}

export function createPresetPlayers(presetName) {
  if (presetName === 'base') {
    return [
      new Warrior(0, 'Ратибор'),
      new Archer(4, 'Ясна Сокол'),
      new Mage(8, 'Велимир'),
    ];
  }

  if (presetName === 'advanced') {
    return [
      new Dwarf(0, 'Торгрим Кремень'),
      new Crossbowman(4, 'Рада Стрела'),
      new Demiurge(8, 'Зоремир'),
    ];
  }

  return createDefaultPlayers();
}

export function createElementWithClass(tagName, className, textValue) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }

  if (textValue !== undefined) {
    element.textContent = textValue;
  }

  return element;
}

export function formatEntryCount(count) {
  const modTen = count % 10;
  const modHundred = count % 100;

  if (modTen === 1 && modHundred !== 11) {
    return `${count} запись`;
  }

  if (modTen >= 2 && modTen <= 4 && (modHundred < 12 || modHundred > 14)) {
    return `${count} записи`;
  }

  return `${count} записей`;
}

export function resolveRolePalette(roleKey) {
  return ROLE_PALETTES[roleKey] || ROLE_PALETTES.player || FALLBACK_PALETTE;
}

export function resolveRoleTrait(roleKey) {
  return ROLE_TRAITS[roleKey] || ROLE_TRAITS.player;
}
