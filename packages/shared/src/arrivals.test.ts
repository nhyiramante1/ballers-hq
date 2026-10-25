import { describe, expect, it } from 'vitest';
import { arrivalAttendance, arrivalCommitment, arrivalLabel, validArrangedArrival, arrangedArrivalFromClock, lineupEligible, defaultVouchArrival, validVouchArrival, vouchedArrivalFromClock } from './arrivals';
import { countsAsConfirmed } from './match-rules';
import { punctualityMinutes, showRate } from './reliability';
import { resetsArrivalCommitment, replayArrivalCommitment } from './arrivals';
const kickoff = new Date('2026-10-20T21:00:00Z');
const at = (m: number) => new Date(kickoff.getTime() + m * 60_000);
describe('fair arrival policy', () => {
  it('resets only on Out at least an hour before kickoff, including the exact boundary', () => {
    expect(resetsArrivalCommitment('out', kickoff, at(-61))).toBe(true);
    expect(resetsArrivalCommitment('out', kickoff, at(-60))).toBe(true);
    expect(resetsArrivalCommitment('out', kickoff, new Date(at(-60).getTime() + 1))).toBe(false);
    for (const time of [-59, 0, 60]) expect(resetsArrivalCommitment('out', kickoff, at(time))).toBe(false);
    expect(resetsArrivalCommitment('in', kickoff, at(-61))).toBe(false);
  });
  it('replays only evidenced qualifying resets, never erasing the last-hour promise', () => {
    const trail = (out: number, join = 60) => [
      { id: '1', kind: 'rsvp.in', at: at(-180) }, { id: '2', kind: 'rsvp.out', at: at(out) },
      { id: '3', kind: 'rsvp.in', at: at(join) }];
    expect(replayArrivalCommitment(at(-180), kickoff, trail(-61))).toEqual({ reset: true, firstCommittedAt: at(60) });
    expect(replayArrivalCommitment(at(-180), kickoff, trail(-60, -30))).toEqual({ reset: true, firstCommittedAt: at(-30) });
    for (const time of [-59, 1]) expect(replayArrivalCommitment(at(-180), kickoff, trail(time))).toEqual({ reset: false, firstCommittedAt: at(-180) });
    expect(arrivalAttendance({ firstCommittedAt: replayArrivalCommitment(at(-180), kickoff, trail(-61)).firstCommittedAt }, kickoff, at(146))).toBe('present');
  });
  it('does not invent event order when a qualifying withdrawal and rejoin have identical timestamps', () => {
    expect(replayArrivalCommitment(at(-180), kickoff, [
      { id: 'a', kind: 'rsvp.out', at: at(-90) }, { id: 'b', kind: 'rsvp.in', at: at(-90) },
    ])).toEqual({ reset: false, firstCommittedAt: at(-180), ambiguous: true });
  });
  it('does not confuse a post-kickoff RSVP with having played, before or after full time', () => {
    const walk = { firstCommittedAt: at(2), commitment: 'walk_in', checkedInAt: null };
    for (const attendance of ['unknown', 'no_show']) {
      expect(arrivalLabel({ ...walk, attendance })).toBeNull();
      expect(arrivalLabel({ firstCommittedAt: at(2), checkedInAt: null, attendance }, kickoff.toISOString())).toBeNull();
    }
    // An explicit no-show must not be overridden by a stale check-in timestamp.
    expect(arrivalLabel({ ...walk, attendance: 'no_show', checkedInAt: at(3) })).toBeNull();
    expect(arrivalLabel({ ...walk, checkedInAt: at(3) })).toBe('Joined on the day');
    expect(arrivalLabel({ firstCommittedAt: at(2), checkedInAt: at(3) }, kickoff.toISOString())).toBe('Joined on the day');
    for (const attendance of ['present', 'late']) expect(arrivalLabel({ ...walk, attendance })).toBe('Joined on the day');
    expect(arrivalLabel({ addedAfterFullTimeAt: at(200), attendance: 'present' })).toBe('Added after full time');
  });
  it('uses the squad clock and handles an overnight game without assuming the browser timezone', () => {
    expect(arrangedArrivalFromClock('2026-10-20T21:00:00Z', '18:00', 'America/New_York')).toBe('2026-10-20T22:00:00.000Z');
    expect(arrangedArrivalFromClock('2026-10-21T03:30:00Z', '00:30', 'America/New_York')).toBe('2026-10-21T04:30:00.000Z');
    for (const clock of ['25:00','17:00','16:00','noon']) expect(arrangedArrivalFromClock('2026-10-20T21:00:00Z',clock,'America/New_York')).toBeNull();
  });
  it('allows ETA exactly 30 minutes before kickoff and rejects the next millisecond, invalid or past ETAs', () => {
    expect(validArrangedArrival(kickoff, at(-30), at(60))).toBe(true);
    expect(validArrangedArrival(kickoff, new Date(at(-30).getTime()+1), at(60))).toBe(false);
    for (const eta of [kickoff, at(181), new Date('invalid')]) expect(validArrangedArrival(kickoff, at(-31), eta)).toBe(false);
  });
  it('keeps arranged arrivals off the threshold until recorded arrival', () => {
    const p = {rsvp:'in' as const,isVerified:true,arrangedArrivalAt:at(60),checkedInAt:null};
    expect(countsAsConfirmed(p)).toBe(false);
    expect(countsAsConfirmed({...p,checkedInAt:at(60)})).toBe(true);
  });
  it('classifies immutable commitment and safely retains unknown legacy records', () => {
    expect(arrivalCommitment({}, kickoff)).toBe('unknown');
    expect(arrivalCommitment({firstCommittedAt:at(-1)},kickoff)).toBe('before_kickoff');
    expect(arrivalCommitment({firstCommittedAt:kickoff},kickoff)).toBe('walk_in');
  });
  it('uses ETA plus ten minutes and the first-minute grace; walk-ins and post-full-time adds are present', () => {
    const p={firstCommittedAt:at(-60),arrangedArrivalAt:at(30)};
    expect(arrivalAttendance(p,kickoff,at(40))).toBe('present');
    expect(arrivalAttendance(p,kickoff,new Date(at(41).getTime()-1))).toBe('present');
    expect(arrivalAttendance(p,kickoff,at(41))).toBe('late');
    expect(arrivalAttendance({firstCommittedAt:at(20)},kickoff,at(20))).toBe('present');
    expect(arrivalAttendance({addedAfterFullTimeAt:at(200)},kickoff,at(200))).toBe('present');
  });
  it('gives walk-ins show credit without punctuality credit', () => {
    const history=[{kickoffAt:kickoff,attendance:'present' as const,checkedInAt:at(20),firstCommittedAt:at(20)}];
    expect(showRate(history)).toBeGreaterThan(0.8);
    expect(punctualityMinutes(history)).toBeNull();
  });
});


describe('lineup eligibility without turnout eligibility', () => {
  it.each(['in', 'conditional', 'out', 'waitlist'] as const)('keeps the existing confirmed rule for %s', rsvp => {
    for (const isVerified of [false, true]) {
      const player = { rsvp, isVerified };
      expect(lineupEligible(player)).toBe(countsAsConfirmed(player));
    }
  });
  it('allows only verified in arranged arrivals before check-in, then restores confirmed semantics', () => {
    const player = { rsvp: 'in' as const, isVerified: true, arrangedArrivalAt: at(30), checkedInAt: null };
    expect(lineupEligible(player)).toBe(true);
    expect(countsAsConfirmed(player)).toBe(false);
    expect(lineupEligible({ ...player, isVerified: false })).toBe(false);
    expect(lineupEligible({ ...player, rsvp: 'conditional' })).toBe(false);
    expect(lineupEligible({ ...player, rsvp: 'out' })).toBe(false);
    expect(lineupEligible({ ...player, checkedInAt: at(30) })).toBe(true);
    expect(countsAsConfirmed({ ...player, checkedInAt: at(30) })).toBe(true);
  });
});


describe('vouched arrival time', () => {
  const match = { kickoffAt: kickoff, durationMin: 60 };
  it('uses planned time or kickoff, capped at now for an early arrival', () => {
    expect(defaultVouchArrival({ arrangedArrivalAt: at(30) }, kickoff, at(120))).toEqual(at(30));
    expect(defaultVouchArrival({}, kickoff, at(120))).toEqual(kickoff);
    expect(defaultVouchArrival({ arrangedArrivalAt: at(30) }, kickoff, at(10))).toEqual(at(10));
    expect(defaultVouchArrival({}, kickoff, at(-10))).toEqual(at(-10));
  });
  it('bounds arrival by kickoff minus one hour, now and actual end plus grace', () => {
    for (const minutes of [-60, 0, 60, 80]) expect(validVouchArrival(match, at(minutes), at(120))).toBe(true);
    for (const minutes of [-61, 81, 121]) expect(validVouchArrival(match, at(minutes), at(120))).toBe(false);
    expect(validVouchArrival(match, at(10), at(9))).toBe(false);
    expect(validVouchArrival({ ...match, endedAt: at(20) }, at(41), at(120))).toBe(false);
  });
  it('reads squad-local clock times before kickoff and across midnight', () => {
    const midnight = { kickoffAt: '2026-10-21T03:30:00Z', durationMin: 120 };
    expect(vouchedArrivalFromClock(midnight, '23:00', 'America/New_York', new Date('2026-10-21T06:00:00Z'))?.toISOString()).toBe('2026-10-21T03:00:00.000Z');
    expect(vouchedArrivalFromClock(midnight, '00:30', 'America/New_York', new Date('2026-10-21T06:00:00Z'))?.toISOString()).toBe('2026-10-21T04:30:00.000Z');
    expect(vouchedArrivalFromClock(midnight, '99:12', 'America/New_York', new Date('2026-10-21T06:00:00Z'))).toBeNull();
  });
});
