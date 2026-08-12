/**
 * Server-side environment. Fails loudly at first use rather than producing a confusing
 * downstream error — a missing OAuth secret should say so, not surface as a redirect loop.
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. See .env.example.`,
    );
  }
  return value;
}

export const env = {
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get authSecret() {
    return required("BETTER_AUTH_SECRET");
  },
  get authUrl() {
    return required("BETTER_AUTH_URL");
  },
  get google() {
    return {
      clientId: required("GOOGLE_CLIENT_ID"),
      clientSecret: required("GOOGLE_CLIENT_SECRET"),
    };
  },
  get github() {
    return {
      clientId: required("GITHUB_CLIENT_ID"),
      clientSecret: required("GITHUB_CLIENT_SECRET"),
    };
  },
  get apple() {
    return {
      clientId: required("APPLE_CLIENT_ID"),
      clientSecret: required("APPLE_CLIENT_SECRET"),
      appBundleIdentifier: required("APPLE_APP_BUNDLE_IDENTIFIER"),
    };
  },
} as const;
