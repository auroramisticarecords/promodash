import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";

export type WavInfo = { sampleRate: number; bitDepth: number; channels: number; durationSec: number; peaks: number[] };

export class NotWav extends Error {}

/** Reads a WAV's format and length, and draws `buckets` peak heights (0..1) from the first channel. */
export async function analyzeWav(path: string, buckets = 200): Promise<WavInfo> {
  const fh = await open(path, "r");
  let fmt: { format: number; channels: number; sampleRate: number; bits: number; blockAlign: number } | null = null;
  let dataStart = 0;
  let dataSize = 0;
  try {
    const head = Buffer.alloc(12);
    await fh.read(head, 0, 12, 0);
    if (head.toString("ascii", 0, 4) !== "RIFF" || head.toString("ascii", 8, 12) !== "WAVE") throw new NotWav("Not a WAV file");
    const { size } = await fh.stat();
    let pos = 12;
    const ch = Buffer.alloc(8);
    while (pos + 8 <= size) {
      await fh.read(ch, 0, 8, pos);
      const id = ch.toString("ascii", 0, 4);
      const len = ch.readUInt32LE(4);
      if (id === "fmt ") {
        const b = Buffer.alloc(Math.min(len, 40));
        await fh.read(b, 0, b.length, pos + 8);
        let format = b.readUInt16LE(0);
        // WAVE_FORMAT_EXTENSIBLE: the real format is the first two bytes of the sub-format GUID.
        if (format === 0xfffe && b.length >= 26) format = b.readUInt16LE(24);
        fmt = { format, channels: b.readUInt16LE(2), sampleRate: b.readUInt32LE(4), blockAlign: b.readUInt16LE(12), bits: b.readUInt16LE(14) };
      } else if (id === "data") {
        dataStart = pos + 8;
        // Some writers leave the size at 0 or 0xFFFFFFFF while streaming: take the rest of the file.
        dataSize = len === 0 || len === 0xffffffff || dataStart + len > size ? size - dataStart : len;
        break;
      }
      pos += 8 + len + (len % 2);
    }
  } finally {
    await fh.close();
  }
  if (!fmt || !dataSize) throw new NotWav("WAV file has no audio data");
  const { format, channels, sampleRate, bits, blockAlign } = fmt;
  if (!(format === 1 || format === 3) || ![16, 24, 32].includes(bits)) throw new NotWav(`Unsupported WAV encoding (format ${format}, ${bits}-bit)`);

  const frames = Math.floor(dataSize / blockAlign);
  const perBucket = Math.max(1, Math.ceil(frames / buckets));
  const max = format === 3 ? 1 : 2 ** (bits - 1);
  const peaks: number[] = [];
  let cur = 0;
  let inBucket = 0;
  let carry: Buffer = Buffer.alloc(0);
  const read = (b: Buffer, o: number) =>
    format === 3 ? b.readFloatLE(o) : bits === 16 ? b.readInt16LE(o) : bits === 24 ? b.readIntLE(o, 3) : b.readInt32LE(o);

  // Reading every frame of a 500 MB file takes a few seconds; sample a frame every `step` instead.
  const step = Math.max(1, Math.floor(perBucket / 2000));
  let frameIndex = 0;
  for await (const chunk of createReadStream(path, { start: dataStart, end: dataStart + frames * blockAlign - 1, highWaterMark: 1 << 20 })) {
    const buf: Buffer = carry.length ? Buffer.concat([carry, chunk as Buffer]) : (chunk as Buffer);
    const whole = Math.floor(buf.length / blockAlign);
    for (let f = 0; f < whole; f++, frameIndex++) {
      if (frameIndex % step === 0) {
        const v = Math.abs(read(buf, f * blockAlign)) / max;
        if (v > cur) cur = v;
      }
      if (++inBucket === perBucket) {
        peaks.push(cur);
        cur = 0;
        inBucket = 0;
      }
    }
    carry = buf.subarray(whole * blockAlign);
  }
  if (inBucket) peaks.push(cur);
  // Scale to the loudest peak so quiet masters still draw a full waveform.
  const top = Math.max(...peaks, 1e-6);
  return { sampleRate, bitDepth: bits, channels, durationSec: frames / sampleRate, peaks: peaks.map((p) => Math.round((p / top) * 1000) / 1000) };
}
