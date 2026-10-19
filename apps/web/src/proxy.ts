import { NextResponse, type NextRequest } from 'next/server';
import { requiresBundleUpdate } from './server/required-update';

/** One advisory header for all API responses, including auth and error responses. */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  if (requiresBundleUpdate(request, process.env.MIN_APP_BUNDLE_SEQUENCE)) {
    response.headers.set('X-Update-Required', '1');
  }
  // Do not let a CDN cache a requirement decision for a different bundle.
  response.headers.set('Vary', 'X-App-Bundle-Sequence, X-Client-Platform');
  return response;
}

export const config = { matcher: '/api/:path*' };
