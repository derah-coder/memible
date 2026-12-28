/** Just enough about MP3 files to cut a verse out of a chapter. */

const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const RATE = 44100;
/** The header goes in a small silent frame of this many bytes: 64 kbps at 44.1 kHz. */
const HEADER_SIZE = 208;
const TOC_AT = 37;

/** Every frame's size in a run of frames. All of Barry Hays's recordings are 44.1 kHz mono. */
export function frameSizes(bytes: Uint8Array): number[] {
  const sizes: number[] = [];
  for (let at = 0; at + 4 <= bytes.length;) {
    const [sync, kind, info = 0] = bytes.subarray(at, at + 3);
    const kbps = KBPS[info >> 4];
    if (sync !== 0xff || kind !== 0xfb || !kbps || (info & 12) !== 0) break;
    const size = Math.floor((144_000 * kbps) / RATE) + ((info >> 1) & 1);
    if (at + size > bytes.length) break;
    sizes.push(size);
    at += size;
  }
  return sizes;
}

/**
 * Makes a piece of an MP3 a file of its own. The bit rate changes as he speaks, so without this
 * header a player would guess the length wrong.
 */
export function asWholeMp3(piece: Uint8Array): Uint8Array<ArrayBuffer> {
  const sizes = frameSizes(piece);
  const total = sizes.reduce((sum, size) => sum + size, HEADER_SIZE);
  if (sizes.length === 0) throw new Error("Not an MP3");
  const file = new Uint8Array(total);
  file.set([0xff, 0xfb, 0x50, piece[3] ?? 0xc4]);
  file.set(new TextEncoder().encode("Xing"), 21);
  const view = new DataView(file.buffer);
  view.setUint32(25, 7); // It holds the frames, the bytes, and where each hundredth starts.
  view.setUint32(29, sizes.length);
  view.setUint32(33, total);
  let at = HEADER_SIZE;
  sizes.forEach((size, i) => {
    for (
      let hundredth = Math.ceil((100 * i) / sizes.length);
      hundredth < (100 * (i + 1)) / sizes.length && hundredth < 100;
      hundredth += 1
    ) {
      file[TOC_AT + hundredth] = Math.floor((256 * at) / total);
    }
    at += size;
  });
  file.set(piece.subarray(0, total - HEADER_SIZE), HEADER_SIZE);
  return file;
}
