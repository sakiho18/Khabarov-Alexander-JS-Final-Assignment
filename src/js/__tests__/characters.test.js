import {
  Player, Warrior, Archer, Mage, Dwarf, Crossbowman, Demiurge,
} from '../characters/index.js';
import {
  Arm, Sword, Bow, Staff, Axe, LongBow, StormStaff,
} from '../weapons/index.js';
import { setConsoleLogging, setLogListener } from '../logger.js';

beforeAll(() => {
  setConsoleLogging(false);
});

beforeEach(() => {
  jest.spyOn(Math, 'random').mockReturnValue(0.4);
});

afterEach(() => {
  setLogListener(null);
  jest.restoreAllMocks();
});

afterAll(() => {
  setConsoleLogging(true);
});

test.each`
  Kind           | Parent     | description      | life   | magic  | speed | attack | agility | luck  | Weapon
  ${Player}      | ${Player}  | ${'Игрок'}       | ${100} | ${20}  | ${1}  | ${10}  | ${5}    | ${10} | ${Arm}
  ${Warrior}     | ${Player}  | ${'Воин'}        | ${120} | ${20}  | ${2}  | ${10}  | ${5}    | ${10} | ${Sword}
  ${Archer}      | ${Player}  | ${'Лучник'}      | ${80}  | ${35}  | ${1}  | ${5}   | ${10}   | ${10} | ${Bow}
  ${Mage}        | ${Player}  | ${'Маг'}         | ${70}  | ${100} | ${1}  | ${5}   | ${8}    | ${10} | ${Staff}
  ${Dwarf}       | ${Warrior} | ${'Гном'}        | ${130} | ${20}  | ${2}  | ${15}  | ${5}    | ${20} | ${Axe}
  ${Crossbowman} | ${Archer}  | ${'Арбалетчик'}  | ${85}  | ${35}  | ${1}  | ${8}   | ${20}   | ${15} | ${LongBow}
  ${Demiurge}    | ${Mage}    | ${'Демиург'}     | ${80}  | ${120} | ${1}  | ${6}   | ${8}    | ${12} | ${StormStaff}
`('$description has the specified ancestry, stats and starting weapon', ({
  Kind, Parent, Weapon, ...stats
}) => {
  const fighter = new Kind(10, 'Александр');
  expect(fighter).toBeInstanceOf(Player);
  expect(fighter).toBeInstanceOf(Parent);
  expect(fighter.weapon).toBeInstanceOf(Weapon);
  expect(fighter.weapon.constructor).toBe(Weapon);

  expect(fighter).toMatchObject({
    ...stats,
    position: 10,
    name: 'Александр',
    initLife: stats.life,
    initMagic: stats.magic,
  });
});

describe('Player', () => {
  test('getLuck adds the luck stat to each fresh roll without capping it', () => {
    const player = new Player(10, 'Бэтмен');
    Math.random.mockReturnValueOnce(0).mockReturnValueOnce(0.375).mockReturnValueOnce(0.99);

    expect(player.getLuck()).toBeCloseTo(0.1);
    expect(player.getLuck()).toBeCloseTo(0.475);
    expect(player.getLuck()).toBeCloseTo(1.09);
    player.luck = 20;
    expect(player.getLuck()).toBeCloseTo(0.6);
  });

  test('getDamage treats contact as distance one and respects reach', () => {
    const player = new Player(10, 'Человек паук');
    expect(player.getDamage(0)).toBe(5.5);
    expect(player.getDamage(1)).toBe(5.5);
    expect(player.getDamage(2)).toBe(0);
    expect(player.getDamage(4)).toBe(0);
  });

  test('getDamage uses current weapon damage and divides by distance', () => {
    const player = new Player(0, 'Охотник');
    player.weapon = new Bow();
    expect(player.getDamage(2)).toBe(5);
    player.weapon.takeDamage(150);
    expect(player.getDamage(2)).toBe(3.75);
  });

  test('takeDamage clamps life at zero and isDead changes only at zero', () => {
    const player = new Player(10, 'Хоббит');
    player.takeDamage(10);
    expect(player.life).toBe(90);
    player.takeDamage(80);
    expect(player.life).toBe(10);
    expect(player.isDead()).toBe(false);

    player.takeDamage(90);
    expect(player.life).toBe(0);
    expect(player.isDead()).toBe(true);
    expect(player.magic).toBe(20);
  });
});

test.each`
  Kind           | range | close    | far
  ${Archer}      | ${3}  | ${2.5}   | ${7.5}
  ${Crossbowman} | ${4}  | ${2.875} | ${11.5}
`('$Kind.name scales damage with distance up to weapon range', ({ Kind, range, close, far }) => {
  const fighter = new Kind(2, 'Стрелок');
  jest.spyOn(fighter, 'getLuck').mockReturnValue(0.5);

  expect(fighter.getDamage(0)).toBe(close);
  expect(fighter.getDamage(1)).toBe(close);
  expect(fighter.getDamage(2)).toBe(close * 2);
  expect(fighter.getDamage(range)).toBe(far);
  expect(fighter.getDamage(range + 1)).toBe(0);
});

describe('Warrior.takeDamage', () => {
  test.each`
    life   | magic | luck     | remainingLife | remainingMagic
    ${61}  | ${20} | ${0.99}  | ${51}         | ${20}
    ${60}  | ${20} | ${0.99}  | ${50}         | ${20}
    ${59}  | ${20} | ${0.8}   | ${49}         | ${20}
    ${59}  | ${20} | ${0.801} | ${59}         | ${10}
    ${59}  | ${10} | ${0.9}   | ${59}         | ${0}
    ${59}  | ${4}  | ${0.9}   | ${53}         | ${0}
    ${59}  | ${0}  | ${0.9}   | ${49}         | ${0}
  `('takes 10 damage at $life HP, $magic mana and $luck luck', ({
    life, magic, luck, remainingLife, remainingMagic,
  }) => {
    const warrior = new Warrior(10, 'Алёша Попович');
    warrior.life = life;
    warrior.magic = magic;
    jest.spyOn(warrior, 'getLuck').mockReturnValue(luck);

    warrior.takeDamage(10);
    expect(warrior.life).toBe(remainingLife);
    expect(warrior.magic).toBe(remainingMagic);
  });
});

describe('Mage.takeDamage', () => {
  test('spends 12 mana per shielded hit until mana falls below half', () => {
    const mage = new Mage(10, 'Гендальф');
    const hits = [
      [50, 45, 88],
      [20, 35, 76],
      [10, 30, 64],
      [20, 20, 52],
      [20, 10, 40],
      [10, 0, 40],
    ];

    for (const [damage, life, magic] of hits) {
      mage.takeDamage(damage);
      expect(mage.life).toBe(life);
      expect(mage.magic).toBe(magic);
    }
  });

  test.each([Mage, Demiurge])('%p takes full damage at exactly half mana', (Kind) => {
    const mage = new Kind(0, 'Волшебник');
    const halfMana = mage.initMagic / 2;
    mage.magic = halfMana;

    mage.takeDamage(15);
    expect(mage.life).toBe(mage.initLife - 15);
    expect(mage.magic).toBe(halfMana);
  });

  test('spends mana and logs shield before lethal damage and death', () => {
    const mage = new Mage(0, 'Гендальф');
    const events = [];
    setLogListener((event) => events.push(event));

    mage.takeDamage(200);
    expect(mage.life).toBe(0);
    expect(mage.magic).toBe(88);
    expect(events.map((event) => event.type)).toEqual([
      'ability',
      'damage',
      'death',
    ]);
    expect(events[1].magic).toBe(88);
  });
});

describe('Dwarf.takeDamage', () => {
  test.each([
    [0.501, 2],
    [0.5, 4],
    [0.49, 4],
  ])('at luck %f only every sixth hit can be halved', (luck, sixthDamage) => {
    const dwarf = new Dwarf(0, 'Торгрим');
    jest.spyOn(dwarf, 'getLuck').mockReturnValue(luck);

    for (let i = 1; i <= 12; i += 1) {
      const life = dwarf.life;
      dwarf.takeDamage(4);
      expect(life - dwarf.life).toBe(i % 6 === 0 ? sixthDamage : 4);
    }
  });

  test('halves the sixth hit before applying the inherited shield below 65 HP', () => {
    const dwarf = new Dwarf(0, 'Торгрим');
    jest.spyOn(dwarf, 'getLuck').mockReturnValue(0.9);

    for (let i = 0; i < 5; i += 1) {
      dwarf.takeDamage(14);
    }

    expect(dwarf.life).toBe(60);
    dwarf.takeDamage(14);
    expect(dwarf.life).toBe(60);
    expect(dwarf.magic).toBe(13);
  });
});

test.each`
  magic  | luck     | distance | damage
  ${1}   | ${0.75}  | ${2}     | ${9}
  ${0}   | ${0.75}  | ${2}     | ${6}
  ${120} | ${0.6}   | ${2}     | ${4.8}
  ${120} | ${0.5}   | ${2}     | ${4}
  ${120} | ${0.75}  | ${4}     | ${0}
`('Demiurge deals $damage at distance $distance with $magic mana and $luck luck', ({
  magic, luck, distance, damage,
}) => {
  const demiurge = new Demiurge(0, 'Зоремир');
  demiurge.magic = magic;
  jest.spyOn(demiurge, 'getLuck').mockReturnValue(luck);
  expect(demiurge.getDamage(distance)).toBeCloseTo(damage);
});

describe('Non-positive and repeated takeDamage guards', () => {
  test.each([
    [Player],
    [Warrior],
    [Mage],
    [Dwarf],
  ])('%p ignores zero and negative damage without spending mana or logging', (Kind) => {
    const fighter = new Kind(0, 'Боец');
    const initialLife = fighter.life;
    const initialMagic = fighter.magic;
    const events = [];
    setLogListener((event) => events.push(event));

    fighter.takeDamage(0);
    fighter.takeDamage(-15);

    expect(fighter.life).toBe(initialLife);
    expect(fighter.magic).toBe(initialMagic);
    expect(events).toHaveLength(0);

    if (fighter instanceof Dwarf) {
      expect(fighter.hitCount).toBe(0);
    }
  });

  test.each([
    [Player],
    [Warrior],
    [Mage],
    [Dwarf],
  ])('%p ignores hits after death and does not emit duplicate death logs', (Kind) => {
    const fighter = new Kind(0, 'Павший');
    const events = [];
    setLogListener((event) => events.push(event));

    fighter.takeDamage(500);
    const eventCountAfterDeath = events.length;
    const magicAfterDeath = fighter.magic;

    fighter.takeDamage(50);

    expect(fighter.life).toBe(0);
    expect(fighter.magic).toBe(magicAfterDeath);
    expect(events).toHaveLength(eventCountAfterDeath);
    expect(events.filter((event) => event.type === 'death')).toHaveLength(1);
  });
});
