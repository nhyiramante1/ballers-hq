import { ApiError, httpStatusFor } from "./errors";
import { ZodError, z, type ZodType } from "zod";

const idSchema = z.uuid();

export async function requireUserId(request: Request): Promise<string> {
  // Keep auth initialization at the authenticated boundary. Pure response/validation
  // helpers remain testable without OAuth secrets or a database connection.
  const { auth } = await import("@/lib/auth");
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) throw new ApiError("unauthorized", "Sign in required");
  return session.user.id;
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
    throw new ApiError("validation_failed", "Request body is invalid");
  }
  return parsed.data;
}

export function parseId(value: string): string {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new ApiError("validation_failed", "Invalid resource id");
  return parsed.data;
}

export async function apiResponse<T>(work: () => Promise<T>): Promise<Response> {
  try {
    return Response.json(await work());
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { error: error.code, message: error.message },
        { status: httpStatusFor[error.code] },
      );
    }
    if (error instanceof ZodError) {
      return Response.json(
        { error: "validation_failed", message: "Server response violated the API contract" },
        { status: 500 },
      );
    }
    throw error;
  }
}
