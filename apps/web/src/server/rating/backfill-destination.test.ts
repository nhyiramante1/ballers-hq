import { afterEach, expect, it, vi } from 'vitest';
import { ratingBackfillDestination, validateRatingBackfillBase } from './backfill-destination';

afterEach(() => vi.unstubAllEnvs());

it.each(['http://ball.example.com', 'https://localhost', 'https://localhost.', 'https://app.localhost',
  'https://127.0.0.1', 'https://127.1', 'https://[::1]', 'https://192.168.1.2', 'https://10.0.0.1',
  'https://app.local', 'https://app.local.', 'https://app.internal', 'https://intranet',
  'https://user:password@ball.example.com', 'https://ball.example.com/path', 'https://ball.example.com?redirect=local'])
  ('rejects an unsafe or ambiguous callback base: %s', value => {
    expect(() => validateRatingBackfillBase(value)).toThrow();
  });

it('accepts the explicit public HTTPS origin and normalizes a trailing slash', () => {
  expect(validateRatingBackfillBase('https://ball.nhyiramante.com/')).toBe('https://ball.nhyiramante.com');
});

it('refuses apply without an explicit callback base even when BETTER_AUTH_URL is public', () => {
  vi.stubEnv('BETTER_AUTH_URL', 'https://ball.example.com');
  vi.stubEnv('QSTASH_CALLBACK_BASE_URL', '');
  expect(() => ratingBackfillDestination(true)).toThrow('QSTASH_CALLBACK_BASE_URL');
});

it('shows the actual localhost fallback during dry run but refuses apply', () => {
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
  vi.stubEnv('QSTASH_CALLBACK_BASE_URL', '');
  expect(ratingBackfillDestination()).toBe('http://localhost:3000/api/webhooks/qstash/rating-reveal');
  expect(() => ratingBackfillDestination(true)).toThrow('QSTASH_CALLBACK_BASE_URL');
});

it('uses the explicit production origin rather than the laptop auth origin', () => {
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
  vi.stubEnv('QSTASH_CALLBACK_BASE_URL', 'https://ball.nhyiramante.com');
  expect(ratingBackfillDestination(true)).toBe('https://ball.nhyiramante.com/api/webhooks/qstash/rating-reveal');
});
