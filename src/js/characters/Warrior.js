import Player from './Player.js';
import Sword from '../weapons/Sword.js';

export default class Warrior extends Player {
  constructor(position, name) {
    super(position, name);
    this.description = 'Воин';
    this.weapon = new Sword();

    this.life = 120;
    this.initLife = this.life;
    this.speed = 2;
    this.attack = 10;
  }

  takeDamage(damage) {
    if (damage <= 0 || this.isDead()) {
      return;
    }

    if (this.life < this.initLife * 0.5 && this.getLuck() > 0.8 && this.magic > 0) {
      const absorbed = Math.min(damage, this.magic);
      this.magic -= absorbed;
      this.logAbility(`поглощает ${absorbed.toFixed(2)} урона за счёт маны`, 'mana');

      if (damage > absorbed) {
        super.takeDamage(damage - absorbed);
      }

      return;
    }

    super.takeDamage(damage);
  }
}
