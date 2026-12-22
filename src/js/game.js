import {
  Warrior,
  Archer,
  Mage,
  Dwarf,
  Crossbowman,
  Demiurge,
} from './characters/index.js';
import { emitLog } from './logger.js';

export function createDefaultPlayers() {
  return [
    new Warrior(0, 'Ратибор'),
    new Archer(2, 'Ясна Сокол'),
    new Mage(4, 'Велимир'),
    new Dwarf(6, 'Торгрим Кремень'),
    new Crossbowman(8, 'Рада Стрела'),
    new Demiurge(10, 'Зоремир'),
  ];
}

function getAlivePlayers(players) {
  return players.filter((player) => !player.isDead());
}

function getBattleStateSignature(players) {
  return players
    .map((player) => (
      `${player.name}:${player.position}:${player.life.toFixed(4)}:`
      + `${player.magic.toFixed(4)}:${player.weapon.name}:${player.weapon.durability}`
    ))
    .join('|');
}

export function runRound(players, roundNumber = 1) {
  let alivePlayers = getAlivePlayers(players);

  if (alivePlayers.length > 1) {
    emitLog(`Раунд ${roundNumber}`, {
      type: 'round',
      round: roundNumber,
    });
  }

  for (const player of players) {
    if (alivePlayers.length <= 1) {
      break;
    }

    if (!player.isDead()) {
      player.turn(alivePlayers);
      alivePlayers = getAlivePlayers(alivePlayers);
    }
  }

  return {
    round: roundNumber,
    alivePlayers,
    winner: alivePlayers.length === 1 ? alivePlayers[0] : null,
    finished: alivePlayers.length <= 1,
  };
}

export function play(players, options = {}) {
  const hasExplicitLimit = options.maxRounds !== undefined;
  const maxRounds = hasExplicitLimit ? options.maxRounds : Infinity;
  const maxStagnantRounds = 1000;
  const startRound = options.startRound ?? 1;
  const emitStart = options.emitStart ?? true;
  let alivePlayers = getAlivePlayers(players);

  if (emitStart) {
    emitLog(`Начинается битва. Участников — ${alivePlayers.length}.`, {
      type: 'start',
      playersCount: alivePlayers.length,
    });
  }

  let previousSignature = getBattleStateSignature(alivePlayers);
  let stagnantRounds = 0;

  for (let step = 0; step < maxRounds && alivePlayers.length > 1; step += 1) {
    alivePlayers = runRound(alivePlayers, startRound + step).alivePlayers;

    if (!hasExplicitLimit) {
      const nextSignature = getBattleStateSignature(alivePlayers);
      if (nextSignature === previousSignature) {
        stagnantRounds += 1;
      } else {
        stagnantRounds = 0;
        previousSignature = nextSignature;
      }

      if (stagnantRounds >= maxStagnantRounds) {
        break;
      }
    }
  }

  const winner = alivePlayers.length === 1 ? alivePlayers[0] : null;
  emitLog(winner ? `Победитель — ${winner.name}!` : 'Битва закончилась без победителя.', {
    type: 'winner',
    winner: winner ? winner.name : null,
  });

  return winner;
}
