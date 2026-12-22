import { emitLog } from '../logger.js';
import { Arm, Knife } from '../weapons/index.js';

export default class Player {
  constructor(position, name) {
    this.position = position;
    this.name = name;
    this.description = 'Игрок';
    this.weapon = new Arm();

    this.life = 100;
    this.initLife = this.life;
    this.magic = 20;
    this.initMagic = this.magic;
    this.speed = 1;
    this.attack = 10;
    this.agility = 5;
    this.luck = 10;
  }

  getLuck() {
    return (Math.random() * 100 + this.luck) / 100;
  }

  getDamage(distance) {
    if (distance > this.weapon.range) {
      return 0;
    }

    const effectiveDistance = distance <= 0 ? 1 : distance;
    return (this.attack + this.weapon.getDamage()) * this.getLuck() / effectiveDistance;
  }

  takeDamage(damage) {
    if (damage <= 0 || this.isDead()) {
      return;
    }

    this.life = Math.max(0, this.life - damage);

    emitLog(`${this.name} получает ${damage.toFixed(2)} урона. Осталось ${this.life.toFixed(2)} здоровья.`, {
      type: 'damage',
      actor: this.name,
      damage,
      life: this.life,
      magic: this.magic,
    });

    if (this.isDead()) {
      emitLog(`${this.name} выбывает из боя.`, {
        type: 'death',
        actor: this.name,
      });
    }
  }

  isDead() {
    return this.life === 0;
  }

  logAbility(detail, abilityKind = null) {
    emitLog(`${this.name} ${detail}.`, {
      type: 'ability',
      actor: this.name,
      detail,
      abilityKind,
    });
  }

  changePosition(to) {
    const from = this.position;
    if (from === to) {
      return;
    }

    this.position = to;
    emitLog(`${this.name} перемещается с позиции ${from} на ${to}.`, {
      type: 'move',
      actor: this.name,
      from,
      to,
      position: this.position,
    });
  }

  moveLeft(distance) {
    this.changePosition(this.position - Math.min(Math.abs(distance), this.speed));
  }

  moveRight(distance) {
    this.changePosition(this.position + Math.min(Math.abs(distance), this.speed));
  }

  move(distance) {
    if (distance < 0) {
      this.moveLeft(Math.abs(distance));
    } else {
      this.moveRight(distance);
    }
  }

  isAttackBlocked() {
    return this.getLuck() > (100 - this.luck) / 100;
  }

  dodged() {
    return this.getLuck() > (100 - this.agility - this.speed * 3) / 100;
  }

  takeAttack(damage) {
    if (this.isAttackBlocked()) {
      this.weapon.takeDamage(damage);

      emitLog(`${this.name} блокирует удар. Оружие «${this.weapon.name}» принимает ${damage.toFixed(2)} урона.`, {
        type: 'block',
        actor: this.name,
        damage,
        weapon: this.weapon.name,
      });

      this.checkWeapon();
      return;
    }

    if (this.dodged()) {
      emitLog(`${this.name} уклоняется от удара.`, {
        type: 'dodge',
        actor: this.name,
      });
      return;
    }

    this.takeDamage(damage);
  }

  checkWeapon() {
    if (!this.weapon.isBroken() || this.weapon instanceof Arm) {
      return;
    }

    const oldWeapon = this.weapon.name;
    this.weapon = this.weapon instanceof Knife ? new Arm() : new Knife();
    const newWeapon = this.weapon.name;

    emitLog(`${this.name} меняет сломанное оружие «${oldWeapon}» на «${newWeapon}».`, {
      type: 'weapon',
      actor: this.name,
      oldWeapon,
      newWeapon,
    });
  }

  tryAttack(enemy) {
    if (!enemy || enemy.isDead() || this.isDead()) {
      return;
    }

    const rawDistance = Math.abs(this.position - enemy.position);
    const doubled = rawDistance === 0;
    const distance = doubled ? 1 : rawDistance;

    if (this.weapon.range < distance) {
      return;
    }

    this.weapon.takeDamage(10 * this.getLuck());
    const damage = this.getDamage(distance) * (doubled ? 2 : 1);
    const strike = doubled ? 'двойной удар' : 'удар';

    emitLog(`${this.name} наносит ${strike} силой ${damage.toFixed(2)}. Цель — ${enemy.name}.`, {
      type: 'attack',
      actor: this.name,
      target: enemy.name,
      damage,
      doubled,
    });

    if (doubled) {
      enemy.moveRight(1);
    }

    enemy.takeAttack(damage);
    this.checkWeapon();
  }

  chooseEnemy(players) {
    let weakest = null;

    for (const player of players) {
      if (player !== this && !player.isDead() && (!weakest || player.life < weakest.life)) {
        weakest = player;
      }
    }

    return weakest;
  }

  moveToEnemy(enemy) {
    if (enemy) {
      this.move(enemy.position - this.position);
    }
  }

  turn(players) {
    if (this.isDead()) {
      return;
    }

    const enemy = this.chooseEnemy(players);
    if (!enemy) {
      return;
    }

    this.moveToEnemy(enemy);
    this.tryAttack(enemy);
  }
}
