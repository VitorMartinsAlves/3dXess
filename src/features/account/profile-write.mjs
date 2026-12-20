// Keep profile creation and updates atomic. If a profile is created in another
// tab, Firestore retries the transaction and only the public name is updated.
export async function upsertPlayerProfile(transaction, ref, name, serverTimestamp) {
  const username = name.trim();
  const profile = await transaction.get(ref);
  if (profile.exists()) {
    transaction.update(ref, { username, updatedAt: serverTimestamp() });
    return;
  }
  transaction.set(ref, {
    username,
    rating: 1000,
    level: 1,
    xp: 0,
    rank: "Bronze",
    wins: 0,
    draws: 0,
    losses: 0,
    gamesPlayed: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
