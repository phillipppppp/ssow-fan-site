// ============================================================
// A Whale 2048 game's tiles.
//
// Each game has its own secret key, kept in the database. Tile i is
// the start of HMAC-SHA256(key, "tile|i"): anyone with the key can
// make every tile, and nobody without it can guess the next one from
// the ones before. The page is only ever sent the next few tiles.
// whale-2048-sim.js (tileOf) turns a tile into a cell and a 2 or a 4.
// ============================================================

import { createHmac, randomBytes } from 'node:crypto';
import { Buffer } from 'node:buffer';

/* a new game's secret: 64 hex digits */
export function newDeckKey(): string {
    return randomBytes(32).toString('hex');
}

/* tiles from..to-1, 16 hex digits each */
export function deckTiles(key: string, from: number, to: number): string[] {
    const k = Buffer.from(key, 'hex');
    const out: string[] = [];
    for (let i = from; i < to; i++) out.push(createHmac('sha256', k).update('tile|' + i).digest('hex').slice(0, 16));
    return out;
}
