// Emberfall Hollow — the entry program (Node 22, standard library only).
//
// It hands the game in: it copies game/ and screenshots/ from beside this
// file into the output directory (MAKEFUN_OUTPUT_DIR, or /output in the
// grader) and writes /output/dossier.json with buildDossier from the
// vendored make.fun library. The run is deterministic: files are copied in
// sorted order, every copied file is set to mode 0644 and every directory
// inside the output to 0755 (the output directory itself is left alone:
// in the grader it is a root-owned mount this program cannot chmod), and
// nothing about the run (time, hostname, temp paths) leaks into the
// output, so two runs write byte-identical trees.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, from the competition rules: the dossier text is
// capped at 160 KiB, screenshots at 4 files of 256 KiB each, game/ at
// 993 files and directories and 48 MiB, paths at 1000 bytes.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function treeStats(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) {
        files += 1;
        bytes += statSync(path).size;
      } else {
        fail(`${path} is not a plain file or directory`);
      }
    }
  }
  return { files, bytes };
}

// Copy a tree in sorted order, then normalise modes so the output does
// not depend on the source checkout's permissions or umask.
function copyTreeSorted(source: string, target: string): void {
  mkdirSync(target, { recursive: true });
  const entries = readdirSync(source, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isDirectory()) copyTreeSorted(from, to);
    else if (entry.isFile()) cpSync(from, to);
    else fail(`${from} is not a plain file or directory`);
  }
}

function normaliseModes(dir: string): void {
  // Never chmod dir itself: in the grader it is the /output mount, owned
  // by root while this program runs as uid 65534, so chmod would fail
  // with EPERM and the run would exit 1. Only the entries inside it are
  // normalised; the first item popped is always dir itself.
  const stack = [dir];
  let root = true;
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (!root) chmodSync(current, 0o755);
    root = false;
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else chmodSync(path, 0o644);
    }
  }
}

const gameDir = join(REPO_ROOT, 'game');
const shotsDir = join(REPO_ROOT, 'screenshots');
if (!existsSync(gameDir)) fail('game/ is missing from the repository');
if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing');
if (!existsSync(shotsDir)) fail('screenshots/ is missing from the repository');

mkdirSync(OUTPUT_DIR, { recursive: true });
copyTreeSorted(gameDir, join(OUTPUT_DIR, 'game'));
copyTreeSorted(shotsDir, join(OUTPUT_DIR, 'screenshots'));
normaliseModes(OUTPUT_DIR);

const game = treeStats(join(OUTPUT_DIR, 'game'));
const shots = readdirSync(join(OUTPUT_DIR, 'screenshots'))
  .filter((name) => !name.startsWith('.'))
  .sort();
if (shots.length < 3 || shots.length > 4) {
  fail(`screenshots/ holds ${shots.length} images, need 3 or 4`);
}
for (const name of shots) {
  const size = statSync(join(OUTPUT_DIR, 'screenshots', name)).size;
  if (size > 262144) fail(`screenshots/${name} is ${size} bytes, over the 256 KiB cap`);
}

let dossier: Uint8Array;
try {
  dossier = buildDossier(OUTPUT_DIR, CAPS);
} catch (err) {
  if (err instanceof DossierError) fail(`no dossier.json written: ${err.message}`);
  throw err;
}
writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);
chmodSync(join(OUTPUT_DIR, 'dossier.json'), 0o644);

// Read the dossier back: the hand-in is only done when what is on disk
// is a complete, well-formed dossier under the 1.5 MiB cap.
const written = statSync(join(OUTPUT_DIR, 'dossier.json'));
if (written.size === 0 || written.size > 1572864) {
  fail(`dossier.json on disk is ${written.size} bytes, expected 1..1572864`);
}
const parsed = JSON.parse(new TextDecoder('utf-8').decode(dossier));
if (parsed.schema !== 'makefun/dossier/v1') fail('dossier.json has an unexpected schema');

console.log(
  `Emberfall Hollow: game/ ${game.files} files, ${game.bytes} bytes; ` +
  `screenshots/ ${shots.join(', ')}; dossier.json ${dossier.length} bytes`,
);
