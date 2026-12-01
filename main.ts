// EMBERLIGHT — entry point (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library,
// no network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file into the output directory and writes
// output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader's container MAKEFUN_OUTPUT_DIR stands in for /output.
// The grader runs this as an unprivileged user in a read-only directory,
// so this file never deletes anything: it only creates the output
// directory and copies files into it.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The caps the scorer enforces (from the kit's reference gate.json):
// at most 4 screenshots of 256 KiB, game/ at most 993 entries / 48 MiB,
// every path under game/ at most 1000 bytes. buildDossier stops at its
// first refusal; the report below lists every one, so a local run shows
// all of them at once instead of one at a time.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal report: what buildDossier would refuse, all at once ------

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function listDir(path: string, shown: string, found: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    found.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

function walkGame(dir: string, caps: DossierCaps, found: string[]): void {
  const root = join(dir, 'game');
  if (!isDir(root)) {
    found.push('dossier: game/ is missing or not a directory (static files, index.html at its root)');
    return;
  }
  let entries = 0;
  let totalBytes = 0;
  const stack = [''];
  const largest: { path: string; bytes: number }[] = [];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    for (const e of listDir(rel === '' ? root : join(root, rel), rel === '' ? 'game/' : `game/${rel}/`, found)) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) {
        found.push(`dossier cap: game/${path} is a path of ${Buffer.byteLength(path)} bytes (max ${GAME_PATH_MAX_BYTES})`);
      }
      entries++;
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) {
        totalBytes += st.size;
        largest.push({ path, bytes: st.size });
      } else {
        found.push(`dossier: game/${path} is a link or special file (game/ holds plain files only)`);
      }
    }
  }
  if (entries > (caps.game_max_files ?? Infinity)) {
    found.push(`dossier cap: game/ has ${entries} files and directories (max ${caps.game_max_files})`);
  }
  if (totalBytes > (caps.game_max_bytes ?? Infinity)) {
    largest.sort((a, b) => b.bytes - a.bytes);
    const top = largest.slice(0, 3).map((f) => `game/${f.path} (${f.bytes.toLocaleString('en-US')} bytes)`).join(', ');
    found.push(`dossier cap: game/ files come to ${totalBytes.toLocaleString('en-US')} bytes (max ${caps.game_max_bytes}); largest: ${top}`);
  }
  const index = join(root, 'index.html');
  if (!existsSync(index)) found.push('dossier: game/index.html is missing (the page a browser opens, at game/ root)');
  else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${lstatSync(index).size.toLocaleString('en-US')} bytes (max ${INDEX_HTML_MAX_BYTES})`);
  }
}

function walkShots(dir: string, caps: DossierCaps, found: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory (PNG or JPEG shots, first by name is the cover)');
    return;
  }
  const shots = listDir(shotsDir, 'screenshots/', found)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) {
    found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots}): ${shots.join(', ')}`);
  }
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const path = join(shotsDir, name);
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      found.push(`dossier cap: screenshots/${name} is ${bytes.toLocaleString('en-US')} bytes (max ${maxShotBytes})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
}

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  try {
    walkGame(dir, caps, found);
    walkShots(dir, caps, found);
  } catch {
    // A file that went away mid-walk: buildDossier's own words still name it.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
