import { newGame, playTurn } from './public/game.js';
import { withCompletedGame } from './public/standings.js';

function completedGame(input) {
  const { names, start, rule, starter, history } = input;
  if (!Array.isArray(names) || ![2, 3].includes(names.length) || !names.every(name => typeof name === 'string' && name.trim() && name.length <= 24) ||
      ![301, 501].includes(start) || !['straight', 'double'].includes(rule) ||
      !Array.isArray(history) || history.length > 2000) throw new Error('Invalid game.');
  const game = history.reduce((game, turn) => {
    if (typeof turn.lastDouble !== 'boolean') throw new Error('Invalid turn.');
    return playTurn(game, turn.total, turn.lastDouble);
  }, newGame(start, rule, names, starter));
  if (game.winner === null) throw new Error('Game is still in progress.');
  return game;
}

async function readResult(req) {
  const reader = req.body?.getReader();
  if (!reader) throw new Error('Missing result.');
  const decoder = new TextDecoder();
  let body = '';
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 256_000) {
      await reader.cancel();
      throw new Error('Result is too large.');
    }
    body += decoder.decode(value, { stream: true });
  }
  const { revision, game } = JSON.parse(body + decoder.decode());
  if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('Invalid revision.');
  return { revision, game: game === null ? null : completedGame(game) };
}

export async function serveCompetition(req, pathname, store) {
  const respond = (status, data) => new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
  const base = '/api/competitions';
  const resultPath = /^\/api\/competitions\/results\/([a-f0-9]{32})$/.exec(pathname);
  if (pathname !== base && !resultPath) return respond(404, { error: 'Endpoint not found.' });
  try {
    if (pathname === base && req.method === 'POST') {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(10)), byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
      await store.create(code);
      return respond(201, { code, standings: [] });
    }

    const code = /^Bearer ([A-F0-9]{20})$/.exec(req.headers.get('authorization') ?? '')?.[1];
    if (!code) return respond(404, { error: 'Competition code not found.' });
    if (pathname === base && req.method === 'GET') {
      const games = await store.games(code);
      if (!games) return respond(404, { error: 'Competition code not found.' });
      return respond(200, { standings: games.reduce(withCompletedGame, []) });
    }
    if (resultPath && req.method === 'PUT') {
      const result = await readResult(req).catch(() => null);
      if (!result) return respond(400, { error: 'Invalid game result.' });
      if (!await store.save(code, resultPath[1], result)) return respond(404, { error: 'Competition code not found.' });
      return respond(200, { saved: true });
    }
    return respond(405, { error: 'Method not allowed.' });
  } catch (error) {
    console.error('Competition storage error:', error);
    return respond(500, { error: 'Competition storage is unavailable.' });
  }
}
