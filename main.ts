// Entrypoint for Cinderfen (make.fun best-survival-game-20261130-2200).
// Copies static game/ and screenshots/ into /output (or MAKEFUN_OUTPUT_DIR)
// and generates /output/dossier.json via the vendored makefun-game library.

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function ensureWorldReadable(rootDir: string): void {
  const stack = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const st = lstatSync(current);
    if (st.isDirectory()) {
      chmodSync(current, 0o755);
      for (const entry of readdirSync(current)) {
        stack.push(join(current, entry));
      }
    } else if (st.isFile()) {
      chmodSync(current, 0o644);
    }
  }
}

mkdirSync(OUTPUT_DIR, { recursive: true, mode: 0o755 });
cpSync(join(REPO_ROOT, 'game'), join(OUTPUT_DIR, 'game'), { recursive: true });
mkdirSync(join(OUTPUT_DIR, 'screenshots'), { recursive: true, mode: 0o755 });
if (existsSync(join(REPO_ROOT, 'screenshots'))) {
  cpSync(join(REPO_ROOT, 'screenshots'), join(OUTPUT_DIR, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(OUTPUT_DIR, CAPS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier, { mode: 0o644 });
  ensureWorldReadable(OUTPUT_DIR);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Dossier build refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
