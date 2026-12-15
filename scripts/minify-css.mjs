#!/usr/bin/env node
// Deterministic, dependency-free CSS minifier for static GitHub Pages delivery.
// Preserves calc() operators, quoted strings, url(), and @media expressions.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function minifyCss(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  let inString = null;

  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    if (inString) {
      out += ch;
      if (ch === '\\' && i + 1 < n) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === inString) inString = null;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = ch;
      out += ch;
      i++;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    if (/\s/.test(ch)) {
      while (i < n && /\s/.test(source[i])) i++;
      const prev = out[out.length - 1] || '';
      const after = source[i] || '';
      // Keep spaces before ":" (descendant pseudo-classes like ".a :is(.b)") and inside calc().
      if (
        prev &&
        after &&
        !'{};:,>'.includes(prev) &&
        !'{};,>'.includes(after) &&
        !(prev === '(' && after !== ')') &&
        !(after === ')' && prev !== '(')
      ) {
        out += ' ';
      }
      continue;
    }

    if (ch === ';' && source.slice(i + 1).trimStart().startsWith('}')) {
      i++;
      continue;
    }

    out += ch;
    i++;
  }
  return out.trim() + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const input = readFileSync(resolve(root, 'style.css'), 'utf8');
  const minified = minifyCss(input);
  writeFileSync(resolve(root, 'style.min.css'), minified, 'utf8');
  console.log(`style.css (${input.length} B) -> style.min.css (${minified.length} B)`);
}
