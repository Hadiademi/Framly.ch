import { describe, expect, it } from "vitest";
import { loginHref, readNext } from "./login-next";

const roundTrip = (path: string) =>
  readNext(new URL(loginHref(path), "https://framly.ch").searchParams.get("next"));

describe("where signing in leads", () => {
  it("goes on to the page the link was about", () => {
    expect(roundTrip("/shoots/1")).toBe("/shoots/1");
    expect(roundTrip("/shoots?near=Zürich&type=wedding")).toBe("/shoots?near=Z%C3%BCrich&type=wedding");
    expect(roundTrip("/profile#notifications")).toBe("/profile#notifications");
  });

  it("takes the locale off, the page's own one counts", () => {
    expect(readNext("/fr/messages/7")).toBe("/messages/7");
    expect(readNext("/french-alps")).toBe("/french-alps");
  });

  it("says nothing when there is nothing to go on to", () => {
    for (const raw of [undefined, null, "", ["/shoots/1"], "/", "/de", "/de/", "/home", "/de/login"]) {
      expect(readNext(raw)).toBeNull();
    }
  });

  it("never leaves the app", () => {
    for (const raw of [
      "https://evil.example/x",
      "//evil.example/x",
      "/\\evil.example/x",
      "/de//evil.example/x",
      "/de/\\evil.example/x",
      "/..//evil.example/x",
      "javascript:alert(1)",
      "shoots/1",
    ]) {
      expect(readNext(raw)).toBeNull();
    }
  });
});
