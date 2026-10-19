import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
// The installed SDK still exports the pre-rename testing helper.
import { unstable_doesMiddlewareMatch as unstable_doesProxyMatch } from 'next/experimental/testing/server';
import { requiresBundleUpdate } from './required-update';
import { proxy, config } from '../proxy';

const request = (sequence?: string, platform?: string) => new NextRequest('https://ball.example/api/me', {
  headers: { ...(sequence === undefined ? {} : { 'X-App-Bundle-Sequence': sequence }),
    ...(platform ? { 'X-Client-Platform': platform } : {}) },
});

describe('required bundle update advisory', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('flags only an explicitly identified sequence below the minimum', () => {
    expect(requiresBundleUpdate(request('1'), '2')).toBe(true);
    for (const sequence of [undefined, '', '-1', '1.1', '1e0', 'invalid', '9007199254740992', '2', '3']) {
      expect(requiresBundleUpdate(request(sequence), '2')).toBe(false);
    }
    expect(requiresBundleUpdate(request('1', 'web'), '2')).toBe(false);
  });
  it.each([undefined, '', 'oops', '-2', '1.1', '2e1', '9007199254740992', '0'])('fails open for minimum %s', minimum => {
    expect(requiresBundleUpdate(request('0'), minimum)).toBe(false);
  });
  it('uses a response header, never blocks or rewrites the request', () => {
    vi.stubEnv('MIN_APP_BUNDLE_SEQUENCE', '2');
    const response = proxy(request('1'));
    expect(response.headers.get('X-Update-Required')).toBe('1');
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('Vary')).toContain('X-App-Bundle-Sequence');
    expect(proxy(request('2')).headers.get('X-Update-Required')).toBeNull();
    expect(proxy(request()).headers.get('X-Update-Required')).toBeNull();
    expect(proxy(request('1', 'web')).headers.get('X-Update-Required')).toBeNull();
  });
  it('covers all API methods and auth, not app pages or static assets', () => {
    for (const url of ['/api/me', '/api/auth/get-session', '/api/matches/a/ratings', '/api/unknown']) {
      expect(unstable_doesProxyMatch({ config, nextConfig: {}, url })).toBe(true);
    }
    for (const url of ['/app', '/app/index.html', '/_next/static/a.js', '/']) {
      expect(unstable_doesProxyMatch({ config, nextConfig: {}, url })).toBe(false);
    }
  });
});
