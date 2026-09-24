/** What the person is telling us, which only changes the prompt and the word we store with it. */
export type FeedbackKind = 'broken' | 'idea';

export const FEEDBACK_MAX = 2_000;

/**
 * **The form's rules, away from the screen — owner, 2026-09-23.** The app is new, so the people who
 * find its faults are the people using it; this is the shortest path from "that looked wrong" to
 * somebody reading it.
 *
 * `kind` is not a category to triage by. It changes the placeholder and rides along in the text, so
 * a report arrives saying which of the two it was without the person filling in a form about forms.
 */
export function feedbackPlaceholder(kind: FeedbackKind): string {
  return kind === 'broken'
    ? 'The lineup editor opened empty after I saved nine players…'
    : 'It would help if the bench showed who is warming up…';
}

/** The text that is actually sent: the kind, then what they wrote. */
export function feedbackBody(kind: FeedbackKind, text: string): string {
  return `[${kind === 'broken' ? 'Bug' : 'Idea'}] ${text.trim()}`;
}

/**
 * Whether Send does anything. Empty is the only refusal: a report with too little in it is the
 * reader's problem to judge, not the form's, and guessing at a minimum length would throw away the
 * one-line report that says exactly enough.
 */
export function canSendFeedback(text: string, sending: boolean): boolean {
  return !sending && text.trim().length > 0 && text.trim().length <= FEEDBACK_MAX;
}

/** What is left, shown only once it is worth worrying about. */
export function feedbackRemaining(text: string): number | null {
  const left = FEEDBACK_MAX - text.trim().length;
  return left <= 200 ? left : null;
}
