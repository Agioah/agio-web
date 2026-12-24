// The unit tests run with the site's own Astro settings, so the `@/` import alias of tsconfig.json works in them.
/// <reference types="vitest/config" />
import { getViteConfig } from "astro/config";

export default getViteConfig({
  test: { include: ["src/**/*.test.ts"] },
});
