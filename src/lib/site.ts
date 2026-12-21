// PUBLIC_SITE_URL without trailing slashes; a loop, not /\/+$/, which Sonar flags for backtracking.
export function publicSite(): string | undefined {
  let s = process.env.PUBLIC_SITE_URL ?? "";
  while (s.endsWith("/")) s = s.slice(0, -1);
  return s || undefined;
}
