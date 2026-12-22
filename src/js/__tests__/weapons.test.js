import {
  Weapon, Arm, Bow, Sword, Knife, Staff, LongBow, Axe, StormStaff,
} from '../weapons/index.js';
import { setConsoleLogging } from '../logger.js';

beforeAll(() => {
  setConsoleLogging(false);
});

afterAll(() => {
  setConsoleLogging(true);
});

describe('Weapon', () => {
  test('the old sword loses durability without changing its initial value', () => {
    const weapon = new Weapon('Старый меч', 20, 10, 1);
    expect(weapon).toEqual({
      name: 'Старый меч',
      attack: 20,
      durability: 10,
      initDurability: 10,
      range: 1,
    });
    expect(weapon.isBroken()).toBe(false);

    weapon.takeDamage(5);
    expect(weapon.durability).toBe(5);
    weapon.takeDamage(50);
    expect(weapon.durability).toBe(0);
    expect(weapon.initDurability).toBe(10);
    expect(weapon.isBroken()).toBe(true);
    expect(weapon.getDamage()).toBe(0);
  });

  test.each([0, -5])('ignores damage of %i even after wear', (damage) => {
    const weapon = new Weapon('Старый меч', 20, 10, 1);
    weapon.takeDamage(5);
    weapon.takeDamage(damage);
    expect(weapon.durability).toBe(5);
  });

  test('deals full damage at 30% and half below it until broken', () => {
    const weapon = new Weapon('Старый меч', 20, 10, 1);
    expect(weapon.getDamage()).toBe(20);
    weapon.takeDamage(7);
    expect(weapon.getDamage()).toBe(20);
    weapon.takeDamage(1);
    expect(weapon.getDamage()).toBe(10);
    expect(weapon.isBroken()).toBe(false);
    weapon.takeDamage(2);
    expect(weapon.getDamage()).toBe(0);
    expect(weapon.isBroken()).toBe(true);
  });
});

test.each`
  Kind          | Parent    | name              | attack | durability  | range
  ${Arm}        | ${Weapon} | ${'Рука'}         | ${1}   | ${Infinity} | ${1}
  ${Bow}        | ${Weapon} | ${'Лук'}          | ${10}  | ${200}      | ${3}
  ${Sword}      | ${Weapon} | ${'Меч'}          | ${25}  | ${500}      | ${1}
  ${Knife}      | ${Weapon} | ${'Нож'}          | ${5}   | ${300}      | ${1}
  ${Staff}      | ${Weapon} | ${'Посох'}        | ${8}   | ${300}      | ${2}
  ${LongBow}    | ${Bow}    | ${'Длинный лук'}  | ${15}  | ${200}      | ${4}
  ${Axe}        | ${Sword}  | ${'Секира'}       | ${27}  | ${800}      | ${1}
  ${StormStaff} | ${Staff}  | ${'Посох Бури'}   | ${10}  | ${300}      | ${3}
`('$name inherits its weapon type and starts at full strength', ({
  Kind, Parent, name, attack, durability, range,
}) => {
  const weapon = new Kind();
  expect(weapon).toBeInstanceOf(Weapon);
  expect(weapon).toBeInstanceOf(Parent);
  expect(weapon).toEqual({
    name,
    attack,
    durability,
    initDurability: durability,
    range,
  });
  expect(weapon.getDamage()).toBe(attack);
  expect(weapon.isBroken()).toBe(false);
});

test.each`
  Kind          | threshold | attack
  ${LongBow}    | ${60}     | ${15}
  ${Axe}        | ${240}    | ${27}
  ${StormStaff} | ${90}     | ${10}
`('$Kind.name deals full damage down to $threshold durability', ({ Kind, threshold, attack }) => {
  const weapon = new Kind();
  weapon.takeDamage(weapon.durability - threshold);
  expect(weapon.durability).toBe(threshold);
  expect(weapon.getDamage()).toBe(attack);

  weapon.takeDamage(1);
  expect(weapon.durability).toBe(threshold - 1);
  expect(weapon.getDamage()).toBe(attack / 2);
});

describe('Weapon examples from the assignment', () => {
  test('Arm never wears out', () => {
    const arm = new Arm();
    arm.takeDamage(20);
    expect(arm.durability).toBe(Infinity);
    arm.takeDamage(Infinity);
    expect(arm.durability).toBe(Infinity);
    expect(arm.isBroken()).toBe(false);
    expect(arm.getDamage()).toBe(1);
  });

  test('Sword takes 20 then 100 damage', () => {
    const sword = new Sword();
    sword.takeDamage(20);
    expect(sword.durability).toBe(480);
    sword.takeDamage(100);
    expect(sword.durability).toBe(380);
  });

  test('Bow takes 10 then 100 damage', () => {
    const bow = new Bow();
    bow.takeDamage(10);
    expect(bow.durability).toBe(190);
    bow.takeDamage(100);
    expect(bow.durability).toBe(90);
  });

  test('Bow damage drops from 10 to 5 to 0 as it wears out', () => {
    const bow = new Bow();
    expect([bow.getDamage(), bow.durability]).toEqual([10, 200]);
    bow.takeDamage(100);
    expect([bow.getDamage(), bow.durability]).toEqual([10, 100]);
    bow.takeDamage(50);
    expect([bow.getDamage(), bow.durability]).toEqual([5, 50]);
    bow.takeDamage(150);
    expect([bow.getDamage(), bow.durability]).toEqual([0, 0]);
  });
});
