import { expect, it } from 'vitest';
import { GET } from './route';
it('preserves normalized referral prefill through the public-to-app redirect', () => {
  expect(GET(new Request('https://ball.nhyiramante.com/join?ref=abc234')).headers.get('location'))
    .toBe('https://ball.nhyiramante.com/app/join?ref=ABC234');
  expect(GET(new Request('https://ball.nhyiramante.com/join?ref=https://evil.example')).headers.get('location'))
    .toBe('https://ball.nhyiramante.com/app');
});
