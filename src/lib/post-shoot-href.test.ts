import { describe, expect, it } from "vitest";
import { postShootHref } from "@/lib/post-shoot-href";

describe("postShootHref", () => {
  it("sends visitors to registration, clients to the form, photographers to the shoots", () => {
    expect(postShootHref(null)).toBe("/register");
    expect(postShootHref(undefined)).toBe("/register");
    expect(postShootHref("client")).toBe("/shoots/new");
    expect(postShootHref("photographer")).toBe("/shoots");
  });
});
