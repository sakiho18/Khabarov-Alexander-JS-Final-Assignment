import Player from './Player.js';
import Staff from '../weapons/Staff.js';

export default class Mage extends Player {
  constructor(position, name) {
    super(position, name);
    this.description = 'Маг';
    this.weapon = new Staff();

    this.life = 70;
    this.initLife = this.life;
    this.magic = 100;
    this.initMagic = this.magic;
    this.attack = 5;
    this.agility = 8;
  }

  takeDamage(damage) {
    if (damage <= 0 || this.isDead()) {
      return;
    }

    if (this.magic > this.initMagic * 0.5) {
      this.magic = Math.max(0, this.magic - 12);
      this.logAbility('тратит 12 маны и уменьшает урон вдвое', 'mana');
      super.takeDamage(damage / 2);
    } else {
      super.takeDamage(damage);
    }
  }
}
