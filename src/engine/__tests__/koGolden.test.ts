// @file src/engine/__tests__/koGolden.test.ts
// @brief Freezes exact Korean output and stats; run with UPDATE_GOLDENS=1 only after an intentional Korean engine change.
/// <reference types="node" />
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { transformText } from '../transformer';
import type { StyleId } from '../types';
import { KO_GOLDEN_INPUTS } from './koGoldenInputs';

const GOLDEN_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '__goldens__/ko-output.json'
);
const STYLES = ['auto', 'madness', 'promo', 'hype', 'mild'] as const;
const SEEDS = [42026, 1, 7, 19] as const;

interface GoldenCase {
  input: string;
  style: string;
  seed: number;
  output: string;
  stats: {
    charCount: number;
    emojiCount: number;
    appliedPersona: string;
    detectedTheme: string;
    detectedStyle: string;
  };
}

// Stats are listed by name, so adding a new metadata field never looks like Korean drift.
const renderCases = (): GoldenCase[] =>
  KO_GOLDEN_INPUTS.flatMap((input) =>
    STYLES.flatMap((style) =>
      SEEDS.map((seed) => {
        const { text, stats } = transformText(input, { style, seed });
        return {
          input,
          style,
          seed,
          output: text,
          stats: {
            charCount: stats.charCount,
            emojiCount: stats.emojiCount,
            appliedPersona: stats.appliedPersona,
            detectedTheme: stats.detectedTheme,
            detectedStyle: stats.detectedStyle,
          },
        };
      })
    )
  );

describe('Korean golden output', () => {
  const actual = renderCases();
  if (process.env.UPDATE_GOLDENS === '1') {
    mkdirSync(dirname(GOLDEN_PATH), { recursive: true });
    writeFileSync(GOLDEN_PATH, `${JSON.stringify(actual, null, 1)}\n`, 'utf8');
  }
  // A missing file fails below instead of being written silently.
  const golden: GoldenCase[] = existsSync(GOLDEN_PATH)
    ? JSON.parse(readFileSync(GOLDEN_PATH, 'utf8'))
    : [];

  it('covers every input, style, and seed', () => {
    expect(golden).toHaveLength(KO_GOLDEN_INPUTS.length * STYLES.length * SEEDS.length);
  });

  it.each(KO_GOLDEN_INPUTS.map((input, i) => [i + 1, input.slice(0, 24), input] as const))(
    'input %i is unchanged: %s',
    (_n, _label, input) => {
      const expected = golden.filter((entry) => entry.input === input);
      expect(expected).toHaveLength(STYLES.length * SEEDS.length);
      expect(actual.filter((entry) => entry.input === input)).toEqual(expected);
    }
  );

  it('stays strictly idempotent on pass 2 across all 480 cases', () => {
    const failures = actual.flatMap((entry) => {
      const second = transformText(entry.output, {
        style: entry.style as StyleId,
        seed: entry.seed,
      });
      const sameMeta =
        second.stats.detectedTheme === entry.stats.detectedTheme &&
        second.stats.detectedStyle === entry.stats.detectedStyle &&
        second.stats.appliedPersona === entry.stats.appliedPersona;
      return second.text === entry.output && sameMeta
        ? []
        : [{ style: entry.style, seed: entry.seed, input: entry.input.slice(0, 24), first: entry.output, second: second.text }];
    });
    expect(failures).toEqual([]);
  });
});
