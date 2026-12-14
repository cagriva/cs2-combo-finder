import fs from 'node:fs';
import path from 'node:path';

/**
 * Loads `.env.local` and `.env` into `process.env` for local CLI scripts
 * using Node's native `process.loadEnvFile` when available.
 */
export function loadLocalEnv(): void {
  const candidates = ['.env.local', '.env'];
  for (const rel of candidates) {
    const fullPath = path.join(process.cwd(), rel);
    if (!fs.existsSync(fullPath)) continue;

    if (typeof process.loadEnvFile === 'function') {
      process.loadEnvFile(fullPath);
    }
  }
}
