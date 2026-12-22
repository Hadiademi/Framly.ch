import { describe, expect, it } from "vitest";
import { postShootHref } from "@/lib/post-shoot-href";

describe("postShootHref", () => {
  it("sends visitors and clients to the form, photographers to the shoots", () => {
    // Visitors fill in the order first and sign up at the end of the form.
    expect(postShootHref(null)).toBe("/shoots/new");
    expect(postShootHref(undefined)).toBe("/shoots/new");
    expect(postShootHref("client")).toBe("/shoots/new");
    expect(postShootHref("photographer")).toBe("/shoots");
  });
});
