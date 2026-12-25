// ============================================================
// Whale World's gate: the message a holder signs, and who signed it.
//
//   address('0xAB…')   → '0xab…' in small letters, or null
//   checksum('0xab…')  → '0xAb…' as wallets write it (EIP-55)
//   nonce()            → a number that works once
//   text({ … })        → the message (the common standard ERC-4361)
//   signer(text, sig)  → the address of the wallet that signed this
//                        text, or null
//
// The server makes the message, keeps its parts, and puts it together
// again when the signature comes back. So what was signed is always
// this text. Wallets write a fixed line in front of it before they
// sign, that's why such a signature can never be a transaction.
//
// world/wallet.js has the same text and compares it before the wallet
// opens: change both together (tools/test-world-gate.ts checks it).
// ============================================================

import { secp256k1 } from 'npm:@noble/curves@1.9.7/secp256k1';
import { keccak_256 } from 'npm:@noble/hashes@1.8.0/sha3';

const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const enc = new TextEncoder();
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

export function address(raw: unknown): string | null {
    return typeof raw === 'string' && raw.length === 42 && /^0x[0-9a-fA-F]{40}$/.test(raw) ? raw.toLowerCase() : null;
}

export function checksum(wallet: string): string {
    const plain = wallet.slice(2).toLowerCase(), hash = hex(keccak_256(enc.encode(plain)));
    return '0x' + Array.from(plain, (c, i) => (parseInt(hash[i], 16) > 7 ? c.toUpperCase() : c)).join('');
}

/* 24 letters and digits, each one as likely as the others */
export function nonce(): string {
    let out = '';
    while (out.length < 24) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && out.length < 24) out += LETTERS[b % 62];
    return out;
}

export function text(o: { host: string; uri: string; wallet: string; nonce: string; at: number; until: number }): string {
    return o.host + ' wants you to sign in with your Ethereum account:\n' + checksum(o.wallet)
        + '\n\nEnter Whale World on the SSoW fan site. This is free. It is not a transaction and gives nobody access to your wallet.'
        + '\n\nURI: ' + o.uri + '\nVersion: 1\nChain ID: 1\nNonce: ' + o.nonce
        + '\nIssued At: ' + new Date(o.at).toISOString() + '\nExpiration Time: ' + new Date(o.until).toISOString();
}

/* 65 bytes: two numbers of 32, and one that says which of two possible keys it was (27 or 28, some wallets write 0 or 1) */
export function signer(message: string, signature: unknown): string | null {
    if (typeof signature !== 'string' || signature.length !== 132 || !/^0x[0-9a-fA-F]{130}$/.test(signature)) return null;
    const v = parseInt(signature.slice(130), 16), which = v >= 27 ? v - 27 : v;
    if (which !== 0 && which !== 1) return null;
    try {
        const body = enc.encode(message), head = enc.encode('\x19Ethereum Signed Message:\n' + body.length);
        const all = new Uint8Array(head.length + body.length);
        all.set(head);
        all.set(body, head.length);
        const key = secp256k1.Signature.fromCompact(signature.slice(2, 130)).addRecoveryBit(which).recoverPublicKey(keccak_256(all));
        return '0x' + hex(keccak_256(key.toRawBytes(false).slice(1)).slice(12));
    } catch { return null; }                 // numbers that no signature can have
}
