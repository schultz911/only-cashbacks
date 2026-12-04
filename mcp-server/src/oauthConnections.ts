import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Connection {
  uid: string;
  auth_time: number;
  clientId: string;
  expiresAt: number;
  access: string;
  refresh: string;
}

export const hashOAuthToken = (token: string) => createHash('sha256').update(token).digest('base64url');

export function createOAuthConnectionStore(directory?: string) {
  // A Railway volume is mounted by one replica. Synchronous mutations make
  // rotation and revocation atomic relative to each other in that process.
  if (directory) mkdirSync(directory, { recursive: true, mode: 0o700 });
  const memory = new Map<string, Connection>();
  const read = (id: string): Connection | undefined => {
    if (!directory) return memory.get(id);
    try {
      return JSON.parse(readFileSync(join(directory, id), 'utf8')) as Connection;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  };
  return {
    atCapacity: () => !directory && memory.size >= 2048,
    save(id: string, record: Connection) {
      if (!directory) {
        memory.set(id, record);
        return;
      }
      const path = join(directory, id);
      writeFileSync(path + '.tmp', JSON.stringify(record), { mode: 0o600, flush: true });
      renameSync(path + '.tmp', path);
    },
    remove(id: string) {
      if (directory) rmSync(join(directory, id), { force: true });
      else memory.delete(id);
    },
    find(token: unknown, allow: 'access' | 'refresh' | 'either') {
      if (typeof token !== 'string' || token.length > 100) return;
      const match = /^oc_(access|refresh)_([\w-]{43})\.[\w-]{43}$/.exec(token);
      if (!match) return;
      const kind = match[1] as 'access' | 'refresh';
      if (allow !== 'either' && kind !== allow) return;
      const id = match[2];
      const record = read(id);
      if (record?.[kind] === hashOAuthToken(token)) return { id, record };
    },
  };
}
