import { describe,expect,it } from 'vitest';
import { settledArrivalRating,latenessAuditSchema,latenessSummary,latenessDetails } from './lateness-audit';
import { receivedRatingResult,revealedDayScore } from './index';
const kickoffAt=new Date('2026-10-20T21:00Z');
const at=(min:number)=>new Date(kickoffAt.getTime()+min*60_000);
const input={kickoffAt,firstCommittedAt:at(-30),checkedInAt:at(45),attendance:'late',rawEngineScore:86.75,raterCount:4};
describe('settled arrival audit and presentation',()=>{
 it('keeps an immutable raw audit and one shared adjusted score with readable explanations',()=>{
  const audit=settledArrivalRating(input);expect(latenessAuditSchema.parse(audit)).toEqual(audit);
  expect(audit).toMatchObject({rawEngineScore:86.75,rawDayScore:80,adjustedDayScore:75,penalty:5,minutesLate:45});
  expect(latenessSummary(audit)).toBe('Late 45 min · -5');expect(latenessDetails(audit)).toBe('Before lateness 80 · Late deduction 5 · On the day 75');
  expect(audit.evidence.firstCommittedAt).toBe(at(-30).toISOString());
 });
 it('preserves fractional dynamic caps without subtracting engine points as day points',()=>{
  const audit=settledArrivalRating({...input,raterCount:9,checkedInAt:at(180)});
  expect(audit.penalty).toBeCloseTo(6+12/9);expect(audit.adjustedEngineScore).toBeCloseTo(86.75-audit.penalty*49/80);
  expect(latenessSummary(audit)).toBe('Late 180 min · -7.33');
 });
 it('never leaks adjustments below quorum or before reveal and supports legacy results',()=>{
  const audit=settledArrivalRating(input),ballot={raterName:'Peer',stars:4};
  expect(receivedRatingResult({eligible:true,revealed:false,ratings:[ballot,ballot,ballot],adjustment:audit})).toEqual({status:'pending'});
  expect(receivedRatingResult({eligible:true,revealed:true,ratings:[ballot,ballot],adjustment:audit})).toEqual({status:'not_enough'});
  expect(revealedDayScore({status:'revealed',averageStars:4,raterNames:['A','B','C'],adjustment:audit})).toBe(75);
  expect(revealedDayScore({status:'revealed',averageStars:4,raterNames:['A','B','C']})).toBe(80);
 });
 it('requires actual played arrival evidence and never guesses a commitment from a late RSVP',()=>{
  expect(settledArrivalRating({...input,firstCommittedAt:null}).penalty).toBe(0);
  expect(settledArrivalRating({...input,attendance:'no_show'}).penalty).toBe(0);
  const walk=settledArrivalRating({...input,firstCommittedAt:at(45)});expect(walk.penalty).toBe(0);expect(latenessSummary(walk)).toBe('Joined on the day');
 });
 it('does not turn a walk-in exemption into an arrival claim without recorded arrival evidence',()=>{
  for(const attendance of ['unknown','no_show']){
   const audit=settledArrivalRating({...input,firstCommittedAt:at(2),checkedInAt:null,attendance});
   expect(audit.reason).toBe('walk_in');expect(audit.penalty).toBe(0);expect(audit.minutesLate).toBeNull();
   expect(latenessSummary(audit)).toBeNull();
  }
  const absent=settledArrivalRating({...input,firstCommittedAt:at(2),attendance:'no_show'});
  expect(latenessSummary(absent)).toBeNull();
  const onTime=settledArrivalRating({...input,firstCommittedAt:at(0),checkedInAt:at(0),attendance:'present'});
  expect(onTime.minutesLate).toBe(0);expect(latenessSummary(onTime)).toBe('Joined on the day');
 });
});


it('recomputes the lateness adjustment from a corrected vouched arrival, not the submission time', () => {
  const kickoffAt = new Date('2026-10-20T20:00:00Z');
  const input = { rawEngineScore: 85, raterCount: 5, kickoffAt, attendance: 'late', firstCommittedAt: new Date('2026-10-20T18:00:00Z'),
    arrangedArrivalAt: new Date('2026-10-20T20:20:00Z') };
  const wrong = settledArrivalRating({ ...input, checkedInAt: new Date('2026-10-20T21:10:00Z') });
  const corrected = settledArrivalRating({ ...input, checkedInAt: new Date('2026-10-20T20:20:00Z') });
  expect(wrong.adjustedEngineScore).toBeLessThan(corrected.adjustedEngineScore);
  expect(corrected.minutesLate).toBe(0);
});
