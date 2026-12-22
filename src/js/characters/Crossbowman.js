import Archer from './Archer.js';
import LongBow from '../weapons/LongBow.js';

export default class Crossbowman extends Archer {
  constructor(position, name) {
    super(position, name);
    this.description = 'Арбалетчик';
    this.weapon = new LongBow();

    this.life = 85;
    this.initLife = this.life;
    this.attack = 8;
    this.agility = 20;
    this.luck = 15;
  }
}
