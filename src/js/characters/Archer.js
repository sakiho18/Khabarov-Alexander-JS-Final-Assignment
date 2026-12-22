import Player from './Player.js';
import Bow from '../weapons/Bow.js';

export default class Archer extends Player {
  constructor(position, name) {
    super(position, name);
    this.description = 'Лучник';
    this.weapon = new Bow();

    this.life = 80;
    this.initLife = this.life;
    this.magic = 35;
    this.initMagic = this.magic;
    this.attack = 5;
    this.agility = 10;
  }

  getDamage(distance) {
    if (distance > this.weapon.range) {
      return 0;
    }

    const effectiveDistance = distance <= 0 ? 1 : distance;
    return (this.attack + this.weapon.getDamage()) * this.getLuck() * effectiveDistance / this.weapon.range;
  }
}
