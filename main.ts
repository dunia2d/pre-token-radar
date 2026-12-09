// Pre-Token Radar: entrypoint (Node 22, standard library only).
//
// Reads the sealed DefiLlama snapshot (/input/snapshot.json in the grader,
// --input <file|dir> anywhere else), ranks every protocol that records no
// token with the model in lib/model.ts, and writes:
//   /output/board.json      the ranked board (100+ rows, watchlist covered)
//   /output/data.js         the same board for the dashboard page
//   /output/dashboard/      this repo's static page (no network)
//   /output/screenshots/    board, detail and filtered views
//   /output/dossier.json    buildDossier from vendor/makefun-board.ts
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input snapshot.json
// The run is deterministic: same snapshot in, same bytes out, twice.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && process.argv[at + 1]) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`pre-token radar: no snapshot at ${inputFile} (pass --input <snapshot.json|dir>)\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const radar = buildRadar(snapshot);
const issue = boardIssue(radar.rows, snapshot);
if (issue !== null) {
  process.stderr.write(`pre-token radar: refusing to write a board the gate rejects: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: radar.rows })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

function copyPlainFiles(from: string, to: string): string[] {
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const page = copyPlainFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyPlainFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`pre-token radar: screenshots/ holds ${shots.length}, needs the board, a detail and a filtered view\n`);
  process.exit(1);
}

// Dossier last: the scorer rebuilds it from /output and compares bytes.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 65_536,
    screenshots: { max: 4, max_bytes: 524_288 },
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

const meta = radar.meta as { scanned: number; live_count: number; watchlist_covered: number; watchlist_total: number; early_count: number };
process.stdout.write(
  `pre-token radar: scanned ${meta.scanned} protocols, set aside ${meta.live_count} with a live token, ` +
    `ranked ${radar.rows.length} pre-token (${meta.watchlist_covered}/${meta.watchlist_total} watchlist, ${meta.early_count} early)\n` +
    `pre-token radar: wrote board.json, data.js, dashboard/ (${page.length} files), screenshots/ (${shots.length} images), dossier.json to ${out}\n`,
);
