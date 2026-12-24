import { describe, expect, it } from "vitest";
import { shootFormStart } from "./shoot-form-start";

describe("shootFormStart", () => {
  it("takes the place, the hour and the type of a link", () => {
    expect(
      shootFormStart({ ort: " Chur ", kanton: "GR", plz: "7000", zeit: "17:30", art: "wedding" })
    ).toEqual({
      locationCity: "Chur",
      canton: "GR",
      locationPostcode: "7000",
      startTime: "17:30",
      type: "wedding",
    });
  });

  it("takes a place only with its canton", () => {
    expect(shootFormStart({ ort: "Chur", plz: "7000" })).toEqual({});
    expect(shootFormStart({ ort: "Chur", kanton: "XX" })).toEqual({});
    expect(shootFormStart({ ort: "x".repeat(121), kanton: "GR" })).toEqual({});
  });

  it("leaves out what does not fit", () => {
    expect(
      shootFormStart({ ort: ["Chur", "Bern"], kanton: "GR", zeit: "25:00", art: "party" })
    ).toEqual({});
    expect(shootFormStart({ ort: "Chur", kanton: "GR", plz: "70" })).toEqual({
      locationCity: "Chur",
      canton: "GR",
    });
  });
});
