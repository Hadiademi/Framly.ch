import { describe, expect, it } from "vitest";
import { readImageSize } from "@/lib/image-size";

const bytes = (...parts: (number[] | string)[]) =>
  Uint8Array.from(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p))
  );

const SOI = [0xff, 0xd8];
const APP0 = [0xff, 0xe0, 0, 4, 0, 0];
const sof = (marker: number, w: number, h: number) => [
  0xff, marker, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 0, 0, 0,
];
/** An Exif block holding only the orientation tag, little-endian. */
const exif = (orientation: number) => [
  0xff, 0xe1, 0, 34,
  0x45, 0x78, 0x69, 0x66, 0, 0, // "Exif"
  0x49, 0x49, 42, 0, 8, 0, 0, 0,
  1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0, 0, 0, 0, 0,
];

describe("readImageSize", () => {
  it("reads baseline and progressive JPEGs", () => {
    expect(readImageSize(bytes(SOI, APP0, sof(0xc0, 2000, 1333)))).toEqual({ width: 2000, height: 1333 });
    expect(readImageSize(bytes(SOI, sof(0xc2, 800, 1200)))).toEqual({ width: 800, height: 1200 });
  });

  it("does not take a Huffman table for a frame", () => {
    expect(readImageSize(bytes(SOI, [0xff, 0xc4, 0, 4, 9, 9], sof(0xc0, 30, 20)))).toEqual({ width: 30, height: 20 });
  });

  it("turns a JPEG the camera stored sideways", () => {
    expect(readImageSize(bytes(SOI, exif(6), sof(0xc0, 4000, 3000)))).toEqual({ width: 3000, height: 4000 });
    expect(readImageSize(bytes(SOI, exif(3), sof(0xc0, 4000, 3000)))).toEqual({ width: 4000, height: 3000 });
  });

  it("reads PNG, GIF and the three kinds of WebP", () => {
    const png = bytes([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 13], "IHDR", [0, 0, 1, 0, 0, 0, 0, 200]);
    expect(readImageSize(png)).toEqual({ width: 256, height: 200 });
    expect(readImageSize(bytes("GIF89a", [44, 1, 200, 0]))).toEqual({ width: 300, height: 200 });
    const riff = (format: string, rest: number[]) => bytes("RIFF", [0, 0, 0, 0], "WEBP", format, [0, 0, 0, 0], rest);
    expect(readImageSize(riff("VP8 ", [0, 0, 0, 0x9d, 1, 0x2a, 44, 1, 200, 0]))).toEqual({ width: 300, height: 200 });
    // 14 bits each, minus one: 299 | 199 << 14
    expect(readImageSize(riff("VP8L", [0x2f, 0x2b, 0xc1, 0x31, 0x00]))).toEqual({ width: 300, height: 200 });
    expect(readImageSize(riff("VP8X", [0, 0, 0, 0, 43, 1, 0, 199, 0, 0]))).toEqual({ width: 300, height: 200 });
  });

  it("answers null for a cut-off file, other formats and nothing", () => {
    expect(readImageSize(bytes(SOI, APP0))).toBeNull();
    expect(readImageSize(bytes("<svg></svg> with some text"))).toBeNull();
    expect(readImageSize(new Uint8Array())).toBeNull();
  });
});
