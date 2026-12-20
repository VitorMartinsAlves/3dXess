import { createHash } from "node:crypto";
import { mkdir, open, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const MAX_MODEL_BYTES = 32 * 1024 * 1024;
const FETCH_DEADLINE_MS = 8_000;

function blobSha(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

async function readCachedModel(target, limit) {
  let file;
  try {
    file = await open(target, "r");
    const { size } = await file.stat();
    if (size <= 0 || size > limit) return null;
    const buffer = Buffer.alloc(size);
    // Read at most the advertised size plus one byte; don't buffer an unbounded file.
    const { bytesRead } = await file.read(buffer, { length: size, position: 0 });
    const tail = await file.read(Buffer.alloc(1), { length: 1, position: size });
    return bytesRead === size && tail.bytesRead === 0 ? buffer : null;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  } finally {
    await file?.close();
  }
}

export async function prepareModel({
  target, url, expectedGitBlobSha, fetchModel = fetch, maxBytes = MAX_MODEL_BYTES,
}) {
  const cached = await readCachedModel(target, maxBytes);
  if (cached && blobSha(cached) === expectedGitBlobSha) {
    return { cached: true, bytes: cached.length };
  }

  // Don't publish an invalid leftover if the download fails.
  await rm(target, { force: true });
  const response = await fetchModel(url, {
    signal: AbortSignal.timeout(FETCH_DEADLINE_MS),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`Download HTTP ${response.status}`);
  }
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body.cancel();
    throw new Error("Modelo 3D excede o limite permitido.");
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new Error("Modelo 3D excede o limite permitido.");
    chunks.push(chunk);
  }

  const bytes = Buffer.concat(chunks, size);
  if (!size || blobSha(bytes) !== expectedGitBlobSha) {
    throw new Error("O hash do modelo baixado não corresponde à revisão fixada.");
  }

  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
  return { cached: false, bytes: size };
}
