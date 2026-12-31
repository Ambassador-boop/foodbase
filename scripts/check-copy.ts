/**
 * The copy gate for the public site.
 *
 *   pnpm check:copy
 *
 * Every word on foodbase.ng is written by a person for a person. That is easy to
 * say and easy to break, so this script reads the files and fails the build on:
 *
 *   - the banned marketing words, and the phrases the brief named;
 *   - the payment provider's name, in any casing, and the words "powered by";
 *   - "AI" as a standalone word (it must never appear in copy);
 *   - emoji, including the joined and variation-selector forms;
 *   - an em dash, which the house style does not use in prose.
 *
 * It scans the public pages, the shared site components and the site's content
 * modules. It does not scan the dashboard, the admin or the storefront: those
 * are other batches with their own voice.
 *
 * Plain Node, no dependencies. Run with
 * `node --experimental-strip-types scripts/check-copy.ts`.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

/** Directories and files that carry the public site's words. */
const TARGETS = [
  'app/(site)',
  'components/site',
  'lib/site',
  'app/not-found.tsx',
  'app/error.tsx',
  'app/global-error.tsx',
  'app/sitemap.ts',
  'app/robots.ts',
];

const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.md', '.json']);

/**
 * Words and phrases that must not appear, with the reason they are banned.
 * Matching is case-insensitive and on whole words, so "solution" does not fire
 * on "solutions"? It does: the brief bans the word, and a plural is the same
 * claim. Everything here is a word boundary match unless it contains a space.
 */
const BANNED: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bseamless(ly)?\b/gi, reason: 'banned word: seamless' },
  { pattern: /\beffortless(ly)?\b/gi, reason: 'banned word: effortless' },
  { pattern: /\bempower(s|ed|ing)?\b/gi, reason: 'banned word: empower' },
  { pattern: /\belevate(s|d|ing)?\b/gi, reason: 'banned word: elevate' },
  { pattern: /\bunlock(s|ed|ing)?\b/gi, reason: 'banned word: unlock' },
  { pattern: /\bsupercharge(s|d|ing)?\b/gi, reason: 'banned word: supercharge' },
  { pattern: /\bstreamline(s|d|ing)?\b/gi, reason: 'banned word: streamline' },
  { pattern: /\brevolutioni[sz]e(s|d|ing)?\b/gi, reason: 'banned word: revolutionise' },
  { pattern: /\bcutting[- ]edge\b/gi, reason: 'banned phrase: cutting-edge' },
  { pattern: /\bnext[- ]generation\b/gi, reason: 'banned phrase: next-generation' },
  { pattern: /\bgame[- ]changing\b/gi, reason: 'banned phrase: game-changing' },
  { pattern: /\ball[- ]in[- ]one\b/gi, reason: 'banned phrase: all-in-one' },
  { pattern: /\bsolutions?\b/gi, reason: 'banned word: solution' },
  { pattern: /\bleverag(e|es|ed|ing)\b/gi, reason: 'banned word: leverage' },
  { pattern: /\brobust\b/gi, reason: 'banned word: robust' },
  { pattern: /\btake your business to the next level\b/gi, reason: 'banned phrase: next level' },
  { pattern: /\bwe pay you using\b/gi, reason: 'banned phrase: we pay you using' },
  { pattern: /\bsecure payment processing with\b/gi, reason: 'banned phrase: secure payment processing with' },
  { pattern: /\bpowered by\b/gi, reason: 'banned phrase: powered by' },
  { pattern: /\bpaystack\b/gi, reason: 'the payment provider must never be named' },
  { pattern: /\bAI\b/g, reason: 'the site never mentions AI' },
  { pattern: /\bcompetitive\b/gi, reason: 'banned claim: competitive' },
  { pattern: /\btransparent\b/gi, reason: 'banned claim: transparent' },
];

/** Emoji, pictographs, flags, dingbats and the joiners that build them. */
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{1F1E6}-\u{1F1FF}]/u;

const EM_DASH = /\u2014/;

function walk(target: string, files: string[]) {
  const absolute = join(ROOT, target);
  let stats;
  try {
    stats = statSync(absolute);
  } catch {
    return;
  }
  if (stats.isFile()) {
    if (EXTENSIONS.has(absolute.slice(absolute.lastIndexOf('.')))) files.push(absolute);
    return;
  }
  for (const entry of readdirSync(absolute)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    walk(join(target, entry), files);
  }
}

type Finding = { file: string; line: number; reason: string; excerpt: string };

function check(file: string): Finding[] {
  const findings: Finding[] = [];
  const lines = readFileSync(file, 'utf8').split('\n');

  lines.forEach((text, index) => {
    for (const { pattern, reason } of BANNED) {
      pattern.lastIndex = 0;
      if (!pattern.test(text)) continue;
      findings.push({ file, line: index + 1, reason, excerpt: text.trim().slice(0, 140) });
    }
    if (EMOJI.test(text)) {
      findings.push({ file, line: index + 1, reason: 'emoji', excerpt: text.trim().slice(0, 140) });
    }
    if (EM_DASH.test(text)) {
      findings.push({
        file,
        line: index + 1,
        reason: 'em dash (house style uses a full stop or a comma)',
        excerpt: text.trim().slice(0, 140),
      });
    }
  });

  return findings;
}

function main() {
  const files: string[] = [];
  for (const target of TARGETS) walk(target, files);

  if (files.length === 0) {
    console.error('check-copy: no files found. The scan targets are wrong.');
    process.exit(1);
  }

  const findings = files.flatMap(check);

  if (findings.length > 0) {
    console.error(`\n${findings.length} copy problem(s) in ${files.length} file(s):\n`);
    for (const finding of findings) {
      console.error(`  ${relative(ROOT, finding.file)}:${finding.line}  ${finding.reason}`);
      console.error(`      ${finding.excerpt}`);
    }
    console.error('\nRewrite the line. See the voice rules at the top of this file.');
    process.exit(1);
  }

  console.log(`check-copy: ${files.length} files scanned, no banned words, no emoji.`);
}

main();
