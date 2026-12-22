import {
  Player, Warrior, Archer, Mage, Dwarf, Crossbowman, Demiurge,
} from '../characters/index.js';
import {
  Arm, Knife, Sword, Bow, Staff, Axe, LongBow, StormStaff,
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

describe('Movement', () => {
  test('moveLeft and moveRight cap each step at speed', () => {
    const player = new Warrior(6, 'Алёша Попович');
    player.moveLeft(5);
    expect(player.position).toBe(4);
    player.moveRight(2);
    expect(player.position).toBe(6);
    player.moveRight(1);
    expect(player.position).toBe(7);
    player.moveRight(8);
    expect(player.position).toBe(9);
    player.moveLeft(1);
    expect(player.position).toBe(8);
  });

  test.each([
    [-5, 4],
    [-1, 5],
    [0, 6],
    [1, 7],
    [5, 8],
  ])('move(%i) from 6 ends at %i', (distance, expectedPosition) => {
    const player = new Warrior(6, 'Воин');
    player.move(distance);
    expect(player.position).toBe(expectedPosition);
  });

  test('a step of zero dispatches moveRight(0) and leaves the position unchanged', () => {
    const player = new Player(4, 'Игрок');
    const rightSpy = jest.spyOn(player, 'moveRight');
    player.move(0);
    expect(rightSpy).toHaveBeenCalledWith(0);
    expect(player.position).toBe(4);
  });

  test.each([
    [0, 4],
    [5, 5],
    [6, 6],
    [10, 8],
  ])('moveToEnemy approaches position %i without overshooting', (position, expected) => {
    const player = new Warrior(6, 'Воин');
    player.moveToEnemy(new Archer(position, 'Лучник'));
    expect(player.position).toBe(expected);
  });

  test('moveToEnemy ignores a missing target', () => {
    const player = new Warrior(6, 'Воин');
    player.moveToEnemy(null);
    expect(player.position).toBe(6);
  });
});

test.each`
  Kind           | action               | threshold
  ${Warrior}     | ${'isAttackBlocked'} | ${0.9}
  ${Dwarf}       | ${'isAttackBlocked'} | ${0.8}
  ${Warrior}     | ${'dodged'}          | ${0.89}
  ${Crossbowman} | ${'dodged'}          | ${0.77}
`('$Kind.name.$action requires luck strictly above $threshold', ({ Kind, action, threshold }) => {
  const defender = new Kind(6, 'Защитник');
  const luck = jest.spyOn(defender, 'getLuck');

  luck.mockReturnValue(threshold - 0.001);
  expect(defender[action]()).toBe(false);
  luck.mockReturnValue(threshold);
  expect(defender[action]()).toBe(false);
  luck.mockReturnValue(threshold + 0.001);
  expect(defender[action]()).toBe(true);
});

describe('takeAttack', () => {
  test('a block damages the weapon and checks it before any dodge roll', () => {
    const defender = new Warrior(0, 'Воин');
    const dodge = jest.spyOn(defender, 'dodged');
    const check = jest.spyOn(defender, 'checkWeapon');
    jest.spyOn(defender, 'getLuck').mockReturnValue(0.95);

    defender.takeAttack(20);
    expect(defender.life).toBe(120);
    expect(defender.weapon.durability).toBe(480);
    expect(check).toHaveBeenCalledTimes(1);
    expect(dodge).not.toHaveBeenCalled();
  });

  test('a weapon broken by blocking is replaced immediately', () => {
    const defender = new Archer(0, 'Лучник');
    jest.spyOn(defender, 'getLuck').mockReturnValue(0.95);
    defender.takeAttack(200);
    expect(defender.life).toBe(80);
    expect(defender.weapon).toBeInstanceOf(Knife);
  });

  test('a dodge after a failed block costs neither life nor durability', () => {
    const defender = new Warrior(0, 'Воин');
    jest.spyOn(defender, 'getLuck').mockReturnValue(0.895);
    defender.takeAttack(20);
    expect(defender.life).toBe(120);
    expect(defender.weapon.durability).toBe(500);
  });

  test('a direct hit costs only life', () => {
    const defender = new Warrior(0, 'Воин');
    defender.takeAttack(20);
    expect(defender.life).toBe(100);
    expect(defender.weapon.durability).toBe(500);
  });
});

describe('checkWeapon', () => {
  test.each`
    Kind           | Primary
    ${Warrior}     | ${Sword}
    ${Dwarf}       | ${Axe}
    ${Archer}      | ${Bow}
    ${Crossbowman} | ${LongBow}
    ${Mage}        | ${Staff}
    ${Demiurge}    | ${StormStaff}
  `('$Kind.name replaces a broken $Primary.name with Knife, then Arm', ({ Kind, Primary }) => {
    const player = new Kind(0, 'Боец');
    const primary = player.weapon;
    expect(primary.constructor).toBe(Primary);

    primary.takeDamage(primary.durability - 1);
    player.checkWeapon();
    expect(player.weapon).toBe(primary);
    primary.takeDamage(1);
    player.checkWeapon();
    expect(player.weapon).toBeInstanceOf(Knife);
    expect(player.weapon.durability).toBe(300);

    player.weapon.takeDamage(300);
    player.checkWeapon();
    expect(player.weapon).toBeInstanceOf(Arm);
    expect(player.weapon.durability).toBe(Infinity);
  });

  test('an unarmed player keeps the same Arm after taking damage', () => {
    const player = new Player(0, 'Игрок');
    const arm = player.weapon;
    arm.takeDamage(Infinity);
    player.checkWeapon();
    expect(player.weapon).toBe(arm);
  });
});

describe('tryAttack', () => {
  let attacker;
  let enemy;

  beforeEach(() => {
    attacker = new Warrior(0, 'Алёша Попович');
    enemy = new Archer(2, 'Леголас');
  });

  test('out of reach there is no wear, hit or knockback', () => {
    const hit = jest.spyOn(enemy, 'takeAttack');
    attacker.tryAttack(enemy);
    expect(hit).not.toHaveBeenCalled();
    expect(attacker.weapon.durability).toBe(500);
    expect(enemy.life).toBe(80);
    expect(enemy.position).toBe(2);
  });

  test.each([1, 3])('strikes from position %i at maximum sword range', (position) => {
    attacker.position = position;
    const hit = jest.spyOn(enemy, 'takeAttack');
    jest.spyOn(attacker, 'getLuck').mockReturnValue(0.75);

    attacker.tryAttack(enemy);
    expect(attacker.weapon.durability).toBe(492.5);
    expect(hit).toHaveBeenCalledTimes(1);
    expect(hit).toHaveBeenCalledWith(26.25);
    expect(enemy.life).toBe(53.75);
    expect(enemy.position).toBe(2);
  });

  test('applies wear before calculating damage and swaps a broken sword after the hit', () => {
    attacker.moveRight(1);
    const sword = attacker.weapon;
    sword.takeDamage(495);
    const check = jest.spyOn(attacker, 'checkWeapon');

    attacker.tryAttack(enemy);
    expect(sword.isBroken()).toBe(true);
    expect(enemy.life).toBe(75);
    expect(check).toHaveBeenCalledTimes(1);
    expect(attacker.weapon).toBeInstanceOf(Knife);
    expect(attacker.weapon.durability).toBe(300);
  });

  test('contact doubles a single strike and knocks the target one step right', () => {
    attacker.moveRight(2);
    const hit = jest.spyOn(enemy, 'takeAttack');
    attacker.tryAttack(enemy);

    expect(hit).toHaveBeenCalledTimes(1);
    expect(hit).toHaveBeenCalledWith(35);
    expect(enemy.life).toBe(45);
    expect(enemy.position).toBe(3);
    expect(attacker.position).toBe(2);
    expect(attacker.weapon.durability).toBe(495);
  });

  test.each(['attacker', 'enemy'])('does nothing if the %s is dead', (role) => {
    attacker.position = enemy.position;
    const victim = role === 'attacker' ? attacker : enemy;
    victim.life = 0;
    const hit = jest.spyOn(enemy, 'takeAttack');

    attacker.tryAttack(enemy);
    expect(hit).not.toHaveBeenCalled();
    expect(enemy.position).toBe(2);
    expect(attacker.weapon.durability).toBe(500);
  });

  test('ignores a missing target', () => {
    attacker.tryAttack(null);
    expect(attacker.weapon.durability).toBe(500);
  });
});

describe('chooseEnemy', () => {
  test('selects the weakest living rival even when self and a dead rival have less life', () => {
    const player = new Player(0, 'Игрок');
    const dead = new Archer(1, 'Лучник');
    const weakest = new Mage(5, 'Маг');
    player.life = 1;
    dead.life = 0;

    const players = [
      player,
      dead,
      new Warrior(2, 'Воин'),
      weakest,
      new Dwarf(4, 'Гном'),
    ];
    expect(player.chooseEnemy(players)).toBe(weakest);
  });

  test('breaks a tie in life by keeping the first living rival in the list', () => {
    const player = new Player(0, 'Игрок');
    const first = new Archer(3, 'Первый');
    const second = new Archer(1, 'Второй');
    const third = new Warrior(2, 'Третий');
    first.life = 40;
    second.life = 40;
    third.life = 40;

    expect(player.chooseEnemy([player, first, second, third])).toBe(first);
    expect(player.chooseEnemy([third, second, player, first])).toBe(third);
  });

  test('returns null without a living rival', () => {
    const player = new Player(0, 'Игрок');
    const dead = new Mage(1, 'Маг');
    dead.life = 0;
    expect(player.chooseEnemy([])).toBeNull();
    expect(player.chooseEnemy([player, dead])).toBeNull();
  });
});

describe('turn', () => {
  let player;
  let choose;
  let move;
  let attack;

  beforeEach(() => {
    player = new Warrior(0, 'Воин');
    choose = jest.spyOn(player, 'chooseEnemy');
    move = jest.spyOn(player, 'moveToEnemy');
    attack = jest.spyOn(player, 'tryAttack');
  });

  test('chooses, approaches and attacks the selected rival exactly once in order', () => {
    const enemy = new Archer(3, 'Лучник');
    const players = [player, enemy];
    player.turn(players);

    expect(choose).toHaveBeenCalledTimes(1);
    expect(choose).toHaveBeenCalledWith(players);
    expect(move).toHaveBeenCalledTimes(1);
    expect(move).toHaveBeenCalledWith(enemy);
    expect(attack).toHaveBeenCalledTimes(1);
    expect(attack).toHaveBeenCalledWith(enemy);

    expect(choose.mock.invocationCallOrder[0]).toBeLessThan(move.mock.invocationCallOrder[0]);
    expect(move.mock.invocationCallOrder[0]).toBeLessThan(attack.mock.invocationCallOrder[0]);
    expect(player.position).toBe(2);
    expect(enemy.life).toBe(62.5);
  });

  test('a dead player skips the entire turn', () => {
    player.life = 0;
    player.turn([player, new Archer(1, 'Лучник')]);
    expect(choose).not.toHaveBeenCalled();
    expect(move).not.toHaveBeenCalled();
    expect(attack).not.toHaveBeenCalled();
  });

  test('a player without a target skips movement and attack', () => {
    player.turn([player]);
    expect(choose).toHaveBeenCalledTimes(1);
    expect(move).not.toHaveBeenCalled();
    expect(attack).not.toHaveBeenCalled();
  });
});

describe('ability events', () => {
  function captureAbilities(action) {
    const events = [];
    setLogListener((event) => events.push(event));
    action();
    return events.filter((event) => event.type === 'ability');
  }

  test('logAbility keeps the detail and defaults the ability kind to null', () => {
    const player = new Player(0, 'Игрок');
    const [event] = captureAbilities(() => player.logAbility('собирается с духом'));

    expect(event).toEqual({
      message: 'Игрок собирается с духом.',
      type: 'ability',
      actor: 'Игрок',
      detail: 'собирается с духом',
      abilityKind: null,
    });
  });

  test.each`
    Kind        | kind       | life   | luck
    ${Warrior}  | ${'mana'}  | ${50}  | ${0.9}
    ${Mage}     | ${'mana'}  | ${70}  | ${0.4}
    ${Dwarf}    | ${'iron'}  | ${130} | ${0.9}
  `('$Kind.name tags its defensive ability as $kind', ({ Kind, kind, life, luck }) => {
    const fighter = new Kind(0, 'Защитник');
    fighter.life = life;
    jest.spyOn(fighter, 'getLuck').mockReturnValue(luck);

    const events = captureAbilities(() => {
      for (let i = 0; i < 6; i += 1) {
        fighter.takeDamage(1);
      }
    });

    expect(events.length).toBeGreaterThan(0);
    expect(events.every((event) => event.abilityKind === kind)).toBe(true);
  });

  test('Demiurge tags the empowered strike as storm', () => {
    const demiurge = new Demiurge(0, 'Зоремир');
    jest.spyOn(demiurge, 'getLuck').mockReturnValue(0.9);
    const [event] = captureAbilities(() => demiurge.getDamage(1));

    expect(event).toMatchObject({ actor: 'Зоремир', abilityKind: 'storm' });
    expect(event.detail).toBe('усиливает удар в полтора раза');
  });
});
