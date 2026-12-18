import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { competitionFiles } from '../competition-files.mjs';
import { serveCompetition } from '../competitions.mjs';
import { newGame, playTurn } from '../public/game.js';

test('competition results persist and an older upload cannot restore an undone win', async t => {
  globalThis.crypto ??= webcrypto;
  const directory = await mkdtemp(path.join(tmpdir(), 'dart-competition-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let store = competitionFiles(directory);
  const endpoint = '/api/competitions';
  const request = (pathname = endpoint, method = 'GET', code, body) => serveCompetition(
    new Request('http://localhost' + pathname, {
      method,
      headers: code ? { Authorization: 'Bearer ' + code } : {},
      body: body && JSON.stringify(body),
    }),
    pathname,
    store,
  );
  const { code } = await (await request(endpoint, 'POST')).json();
  assert.match(code, /^[0-9A-F]{20}$/);
  assert.equal((await request()).status, 404);
  const result = endpoint + '/results/' + 'a'.repeat(32);
  const game = [180, 0, 121].reduce((state, total) => playTurn(state, total), newGame(301, 'straight', ['Alex', 'Sam']));
  assert.equal((await request(result, 'PUT', code, { revision: 1, game: newGame() })).status, 400);
  assert.equal((await request(result, 'PUT', code, { revision: 1, game })).status, 200);
  assert.equal((await request(result, 'PUT', code, { revision: 1, game })).status, 200);

  store = competitionFiles(directory);
  const { standings } = await (await request(endpoint, 'GET', code)).json();
  assert.equal(standings[0].games, 1);
  assert.equal(standings[0].players[0].wins, 1);
  await Promise.all([
    request(result, 'PUT', code, { revision: 2, game: null }),
    request(result, 'PUT', code, { revision: 1, game }),
  ]);
  assert.deepEqual(await (await request(endpoint, 'GET', code)).json(), { standings: [] });
});
