import { afterEach, describe, expect, it } from "vitest";

import { readPngSize } from "../../../../src/utils/png-size.js";
import { makeTempDir, writeFile } from "../../helpers.js";

/** En-tête PNG minimal : signature (8 octets), longueur IHDR, "IHDR", largeur, hauteur. */
function pngHeader(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer, 0);
  buffer.writeUInt32BE(13, 8);
  buffer.write("IHDR", 12, "ascii");
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

describe("readPngSize", () => {
  let dir = "";
  let cleanup = () => {};
  afterEach(() => cleanup());

  function setup() {
    ({ dir, cleanup } = makeTempDir());
  }

  it("reads the width and height of the header", () => {
    setup();
    const file = writeFile(dir, "shot.png", pngHeader(2880, 5400));
    expect(readPngSize(file)).toEqual({ width: 2880, height: 5400 });
  });

  it("returns null for a file that is not a PNG", () => {
    setup();
    expect(readPngSize(writeFile(dir, "fake.png", "this is not a png file at all"))).toBeNull();
  });

  it("returns null for a file shorter than the header", () => {
    setup();
    expect(readPngSize(writeFile(dir, "short.png", "PNG"))).toBeNull();
  });

  it("returns null for a missing file", () => {
    setup();
    expect(readPngSize(`${dir}/missing.png`)).toBeNull();
  });
});
