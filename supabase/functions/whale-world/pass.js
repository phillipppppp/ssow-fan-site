// The pass for the room where whales see each other. Our login server
// (handler.ts) makes it, and only our server at Cloudflare
// (cloudflare/whale-town) can open it: both know the same secret.
// The player carries it from one to the other and can't read it, change
// it or make one: AES-GCM. kind: a pass is never good for anything else.
//
//   const text = await seal(secret, 'walk', { who, name, ..., until });
//   const pass = await unseal(secret, 'walk', text);      null: not from us
//
// In the same way the room gives a player a reported message for our
// login server ('report'): so nobody can make one up. That one can be
// longer.

const enc = new TextEncoder(), LONGEST = 1000;

export const isSecret = (v) => typeof v === 'string' && v.length >= 32;

async function lock(secret) {
    return await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('whale-town pass|' + secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const how = (iv, kind) => ({ name: 'AES-GCM', iv, additionalData: enc.encode('whale-town ' + kind) });

export async function seal(secret, kind, what) {
    if (!isSecret(secret)) throw new Error('no secret');
    const iv = crypto.getRandomValues(new Uint8Array(12)), body = new Uint8Array(await crypto.subtle.encrypt(how(iv, kind), await lock(secret), enc.encode(JSON.stringify(what))));
    return btoa(String.fromCharCode(...iv, ...body)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function unseal(secret, kind, text, longest = LONGEST) {
    if (!isSecret(secret) || typeof text !== 'string' || text.length > longest || !/^[\w-]{40,}$/.test(text)) return null;
    try {
        const b = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
        const what = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(how(b.slice(0, 12), kind), await lock(secret), b.slice(12))));
        return what && typeof what === 'object' ? what : null;
    } catch { return null; }
}
