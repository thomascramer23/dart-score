import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, playTurn, undoTurn } from '../public/game.js';
import { matchupKey, withCompletedGame } from '../public/standings.js';

test('completed results follow names across rematches and exclude busts from 180s', () => {
  const first = [180, 0, 180, 180, 121].reduce((game, total) => playTurn(game, total), newGame(301, 'straight', ['Alex', 'Sam']));
  const second = [180, 0, 21, 0, 100].reduce((game, total) => playTurn(game, total), newGame(301, 'straight', ['SAM', 'Alex']));
  const archived = withCompletedGame([], first);
  const [group] = withCompletedGame(archived, second);

  assert.equal(group.key, matchupKey(['Sam', 'Alex']));
  assert.equal(group.games, 2);
  assert.equal(group.gamesWithTurnStats, 2);
  assert.deepEqual(group.players, [
    { name: 'Alex', wins: 1, checkout: 121, maximums: 1, turns: 5, points: 301, bestTurn: 180, busts: 1 },
    { name: 'SAM', wins: 1, checkout: 100, maximums: 2, turns: 5, points: 481, bestTurn: 180, busts: 0 },
  ]);
  assert.equal(archived[0].games, 1);
});

test('older totals remain while detailed stats cover only games with turn data', () => {
  const names = ['Alex', 'Sam'];
  const archived = [{
    key: matchupKey(names),
    games: 4,
    players: [
      { name: 'Alex', wins: 3, checkout: 150, maximums: 4 },
      { name: 'Sam', wins: 1, checkout: 40, maximums: 2 },
    ],
  }];
  const game = [180, 0, 121].reduce((state, total) => playTurn(state, total), newGame(301, 'straight', names));
  const [group] = withCompletedGame(archived, game);
  assert.equal(group.games, 5);
  assert.equal(group.gamesWithTurnStats, 1);
  assert.deepEqual(group.players[0], {
    name: 'Alex', wins: 4, checkout: 150, maximums: 5, turns: 2, points: 301, bestTurn: 180, busts: 0,
  });
});

test('undo removes a current result and a three-player game has its own standings', () => {
  const duel = [180, 0, 121].reduce((game, total) => playTurn(game, total), newGame(301, 'straight', ['Alex', 'Sam']));
  const trio = [180, 0, 0, 121].reduce((game, total) => playTurn(game, total), newGame(301, 'straight', ['Alex', 'Sam', 'Jo']));
  const archived = withCompletedGame([], duel);
  const standings = withCompletedGame(archived, trio);

  assert.equal(standings.length, 2);
  assert.equal(standings[0].games, 1);
  assert.deepEqual(standings[0].players.map(player => player.wins), [1, 0, 0]);
  assert.equal(standings[0].players[1].checkout, null);
  assert.equal(withCompletedGame(archived, undoTurn(trio)), archived);
  assert.equal(withCompletedGame(archived, newGame()), archived);
});
