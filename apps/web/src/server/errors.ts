import type { ApiErrorCode } from "@campus-ball/shared";

/**
 * Every expected failure carries a contract error code, so route handlers translate
 * one exception type into one response shape and never leak an internal message.
 */
export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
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
  already_checked_in: 409,
  role_already_claimed: 409,
  rate_limited: 429,
  internal_error: 500,
};
