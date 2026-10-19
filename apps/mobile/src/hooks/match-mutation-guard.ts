export function createMatchMutationGuard() {
  let pending = false;
  return async function run<Result>(operation: () => Promise<Result>): Promise<Result | null> {
    if (pending) return null;
    pending = true;
    try {
      return await operation();
    } finally {
      pending = false;
    }
  };
}
