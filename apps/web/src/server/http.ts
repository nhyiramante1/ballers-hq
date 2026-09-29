import { ApiError, httpStatusFor } from "./errors";
import { ZodError, z, type ZodType } from "zod";

const idSchema = z.uuid();

export async function requireUserId(request: Request): Promise<string> {
  // Keep auth initialization at the authenticated boundary. Pure response/validation
  // helpers remain testable without OAuth secrets or a database connection.
  const { auth } = await import("@/lib/auth");
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) throw new ApiError("unauthorized", "Sign in required");
  const [{ getDb }, { assertActiveAccount }] = await Promise.all([
    import("@campus-ball/db"),
    import("./moderation/service"),
  ]);
  await assertActiveAccount(getDb(), session.user.id);
  return session.user.id;
}

/** Optional counterpart for public readers that may receive a valid session cookie. */
export async function optionalUserId(request: Request): Promise<string | null> {
  const { getActiveUserIdFromHeaders } = await import("@/lib/session");
  return getActiveUserIdFromHeaders(request.headers);
}

export async function parseJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError("validation_failed", "Request body must be valid JSON");
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    /**
     * Logged, not returned. The client message stays deliberately generic — schema shape
     * is server internals — but throwing away *which field* failed left no record of it
     * anywhere, and that is the CV-26 shape: a layer that knows the reason discarding it
     * on the way up, so the next diagnosis has to be argued from the outside. `issues`
     * names the path and the expected type, which is the whole answer.
     */
    console.error("[api] request body failed contract validation", parsed.error.issues);
    throw new ApiError("validation_failed", "Request body is invalid");
  }
  return parsed.data;
}

/** Parse an optional JSON body while preserving bodyless compatibility for older clients. */
export async function parseOptionalJson<T>(
  request: Request,
  schema: ZodType<T>,
  empty: T,
): Promise<T> {
  let text: string;
  try {
    text = await request.text();
  } catch {
    throw new ApiError("validation_failed", "Request body must be valid JSON");
  }
  if (text.trim() === "") return empty;

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError("validation_failed", "Request body must be valid JSON");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    console.error("[api] request body failed contract validation", parsed.error.issues);
    throw new ApiError("validation_failed", "Request body is invalid");
  }
  return parsed.data;
}

export function parseId(value: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new ApiError("validation_failed", "Invalid resource id");
  return parsed.data;
}

export async function apiResponse<T>(
  work: () => Promise<T>,
  successInit?: ResponseInit,
): Promise<Response> {
  try {
    return Response.json(await work(), successInit);
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        {
          error: error.code,
          message: error.message,
          ...(error.details === undefined ? {} : { details: error.details }),
        },
        { status: httpStatusFor[error.code] },
      );
    }
    if (error instanceof ZodError) {
      console.error("[api] response violated the API contract", error);
      return Response.json(
        { error: "internal_error", message: "The match server returned data it should not have" },
        { status: 500 },
      );
    }

    /**
     * Anything else is our fault and the client still deserves a parseable answer.
     *
     * This used to rethrow, so Next served its own 500 page and every client fell back
     * to "the match server returned an invalid error" — a message that cannot tell a
     * missing environment variable from a dead database. It hid a real production
     * outage: `QSTASH_TOKEN` was unset on Vercel, so every attempt to call a ball threw
     * here, and the only thing anyone could see was that something, somewhere, failed.
     *
     * The old test's principle is kept: an unexpected exception must not be disguised as
     * a domain failure. `internal_error` claims nothing about the request. The cause is
     * logged rather than returned, because the message may name internals.
     */
    console.error("[api] unhandled exception", error);
    return Response.json(
      { error: "internal_error", message: "Something went wrong on the match server" },
      { status: httpStatusFor.internal_error },
    );
  }
}
