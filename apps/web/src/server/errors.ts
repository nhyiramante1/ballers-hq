import type { ApiErrorCode } from "@campus-ball/shared";

/**
 * Every expected failure carries a contract error code, so route handlers translate
 * one exception type into one response shape and never leak an internal message.
 */
export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const httpStatusFor: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 422,
  match_full: 409,
  match_cancelled: 409,
  rsvp_closed: 409,
  outside_checkin_window: 409,
  outside_checkin_radius: 409,
  checkin_location_inaccurate: 409,
  already_checked_in: 409,
  role_already_claimed: 409,
  rate_limited: 429,
  // A squad nobody can see and a squad that does not exist are the same 404 on purpose:
  // squads are globally searchable in v1, so there is nothing to conceal by distinguishing
  // them, and 404 is the honest answer to "this handle resolves to nothing you can use".
  squad_not_found: 404,
  squad_archived: 409,
  // 403 rather than 404: the viewer can see the squad exists — it is searchable — they
  // simply are not in it. Pretending it is missing would contradict the search result they
  // just tapped.
  //
  // **This code is for squad actions only.** A non-member reading a *match* gets
  // `not_found` instead: the brief's invariant is that they cannot enumerate or read a
  // squad's matches, and 403 would confirm the id exists and which squad owns it. Owner's
  // call, 2026-08-16.
  not_a_squad_member: 403,
  name_rejected: 422,
  venue_nearby: 409,
  lineup_conflict: 409,
  internal_error: 500,
};
