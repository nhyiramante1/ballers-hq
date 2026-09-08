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
const wholeReportControl = new RegExp(
  String.raw`${reportControl}(?:(?!\/>|<ActionButton)[\s\S])*?\/>`,
);

function refactorReportControl(source: string, refactor: (control: string) => string): string {
  const control = source.match(wholeReportControl)?.[0];
  if (control === undefined) throw new Error('Report control not found');
  return source.replace(control, refactor(control));
}

function renameCurrentReportLabel(source: string): string {
  return refactorReportControl(source, (control) => {
    const label = control.match(/\blabel=(['"])([^'"]+)\1/);
    if (label === null) throw new Error('Report label not found');
    return control.replace(label[0], `label=${label[1]}${label[2]} revised${label[1]}`);
  });
}

function swapCurrentReportLabelAndTone(source: string): string {
  return refactorReportControl(source, (control) => {
    const label = control.match(/\blabel=(?:"[^"]+"|'[^']+')/)?.[0];
    const tone = control.match(/\btone=(?:"[^"]+"|'[^']+')/)?.[0];
    if (label === undefined || tone === undefined) throw new Error('Report label or tone not found');
    const marker = '__CV164A_REPORT_LABEL__';
    return control.replace(label, marker).replace(tone, label).replace(marker, tone);
  });
}

/**
 * **Toggle whichever brace spacing the file currently uses — CV-164b.**
 *
 * The first version hardcoded the unspaced form and replaced it with the spaced one. That is fine
 * exactly once: **the moment somebody reformats the real file to `{ showsReportPlayer(…)`, the
 * replacement matches nothing**, `refactored === source`, and the `not.toBe(source)` guard below
 * fires. So the case that exists to prove a reformat is *harmless* was itself turning `main` red on
 * that reformat — one assertion over from the spelling-pin this whole item was raised for.
 *
 * Deriving the direction makes it work from either starting point, which is what
 * `renameCurrentReportLabel` and `swapCurrentReportLabelAndTone` already do: read what the file
 * actually says, then change *that*, rather than assuming today's spelling and rotting when it
 * moves.
 */
function toggleGateBraceSpacing(source: string): string {
  const unspaced = '{showsReportPlayer(blockState)';
  const spaced = '{ showsReportPlayer(blockState)';
  return source.includes(unspaced)
    ? source.replace(unspaced, spaced)
    : source.replace(spaced, unspaced);
}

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
      renameCurrentReportLabel,
    ],
    [
      'ActionButton props are reordered',
      swapCurrentReportLabelAndTone,
    ],
    [
      'the JSX expression has a space after its opening brace',
      toggleGateBraceSpacing,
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
