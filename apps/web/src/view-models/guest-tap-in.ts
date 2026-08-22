import {
  apiErrorSchema,
  guestTapInInput,
  publicMatchSchema,
  routes,
  type GuestTapInInput,
  type PublicMatch,
} from "@campus-ball/shared/contract";

export type GuestFieldErrors = Partial<Record<keyof GuestTapInInput, string>>;
export type GuestSubmit = (url: string, init: RequestInit) => Promise<Response>;

export function validateGuestTapIn(input: GuestTapInInput): GuestFieldErrors {
  const parsed = guestTapInInput.safeParse(input);
  if (parsed.success) return {};
  const errors: GuestFieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (
      (field === "name" || field === "snapHandle" || field === "jerseyNo" || field === "preferredPosition") &&
      !errors[field]
    ) errors[field] = issue.message;
  }
  return errors;
}

export async function submitGuestTapIn(
  slug: string,
  input: GuestTapInInput,
  submit: GuestSubmit = fetch,
): Promise<PublicMatch> {
  const response = await submit(routes.guestTapIn(slug), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = apiErrorSchema.safeParse(body);
    throw new GuestTapInError(
      error.success ? error.data.error : "server_error",
      error.success ? error.data.message : "Tap-in failed",
    );
  }
  return publicMatchSchema.parse(body);
}

export class GuestTapInError extends Error {
  constructor(
    public readonly code: "rate_limited" | "not_found" | "server_error" | string,
    message: string,
  ) {
    super(message);
    this.name = "GuestTapInError";
  }
}

export function guestErrorCopy(error: unknown): string {
  if (!(error instanceof GuestTapInError)) return "Something went wrong. Please try again.";
  if (error.code === "rate_limited") return "Too many attempts. Wait a moment and try again.";
  if (error.code === "not_found") return "This match is no longer available.";
  return "Something went wrong. Please try again.";
}

export function createSubmissionGuard() {
  let pending = false;
  return async <T>(operation: () => Promise<T>): Promise<T | null> => {
    if (pending) return null;
    pending = true;
    try {
      return await operation();
    } finally {
      pending = false;
    }
  };
}

export function guestSuccessCounts(initial: PublicMatch, updated: PublicMatch) {
  return {
    confirmed: initial.counts.confirmed,
    guestsPending: updated.counts.guestsPending,
  };
}
