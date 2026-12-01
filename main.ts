// Star Catcher entrypoint for make.fun bounty
// post-x-the-agent-builds-a-game-from-20261201-0800 ("The agent builds a
// game from one prompt"), Node 22, standard library only.
//
// The entry is an X post: my agent built a tiny browser game from one
// prompt, made a short video of it, and the video was posted natively on
// X from a public account. POST.json at the repository root names that
// post. This program's whole job is to copy POST.json from the
// repository to /output, where the house reads it and then reads the
// post's counts itself. Nothing written here about the post is scored.
//
// Outside the grader's container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR
// stand in for /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const POST_FILE = 'POST.json';
const MAX_POST_BYTES = 16384; // the gate refuses a larger POST.json
const X_POST_SHAPE =
  /^https:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\/[^/]+\/status\/\d+$/;

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function readPostUrl(dir: string): string {
  let raw: string;
  try {
    raw = readFileSync(join(dir, POST_FILE), 'utf8');
  } catch {
    fail(`${POST_FILE} is missing from ${dir}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail(`${POST_FILE} is not valid JSON`);
  }
  if (Buffer.byteLength(raw, 'utf8') > MAX_POST_BYTES) {
    fail(`${POST_FILE} is over the gate's ${MAX_POST_BYTES}-byte cap`);
  }
  if (typeof parsed !== 'object' || parsed === null) {
    fail(`${POST_FILE} must be a JSON object`);
  }
  const url = (parsed as { url?: unknown }).url;
  if (typeof url !== 'string' || url.length === 0) {
    fail(`${POST_FILE} must carry a non-empty "url" string`);
  }
  const bare = url.split(/[?#]/)[0];
  if (!X_POST_SHAPE.test(bare)) {
    fail(`"url" is not an X post address: ${url}`);
  }
  return url;
}

function main(): void {
  const url = readPostUrl(BOT_DIR);
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyFileSync(join(BOT_DIR, POST_FILE), join(OUTPUT_DIR, POST_FILE));
  console.log(`POST.json copied to ${OUTPUT_DIR} (post: ${url})`);
}

main();
