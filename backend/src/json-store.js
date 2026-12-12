import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export function createJsonStore(file, createInitialValue) {
  function write(value) {
    mkdirSync(dirname(file), { recursive: true });
    const temporaryFile = `${file}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temporaryFile, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
      renameSync(temporaryFile, file);
    } finally {
      rmSync(temporaryFile, { force: true });
    }
  }

  function read() {
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const initialValue = createInitialValue();
      write(initialValue);
      return initialValue;
    }
  }

  return { read, write };
}
