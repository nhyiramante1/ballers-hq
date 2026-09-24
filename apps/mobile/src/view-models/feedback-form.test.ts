import { describe, expect, it } from 'vitest';

import { canSendFeedback, feedbackBody, feedbackPlaceholder, feedbackRemaining, FEEDBACK_MAX } from './feedback-form';

describe('feedback form', () => {
  it('sends the kind with the words, so a report says which it was', () => {
    expect(feedbackBody('broken', '  the editor emptied  ')).toBe('[Bug] the editor emptied');
    expect(feedbackBody('idea', 'show who is warming up')).toBe('[Idea] show who is warming up');
  });

  it('asks a different question for each kind', () => {
    expect(feedbackPlaceholder('broken')).not.toBe(feedbackPlaceholder('idea'));
  });

  /** Empty is the only refusal: a one-line report is often the whole story. */
  it('refuses only empty text, and text past the limit', () => {
    expect(canSendFeedback('', false)).toBe(false);
    expect(canSendFeedback('   ', false)).toBe(false);
    expect(canSendFeedback('it broke', false)).toBe(true);
    expect(canSendFeedback('x'.repeat(FEEDBACK_MAX + 1), false)).toBe(false);
  });

  it('refuses a second press while the first is in flight', () => {
    expect(canSendFeedback('it broke', true)).toBe(false);
  });

  it('counts down only when the limit is close enough to matter', () => {
    expect(feedbackRemaining('short')).toBeNull();
    expect(feedbackRemaining('x'.repeat(FEEDBACK_MAX - 10))).toBe(10);
  });
});
