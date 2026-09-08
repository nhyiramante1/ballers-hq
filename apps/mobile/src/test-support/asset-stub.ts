/**
 * What `require('…/thing.webp')` resolves to under Vitest.
 *
 * Metro turns an image `require` into a numeric asset id; Node has no idea what a `.webp` is and
 * fails at module resolution, which takes the whole suite down at *collection* rather than at an
 * assertion — the same class of failure as `expo-image` reading `__DEV__` at import time.
 *
 * A number, because that is what the real thing returns and what `Image`'s `source` prop expects.
 * Nothing asserts on the value: a test that cared which image was rendered would be testing Metro.
 */
export default 1;
