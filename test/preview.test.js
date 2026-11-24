import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, playTurn, previewDarts } from '../public/game.js';

test('live remaining score follows darts, removal, and misses without committing the turn', () => {
  const game = newGame();
  const darts = [{ value: 60, double: false }, { value: 20, double: false }, { value: 0, double: false }];
  assert.equal(previewDarts(game, []).remaining, 501);
  assert.equal(previewDarts(game, darts.slice(0, 1)).remaining, 441);
  assert.equal(previewDarts(game, darts).remaining, 421);
  assert.equal(previewDarts(game, darts.slice(0, 1)).remaining, 441);
  assert.equal(game.scores[0], 501);
  assert.equal(game.history.length, 0);
  assert.equal(game.active, 0);
});

test('live score respects busts, double-out finishes, and the next player', () => {
  let game = newGame(301, 'double');
  for (const total of [180, 0, 81, 0]) game = playTurn(game, total);
  assert.equal(game.scores[0], 40);
  assert.deepEqual(previewDarts(game, [{ value: 60 }]), { total: 60, remaining: 40, bust: true, won: false });
  assert.equal(previewDarts(game, [{ value: 39 }]).bust, true);
  assert.equal(previewDarts(game, [{ value: 20 }, { value: 20 }]).bust, true);
  assert.deepEqual(previewDarts(game, [{ value: 40, double: true }]), { total: 40, remaining: 0, bust: false, won: true });
  game = playTurn(game, 20);
  assert.equal(previewDarts(game, []).remaining, 301);
});
