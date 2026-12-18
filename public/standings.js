import { gameRecap } from './recap.js';

function lineup(names) {
  const players = names.map((name, index) => ({ index, name, key: name.trim().toLowerCase() }));
  players.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  return { players, key: JSON.stringify(players.map(player => player.key)) };
}

export function withCompletedGame(standings, game) {
  if (game.winner === null) return standings;

  const { players, key } = lineup(game.names);
  const previous = standings.find(group => group.key === key);
  const recap = gameRecap(game);
  const group = {
    key,
    games: (previous?.games ?? 0) + 1,
    gamesWithTurnStats: (previous?.gamesWithTurnStats ?? 0) + 1,
    players: players.map(({ name, index }, position) => {
      const stats = previous?.players[position];
      const { winner, checkout, turns, scored, highest, busts } = recap[index];
      const maximums = game.history.filter(turn => turn.player === index && !turn.bust && turn.total === 180).length;
      return {
        name,
        wins: (stats?.wins ?? 0) + Number(winner),
        checkout: winner ? Math.max(stats?.checkout ?? 0, checkout) : stats?.checkout ?? null,
        maximums: (stats?.maximums ?? 0) + maximums,
        turns: (stats?.turns ?? 0) + turns,
        points: (stats?.points ?? 0) + scored,
        bestTurn: highest === null ? stats?.bestTurn ?? null : Math.max(stats?.bestTurn ?? 0, highest),
        busts: (stats?.busts ?? 0) + busts,
      };
    }),
  };
  return [group, ...standings.filter(entry => entry.key !== key)];
}

export function matchupKey(names) {
  return lineup(names).key;
}
