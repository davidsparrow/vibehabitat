#!/usr/bin/env node
// One-off: rename the product to VibeHabitat in every tracked text file and file name.
//
// Run it from the repository root:   node scripts/rename-to-vibehabitat.mjs
// Add --check to list what is left without changing anything.
//
// A branch cut before the rename runs this once, commits the result, and then merges main:
// both sides made the same edits, so the merge has nothing to resolve. To run it on a
// branch that does not have this file yet:
//   git show origin/main:scripts/rename-to-vibehabitat.mjs > /tmp/rename.mjs && node /tmp/rename.mjs
//
// What stays: the words tour, journey and drive, and the names of local worktree folders
// (they are paths on one machine, not the product). The old name is spelled in pieces
// below so this file survives its own run.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const CHECK = process.argv.includes('--check');

const PAIRS = [
  ['Vibe' + 'Tour', 'VibeHabitat'],
  ['vibe' + 'tour', 'vibehabitat'],
  ['VIBE' + 'TOUR', 'VIBEHABITAT'],
];
const OLD_ANY = new RegExp('vibe' + 'tour', 'i');

// Local worktree folders, e.g. Dev/<old> and ../<old>-video: left as they are.
const old = 'vibe' + 'tour';
const KEEP = new RegExp(
  `(?:Dev/|-Dev-)${old}(?:-[a-z-]+)?|(?:\\.\\./)?${old}-(?:context|video|worlds|launch|signals|html-worlds|rename)\\b`,
  'g',
);

const SELF = 'scripts/rename-to-vibehabitat.mjs';

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

function rename(text) {
  const kept = [];
  let out = text.replace(KEEP, (m) => {
    kept.push(m);
    return `\u0000K${kept.length - 1}\u0000`;
  });
  for (const [from, to] of PAIRS) out = out.split(from).join(to);
  return out.replace(/\u0000K(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}

const files = git('ls-files', '-z').split('\0').filter(Boolean).filter((f) => f !== SELF);

let edited = 0;
let moved = 0;
const leftovers = [];

for (const file of files) {
  if (!existsSync(file) || lstatSync(file).isSymbolicLink()) continue;
  const buf = readFileSync(file);
  const binary = buf.subarray(0, 8000).includes(0);
  let after = null;
  if (!binary) {
    const before = buf.toString('utf8');
    after = rename(before);
    if (after !== before) {
      edited++;
      if (!CHECK) writeFileSync(file, after);
    }
    // Any spelling the three pairs did not cover (mixed case, say) is reported, not guessed.
    const rest = after.replace(KEEP, '');
    if (OLD_ANY.test(rest)) leftovers.push(`${file} (text)`);
  }
  const target = rename(file);
  if (target !== file) {
    moved++;
    if (!CHECK) {
      mkdirSync(dirname(target) || '.', { recursive: true });
      git('mv', file, target);
    }
  } else if (OLD_ANY.test(file)) {
    leftovers.push(`${file} (name)`);
  }
}

console.log(`${CHECK ? 'would edit' : 'edited'} ${edited} files, ${CHECK ? 'would rename' : 'renamed'} ${moved}`);
if (leftovers.length) {
  console.log(`left with the old name in a spelling this script does not handle:\n  ${leftovers.join('\n  ')}`);
  process.exitCode = 1;
}
