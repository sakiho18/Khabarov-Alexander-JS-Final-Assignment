import Mage from './Mage.js';
import StormStaff from '../weapons/StormStaff.js';

export default class Demiurge extends Mage {
  constructor(position, name) {
    super(position, name);
    this.description = 'Демиург';
    this.weapon = new StormStaff();

    this.life = 80;
    this.initLife = this.life;
    this.magic = 120;
    this.initMagic = this.magic;
    this.attack = 6;
    this.luck = 12;
  }

  getDamage(distance) {
    const baseDamage = super.getDamage(distance);

    if (baseDamage > 0 && this.magic > 0 && this.getLuck() > 0.6) {
      this.logAbility('усиливает удар в полтора раза', 'storm');
      return baseDamage * 1.5;
    }

    return baseDamage;
  }
}
