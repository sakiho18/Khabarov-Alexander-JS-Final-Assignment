import {
  Player, Warrior, Archer, Mage, Dwarf, Crossbowman, Demiurge,
} from '../characters/index.js';
import { createDefaultPlayers, runRound, play } from '../game.js';
import { emitLog, setConsoleLogging, setLogListener } from '../logger.js';

beforeEach(() => {
  setConsoleLogging(false);
  jest.spyOn(Math, 'random').mockReturnValue(0.4);
});

afterEach(() => {
  setLogListener(null);
  setConsoleLogging(true);
  jest.restoreAllMocks();
});

test('createDefaultPlayers builds a fresh roster with one of each class at distinct positions', () => {
  const players = createDefaultPlayers();
  const classes = [
    Warrior,
    Archer,
    Mage,
    Dwarf,
    Crossbowman,
    Demiurge,
  ];

  expect(players).toHaveLength(6);
  expect(players.map((player) => player.constructor)).toEqual(expect.arrayContaining(classes));
  expect(new Set(players.map((player) => player.position)).size).toBe(6);

  const nextPlayers = createDefaultPlayers();
  for (const player of nextPlayers) {
    expect(players).not.toContain(player);
  }
});

describe('runRound', () => {
  test('each survivor acts once with an updated roster, skipping previous and new casualties', () => {
    const warrior = new Warrior(0, 'Воин');
    const dead = new Mage(2, 'Маг');
    const target = new Archer(1, 'Лучник');
    const survivor = new Player(6, 'Игрок');
    dead.life = 0;
    target.life = 1;
    const players = [
      warrior,
      dead,
      target,
      survivor,
    ];

    const firstTurn = jest.spyOn(warrior, 'turn');
    const deadTurn = jest.spyOn(dead, 'turn');
    const targetTurn = jest.spyOn(target, 'turn');
    const lastTurn = jest.spyOn(survivor, 'turn');
    const result = runRound(players, 7);

    expect(firstTurn).toHaveBeenCalledTimes(1);
    expect(firstTurn).toHaveBeenCalledWith([
      warrior,
      target,
      survivor,
    ]);
    expect(deadTurn).not.toHaveBeenCalled();
    expect(targetTurn).not.toHaveBeenCalled();
    expect(target.isDead()).toBe(true);
    expect(lastTurn).toHaveBeenCalledTimes(1);
    expect(lastTurn).toHaveBeenCalledWith([warrior, survivor]);
    expect(survivor.position).toBe(5);

    expect(result).toEqual({
      round: 7,
      alivePlayers: [warrior, survivor],
      winner: null,
      finished: false,
    });
  });

  test('the default first round ends as soon as only one fighter remains', () => {
    const warrior = new Warrior(0, 'Воин');
    const target = new Player(1, 'Игрок');
    target.life = 5;

    const result = runRound([warrior, target]);
    expect(result).toEqual({
      round: 1,
      alivePlayers: [warrior],
      winner: warrior,
      finished: true,
    });
    expect(result.winner).toBe(warrior);
    expect(target.isDead()).toBe(true);
  });

  test('an empty round finishes without a winner', () => {
    expect(runRound([], 3)).toEqual({
      round: 3,
      alivePlayers: [],
      winner: null,
      finished: true,
    });
  });
});

describe('play', () => {
  test('the six default fighters battle until the winner is the sole survivor', () => {
    const players = createDefaultPlayers();
    const events = [];
    setLogListener((event) => events.push(event));

    const winner = play(players);
    const survivors = players.filter((player) => !player.isDead());
    expect(winner).toBeInstanceOf(Player);
    expect(survivors).toHaveLength(1);
    expect(winner).toBe(survivors[0]);

    expect(events[0]).toMatchObject({ type: 'start', playersCount: 6 });
    expect(events[1]).toMatchObject({ type: 'round', round: 1 });
    expect(events.filter((event) => event.type === 'death')).toHaveLength(5);
    expect(events[events.length - 1]).toMatchObject({ type: 'winner', winner: winner.name });
  });

  test('returns null for an empty roster', () => {
    expect(play([])).toBeNull();
  });

  test('returns the only fighter without taking a turn', () => {
    const player = new Player(0, 'Игрок');
    const turn = jest.spyOn(player, 'turn');
    expect(play([player])).toBe(player);
    expect(turn).not.toHaveBeenCalled();
  });

  test('returns null when all fighters are dead', () => {
    const players = createDefaultPlayers();
    for (const player of players) {
      player.life = 0;
    }

    expect(play(players)).toBeNull();
  });

  test('stops at maxRounds when both unarmed fighters block every strike', () => {
    Math.random.mockReturnValue(0.99);
    const first = new Player(0, 'Первый');
    const second = new Player(1, 'Второй');
    const firstTurn = jest.spyOn(first, 'turn');
    const secondTurn = jest.spyOn(second, 'turn');

    expect(play([first, second], { maxRounds: 3 })).toBeNull();
    expect(firstTurn).toHaveBeenCalledTimes(3);
    expect(secondTurn).toHaveBeenCalledTimes(3);
    expect(first.life).toBe(100);
    expect(second.life).toBe(100);
  });

  test('respects maxRounds: 0 without falling back to 1000 rounds', () => {
    const first = new Player(0, 'Первый');
    const second = new Player(1, 'Второй');
    const firstTurn = jest.spyOn(first, 'turn');

    expect(play([first, second], { maxRounds: 0 })).toBeNull();
    expect(firstTurn).not.toHaveBeenCalled();
  });

  test('supports continuing a battle with startRound and emitStart: false', () => {
    const first = new Warrior(0, 'Воин');
    const second = new Player(1, 'Игрок');
    second.life = 5;
    const events = [];
    setLogListener((event) => events.push(event));

    const winner = play([first, second], {
      startRound: 4,
      emitStart: false,
    });

    expect(winner).toBe(first);
    expect(events.some((event) => event.type === 'start')).toBe(false);
    expect(events[0]).toMatchObject({ type: 'round', round: 4 });
  });

  test('lets distant fighters close in past 1000 rounds until a winner emerges', () => {
    const first = new Player(0, 'Первый');
    const second = new Player(2002, 'Второй');

    const winner = play([first, second]);
    expect(winner).not.toBeNull();
    expect(winner.isDead()).toBe(false);
    expect(first.isDead() || second.isDead()).toBe(true);
  });

  test('stops after stagnant rounds when fighters make no progress without maxRounds', () => {
    Math.random.mockReturnValue(0.99);
    const first = new Player(0, 'Первый');
    const second = new Player(1, 'Второй');

    expect(play([first, second])).toBeNull();
    expect(first.life).toBe(100);
    expect(second.life).toBe(100);
  });
});

describe('logger', () => {
  test('console logging can be turned on and off independently of a listener', () => {
    const output = jest.spyOn(console, 'log').mockImplementation(() => {});
    const listener = jest.fn();
    setLogListener(listener);

    emitLog('До');
    setConsoleLogging(true);
    emitLog('Бой');
    setConsoleLogging(false);
    emitLog('После');

    expect(output).toHaveBeenCalledTimes(1);
    expect(output).toHaveBeenCalledWith('Бой');
    expect(listener).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenNthCalledWith(1, { message: 'До' });
    expect(listener).toHaveBeenNthCalledWith(3, { message: 'После' });
  });

  test('listeners receive message and event fields until replaced or removed', () => {
    const first = jest.fn();
    const second = jest.fn();
    setLogListener(first);
    emitLog('Раунд 2', { type: 'round', round: 2 });
    setLogListener(second);
    emitLog('Конец');
    setLogListener(null);
    emitLog('Без слушателя');

    expect(first).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledWith({
      message: 'Раунд 2',
      type: 'round',
      round: 2,
    });
    expect(second).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledWith({ message: 'Конец' });
  });
});
