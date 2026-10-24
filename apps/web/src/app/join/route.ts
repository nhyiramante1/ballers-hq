import { normalizeReferralCode } from '@campus-ball/shared/referrals';

export function GET(request: Request) {
  const code = normalizeReferralCode(new URL(request.url).searchParams.get('ref'));
  return Response.redirect(new URL(code ? `/app/join?ref=${code}` : '/app', request.url), 307);
}
