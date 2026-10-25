import { describe, expect, it } from 'vitest';
import { lateCandidatesHaveBeenSeen } from './early-reveal';

describe('late candidates before early reveal', () => {
  const candidate = { availableAt: 20, offered: true, rated: false, seenAt: null };
  it('does not require ratings for original candidates, including the exact boundary', () => {
    expect(lateCandidatesHaveBeenSeen([{ firstSubmittedAt: 20, candidates: [candidate] }])).toBe(true);
  });
  it('requires every rater to have a fresh opportunity for each late candidate', () => {
    expect(lateCandidatesHaveBeenSeen([{ firstSubmittedAt: 10, candidates: [{ ...candidate, seenAt: 20 }, candidate] }])).toBe(false);
    expect(lateCandidatesHaveBeenSeen([{ firstSubmittedAt: 10, candidates: [{ ...candidate, seenAt: 20 }] },
      { firstSubmittedAt: 10, candidates: [candidate] }])).toBe(false);
  });
  it('accepts a rating or a screen opened since availability, but not an older receipt', () => {
    for (const seenAt of [null, 19]) expect(lateCandidatesHaveBeenSeen([{ firstSubmittedAt: 10, candidates: [{ ...candidate, seenAt }] }])).toBe(false);
    for (const proof of [{ rated: true }, { seenAt: 20 }, { seenAt: 21 }])
      expect(lateCandidatesHaveBeenSeen([{ firstSubmittedAt: 10, candidates: [{ ...candidate, ...proof }] }])).toBe(true);
  });
  it('does not wait for someone who is not offered', () => {
    expect(lateCandidatesHaveBeenSeen([{ firstSubmittedAt: 10, candidates: [{ ...candidate, offered: false }] }])).toBe(true);
  });
});
