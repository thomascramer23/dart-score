import { serveCompetition } from './competitions.mjs';

function competitionDatabase(db) {
  return {
    async create(code) {
      await db.prepare('INSERT INTO competitions (code) VALUES (?)').bind(code).run();
    },
    async games(code) {
      const { results } = await db.prepare(`
        SELECT results.game FROM competitions
        LEFT JOIN results ON results.code = competitions.code AND results.game IS NOT NULL
        WHERE competitions.code = ?
        ORDER BY results.rowid
      `).bind(code).all();
      if (!results.length) return null;
      return results.flatMap(row => row.game ? [JSON.parse(row.game)] : []);
    },
    async save(code, id, result) {
      const exists = await db.prepare('SELECT code FROM competitions WHERE code = ?').bind(code).first();
      if (!exists) return false;
      await db.prepare(`
        INSERT INTO results (code, id, revision, game) VALUES (?, ?, ?, ?)
        ON CONFLICT (code, id) DO UPDATE SET revision = excluded.revision, game = excluded.game
        WHERE excluded.revision > results.revision
      `).bind(code, id, result.revision, result.game === null ? null : JSON.stringify(result.game)).run();
      return true;
    },
  };
}

export default {
  fetch(request, env) {
    const pathname = new URL(request.url).pathname;
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    return serveCompetition(request, pathname, competitionDatabase(env.DB));
  },
};
