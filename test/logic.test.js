import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

const game = (rounds, settings = {}, players = ['Ján', 'Eva', 'Mišo', 'Zuza'], extra = {}) => ({
  players, rounds, settings: { ...L.DEFAULT_SETTINGS, ...settings }, endedManually: false, ...extra,
});

test('súčty vrátane záporných bodov', () => {
  assert.deepEqual(L.totals(game([[0, 25, -10, 40], [15, 0, -5, 30]])), [15, 25, -15, 70]);
  assert.deepEqual(L.totals(game([])), [0, 0, 0, 0]);
});

test('súčty sa po oprave a zmazaní kola prepočítajú', () => {
  const g = game([[1, 2, 3, 4], [10, 20, 30, 40]]);
  g.rounds[0] = [5, 5, 5, 5];
  assert.deepEqual(L.totals(g), [15, 25, 35, 45]);
  g.rounds.splice(1, 1);
  assert.deepEqual(L.totals(g), [5, 5, 5, 5]);
});

test('poradie: vyhráva najmenej aj najviac bodov', () => {
  const rounds = [[30, 10, -5, 20]];
  assert.deepEqual(L.ranking(game(rounds)).map((r) => r.name), ['Mišo', 'Eva', 'Zuza', 'Ján']);
  assert.deepEqual(L.ranking(game(rounds, { winner: 'max' })).map((r) => r.name), ['Ján', 'Zuza', 'Eva', 'Mišo']);
});

test('poradie: pri zhode delené miesto a ďalšie sa preskočí', () => {
  const r = L.ranking(game([[10, 5, 10, 50]]));
  assert.deepEqual(r.map((x) => [x.name, x.place, x.shared]), [
    ['Eva', 1, false], ['Ján', 2, true], ['Mišo', 2, true], ['Zuza', 4, false],
  ]);
});

test('vedúci hráči', () => {
  assert.deepEqual(L.leaders(game([])), []);
  assert.deepEqual(L.leaders(game([[10, 5, 5, 50]])), [1, 2]);
  assert.deepEqual(L.leaders(game([[10, 5, 5, 50]], { winner: 'max' })), [3]);
});

test('rozdávajúci sa strieda podľa poradia', () => {
  const zero = [0, 0, 0, 0];
  assert.equal(L.dealerIndex(game([])), 0);
  assert.equal(L.dealerIndex(game([zero, zero, zero])), 3);
  assert.equal(L.dealerIndex(game([zero, zero, zero, zero])), 0);
  assert.equal(L.dealerIndex(game([zero, zero, zero]), 1), 1);
});

test('ručná zmena rozdávajúceho, ďalej sa strieda od neho', () => {
  const zero = [0, 0, 0, 0];
  for (const rounds of [[], [zero], [zero, zero, zero, zero, zero, zero]]) {
    for (const pick of [0, 1, 2, 3]) {
      const g = game(rounds);
      g.dealerShift = L.dealerShiftFor(g, pick);
      assert.equal(L.dealerIndex(g), pick);
      g.rounds = [...rounds, zero];
      assert.equal(L.dealerIndex(g), (pick + 1) % 4);
    }
  }
});

test('koniec hry pri limite bodov', () => {
  assert.equal(L.isOver(game([[499, 0, 0, 0]])), false);
  assert.equal(L.isOver(game([[499, 0, 0, 0], [1, 0, 0, 0]])), true);
  assert.equal(L.isOver(game([[-500, 0, 0, 0]])), false);
  assert.equal(L.isOver(game([[100, 0, 0, 0]], { limit: 100, winner: 'max' })), true);
});

test('koniec hry po počte kôl', () => {
  const s = { end: 'rounds', maxRounds: 2 };
  assert.equal(L.isOver(game([[900, 0, 0, 0]], s)), false);
  assert.equal(L.isOver(game([[1, 0, 0, 0], [1, 0, 0, 0]], s)), true);
});

test('ručný koniec', () => {
  const s = { end: 'manual' };
  assert.equal(L.isOver(game([[9999, 0, 0, 0]], s)), false);
  assert.equal(L.isOver(game([[1, 0, 0, 0]], s, undefined, { endedManually: true })), true);
  assert.equal(L.isOver(game([], s, undefined, { endedManually: true })), false);
});

test('predĺžená hra sa končí už len ručne', () => {
  const rounds = [[600, 0, 0, 0], [1, 0, 0, 0]];
  for (const s of [{}, { end: 'rounds', maxRounds: 1 }]) {
    assert.equal(L.isOver(game(rounds, s)), true);
    assert.equal(L.isOver(game(rounds, s, undefined, { extended: true })), false);
    assert.equal(L.isOver(game(rounds, s, undefined, { extended: true, endedManually: true })), true);
  }
});

test('hodnota z poľa', () => {
  assert.equal(L.entryValue({ digits: '', neg: true }), null);
  assert.equal(L.entryValue({ digits: '25', neg: true }), -25);
  assert.equal(L.entryValue({ digits: '007', neg: false }), 7);
  assert.ok(Object.is(L.entryValue({ digits: '0', neg: true }), 0), 'nesmie vzniknúť -0');
  assert.deepEqual(L.toEntry(-25), { digits: '25', neg: true });
});

test('kolo je úplné, až keď má hodnotu každý hráč', () => {
  const e = (digits, neg = false) => ({ digits, neg });
  assert.equal(L.roundFromEntries([e('5'), e('')]), null);
  assert.deepEqual(L.roundFromEntries([e('5', true), e('0')]), [-5, 0]);
  assert.equal(L.nextEmpty([e(''), e('5'), e('')], 1), 2);
  assert.equal(L.nextEmpty([e(''), e('5'), e('5')], 2), 0);
  assert.equal(L.nextEmpty([e('1'), e('5')]), -1);
});

test('mená z minulých hier: naposledy hrané prvé, bez opakovania', () => {
  const games = [game([], {}, ['Ján', 'Eva']), game([], {}, ['Mišo', 'ján'])];
  assert.deepEqual(L.knownNames(games), ['Mišo', 'ján', 'Eva']);
  assert.ok(L.sameName(' Ján ', 'JÁN'));
});

test('výhry: len dohrané hry, delené miesto sa ráta obom', () => {
  const s = { end: 'rounds', maxRounds: 1 };
  const games = [
    game([[5, 5]], s, ['Ján', 'Eva']),
    game([[0, 5]], s, ['Ján', 'Eva']),
    game([], s, ['Ján', 'Cyril']),
  ];
  assert.deepEqual(L.winCounts(games), [
    { name: 'Ján', wins: 2, games: 2 }, { name: 'Eva', wins: 1, games: 2 },
  ]);
});

test('slovenské tvary čísloviek', () => {
  const k = (n) => L.plural(n, 'kolo', 'kolá', 'kôl');
  assert.deepEqual([0, 1, 2, 4, 5, 22].map(k), ['0 kôl', '1 kolo', '2 kolá', '4 kolá', '5 kôl', '22 kôl']);
});
