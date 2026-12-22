export const ROLE_PALETTES = {
  warrior: {
    primary: '#aeb8bf',
    accent: '#e47b74',
    label: 'Воин',
  },

  archer: {
    primary: '#719b78',
    accent: '#afd595',
    label: 'Лучник',
  },

  mage: {
    primary: '#607fb9',
    accent: '#9cbfff',
    label: 'Маг',
  },

  dwarf: {
    primary: '#bf824e',
    accent: '#f2b569',
    label: 'Гном',
  },

  crossbowman: {
    primary: '#71989b',
    accent: '#7cd6cb',
    label: 'Арбалетчик',
  },

  demiurge: {
    primary: '#9675bc',
    accent: '#d1a7ef',
    label: 'Демиург',
  },

  player: {
    primary: '#b3946b',
    accent: '#d4a84f',
    label: 'Игрок',
  },
};

const roleKeys = new Map(Object.entries(ROLE_PALETTES).map(([key, palette]) => [palette.label, key]));

const weaponNames = {
  'Меч': 'sword',
  'Секира': 'axe',
  'Лук': 'bow',
  'Длинный лук': 'longBow',
  'Посох': 'staff',
  'Посох Бури': 'stormStaff',

  'Нож': 'knife',
  'Рука': 'arm',
};

export function getRoleKey(player) {
  const className = player?.constructor?.name?.toLowerCase() ?? '';

  if (player !== null && typeof player === 'object' && Object.hasOwn(ROLE_PALETTES, className)) {
    return className;
  }

  const name = typeof player === 'string' ? player : player?.description;
  const key = roleKeys.get(name) ?? name ?? '';
  return Object.hasOwn(ROLE_PALETTES, key) ? key : 'player';
}

export function getWeaponKey(weaponOrName) {
  const name = typeof weaponOrName === 'string' ? weaponOrName : weaponOrName?.name;
  return Object.hasOwn(weaponNames, name) ? weaponNames[name] : 'arm';
}
