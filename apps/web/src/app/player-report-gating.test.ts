import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PLAYER_SCREEN = join(
  process.cwd(),
  'apps',
  'mobile',
  'src',
  'app',
  'player',
  '[id].tsx',
);

const reportControl = String.raw`<ActionButton\b(?:(?!\/>|<ActionButton)[\s\S])*?pathname: '\/report'`;

/**
 * CV-164a. Pin the composition property, while allowing the decision to be bound once and reused.
 */
function reportControlIsGated(source: string): boolean {
  const normalizedSource = source.replace(/\s+/g, ' ');
  const inline = new RegExp(
    String.raw`\{ ?showsReportPlayer\(blockState\) ?&& ?\( ?${reportControl}`,
  );
  if (inline.test(normalizedSource)) return true;

  const binding = normalizedSource.match(
    /const\s+(\w+)\s*=\s*showsReportPlayer\(blockState\)\s*;/,
  );
  if (binding === null) return false;

  const escapedName = binding[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(
    String.raw`\{ ?${escapedName} ?&& ?\( ?${reportControl}`,
  ).test(normalizedSource);
}

describe('the player screen gates Report on the resolved block state', () => {
  const source = readFileSync(PLAYER_SCREEN, 'utf8');

  it('uses the report decision to gate the Report control', () => {
    expect(reportControlIsGated(source)).toBe(true);
  });

  it.each([
    ['an unconditional true gate', 'true && ('],
    ['a removed gate', '('],
    ['a helper result overridden by true', '(showsReportPlayer(blockState) || true) && ('],
  ])('rejects %s', (_name, replacement) => {
    const mutated = source.replace('showsReportPlayer(blockState) && (', replacement);

    expect(mutated).not.toBe(source);
    expect(reportControlIsGated(mutated)).toBe(false);
  });

  it.each([
    [
      'Report copy changes',
      (value: string) => value.replace('label="Report player"', 'label="Report this player"'),
    ],
    [
      'ActionButton props are reordered',
      (value: string) => value.replace(
        '<ActionButton\n            label="Report player"\n            tone="warning"',
        '<ActionButton\n            tone="warning"\n            label="Report player"',
      ),
    ],
    [
      'the JSX expression has a space after its opening brace',
      (value: string) => value.replace(
        '{showsReportPlayer(blockState) && (',
        '{ showsReportPlayer(blockState) && (',
      ),
    ],
  ])('continues proving the gate when %s', (_name, refactor) => {
    const refactored = refactor(source);

    expect(refactored).not.toBe(source);
    expect(reportControlIsGated(refactored)).toBe(true);
  });

  it('accepts a named decision only when that decision gates Report', () => {
    const bound = source
      .replace(
        "  const [blockState, setBlockState] = useState<PlayerBlockState>('unknown');",
        "  const [blockState, setBlockState] = useState<PlayerBlockState>('unknown');\n  const showsReport = showsReportPlayer(blockState);",
      )
      .replace('showsReportPlayer(blockState) && (', 'showsReport && (');

    expect(bound).not.toBe(source);
    expect(reportControlIsGated(bound)).toBe(true);
    expect(reportControlIsGated(bound.replace('showsReport && (', 'true && ('))).toBe(false);
  });
});
