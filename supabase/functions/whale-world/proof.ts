// ============================================================
// Whale World's gate: can anybody prove whose whale it is?
//
// Not yet. A player logs in with Discord and types a whale number in,
// and that number counts as "not verified", in the profile and on the
// admin page. This is the one place where that can change:
//
//   whalesOf(discord)  → the numbers of the whales of the player with
//                        this Discord ID, or null: nobody can tell.
//                        Never an error.
//
// The handler asks it whenever a player says which whale it is. A number
// on the list counts as verified then. Nothing else has to change.
//
// Two ways are planned (WORLD-PLAN.md): the SSoW indexer learns which
// wallets belong to a Discord account (indexer.ts knows the whales of a
// wallet already), or our own check with a code in the player's OpenSea
// bio.
// ============================================================

export type Proof = { whalesOf: (discord: string) => Promise<number[] | null> };

export const nobody: Proof = { whalesOf: () => Promise.resolve(null) };
