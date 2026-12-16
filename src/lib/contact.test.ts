import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CONTACT_EMAIL } from "@/lib/contact";

const SRC = join(process.cwd(), "src");

describe("CONTACT_EMAIL", () => {
  it("is written down in exactly one file", () => {
    const hits = readdirSync(SRC, { recursive: true, encoding: "utf8" })
      .filter((f) => /\.(tsx?|json)$/.test(f) && !/\.test\.tsx?$/.test(f))
      .filter((f) => readFileSync(join(SRC, f), "utf8").includes(CONTACT_EMAIL));
    expect(hits).toEqual([join("lib", "contact.ts")]);
  });
});
