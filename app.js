import * as L from './logic.js';

const KEY = 'zolik-body';
const NAME_MAX = 16;
const app = document.getElementById('app');

/* ---------- Stav a ukladanie ---------- */

const emptySetup = () => ({ players: [], name: '', settings: { ...L.DEFAULT_SETTINGS } });
const emptyState = () => ({
  games: [], // všetky hry od najstaršej; dohrané sa spoznajú cez L.isOver
  currentId: null,
  screen: 'setup', // setup | table | round | end | history
  back: 'setup', // kam sa vrátiť z histórie
  setup: emptySetup(),
  round: null, // rozpísané kolo { index, isNew, entries }
});

let saveFailed = false;
let state = load();

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    if (raw) return { ...emptyState(), ...JSON.parse(raw) };
  } catch {
    // Nečitateľné dáta odložíme bokom, aby ich prvé uloženie neprepísalo.
    try { if (raw) localStorage.setItem(`${KEY}-poskodene`, raw); } catch { /* úložisko nie je dostupné */ }
  }
  return emptyState();
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
}

const current = () => state.games.find((g) => g.id === state.currentId);

function go(screen) {
  state.screen = screen;
  save();
  render();
}

/* ---------- Pomôcky na vykresľovanie ---------- */

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const signed = (n) => (n < 0 ? `−${-n}` : String(n));
const num = (n) => `<span class="num${n < 0 ? ' neg' : ''}">${signed(n)}</span>`;
const rounds = (n) => L.plural(n, 'kolo', 'kolá', 'kôl');
const names = (list) => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} a ${list.at(-1)}`;

function page({ title, left = '', right = '', strip = '', main, mainClass = '', footer = '' }) {
  return `
    <header>${left}<h1>${title}</h1>${right}</header>
    ${saveFailed ? '<p class="warning" role="alert">Body sa nedajú uložiť do telefónu. Nezatváraj stránku.</p>' : ''}
    ${strip}
    <main class="${mainClass}">${main}</main>
    ${footer && `<footer>${footer}</footer>`}`;
}

const button = (action, label, cls = 'btn', attrs = '') =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`;

/* ---------- Obrazovky ---------- */

const screens = {
  setup() {
    const { players, name, settings: s } = state.setup;
    const known = L.knownNames(state.games).filter((n) => !players.some((p) => L.sameName(p, n)));
    const full = players.length >= L.MAX_PLAYERS;
    const radio = (group, value, label) =>
      `<label><input type="radio" name="${group}" value="${value}" id="${group}-${value}" ${s[group] === value ? 'checked' : ''}>${label}</label>`;

    return page({
      title: 'Nová hra',
      right: button('history', 'História', 'right'),
      main: `
        <h2>Hráči v poradí, v akom sedia</h2>
        ${players.length ? `<ol class="players">${players.map((p, i) => `
          <li><span class="hint">${i + 1}.</span><span class="name">${esc(p)}</span>
            ${button('up', '↑', 'square', `id="up-${i}" data-i="${i}" aria-label="${esc(p)} vyššie" ${i === 0 ? 'disabled' : ''}`)}
            ${button('down', '↓', 'square', `id="down-${i}" data-i="${i}" aria-label="${esc(p)} nižšie" ${i === players.length - 1 ? 'disabled' : ''}`)}
            ${button('drop', '×', 'square', `data-i="${i}" aria-label="Odobrať hráča ${esc(p)}"`)}
          </li>`).join('')}</ol>` : ''}
        ${full ? `<p class="hint" style="margin-top:10px">Viac ako ${L.MAX_PLAYERS} hráčov sa pridať nedá.</p>` : `
          <form class="add" data-form="add">
            <input type="text" id="name" maxlength="${NAME_MAX}" value="${esc(name)}" placeholder="Meno hráča" aria-label="Meno hráča"
              autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" enterkeyhint="done">
            <button class="btn">Pridať</button>
          </form>
          <p class="hint" id="name-note" role="status"></p>
          ${known.length ? `<div class="chips">${known.map((n) => button('pick', `+ ${esc(n)}`, 'chip', `data-name="${esc(n)}"`)).join('')}</div>` : ''}`}

        <fieldset><h2>Vyhráva</h2>
          <div class="choice">${radio('winner', 'min', 'Najmenej bodov')}${radio('winner', 'max', 'Najviac bodov')}</div>
        </fieldset>
        <fieldset><h2>Koniec hry</h2>
          <div class="choice">${radio('end', 'limit', 'Limit bodov')}${radio('end', 'rounds', 'Počet kôl')}${radio('end', 'manual', 'Ručne')}</div>
          ${s.end === 'manual' ? '<p class="hint" style="margin-top:10px">Hru ukončíš tlačidlom v tabuľke.</p>' : ''}
          ${s.end === 'limit' ? amount('limit', 'Končí sa, keď niekto dosiahne', s.limit) : ''}
          ${s.end === 'rounds' ? amount('maxRounds', 'Počet kôl', s.maxRounds) : ''}
        </fieldset>`,
      footer: button('start', startLabel(), 'btn primary', 'id="start"'),
    });
  },

  table() {
    const g = current();
    const sum = L.totals(g);
    const lead = L.leaders(g);
    const over = L.isOver(g);
    const dealer = L.dealerIndex(g);
    const rule = g.extended ? 'Predĺžená hra' : { limit: `Do ${g.settings.limit} bodov`, rounds: `Na ${rounds(g.settings.maxRounds)}`, manual: 'Žolík' }[g.settings.end];

    return page({
      title: rule,
      left: over ? '' : button('finish', 'Ukončiť', ''),
      right: button('history', 'História', 'right'),
      strip: over
        ? '<p class="dealer">Hra sa skončila</p>'
        : button('dealer', `Rozdáva <strong>${esc(g.players[dealer])}</strong> <span class="change">Zmeniť</span>`, 'dealer'),
      mainClass: 'table',
      main: `
        <table>
          <thead><tr><th scope="col">Kolo</th>${g.players.map((p, i) => `
            <th scope="col" class="${lead.includes(i) ? 'leader' : ''}">
              <span class="tag">${lead.includes(i) ? 'vedie' : ''}</span>
              <span class="name">${esc(p)}</span>
              <span class="total${sum[i] < 0 ? ' neg' : ''} num">${signed(sum[i])}</span>
              <span class="tag">${!over && i === dealer ? 'rozdáva' : ''}</span>
            </th>`).join('')}</tr></thead>
          <tbody>${g.rounds.map((r, i) => `
            <tr data-action="edit" data-i="${i}">
              <td><button type="button" aria-label="Opraviť ${i + 1}. kolo">${i + 1}</button></td>
              ${r.map((v) => `<td>${num(v)}</td>`).join('')}
            </tr>`).join('')}</tbody>
        </table>
        <p class="empty">${g.rounds.length ? 'Kolo opravíš alebo zmažeš ťuknutím naň.' : 'Zatiaľ nie je zapísané žiadne kolo.'}</p>`,
      footer: over
        ? button('results', 'Výsledky', 'btn primary')
        : button('new-round', `Zapísať ${g.rounds.length + 1}. kolo`, 'btn primary'),
    });
  },

  round() {
    const g = current();
    const { index, isNew } = state.round;
    const sum = L.totals(g);
    return page({
      title: isNew ? `${index + 1}. kolo` : `Oprava ${index + 1}. kola`,
      left: button('close-round', 'Späť', ''),
      main: `
        ${g.players.map((p, i) => `
          <div class="entry" data-i="${i}">
            <label for="points-${i}">${esc(p)}<small>spolu ${signed(sum[i])}</small></label>
            ${button('sign', '+', 'square', `data-i="${i}"`)}
            <input type="text" id="points-${i}" data-points="${i}" inputmode="numeric" pattern="[0-9]*" maxlength="5"
              autocomplete="off" enterkeyhint="next" aria-label="Body: ${esc(p)}">
            ${button('zero', 'Zavrel', 'zero', `data-i="${i}" aria-label="${esc(p)} zavrel, 0 bodov"`)}
          </div>`).join('')}
        ${isNew ? '' : button('delete-round', 'Zmazať kolo', 'btn danger remove')}`,
      footer: button('save-round', '', 'btn primary', 'id="save-round"'),
    });
  },

  end() {
    const g = current();
    const rank = L.ranking(g);
    const first = rank.filter((r) => r.place === 1).map((r) => r.name);
    return page({
      title: 'Koniec hry',
      right: button('history', 'História', 'right'),
      main: `
        <p class="verdict">${first.length > 1 ? 'Delené 1. miesto:' : 'Vyhráva'} ${esc(names(first))}</p>
        <ol class="results">${rank.map((r) => `
          <li class="${r.place === 1 ? 'first' : ''}">
            <span class="place">${r.place}.${r.shared ? '<small>delené</small>' : ''}</span>
            <span class="name">${esc(r.name)}</span>${num(r.total)}
          </li>`).join('')}</ol>
        <div class="stack">
          ${button('extend', 'Pridať ďalšie kolá')}
          ${button('new-game', 'Nová hra')}
          ${button('to-table', 'Tabuľka a opravy')}
        </div>`,
      footer: button('rematch', 'Odveta', 'btn primary'),
    });
  },

  history() {
    const done = L.finishedGames(state.games).sort((a, b) => b.finishedAt - a.finishedAt);
    const date = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    return page({
      title: 'História',
      left: button('close-history', 'Späť', ''),
      main: !done.length ? '<p class="empty">Dohrané hry sa ukážu tu.</p>' : `
        <h2>Výhry</h2>
        <ul class="wins">${L.winCounts(state.games).map((w) => `
          <li><span class="name">${esc(w.name)}</span>
            <span class="count">${L.plural(w.wins, 'výhra', 'výhry', 'výhier')} <span class="hint">z ${w.games}</span></span></li>`).join('')}</ul>
        <h2>Dohrané hry</h2>
        ${done.map((g) => `
          <section class="past">
            <p class="when">${date.format(g.finishedAt)} · ${rounds(g.rounds.length)}${g.settings.winner === 'max' ? ' · vyhráva najviac' : ''}</p>
            <ol>${L.ranking(g).map((r) => `
              <li class="${r.place === 1 ? 'first' : ''}"><span>${r.place}.</span><span>${esc(r.name)}</span>${num(r.total)}</li>`).join('')}</ol>
          </section>`).join('')}`,
    });
  },
};

const amount = (id, label, value) => `
  <div class="amount"><label for="${id}">${label}</label>
    <input type="text" id="${id}" data-setting="${id}" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="off" class="num" value="${esc(value)}"></div>`;

let shown = null; // naposledy vykreslená obrazovka
function render() {
  const screen = state.screen !== 'setup' && state.screen !== 'history' && !current() ? 'setup' : state.screen;
  const scroll = screen === shown ? app.querySelector('main').scrollTop : 0;
  app.innerHTML = screens[screen]();
  app.querySelector('main').scrollTop = scroll;
  shown = screen;
  if (screen === 'round') syncRound();
  if (screen === 'table') { // posledné kolá sú dole
    const main = app.querySelector('main');
    main.scrollTop = main.scrollHeight;
  }
}

/* ---------- Nová hra ---------- */

function startProblem() {
  const { players, name, settings: s } = state.setup;
  const pending = L.cleanName(name) && !players.some((p) => L.sameName(p, name)) ? 1 : 0;
  const missing = L.MIN_PLAYERS - players.length - pending;
  if (missing > 0) return missing === 1 ? 'Pridaj ešte 1 hráča' : `Pridaj aspoň ${missing} hráčov`;
  if (s.end === 'limit' && !(Number(s.limit) > 0)) return 'Zadaj limit bodov';
  if (s.end === 'rounds' && !(Number(s.maxRounds) > 0)) return 'Zadaj počet kôl';
  return '';
}
const startLabel = () => startProblem() || 'Začať hru';

function addPlayer(raw) {
  const { players } = state.setup;
  const name = L.cleanName(raw);
  if (!name || players.length >= L.MAX_PLAYERS) return '';
  if (players.some((p) => L.sameName(p, name))) return `${name} už v hre je. Pridaj k menu napríklad písmeno.`;
  players.push(name);
  return '';
}

function newGame(players, settings) {
  const game = {
    id: Date.now(), players: [...players], settings: { ...settings },
    rounds: [], endedManually: false, extended: false, finishedAt: null, dealerShift: 0,
  };
  state.games.push(game);
  state.currentId = game.id;
  state.setup = emptySetup();
  state.round = null;
  go('table');
}

/* ---------- Kolo ---------- */

/** Prenesie rozpísané kolo do už vykreslených polí, aby sa klávesnica nezatvorila. */
function syncRound() {
  const { entries, isNew } = state.round;
  const g = current();
  app.querySelectorAll('.entry').forEach((row, i) => {
    const input = row.querySelector('input');
    if (input.value !== entries[i].digits) input.value = entries[i].digits;
    const sign = row.querySelector('.square');
    sign.textContent = entries[i].neg ? '−' : '+';
    sign.setAttribute('aria-label', `${g.players[i]}: znamienko ${entries[i].neg ? 'mínus' : 'plus'}, prepnúť`);
    row.classList.toggle('minus', entries[i].neg);
    row.classList.toggle('closed', L.entryValue(entries[i]) === 0);
  });
  const next = L.nextEmpty(entries, focusedPlayer() + 1);
  document.getElementById('save-round').textContent =
    next >= 0 ? `Ďalej: ${g.players[next]}` : isNew ? 'Uložiť kolo' : 'Uložiť opravu';
}

const focusedPlayer = () => Number(document.activeElement?.dataset?.points ?? -1);

function focusPlayer(i) {
  const input = document.getElementById(`points-${i}`);
  input.focus({ preventScroll: true });
  input.select();
  input.closest('.entry').scrollIntoView({ block: 'center' });
}

function openRound(index, isNew) {
  const g = current();
  const draft = state.round;
  // Rozpísané nové kolo prežije návrat do tabuľky, oprava starého kola nie.
  if (!(isNew && draft?.isNew && draft.index === index)) {
    state.round = {
      index, isNew,
      entries: isNew ? g.players.map(() => ({ digits: '', neg: false })) : g.rounds[index].map(L.toEntry),
    };
  }
  go('round');
  const next = L.nextEmpty(state.round.entries);
  if (next >= 0) focusPlayer(next);
}

/** Po každej zmene kôl: prepočíta, či sa hra skončila, a otvorí správnu obrazovku. */
function roundsChanged() {
  const g = current();
  if (!g.rounds.length) g.endedManually = false;
  const over = L.isOver(g);
  g.finishedAt = over ? g.finishedAt ?? Date.now() : null;
  state.round = null;
  go(over ? 'end' : 'table');
}

function saveRound() {
  const { index, entries } = state.round;
  const next = L.nextEmpty(entries, focusedPlayer() + 1);
  if (next >= 0) return focusPlayer(next);
  current().rounds[index] = L.roundFromEntries(entries);
  roundsChanged();
}

function ask(text, yes) {
  const dialog = document.getElementById('confirm');
  document.getElementById('confirm-text').textContent = text;
  document.getElementById('confirm-yes').textContent = yes;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

/** Index vybratého hráča, alebo null, keď sa výber zavrie bez zmeny. */
function askDealer(g) {
  const dialog = document.getElementById('dealer');
  const now = L.dealerIndex(g);
  document.getElementById('dealer-list').innerHTML = g.players.map((p, i) =>
    `<button value="${i}" class="btn${i === now ? ' primary' : ''}" ${i === now ? 'autofocus aria-current="true"' : ''}>${esc(p)}</button>`).join('');
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === '' ? null : Number(dialog.returnValue)), { once: true });
  });
}

/* ---------- Ovládanie ---------- */

const actions = {
  up: (i) => movePlayer(i, i - 1, 'up'),
  down: (i) => movePlayer(i, i + 1, 'down'),
  drop(i) { state.setup.players.splice(i, 1); save(); render(); },
  pick(_, el) { addPlayer(el.dataset.name); save(); render(); },
  start() {
    if (startProblem()) return document.getElementById(state.setup.players.length < L.MIN_PLAYERS ? 'name' : state.setup.settings.end === 'limit' ? 'limit' : 'maxRounds')?.focus();
    addPlayer(state.setup.name); // meno, ktoré ostalo v poli bez ťuknutia na Pridať
    const s = state.setup.settings;
    newGame(state.setup.players, { ...s, limit: Number(s.limit) || L.DEFAULT_SETTINGS.limit, maxRounds: Number(s.maxRounds) || L.DEFAULT_SETTINGS.maxRounds });
  },

  async dealer() {
    const g = current();
    const picked = await askDealer(g);
    if (picked === null) return;
    g.dealerShift = L.dealerShiftFor(g, picked);
    save();
    render();
  },

  'new-round': () => openRound(current().rounds.length, true),
  edit: (i) => openRound(i, false),
  'close-round'() { if (!state.round.isNew) state.round = null; go('table'); },
  'save-round': saveRound,
  sign(i) {
    const e = state.round.entries[i];
    e.neg = !e.neg;
    save();
    focusPlayer(i);
    syncRound();
  },
  zero(i) {
    state.round.entries[i] = { digits: '0', neg: false };
    save();
    const next = L.nextEmpty(state.round.entries, i + 1);
    if (next >= 0) focusPlayer(next);
    syncRound();
  },
  async 'delete-round'() {
    const { index } = state.round;
    if (!await ask(`Zmazať ${index + 1}. kolo? Súčty sa prepočítajú.`, 'Zmazať kolo')) return;
    current().rounds.splice(index, 1);
    roundsChanged();
  },

  async finish() {
    const g = current();
    if (!g.rounds.length) {
      if (!await ask('Zrušiť hru? Zatiaľ v nej nie je žiadne kolo.', 'Zrušiť hru')) return;
      state.games = state.games.filter((x) => x !== g);
      state.setup = { players: g.players, name: '', settings: g.settings };
      state.currentId = null;
      state.round = null;
      return go('setup');
    }
    const draft = state.round?.entries.some((e) => L.entryValue(e) !== null);
    if (!await ask(`Ukončiť hru po ${g.rounds.length}. kole?${draft ? ' Rozpísané kolo sa nezaráta.' : ''}`, 'Ukončiť hru')) return;
    g.endedManually = true;
    roundsChanged();
  },
  extend() { Object.assign(current(), { extended: true, endedManually: false, finishedAt: null }); go('table'); },
  results: () => go('end'),
  'to-table': () => go('table'),
  rematch: () => newGame(current().players, current().settings),
  'new-game'() { state.currentId = null; go('setup'); },

  history() { state.back = state.screen; go('history'); },
  'close-history': () => go(state.back),
};

function movePlayer(from, to, dir) {
  const { players } = state.setup;
  [players[from], players[to]] = [players[to], players[from]];
  save();
  render();
  document.getElementById(`${dir}-${to}`)?.focus();
}

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (el) actions[el.dataset.action](Number(el.dataset.i), el);
});

// Ťuknutie na tlačidlo pri zápise kola nesmie zobrať poľu fokus, inak by sa zatvorila klávesnica.
app.addEventListener('mousedown', (e) => {
  if (state.screen === 'round' && e.target.closest('button')) e.preventDefault();
});

app.addEventListener('submit', (e) => {
  e.preventDefault();
  const note = addPlayer(state.setup.name);
  if (!note) state.setup.name = '';
  save();
  render();
  document.getElementById('name')?.focus();
  const status = document.getElementById('name-note');
  if (status) status.textContent = note;
});

app.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.points) {
    const entry = state.round.entries[el.dataset.points];
    if (/[-−]/.test(el.value)) entry.neg = true; // klávesnice, ktoré mínus majú
    entry.digits = el.value.replace(/\D/g, '').slice(0, 4);
    if (el.value !== entry.digits) el.value = entry.digits;
    save();
    syncRound();
  } else if (el.id === 'name') {
    state.setup.name = el.value;
    save();
    document.getElementById('start').textContent = startLabel();
  } else if (el.dataset.setting) {
    el.value = el.value.replace(/\D/g, '');
    state.setup.settings[el.dataset.setting] = el.value;
    save();
    document.getElementById('start').textContent = startLabel();
  } else if (el.type === 'radio') {
    state.setup.settings[el.name] = el.value;
    save();
    render();
    document.getElementById(`${el.name}-${el.value}`).focus({ preventScroll: true });
    if (el.name === 'end') app.querySelector('.amount')?.scrollIntoView({ block: 'nearest' });
  }
});

app.addEventListener('focusin', (e) => {
  if (!e.target.dataset.points) return;
  e.target.select();
  syncRound();
});

app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.dataset.points) { e.preventDefault(); saveRound(); }
});

/* ---------- Klávesnica, druhá záložka, offline ---------- */

const vv = window.visualViewport;
function fitViewport() {
  if (vv.scale > 1.01) return; // používateľ si stránku priblížil
  const style = document.documentElement.style;
  style.setProperty('--top', `${vv.offsetTop}px`);
  style.setProperty('--height', `${vv.height}px`);
  document.documentElement.classList.toggle('keyboard', window.innerHeight - vv.height > 120);
}
if (vv) {
  vv.addEventListener('resize', () => {
    fitViewport();
    document.activeElement?.closest?.('.entry')?.scrollIntoView({ block: 'center' });
  });
  vv.addEventListener('scroll', fitViewport);
  fitViewport();
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY) { state = load(); render(); }
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

render();
