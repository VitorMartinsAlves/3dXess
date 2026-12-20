import assert from "node:assert/strict";
import { test } from "node:test";
import { upsertPlayerProfile } from "../src/features/account/profile-write.mjs";

const ref = Symbol("profile document");
const stamp = Symbol("server timestamp");

function transactionFor(exists) {
  const writes = [];
  return {
    writes,
    async get(document) {
      assert.equal(document, ref);
      return { exists: () => exists };
    },
    set(document, data) { writes.push(["set", document, data]); },
    update(document, data) { writes.push(["update", document, data]); },
  };
}

test("a missing profile is created with the initial values expected by Firestore rules", async () => {
  const transaction = transactionFor(false);
  await upsertPlayerProfile(transaction, ref, "  Jogador_01  ", () => stamp);
  assert.deepEqual(transaction.writes, [["set", ref, {
    username: "Jogador_01", rating: 1000, level: 1, xp: 0, rank: "Bronze",
    wins: 0, draws: 0, losses: 0, gamesPlayed: 0, createdAt: stamp, updatedAt: stamp,
  }]]);
});

test("an existing profile changes only its public name and update timestamp", async () => {
  const transaction = transactionFor(true);
  await upsertPlayerProfile(transaction, ref, " Jogador_02 ", () => stamp);
  assert.deepEqual(transaction.writes, [["update", ref, {
    username: "Jogador_02", updatedAt: stamp,
  }]]);
});

test("a failed read performs no write", async () => {
  const transaction = transactionFor(false);
  transaction.get = async () => { throw new Error("offline"); };
  await assert.rejects(upsertPlayerProfile(transaction, ref, "Jogador_03", () => stamp), /offline/);
  assert.deepEqual(transaction.writes, []);
});
