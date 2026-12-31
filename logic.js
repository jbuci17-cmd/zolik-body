// Výpočty hry. Bez DOM a bez localStorage, aby sa dali testovať cez node --test.
//
// Hra: { id, players: [meno], settings, rounds: [[body hráča 0, body hráča 1, …]],
//        endedManually, extended, finishedAt, dealerShift }
// dealerShift: o koľko miest je rozdávanie posunuté oproti poradiu (po ručnej zmene)
// extended: po konci sa hrá ďalej, limit ani počet kôl už neplatia a hra sa končí ručne.
// settings: { winner: 'min' | 'max', end: 'limit' | 'rounds' | 'manual', limit, maxRounds }

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export const DEFAULT_SETTINGS = { winner: 'min', end: 'limit', limit: 500, maxRounds: 10 };

export function totals(game) {
  return game.players.map((_, i) => game.rounds.reduce((sum, round) => sum + round[i], 0));
}

/** Poradie od najlepšieho. Zhoda bodov = rovnaké miesto, ďalšie sa preskočí (1., 1., 3.). */
export function ranking(game) {
  const sum = totals(game);
  const better = game.settings.winner === 'max' ? (a, b) => a > b : (a, b) => a < b;
  return game.players
    .map((name, index) => ({
      name,
      index,
      total: sum[index],
      place: 1 + sum.filter((t) => better(t, sum[index])).length,
      shared: sum.filter((t) => t === sum[index]).length > 1,
    }))
    .sort((a, b) => a.place - b.place || a.index - b.index);
}

/** Indexy vedúcich hráčov. Pred prvým kolom nevedie nikto. */
export function leaders(game) {
  if (!game.rounds.length) return [];
  return ranking(game).filter((r) => r.place === 1).map((r) => r.index);
}

/** Kto rozdáva v danom kole (kolá od 0). Predvolene v tom, ktoré sa ešte len bude hrať. */
export function dealerIndex(game, roundIndex = game.rounds.length) {
  return (roundIndex + (game.dealerShift ?? 0)) % game.players.length;
}

/** Posun, pri ktorom najbližšie kolo rozdáva hráč `index`. Ďalej sa strieda od neho. */
export function dealerShiftFor(game, index) {
  const n = game.players.length;
  return (((index - game.rounds.length) % n) + n) % n;
}

export function isOver(game) {
  if (!game.rounds.length) return false;
  if (game.endedManually) return true;
  if (game.extended) return false;
  const { end, limit, maxRounds } = game.settings;
  if (end === 'limit') return totals(game).some((t) => t >= limit);
  if (end === 'rounds') return game.rounds.length >= maxRounds;
  return false;
}

/** Hodnota z poľa: { digits: '25', neg: true } → -25, prázdne pole → null. */
export function entryValue({ digits, neg }) {
  if (digits === '') return null;
  const n = Number(digits);
  return neg && n !== 0 ? -n : n;
}

export function toEntry(value) {
  return { digits: String(Math.abs(value)), neg: value < 0 };
}

/** Body celého kola, alebo null, kým niekomu chýba hodnota. */
export function roundFromEntries(entries) {
  const values = entries.map(entryValue);
  return values.includes(null) ? null : values;
}

/** Prvý hráč bez hodnoty, hľadá sa od pozície `from` dookola. -1, keď sú vyplnení všetci. */
export function nextEmpty(entries, from = 0) {
  for (let k = 0; k < entries.length; k++) {
    const i = (from + k) % entries.length;
    if (entryValue(entries[i]) === null) return i;
  }
  return -1;
}

export const cleanName = (name) => name.trim().replace(/\s+/g, ' ');
const nameKey = (name) => cleanName(name).toLocaleLowerCase('sk');
export const sameName = (a, b) => nameKey(a) === nameKey(b);

/** Mená z minulých hier, naposledy hrané prvé, bez opakovania. */
export function knownNames(games) {
  const seen = new Map();
  for (const game of [...games].reverse()) {
    for (const name of game.players) {
      if (!seen.has(nameKey(name))) seen.set(nameKey(name), name);
    }
  }
  return [...seen.values()];
}

export const finishedGames = (games) => games.filter(isOver);

/** Počet výhier každého hráča v dohraných hrách. Delené prvé miesto je výhra pre všetkých na ňom. */
export function winCounts(games) {
  const done = finishedGames(games);
  const wins = new Map(knownNames(done).map((name) => [nameKey(name), { name, wins: 0, games: 0 }]));
  for (const game of done) {
    for (const r of ranking(game)) {
      const row = wins.get(nameKey(r.name));
      row.games++;
      if (r.place === 1) row.wins++;
    }
  }
  return [...wins.values()].sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name, 'sk'));
}

/** Slovenské tvary: plural(3, 'kolo', 'kolá', 'kôl') → '3 kolá' */
export function plural(n, one, few, many) {
  return `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
}
