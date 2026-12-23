// Хранилище в файле: после перезапуска сервера заявки и очередь на месте.
import fs from 'node:fs';
import { MemoryStore } from '../core/lead-core.mjs';
export function fileStore(path) {
  const s = new MemoryStore(fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, 'utf8')) : undefined);
  s.onChange = d => { const tmp = path + '.tmp', fd = fs.openSync(tmp, 'w'); fs.writeSync(fd, JSON.stringify(d)); fs.fsyncSync(fd); fs.closeSync(fd); fs.renameSync(tmp, path); }; // запись целиком или никак
  return s;
}
