/** One numeric Build 20 boundary for every installed-client compatibility rule. */
export function supportsBuild20(request: Request): boolean {
  const value = request.headers.get("X-Client-Build");
  if (value === null) return false;
  const build = Number(value);
  return Number.isInteger(build) && build >= 20;
}
