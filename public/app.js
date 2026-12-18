import { newGame, playTurn, undoTurn, checkoutRoute, previewDarts } from './game.js';
import { gameRecap, rememberNames, turnFeedback } from './recap.js';
import { createCaller } from './caller.js';
import { matchupKey, withCompletedGame } from './standings.js';

const $ = id => document.getElementById(id);
const caller = createCaller($('caller'));
const storageKey = 'double-top-game-v1';
const namesKey = 'double-top-player-names-v1';
let rememberedNames = rememberNames([], []);
try {
  const savedNames = JSON.parse(localStorage.getItem(namesKey));
  if (Array.isArray(savedNames) && savedNames.length === 3 && savedNames.every(name => typeof name === 'string' && name.length <= 24)) rememberedNames = rememberNames([], savedNames);
} catch { /* The current game can still restore if name preferences are unavailable. */ }
let game = newGame(501, 'straight', rememberedNames.slice(0, 2));
let standings = [];
let competitionCode = '';
let sharedResult = null;
let pendingResults = [];
let syncTask;
let mode = 'keypad';
let darts = [];
let notice = '';
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (Array.isArray(saved?.standings)) standings = saved.standings;
  competitionCode = saved?.competitionCode ?? '';
  sharedResult = saved?.sharedResult ?? null;
  pendingResults = saved?.pendingResults ?? [];
  if (saved && [301, 501].includes(saved.start) && ['straight', 'double'].includes(saved.rule) && Array.isArray(saved.names) && [2, 3].includes(saved.names.length) && saved.names.every(n => typeof n === 'string' && n.length <= 24) && Array.isArray(saved.history)) {
    let restored = newGame(saved.start, saved.rule, saved.names, saved.starter ?? 0);
    for (const turn of saved.history) restored = playTurn(restored, turn.total, turn.lastDouble);
    game = restored;
    rememberedNames = rememberNames(rememberedNames, game.names);
  }
} catch { notice = 'Saved game unavailable. A fresh game is ready.'; }

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify({ ...game, standings, competitionCode, sharedResult, pendingResults })); }
  catch { $('save-message').textContent = 'Storage unavailable — keep this tab open to keep playing.'; document.querySelector('.local-note').textContent = 'Playing without saving'; }
}
function persistNames() {
  try { localStorage.setItem(namesKey, JSON.stringify(rememberedNames)); } catch { /* Game saving reports storage availability. */ }
}
let feedbackTimer;
let feedbackFadeTimer;
function hideFeedback() {
  clearTimeout(feedbackTimer);
  clearTimeout(feedbackFadeTimer);
  $('turn-feedback').hidden = true;
  $('turn-feedback').classList.remove('fading');
}
function fadeFeedback() {
  clearTimeout(feedbackTimer);
  clearTimeout(feedbackFadeTimer);
  $('turn-feedback').classList.add('fading');
  feedbackFadeTimer = setTimeout(hideFeedback, 350);
}
function showFeedback() {
  hideFeedback();
  const feedback = turnFeedback(game);
  if (!feedback) return;
  $('turn-feedback').dataset.kind = feedback.kind;
  $('feedback-title').textContent = feedback.title;
  $('feedback-detail').textContent = feedback.detail;
  $('turn-feedback').hidden = false;
  feedbackTimer = setTimeout(fadeFeedback, 2000);
}
function showRecap() {
  $('next-game').hidden = game.winner === null;
  $('recap-new-game').hidden = game.winner !== null;
  $('recap-title').textContent = game.winner === null ? 'The game so far.' : `${game.names[game.winner]} wins!`;
  $('recap-subtitle').textContent = `${game.start} · ${game.rule === 'double' ? 'Double out' : 'Straight out'} · ${game.history.length} turns played${game.winner === null ? ' · In progress' : ''}`;
  $('recap-players').replaceChildren(...gameRecap(game).map(stats => {
    const card = textElement('article', '', 'recap-player' + (stats.winner ? ' recap-winner' : ''));
    const heading = textElement('div', '', 'recap-player-heading');
    heading.append(textElement('h3', stats.name), textElement('span', stats.winner ? 'WINNER' : `${stats.remaining} left`));
    const list = document.createElement('dl');
    for (const [label, value] of [['Turns', stats.turns], ['Turn average', stats.average === null ? '—' : stats.average.toFixed(1)], ['Highest turn', stats.highest ?? '—'], ['Busts', stats.busts], ['Points scored', stats.scored], ['Checkout', stats.checkout ?? '—']]) {
      const stat = document.createElement('div');
      stat.append(textElement('dt', label), textElement('dd', value)); list.append(stat);
    }
    card.append(heading, list); return card;
  }));
  $('recap').showModal();
}
function textElement(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}
function renderStandings(group) {
  $('standings-summary').textContent = group
    ? `${group.games} completed ${group.games === 1 ? 'game' : 'games'}`
    : 'No completed games for this matchup yet.';
  $('standings-table').hidden = !group;
  const coverage = $('standings-coverage');
  const gamesWithTurnStats = group?.gamesWithTurnStats ?? 0;
  coverage.hidden = !group || gamesWithTurnStats === group.games;
  if (!coverage.hidden) coverage.textContent = `Turn average, highest turn and busts are available for ${gamesWithTurnStats} of ${group.games} completed games.`;
  if (!group) return;

  const headings = group.players.map(player => {
    const heading = textElement('th', player.name);
    heading.scope = 'col';
    return heading;
  });
  $('standings-headings').replaceChildren(textElement('td', ''), ...headings);
  const metrics = [
    ['Wins', player => player.wins],
    ['Losses', player => group.games - player.wins],
    ['Win rate', player => `${Math.round(100 * player.wins / group.games)}%`],
    ['Best checkout', player => player.checkout ?? '—'],
    ['180s', player => player.maximums],
    ['Turn average', player => player.turns ? (player.points / player.turns).toFixed(1) : '—'],
    ['Highest turn', player => player.bestTurn ?? '—'],
    ['Busts', player => player.busts ?? '—'],
  ];
  $('standings-rows').replaceChildren(...metrics.map(([label, value]) => {
    const row = document.createElement('tr');
    const heading = textElement('th', label);
    heading.scope = 'row';
    row.append(heading, ...group.players.map(player => textElement('td', value(player))));
    return row;
  }));
}
function renderMatchups(groups, selectedKey = '') {
  const currentKey = matchupKey(game.names);
  const matchups = $('standings-matchup');
  const options = groups.map(group => {
    const option = textElement('option', group.players.map(player => player.name).join(' vs '));
    option.value = group.key;
    return option;
  });
  if (!groups.some(group => group.key === currentKey)) {
    const option = textElement('option', game.names.join(' vs '));
    option.value = currentKey;
    options.unshift(option);
  }
  matchups.replaceChildren(...options);
  matchups.value = options.some(option => option.value === selectedKey) ? selectedKey : currentKey;
  matchups.onchange = () => renderStandings(groups.find(group => group.key === matchups.value));
  matchups.onchange();
}

async function competitionRequest({ code, method = 'GET', result } = {}) {
  const headers = {};
  if (code) headers.Authorization = `Bearer ${code}`;
  if (result) headers['Content-Type'] = 'application/json';
  const endpoint = result ? `/api/competitions/results/${result.id}` : '/api/competitions';
  const response = await fetch(endpoint, { method, headers, body: result ? JSON.stringify(result) : undefined });
  if (response.status === 404) throw new Error('Competition code not found.');
  if (!response.ok) throw new Error('Competition server is unavailable.');
  return response.json();
}

function queueSharedResult(result) {
  if (!sharedResult && !competitionCode) return;
  if (!sharedResult) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    sharedResult = { id, code: competitionCode, revision: 0 };
  }
  sharedResult.revision++;
  pendingResults = pendingResults.filter(item => item.id !== sharedResult.id);
  pendingResults.push({ ...sharedResult, game: result });
}

function syncResults() {
  syncTask ??= (async () => {
    const attempted = new Set();
    while (true) {
      const result = pendingResults.find(item => !attempted.has(`${item.id}:${item.revision}`));
      if (!result) break;
      attempted.add(`${result.id}:${result.revision}`);
      try {
        await competitionRequest({ code: result.code, method: 'PUT', result });
        pendingResults = pendingResults.filter(item => item.id !== result.id || item.revision !== result.revision);
        persist();
      } catch { /* Keep the result for the next sync attempt. */ }
    }
  })().finally(() => { syncTask = undefined; });
  return syncTask;
}

let standingsRequest = 0;
async function refreshStandings() {
  const request = ++standingsRequest;
  const code = competitionCode;
  $('competition-connect').hidden = Boolean(code);
  $('competition-connected').hidden = !code;
  $('competition-code').value = code;
  const status = $('competition-status');
  if (!code) {
    status.textContent = 'Local standings are saved in this browser.';
    $('standings-matchup').disabled = false;
    renderMatchups(withCompletedGame(standings, game));
    return;
  }

  $('standings-summary').textContent = 'Loading shared standings…';
  $('standings-table').hidden = true;
  $('standings-coverage').hidden = true;
  $('standings-matchup').disabled = true;
  status.textContent = 'Completed games are shared with anyone who has this code.';
  try {
    await syncResults();
    const result = await competitionRequest({ code });
    if (request !== standingsRequest) return;
    const currentKey = matchupKey(game.names);
    const selected = $('standings-matchup').value;
    const defaultKey = result.standings.some(group => group.key === currentKey) ? currentKey : result.standings[0]?.key;
    renderMatchups(result.standings, result.standings.some(group => group.key === selected) ? selected : defaultKey);
    if (pendingResults.some(item => item.code === code)) status.textContent = 'Some results are waiting to sync. Try Refresh.';
  } catch {
    if (request !== standingsRequest) return;
    $('standings-summary').textContent = 'Could not load shared standings. Try Refresh.';
  } finally {
    if (request === standingsRequest) $('standings-matchup').disabled = false;
  }
}

async function connectCompetition(create) {
  const code = $('join-code').value.replace(/[\s-]/g, '').toUpperCase();
  const status = $('competition-status');
  if (!create && !/^[A-F0-9]{20}$/.test(code)) {
    status.textContent = 'Enter a 20-character competition code.';
    return;
  }
  $('join-competition').disabled = $('create-competition').disabled = true;
  status.textContent = 'Connecting…';
  try {
    const result = await competitionRequest(create ? { method: 'POST' } : { code });
    competitionCode = create ? result.code : code;
    $('join-code').value = '';
    persist();
    await refreshStandings();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    $('join-competition').disabled = $('create-competition').disabled = false;
  }
}

function showStandings() {
  $('standings').showModal();
  void refreshStandings();
}
function render() {
  $('scoreboard').classList.toggle('three-players', game.names.length === 3);
  $('game-badge').replaceChildren(document.createTextNode(game.start + ' '), textElement('span', game.rule === 'double' ? 'DOUBLE OUT' : 'STRAIGHT OUT'));
  $('scoreboard').replaceChildren(...game.names.map((name, index) => {
    const turns = game.history.filter(t => t.player === index);
    const average = turns.length ? (turns.reduce((s, t) => s + (t.bust ? 0 : t.total), 0) / turns.length).toFixed(1) : '—';
    const card = document.createElement('article');
    card.className = 'player' + (game.active === index ? ' active' : '') + (game.winner === index ? ' won' : '');
    if (game.active === index) card.setAttribute('aria-current', 'true');
    card.setAttribute('aria-label', `${name}: ${game.scores[index]} remaining${game.winner === index ? ', winner' : game.active === index ? ', your turn' : ''}`);
    const top = textElement('div', '', 'player-top');
    top.append(textElement('span', String(index + 1).padStart(2, '0'), 'avatar'), textElement('span', name));
    // Reserve the same badge space for every player so switching turns cannot resize cards.
    const turnTag = textElement('span', game.winner === index ? 'WINNER' : 'YOUR TURN', 'turn-tag');
    if (game.active !== index) { turnTag.classList.add('waiting-turn'); turnTag.setAttribute('aria-hidden', 'true'); }
    top.append(turnTag);
    const bottom = textElement('div', '', 'player-bottom');
    for (const [label, value] of [['Turn avg.', average], ['Last turn', turns.length ? (turns.at(-1).bust ? 'Bust' : turns.at(-1).total) : '—']]) {
      const stat = textElement('span', label); stat.append(textElement('b', value)); bottom.append(stat);
    }
    card.append(top, textElement('div', game.scores[index], 'remaining'), textElement('div', 'POINTS REMAINING', 'remaining-label'), bottom);
    return card;
  }));
  $('turn-title').textContent = game.winner === null ? 'Make your mark' : 'That’s game!';
  const currentName = game.names[game.active];
  const turnText = textElement('div', '', 'turn-banner-text');
  turnText.append(textElement('span', game.winner === null ? 'UP TO THROW' : 'GAME COMPLETE', 'turn-banner-label'), textElement('strong', game.winner === null ? `${currentName}’s turn` : `${currentName} wins!`));
  $('turn-banner').replaceChildren(textElement('span', String(game.active + 1).padStart(2, '0'), 'turn-banner-player'), turnText, textElement('span', game.winner === null ? `${game.scores[game.active]} left` : 'Winner', 'turn-banner-score'));
  $('submit-label').textContent = game.winner === null ? 'Submit score' : 'Game complete';
  $('rule-help').textContent = game.rule === 'double' ? 'Reach exactly zero with your final dart on a double (or inner bull). Leaving 1 or missing the double is a bust.' : 'Get to exactly zero to win. Go below zero and your turn is a bust.';
  $('turn-count').textContent = `${game.history.length} TURN${game.history.length === 1 ? '' : 'S'}`;
  $('history').replaceChildren();
  if (!game.history.length) {
    const empty = textElement('div', '', 'empty-history');
    empty.append(textElement('div', '◎', 'target'), textElement('h3', 'Every great game starts at zero.'), textElement('p', 'Your turns will appear here. Make the first one count.'));
    $('history').append(empty);
  } else {
    const list = textElement('div', '', 'history-list');
    [...game.history].reverse().forEach((turn, i) => {
      const row = textElement('div', '', 'history-row');
      const name = textElement('div', game.names[turn.player], 'history-name');
      name.append(textElement('small', `${turn.before} → ${turn.after} remaining`));
      row.append(textElement('span', String(game.history.length - i).padStart(2, '0'), 'history-index'), name, textElement('span', turn.bust ? 'BUST' : turn.total, 'history-score' + (turn.bust ? ' bust' : '')));
      list.append(row);
    });
    $('history').append(list);
  }
  $('undo').disabled = !game.history.length;
  $('show-recap').disabled = !game.history.length;
  $('submit-score').disabled = game.winner !== null;
  $('score').disabled = game.winner !== null;
  $('keypad').querySelectorAll('button').forEach(b => b.disabled = game.winner !== null);
  document.querySelectorAll('[data-total]').forEach(b => b.disabled = game.winner !== null);
  updateEntry();
  $('status').textContent = notice;
}

function updateEntry() {
  const total = Number($('score').value);
  $('double-option').hidden = game.rule !== 'double' || total !== game.scores[game.active] || game.winner !== null;
  const preview = previewDarts(game, darts);
  const terminal = preview.bust || preview.won;
  $('dart-slots').replaceChildren(...[0, 1, 2].map(i => textElement('span', darts[i]?.label ?? `Dart ${i + 1}`, 'dart-slot' + (darts[i] ? ' filled' : ''))));
  $('board-total').textContent = preview.total;
  $('board-remaining').textContent = preview.remaining;
  $('board-live-score').dataset.state = preview.bust ? 'bust' : preview.won ? 'win' : 'playing';
  $('board-live-note').textContent = preview.bust ? 'Bust — your score stays the same. Submit to pass the turn.' : preview.won ? 'Game shot! Submit to confirm your win.' : 'Live score · Submit to confirm your turn.';
  if (mode === 'board') $('turn-banner').querySelector('.turn-banner-score').textContent = game.winner !== null ? 'Winner' : `${preview.remaining} left`;
  $('miss').disabled = darts.length >= 3 || game.winner !== null || terminal;
  $('remove-dart').disabled = !darts.length;
  $('entry-help').textContent = game.winner !== null ? 'Start a new game for a rematch, or undo the last turn.' : mode === 'board' ? (terminal ? 'Turn complete. Submit your score to continue.' : 'D = double · T = treble · inner bull = 50 · outer bull = 25') : 'Enter the total for your turn, then pass it over.';
  if (mode === 'keypad') $('turn-banner').querySelector('.turn-banner-score').textContent = game.winner !== null ? 'Winner' : `${game.scores[game.active]} left`;
  const remaining = mode === 'board' ? preview.remaining : game.scores[game.active];
  const dartsLeft = mode === 'board' ? 3 - darts.length : 3;
  const route = game.winner === null && !(mode === 'board' && terminal) ? checkoutRoute(remaining, game.rule, dartsLeft) : null;
  $('checkout').hidden = !route;
  if (route) {
    $('checkout-title').textContent = `${game.names[game.active]}, finish ${remaining} in ${route.length} dart${route.length === 1 ? '' : 's'}`;
    $('checkout-route').replaceChildren(...route.map((target, index) => {
      const step = textElement('div', '', 'checkout-target');
      step.setAttribute('aria-label', `${target.name}, ${target.value} points`);
      step.append(textElement('small', `DART ${(mode === 'board' ? darts.length : 0) + index + 1}`), textElement('strong', target.label), textElement('small', `${target.value} points`));
      return step;
    }));
    $('checkout-note').textContent = route.map(target => target.value).join(' + ') + ` = ${remaining} · ` + (game.rule === 'double' ? 'Finish on a double.' : 'Exactly zero wins.');
  }
}
function boardTerminal() {
  const preview = previewDarts(game, darts);
  return preview.bust || preview.won;
}
function clearDraft() { darts = []; $('score').value = ''; $('last-double').checked = false; }
function addDart(value, label, double) {
  if (darts.length >= 3 || game.winner !== null || boardTerminal()) return;
  darts.push({ value, label, double });
  notice = ''; $('status').textContent = ''; updateEntry();
}
function setMode(next) {
  mode = next;
  clearDraft();
  for (const name of ['keypad', 'board']) {
    $(name + '-view').hidden = mode !== name;
    $(name + '-tab').classList.toggle('selected', mode === name);
    $(name + '-tab').setAttribute('aria-pressed', String(mode === name));
  }
  updateEntry();
}
$('keypad-tab').onclick = () => setMode('keypad');
$('board-tab').onclick = () => setMode('board');
// Pointer taps should score, rather than focus a distant SVG segment and scroll to it.
// Keyboard users still reach and activate the same controls normally.
document.querySelector('.entry-panel').addEventListener('pointerdown', event => {
  if (event.isPrimary && event.button === 0 && event.target.closest('#dartboard [data-value], #submit-score, #keypad button, [data-total], #miss, #remove-dart')) event.preventDefault();
});
$('score').addEventListener('input', () => {
  $('score').value = $('score').value.replace(/\D/g, '').slice(0, 3);
  $('last-double').checked = false;
  $('status').textContent = '';
  updateEntry();
});
$('keypad').onclick = event => {
  const key = event.target.closest('[data-key]')?.dataset.key;
  if (!key || game.winner !== null) return;
  const input = $('score');
  if (key === 'clear') input.value = '';
  else if (key === 'back') input.value = input.value.slice(0, -1);
  else input.value = (input.value === '0' ? key : input.value + key).slice(0, 3);
  $('last-double').checked = false;
  $('status').textContent = '';
  updateEntry();
};
document.querySelectorAll('[data-total]').forEach(button => button.onclick = () => {
  $('score').value = button.dataset.total;
  $('last-double').checked = false;
  $('status').textContent = '';
  updateEntry();
});
$('submit-score').onclick = () => {
  if (game.winner !== null) return;
  if ((mode === 'keypad' && $('score').value === '') || (mode === 'board' && !darts.length)) { $('status').textContent = 'Enter a score first. Use 0 for a missed turn.'; return; }
  const total = mode === 'keypad' ? Number($('score').value) : darts.reduce((s, d) => s + d.value, 0);
  const double = mode === 'keypad' ? $('last-double').checked : darts.at(-1)?.double;
  try {
    const player = game.active;
    game = playTurn(game, total, double);
    const turn = game.history.at(-1);
    if (game.winner !== null) queueSharedResult(game);
    notice = game.winner !== null ? `${game.names[player]} wins! Nicely thrown.` : turn.bust ? `Bust! ${game.names[player]} stays on ${turn.before}. ${game.names[game.active]}, you’re up.` : `${total} scored. ${game.names[game.active]}, you’re up.`;
    clearDraft(); persist(); render();
    if (game.winner !== null) void syncResults();
    showFeedback();
    if (game.winner !== null) showRecap();
    caller.announce(game);
  } catch (error) { $('status').textContent = error.message; }
};
$('score').addEventListener('keydown', event => { if (event.key === 'Enter') $('submit-score').click(); });
$('undo').onclick = () => {
  const undoWin = game.winner !== null && sharedResult;
  caller.stop(); hideFeedback(); game = undoTurn(game); clearDraft();
  if (undoWin) queueSharedResult(null);
  notice = 'Last turn undone. ' + game.names[game.active] + ', you’re up.';
  persist(); render();
  if (undoWin) void syncResults();
};
$('dismiss-feedback').onclick = fadeFeedback;
$('show-recap').onclick = showRecap;
$('show-standings').onclick = showStandings;
$('competition-connect').onsubmit = event => { event.preventDefault(); void connectCompetition(false); };
$('create-competition').onclick = () => { void connectCompetition(true); };
$('refresh-competition').onclick = () => { void refreshStandings(); };
$('leave-competition').onclick = () => {
  competitionCode = '';
  persist();
  void refreshStandings();
};
$('competition-code').onclick = event => event.currentTarget.select();
window.addEventListener('online', () => { void syncResults(); });
$('close-recap').onclick = () => $('recap').close();
$('recap-new-game').onclick = () => { $('recap').close(); $('new-game').click(); };
$('next-game').onclick = () => {
  if (game.winner === null) return;
  const starter = (game.starter + 1) % game.names.length;
  startGame(newGame(game.start, game.rule, game.names, starter));
  $('recap').close();
};
$('miss').onclick = () => addDart(0, 'Miss', false);
$('remove-dart').onclick = () => { darts.pop(); updateEntry(); };
function updatePlayerFields() {
  const thirdPlayer = $('player-count').value === '3';
  $('player-3-field').hidden = !thirdPlayer;
  $('name-3').disabled = !thirdPlayer;
  updateStarterOptions();
}
function updateStarterOptions() {
  const selected = $('starting-player').value;
  const options = Array.from({ length: Number($('player-count').value) }, (_, index) => {
    const option = textElement('option', $('name-' + (index + 1)).value.trim() || `Player ${index + 1}`);
    option.value = String(index);
    return option;
  });
  const random = textElement('option', 'Choose randomly');
  random.value = 'random';
  $('starting-player').replaceChildren(...options, random);
  $('starting-player').value = selected === 'random' || options.some(option => option.value === selected) ? selected : '0';
}
for (const id of ['name-1', 'name-2', 'name-3']) $(id).addEventListener('input', updateStarterOptions);
$('player-count').onchange = updatePlayerFields;
$('new-game').onclick = () => {
  $('start-score').value = game.start;
  $('finish-rule').value = game.rule;
  $('name-1').value = game.names[0]; $('name-2').value = game.names[1];
  $('player-count').value = String(game.names.length);
  $('name-3').value = game.names[2] || rememberedNames[2];
  $('remembered-players').replaceChildren(...rememberedNames.map(name => { const option = document.createElement('option'); option.value = name; return option; }));
  updatePlayerFields();
  $('starting-player').value = String(game.starter ?? 0);
  $('setup').showModal();
};
$('cancel-setup').onclick = () => $('setup').close();
function startGame(nextGame, random = false) {
  standings = withCompletedGame(standings, game);
  game = nextGame;
  sharedResult = null;
  hideFeedback();
  caller.stop();
  clearDraft();
  notice = `${game.names[game.starter]} starts${random ? ' — randomly selected' : ''}!`;
  persist();
  render();
}
$('setup-form').onsubmit = event => {
  event.preventDefault();
  const names = Array.from({ length: Number($('player-count').value) }, (_, i) => $('name-' + (i + 1)).value.trim() || `Player ${i + 1}`);
  const startingPlayer = $('starting-player').value;
  const random = startingPlayer === 'random';
  const nextGame = newGame(Number($('start-score').value), $('finish-rule').value, names, random ? 'random' : Number(startingPlayer));
  rememberedNames = rememberNames(rememberedNames, names);
  persistNames();
  startGame(nextGame, random);
  $('setup').close();
};

const ns = 'http://www.w3.org/2000/svg';
function svgElement(tag, attrs) {
  const element = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}
function buildBoard() {
  const svg = svgElement('svg', { viewBox: '-180 -180 360 360', width: 360, height: 360, class: 'board-svg', role: 'group', 'aria-label': 'Dartboard. Select a scoring segment for each dart.' });
  svg.append(svgElement('circle', { r: 179, fill: '#26342f' }));
  const numbers = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const point = (r, angle) => [r * Math.sin(angle * Math.PI / 180), -r * Math.cos(angle * Math.PI / 180)];
  function interactive(el, value, label, double = false) {
    el.setAttribute('data-value', value);
    el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); el.setAttribute('aria-label', `${label}: ${value} points`);
    el.addEventListener('click', () => addDart(value, label, double));
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addDart(value, label, double); } });
    svg.append(el);
  }
  numbers.forEach((number, i) => {
    const a = i * 18 - 9, b = i * 18 + 9;
    [[40, 87, 1], [87, 115, 3], [115, 154, 1], [154, 176, 2]].forEach(([inner, outer, multiple]) => {
      const p = point(outer, a), q = point(outer, b), r = point(inner, b), s = point(inner, a);
      const d = `M${p} A${outer},${outer} 0 0 1 ${q} L${r} A${inner},${inner} 0 0 0 ${s} Z`;
      const label = `${multiple === 2 ? 'D' : multiple === 3 ? 'T' : ''}${number}`;
      const segment = svgElement('path', { d, fill: multiple === 1 ? (i % 2 ? '#ede6d2' : '#313c35') : (i % 2 ? '#517c62' : '#d66c51'), stroke: '#a4ac94', 'stroke-width': .65 });
      interactive(segment, number * multiple, label, multiple === 2);
    });
    const [x, y] = point(134.5, i * 18);
    const text = svgElement('text', { x, y, fill: i % 2 ? '#26342f' : '#f7f0dc', 'font-size': 17, 'font-weight': 700, 'font-family': 'DM Sans, sans-serif', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'pointer-events': 'none' });
    text.textContent = number; svg.append(text);

  });
  interactive(svgElement('circle', { r: 40, fill: '#517c62', stroke: '#b6bea4', 'stroke-width': .7 }), 25, 'Outer bull');
  interactive(svgElement('circle', { r: 20, fill: '#d66c51', stroke: '#b6bea4', 'stroke-width': .7 }), 50, 'Bull', true);
  $('dartboard').replaceChildren(svg);
}
buildBoard();
render();
persist();
persistNames();
if (pendingResults.length) void syncResults();
