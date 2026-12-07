// Harbor Lights FC — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ beside this file into
// /output and writes /output/dossier.json with the vendored make.fun library,
// the summary the judge reads. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The output directory is created if needed and its contents are replaced by
// the copies below; the directory itself is never deleted.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
// or a path under game/ over 1000 bytes).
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
  // buildDossier stops at its first refusal; print every one found, each
  // path with the cap it is over, and exit 1. A local run (above) is where
  // you read this before you submit — the grader keeps a run's output.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals -------------------------------------------------
// Every refusal buildDossier would make of the output directory under these
// caps, one line each, where buildDossier itself stops at the first: a cap
// with the path over it and what was measured, or another rule a file breaks.

function countTree(root: string, rel: string, seen: { entries: number; bytes: number; paths: string[] }): void {
  for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
    const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
    seen.entries += 1;
    if (Buffer.byteLength(path) > caps.game_path_max_bytes) {
      seen.paths.push(`dossier cap: game/${path} is a path of ${Buffer.byteLength(path)} bytes (max ${caps.game_path_max_bytes})`);
    }
    const full = join(root, path);
    if (entry.isDirectory()) countTree(root, path, seen);
    else if (entry.isFile()) seen.bytes += statSync(full).size;
    else seen.paths.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files and directories only)`);
  }
}

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    found.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  } else {
    const seen = { entries: 0, bytes: 0, paths: [] as string[] };
    try {
      countTree(gameDir, '', seen);
    } catch {
      found.push('dossier: game/ cannot be read');
    }
    found.push(...seen.paths.slice(0, 5));
    if (seen.paths.length > 5) found.push(`dossier cap: ... and ${seen.paths.length - 5} more paths under game/ over ${caps.game_path_max_bytes} bytes`);
    if (seen.entries > caps.game_max_files) {
      found.push(`dossier cap: game/ has ${seen.entries} files and directories (max ${caps.game_max_files})`);
    }
    if (seen.bytes > caps.game_max_bytes) {
      found.push(`dossier cap: game/'s files come to ${seen.bytes} bytes (max ${caps.game_max_bytes})`);
    }
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (statSync(index).size > 1048576) found.push(`dossier cap: game/index.html is ${statSync(index).size} bytes (max 1048576)`);
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots}): ${shots.join(', ')}`);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      if (statSync(path).size > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${statSync(path).size} bytes (max ${maxShotBytes})`);
      }
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
