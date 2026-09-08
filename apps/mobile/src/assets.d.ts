/**
 * Lets an image be `import`ed rather than `require`d.
 *
 * **The two forms are not interchangeable here, and the difference is the test runner.** Metro
 * accepts both, so `require('…/x.webp')` is the conventional React Native spelling and typechecks
 * without this file — `expo/types` covers it. But a runtime `require` is opaque to Vitest's module
 * resolution: the alias that maps image extensions to a stub never fires, and the suite dies at
 * collection with "Cannot find module".
 *
 * A static `import` is visible to both. This declaration is what makes it typecheck, and
 * `vitest.config.ts`'s asset alias is what makes it resolve under test.
 *
 * `unknown` rather than `number`: Metro yields a numeric asset id, the stub yields a number, and
 * the web bundler yields a URL string. Callers pass the value straight to `Image`'s `source` and
 * should not be encouraged to reason about which of those they hold.
 */
declare module "*.webp" {
  const asset: unknown;
  export default asset;
}

declare module "*.png" {
  const asset: unknown;
  export default asset;
}
