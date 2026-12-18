import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { env } from "./env.ts";

const root = resolve(env.STORAGE_DIR);

/** Absolute path of a stored file; refuses anything that would escape STORAGE_DIR. */
export function abs(rel: string) {
  const p = resolve(root, rel);
  if (!p.startsWith(root + sep)) throw new Error("Bad storage path");
  return p;
}

export class TooLarge extends Error {}

/** Streams a request body to disk, without holding it in memory. Returns the size written. */
export async function saveStream(rel: string, body: ReadableStream<Uint8Array>, maxBytes: number) {
  const path = abs(rel);
  await mkdir(dirname(path), { recursive: true });
  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.length;
      done(size > maxBytes ? new TooLarge(`File is larger than ${maxBytes} bytes`) : null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(body as never), limit, createWriteStream(path));
  } catch (e) {
    await rm(path, { force: true });
    throw e;
  }
  return size;
}

export async function saveBuffer(rel: string, data: Buffer) {
  const path = abs(rel);
  await mkdir(dirname(path), { recursive: true });
  await pipeline(Readable.from([data]), createWriteStream(path));
}

export const removeFile = (rel: string) => rm(abs(rel), { force: true });
export const removeDir = (rel: string) => rm(abs(rel), { recursive: true, force: true });

/**
 * A Response for a stored file, honouring a single HTTP Range (so audio can seek).
 * `download` sets Content-Disposition to save it under that name.
 */
export async function fileResponse(req: Request, rel: string, type: string, opts: { download?: string; cache?: string } = {}) {
  const path = abs(rel);
  const { size } = await stat(path);
  const headers = new Headers({ "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": opts.cache ?? "private, no-store" });
  if (opts.download) headers.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(opts.download)}`);
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream, { status: 206, headers });
  }
  headers.set("Content-Length", String(size));
  return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { status: 200, headers });
}
