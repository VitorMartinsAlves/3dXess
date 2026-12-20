import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { prepareModel } from "../scripts/prepare-model.mjs";

const fixture = Buffer.from("model fixture");
const expectedGitBlobSha = createHash("sha1")
  .update(`blob ${fixture.length}\0`).update(fixture).digest("hex");

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), "3dxess-model-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return { target: join(directory, "board.glb"), url: "https://model.invalid/board.glb", expectedGitBlobSha };
}

test("reuses a valid cached model without fetching", async t => {
  const options = await setup(t);
  await writeFile(options.target, fixture);
  const result = await prepareModel({
    ...options,
    fetchModel: () => assert.fail("should not fetch a verified cached model"),
  });
  assert.deepEqual(result, { cached: true, bytes: fixture.length });
});

test("downloads and persists the pinned model with a request deadline", async t => {
  const options = await setup(t);
  const result = await prepareModel({
    ...options,
    fetchModel: (url, { signal }) => {
      assert.equal(url, options.url);
      assert.ok(signal instanceof AbortSignal);
      return new Response(fixture);
    },
  });
  assert.deepEqual(result, { cached: false, bytes: fixture.length });
  assert.deepEqual(await readFile(options.target), fixture);
});

test("removes an invalid cache entry and does not persist the wrong model", async t => {
  const options = await setup(t);
  await writeFile(options.target, "outdated model");
  await assert.rejects(prepareModel({
    ...options,
    fetchModel: () => new Response("different model"),
  }), /hash/);
  await assert.rejects(readFile(options.target), { code: "ENOENT" });
});

test("bounds the body even if no content length is advertised", async t => {
  const options = await setup(t);
  await assert.rejects(prepareModel({
    ...options,
    maxBytes: fixture.length - 1,
    fetchModel: () => new Response(fixture),
  }), /limite/);
  await assert.rejects(readFile(options.target), { code: "ENOENT" });
});
