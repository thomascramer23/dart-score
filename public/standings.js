function lineup(names) {
  const players = names.map((name, index) => ({ index, name, key: name.trim().toLowerCase() }));
  players.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  return { players, key: JSON.stringify(players.map(player => player.key)) };
}

export function withCompletedGame(standings, game) {
  if (game.winner === null) return standings;

  const { players, key } = lineup(game.names);
  const previous = standings.find(group => group.key === key);
  const checkout = game.history.at(-1).total;
  const group = {
    key,
    games: (previous?.games ?? 0) + 1,
    players: players.map(({ name, index }, position) => {
      const stats = previous?.players[position];
      const won = index === game.winner;
      const maximums = game.history.filter(turn => turn.player === index && !turn.bust && turn.total === 180).length;
      return {
        name,
        wins: (stats?.wins ?? 0) + Number(won),
        checkout: won ? Math.max(stats?.checkout ?? 0, checkout) : stats?.checkout ?? null,
        maximums: (stats?.maximums ?? 0) + maximums,
      };
    }),
  };
  return [group, ...standings.filter(entry => entry.key !== key)];
}

export function matchupKey(names) {
  return lineup(names).key;
}
