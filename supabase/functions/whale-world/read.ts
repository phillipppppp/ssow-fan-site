// ============================================================
// Whale World's gate: reads the answer of another server, and stops
// with an error as soon as it is longer than it can be. So a bad server
// can't fill the memory.
// ============================================================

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
