// ============================================================
// Whale World's gate: answers of other servers (Discord, OpenSea, the
// SSoW indexer).
// ============================================================

/* No answer, or a strange one: it must never count as a "no". Its message is for our log. It says what came back, but nothing about
   the player. */
export class Away extends Error {}

/* Something is wrong with our own secrets. The log says which one, never what is in it. */
export class Off extends Error {}

/* Reads an answer, and stops with an error as soon as it is longer than it can be. So a bad server can't fill the memory. */
export async function readUpTo(res: Response, most: number): Promise<string> {
    const parts: Uint8Array[] = [];
    let size = 0;
    if (res.body) for await (const part of res.body) {
        size += part.length;
        if (size > most) throw new Error('far too long');       // leaving the loop also stops the download
        parts.push(part);
    }
    return await new Blob(parts as BlobPart[]).text();
}
