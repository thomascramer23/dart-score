import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function competitionFiles(directory) {
  let writes = Promise.resolve();
  const file = code => path.join(directory, code + '.json');
  async function read(code) {
    try { return JSON.parse(await readFile(file(code), 'utf8')); }
    catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
  }

  return {
    async create(code) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(file(code), '{}', { flag: 'wx', mode: 0o600 });
    },
    async games(code) {
      const results = await read(code);
      return results && Object.values(results).flatMap(result => result.game ? [result.game] : []);
    },
    save(code, id, result) {
      const operation = writes.then(async () => {
        const results = await read(code);
        if (!results) return false;
        if (result.revision <= (results[id]?.revision ?? 0)) return true;
        results[id] = result;
        const temporary = file(code) + '.tmp';
        await writeFile(temporary, JSON.stringify(results), { mode: 0o600 });
        await rename(temporary, file(code));
        return true;
      });
      writes = operation.catch(() => {});
      return operation;
    },
  };
}
