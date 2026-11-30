// EMBERFALL — the hand-in program for the best-survival-game bounty
// (Node 22, standard library only).
//
// What it does, in two steps:
//   1. Stage the entry: copy game/ and screenshots/ from beside this file
//      into the output directory (MAKEFUN_OUTPUT_DIR, or /output inside the
//      grader's container).
//   2. Ask the vendored make.fun library to build dossier.json from that
//      staged directory — the summary the judge reads — and write it there.
//      If the library refuses the entry, print what it found and exit 1,
//      so a local run shows the problem before anything is submitted.
//
// The game itself is plain static files under game/ (game/index.html and its
// ES modules, no library and no network request) and the screenshots are 4
// real renders of the game, the first by name the cover. Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The caps the scorer enforces: only text_max_bytes shapes the dossier's
 *  bytes; the rest refuse an entry the scorer would refuse. */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** A quick local pre-flight, so a refusal names the file that caused it. */
function preflight(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  const shotsDir = join(dir, 'screenshots');
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  } catch {
    problems.push('screenshots/ is missing or unreadable');
  }
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ holds ${shots.length} images (needs 3 or 4)`);
  }
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name}: bad name`);
    if (lstatSync(join(shotsDir, name)).size > 262144) problems.push(`screenshots/${name} is over 256 KiB`);
  }
  return problems;
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const found = preflight(out);
if (found.length > 0) {
  console.error(`main.ts: entry refused (${found.length} reason${found.length === 1 ? '' : 's'}):`);
  for (const line of found) console.error(`  ${line}`);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log('main.ts: dossier.json written');
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
