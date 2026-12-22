import Warrior from './Warrior.js';
import Axe from '../weapons/Axe.js';

export default class Dwarf extends Warrior {
  constructor(position, name) {
    super(position, name);
    this.description = 'Гном';
    this.weapon = new Axe();

    this.life = 130;
    this.initLife = this.life;
    this.attack = 15;
    this.luck = 20;
    this.hitCount = 0;
  }

  takeDamage(damage) {
    if (damage <= 0 || this.isDead()) {
      return;
    }

    this.hitCount += 1;
    let actualDamage = damage;

    if (this.hitCount % 6 === 0 && this.getLuck() > 0.5) {
      actualDamage /= 2;
      this.logAbility('уменьшает урон от шестого удара вдвое', 'iron');
    }

    super.takeDamage(actualDamage);
  }
}
