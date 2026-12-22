import { createElementWithClass } from './formatters.js';

const LOG_BADGE_LABELS = {
  start: 'Старт',
  round: 'Раунд',

  move: 'Ход',
  attack: 'Удар',
  block: 'Блок',
  dodge: 'Уклонение',
  damage: 'Урон',
  ability: 'Умение',
  weapon: 'Оружие',

  death: 'Гибель',
  winner: 'Победа',
};

function buildLogNode(entry, isCurrent = false) {
  const entryType = entry.type || 'move';
  const listItem = createElementWithClass('li', `log-entry log-entry--${entryType}`);

  if (entryType === 'attack' && entry.doubled) {
    listItem.classList.add('is-crit');
  }

  if (isCurrent) {
    listItem.classList.add('is-current');
  }

  const badgeLabel = entryType === 'attack' && entry.doubled
    ? 'Крит'
    : (LOG_BADGE_LABELS[entryType] || 'Событие');

  const badge = createElementWithClass('span', 'log-badge', badgeLabel);
  const messageText = createElementWithClass('span', 'log-text', entry.message || '');

  listItem.append(badge, messageText);
  return listItem;
}

export function createChronicleView(logListEl) {
  function scrollToBottom() {
    logListEl.scrollTop = logListEl.scrollHeight;
  }

  function isNearBottom() {
    return logListEl.scrollHeight - logListEl.scrollTop - logListEl.clientHeight < 48;
  }

  function render(entries, activeEntry = null) {
    logListEl.textContent = '';

    if (entries.length === 0) {
      const empty = createElementWithClass('li', 'log-empty', 'Здесь появятся первые ходы бойцов.');
      logListEl.append(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const isCurrent = activeEntry !== null && entry === activeEntry;
      fragment.append(buildLogNode(entry, isCurrent));
    }

    logListEl.append(fragment);
  }

  function append(entry, entries) {
    if (!entry) {
      return false;
    }

    entries.push(entry);

    const previousCurrent = logListEl.querySelector('.log-entry.is-current');
    if (previousCurrent) {
      previousCurrent.classList.remove('is-current');
    }

    const emptyNode = logListEl.querySelector('.log-empty');
    if (emptyNode) {
      emptyNode.remove();
    }

    const shouldStickBottom = isNearBottom();
    logListEl.append(buildLogNode(entry, true));
    return shouldStickBottom;
  }

  return {
    render,
    append,
    isNearBottom,
    scrollToBottom,
  };
}
