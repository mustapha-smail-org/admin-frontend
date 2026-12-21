import { afterEach, describe, expect, it, vi } from "vitest";
import { publicSite } from "@/lib/site";

afterEach(() => vi.unstubAllEnvs());

describe("publicSite", () => {
  it("trimsTrailingSlashes", () => {
    vi.stubEnv("PUBLIC_SITE_URL", "https://panamespot.fr//");
    expect(publicSite()).toBe("https://panamespot.fr");
    vi.stubEnv("PUBLIC_SITE_URL", "/");
    expect(publicSite()).toBeUndefined();
    vi.stubEnv("PUBLIC_SITE_URL", "");
    expect(publicSite()).toBeUndefined();
  });
});
