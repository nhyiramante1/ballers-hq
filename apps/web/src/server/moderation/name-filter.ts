import { containsObjectionableName, containsObjectionableText } from "@campus-ball/shared/moderation";

import { ApiError } from "../errors";

/**
 * One server-owned gate for every public name in the product.
 *
 * The package list catches ordinary profanity and slurs. The canonical variants close the
 * inexpensive bypasses that matter for a short display name: compatibility characters,
 * accents, common leetspeak, and separators inserted between letters. We refuse the write
 * instead of silently masking it so the stored identity and every surface stay consistent.
 */
export { containsObjectionableName, containsObjectionableText };

export function acceptableText(value: string, field: string): string {
  const text = value.trim();
  if (containsObjectionableText(text)) {
    throw new ApiError("validation_failed", `${field} contains language that is not allowed`);
  }
  return text;
}

/** Returns the stored, trimmed name or a contract-shaped refusal. */
export function acceptableName(value: string, field = "Name"): string {
  const name = value.trim();
  if (containsObjectionableName(name)) {
    throw new ApiError(
      "validation_failed",
      `${field} contains language that is not allowed`,
    );
  }
  return name;
}
