import { describe, expect, it } from 'vitest';

import { TIMEZONE } from '../config';
import { deviceTimeZone, isSupportedTimeZone, resolveSquadTimeZone, zonedParts } from './index';

describe('isSupportedTimeZone', () => {
  it('accepts the zones this product actually seats squads in', () => {
    expect(isSupportedTimeZone('America/Detroit')).toBe(true);
    expect(isSupportedTimeZone('Africa/Accra')).toBe(true);
    expect(isSupportedTimeZone('UTC')).toBe(true);
  });

  it('refuses what would throw inside Intl rather than passing it to a renderer', () => {
    expect(isSupportedTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isSupportedTimeZone('America/Detroit; drop table squads')).toBe(false);
    expect(isSupportedTimeZone('')).toBe(false);
    expect(isSupportedTimeZone('   ')).toBe(false);
  });

  it('refuses an offset, which reads like a timezone and is not one', () => {
    // "+00:00" formats nothing and, more importantly, cannot follow a DST rule -- which is the
    // whole reason a squad stores a zone name instead of the offset it happens to have today.
    expect(isSupportedTimeZone('+00:00')).toBe(false);
  });
});

describe('resolveSquadTimeZone', () => {
  it('keeps a usable offer', () => {
    expect(resolveSquadTimeZone('Africa/Accra')).toBe('Africa/Accra');
    expect(resolveSquadTimeZone('  Africa/Accra  ')).toBe('Africa/Accra');
  });

  it('collapses nothing-offered and nothing-usable to the same default', () => {
    expect(resolveSquadTimeZone(undefined)).toBe(TIMEZONE);
    expect(resolveSquadTimeZone(null)).toBe(TIMEZONE);
    expect(resolveSquadTimeZone('')).toBe(TIMEZONE);
    expect(resolveSquadTimeZone('Nowhere/Fake')).toBe(TIMEZONE);
  });

  it('never returns a value the renderers cannot use', () => {
    for (const offer of ['Africa/Accra', 'Nowhere/Fake', undefined, '', '+00:00']) {
      expect(isSupportedTimeZone(resolveSquadTimeZone(offer))).toBe(true);
    }
  });
});

describe('the reason this exists', () => {
  it('reads one instant as two different wall clocks, which is the whole feature', () => {
    // 2026-08-23T20:00:00Z. Detroit is UTC-4 in August; Accra is UTC+0 year round.
    const kickoff = new Date('2026-08-23T20:00:00.000Z');
    expect(zonedParts(kickoff, 'America/Detroit').hour).toBe(16);
    expect(zonedParts(kickoff, 'Africa/Accra').hour).toBe(20);
  });
});

describe('deviceTimeZone', () => {
  it('answers with a zone the resolver will accept', () => {
    const zone = deviceTimeZone();
    // Whatever this machine reports, the value must survive the same validation the server
    // applies -- otherwise squad creation silently seats every squad in the default.
    expect(zone === null || isSupportedTimeZone(zone)).toBe(true);
  });

  it('round-trips through the resolver without collapsing to the default', () => {
    const zone = deviceTimeZone();
    if (zone === null) return;
    expect(resolveSquadTimeZone(zone)).toBe(zone);
  });
});
