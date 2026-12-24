import { describe, expect, it } from "vitest";
import { directoryHref, readDirectoryParams } from "@/lib/directory-params";

describe("readDirectoryParams", () => {
  it("keeps everything a link can ask for", () => {
    const params = {
      type: "wedding",
      canton: "VS",
      near: "Chur",
      discipline: "video",
      minRating: "4.5",
      verified: "1",
      saved: "1",
      q: "Keller",
      sort: "price",
    };
    expect(readDirectoryParams(params)).toEqual(params);
  });

  it("leaves out what nobody offers", () => {
    expect(
      readDirectoryParams({
        type: "knitting",
        canton: "XX",
        discipline: "audio",
        minRating: "abc",
        sort: "random",
        q: "  ",
        page: "3",
      })
    ).toEqual({});
    expect(readDirectoryParams({ minRating: "9" })).toEqual({});
  });

  it("takes the first of a repeated parameter", () => {
    expect(readDirectoryParams({ type: ["sport", "event"] })).toEqual({ type: "sport" });
  });
});

describe("directoryHref", () => {
  it("writes only what is chosen", () => {
    expect(directoryHref({})).toBe("/photographers");
    expect(directoryHref({ type: "sport", canton: undefined, near: "St. Gallen" })).toBe(
      "/photographers?type=sport&near=St.+Gallen"
    );
  });
});
