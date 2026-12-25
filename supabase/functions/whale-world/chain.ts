// ============================================================
// Whale World's gate: what Ethereum says about the original whales.
// Only reading, from free public servers. No key, no transaction.
//
//   owners(whales, firsts)  whose whale is it right now: whoever holds
//                           it, or whoever staked it at the Cigar Club.
//                           null: nobody. Not in the answer: nobody can
//                           tell, which must never count as "sold".
//   delegated([{ wallet, owner, whale }])
//                           may this wallet use that owner's whale?
//                           (delegate.xyz, both versions)
//     These two decide who gets in. Two servers have to say the same,
//     otherwise a third one decides. If that is not possible they
//     throw, and nobody new gets in.
//
//   holdings(wallets)       all whales of a wallet, without staked ones
//   balances(wallets)       only how many
//   staked()                every staked whale and its owner
//   vaults(wallet)          the cold wallets that named this wallet
//   isContract(wallet)      a contract wallet like Safe can't sign here
//     These only make lists. One server is enough for them.
//
// The staking contract writes a pair of whales down under the first
// one only. `firsts` says for a second whale who its first one is; it
// comes from staked(), and is only a hint: the contract decides.
//
// Many questions go into one (Multicall3), so a check of the whole
// town is a single request.
// ============================================================

export const OG = '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5';
const CLUB = '0x75ae4d64df4d08e5067ca7820583ef5d63d13474';
const MANY = '0xca11bde05977b3631167028862be2a173976ca11';
const V1 = '0x00000000000076a84fef008cdabe6409d2fe638b', V2 = '0x00000000000000447e69651d841bd8d104bed493';

const OWNER_OF = '0x6352211e', BALANCE_OF = '0x70a08231', NTH_OF = '0x2f745c59';
const WITH_ORCA = '0xabc5108d', WITH_WHALE = '0xb4134c73';
const MAY_V2 = '0xb9f36874', MAY_V1 = '0xaba69cf8', COLD_V2 = '0x42f87c25', COLD_V1 = '0x4fc69282';

const SERVERS = ['https://ethereum-rpc.publicnode.com', 'https://rpc.mevblocker.io', 'https://eth.drpc.org', 'https://eth.merkle.io'];
const PATIENCE = 5000;                       // ms for one server
const AT_ONCE = 400;                         // questions in one request
const FEW = 12;                              // whales asked for right away; who has more costs a second request
const MOST = 1000;                           // whales or cold wallets of one wallet
const BIG = 4000000;                         // bytes: no honest answer is longer

type Question = [to: string, data: string];
type Answer = string | null;                 // without 0x; null: this question failed
export type Ask = (server: string, body: string, signal: AbortSignal) => Promise<unknown>;
export type Staked = { whale: number; owner: string; first: number };

/* no server, or no two that agree */
export class Away extends Error {}

const word = (v: string | number) => (typeof v === 'number' ? v.toString(16) : v.slice(2).toLowerCase()).padStart(64, '0');
const at = (h: string, i: number) => { const w = h.slice(64 * i, 64 * i + 64); if (!/^[0-9a-f]{64}$/.test(w)) throw new Error('the answer ends too early'); return w; };
const int = (h: string, i: number) => { const n = BigInt('0x' + at(h, i)); if (n > 0xffffffffn) throw new Error('a number that can’t be right'); return Number(n); };
const upTo = (most: number, h: string, i = 0) => { const n = int(h, i); if (n > most) throw new Error('a number that can’t be right'); return n; };
const whaleIn = (h: string, i = 0) => upTo(9999, h, i), howMany = (h: string) => upTo(10000, h);
/* a list with a hole in it is no list */
const there = (a: Answer): string => { if (a === null) throw new Error('an answer is missing'); return a; };
const who = (h: string, i: number) => '0x' + at(h, i).slice(24);
const NOBODY = '0x' + '0'.repeat(40);

function chunks<T>(all: T[], size: number): T[][] {
    const out = [];
    for (let i = 0; i < all.length; i += size) out.push(all.slice(i, i + size));
    return out;
}

/* aggregate3((address target, bool allowFailure, bytes callData)[]), and back: (bool success, bytes returnData)[] */
function pack(all: Question[]): string {
    let heads = '', tails = '';
    for (const [to, data] of all) {
        const body = data.slice(2);
        heads += word(32 * all.length + tails.length / 2);
        tails += word(to) + word(1) + word(96) + word(body.length / 2) + body.padEnd(Math.ceil(body.length / 64) * 64, '0');
    }
    return '0x82ad56cb' + word(32) + word(all.length) + heads + tails;
}
function unpack(raw: unknown, count: number): Answer[] {
    if (typeof raw !== 'string' || !raw.startsWith('0x')) throw new Error('no answer');
    const h = raw.slice(2).toLowerCase();
    const list = int(h, 0) / 32 + 1;
    if (int(h, list - 1) !== count) throw new Error('not as many answers as questions');
    return Array.from({ length: count }, (_, k) => {
        const one = list + int(h, list + k) / 32, body = one + int(h, one + 1) / 32, size = int(h, body) * 2, from = (body + 1) * 64;
        if (h.length < from + size) throw new Error('the answer ends too early');
        return int(h, one) === 1 && size ? h.slice(from, from + size) : null;
    });
}

/* the text of an answer, and an error as soon as it is longer than it can be: a bad server can't fill the memory */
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

export async function overHttp(server: string, body: string, signal: AbortSignal): Promise<unknown> {
    const res = await fetch(server, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return JSON.parse(await readUpTo(res, BIG));
}

export function createChain(o: { ask?: Ask; servers?: string[]; patience?: number } = {}) {
    const ask = o.ask ?? overHttp, servers = o.servers ?? SERVERS, patience = o.patience ?? PATIENCE;

    async function rpc(server: string, method: string, params: unknown[]): Promise<unknown> {
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(new Error('too slow')), patience);
        try {
            const r = await ask(server, JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), stop.signal) as { result?: unknown };
            if (!r || r.result === undefined || r.result === null) throw new Error('no answer');
            return r.result;
        } finally { clearTimeout(timer); }
    }
    const put = async (server: string, all: Question[]) => all.length ? unpack(await rpc(server, 'eth_call', [{ to: MANY, data: pack(all) }, 'latest']), all.length) : [];

    /* a line of servers in a new order every time; next(does) goes to the next one until it works */
    function line() {
        const rest = servers.map((s) => ({ s, k: Math.random() })).sort((a, b) => a.k - b.k).map((x) => x.s);
        return async function next<T>(does: (server: string) => Promise<T>): Promise<T> {
            for (;;) {
                const server = rest.shift();
                if (!server) throw new Away('no Ethereum server answers');
                try { return await does(server); } catch { /* the next one */ }
            }
        };
    }

    /* what one server says. `read` makes sense of it; when that is not possible, the next server is asked */
    const one = <T>(all: Question[], read: (r: Answer[]) => T) => line()(async (server) => read(await put(server, all)));

    /* what two servers say, or two of three */
    async function sure(all: Question[]): Promise<Answer[]> {
        if (!all.length) return [];
        const next = line(), read = (server: string) => put(server, all);
        const [a, b] = await Promise.all([next(read), next(read)]);
        if (a.every((x, i) => x === b[i])) return a;
        const c = await next(read);
        return a.map((x, i) => {
            if (x === b[i] || x === c[i]) return x;
            if (b[i] === c[i]) return b[i];
            throw new Away('the Ethereum servers don’t agree');
        });
    }

    /* (uint16 other, address owner, uint256 since) */
    function stake(answer: Answer) {
        if (!answer) return null;
        const owner = who(answer, 1);
        return owner === NOBODY ? null : { other: whaleIn(answer), owner };
    }

    async function owners(whales: number[], firsts: Map<number, number>): Promise<Map<number, string | null>> {
        const out = new Map<number, string | null>();
        for (const part of chunks(whales, AT_ONCE / 4)) {
            const r = await sure(part.flatMap((w): Question[] => [
                [OG, OWNER_OF + word(w)], [CLUB, WITH_ORCA + word(w)], [CLUB, WITH_WHALE + word(w)], [CLUB, WITH_WHALE + word(firsts.get(w) ?? w)]
            ]));
            part.forEach((w, i) => {
                const [held, orca, pair, first] = r.slice(4 * i, 4 * i + 4), holder = held ? who(held, 0) : NOBODY;
                if (holder !== CLUB) { out.set(w, holder === NOBODY ? null : holder); return; }
                try {
                    const f = stake(first), names = new Set([stake(orca)?.owner, stake(pair)?.owner, f && f.other === w ? f.owner : null].filter(Boolean));
                    if (names.size === 1) out.set(w, [...names][0]!);       // two records with different owners: nobody can tell
                } catch { /* nobody can tell */ }
            });
        }
        return out;
    }

    async function delegated(list: { wallet: string; owner: string; whale: number }[]): Promise<boolean[]> {
        const out: boolean[] = [];
        for (const part of chunks(list, AT_ONCE / 2)) {
            const r = await sure(part.flatMap((x): Question[] => {
                const about = word(x.wallet) + word(x.owner) + word(OG) + word(x.whale);
                return [[V2, MAY_V2 + about + word(0)], [V1, MAY_V1 + about]];
            }));
            const isYes = (a: Answer) => !!a && /^0{63}1/.test(a);
            part.forEach((_, i) => out.push(isYes(r[2 * i]) || isYes(r[2 * i + 1])));
        }
        return out;
    }

    async function balances(wallets: string[]): Promise<Map<string, number>> {
        const out = new Map<string, number>();
        for (const part of chunks(wallets, AT_ONCE)) {
            const r = await one(part.map((w): Question => [OG, BALANCE_OF + word(w)]), (r) => r.map((x) => howMany(there(x))));
            part.forEach((w, i) => out.set(w, r[i]));
        }
        return out;
    }

    /* the number and the list come from the same server: another one may know more or fewer */
    async function holdings(wallets: string[]): Promise<Map<string, number[]>> {
        const out = new Map<string, number[]>();
        const nth = (w: string, n: number): Question => [OG, NTH_OF + word(w) + word(n)];
        for (const part of chunks(wallets, Math.floor(AT_ONCE / (FEW + 1)))) {
            const lists = await line()(async (server) => {
                const r = await put(server, part.flatMap((w): Question[] => [[OG, BALANCE_OF + word(w)], ...Array.from({ length: FEW }, (_, n) => nth(w, n))]));
                const more: [number, number][] = [], all = part.map((_, i) => {
                    const mine = r.slice((FEW + 1) * i, (FEW + 1) * (i + 1)), count = Math.min(MOST, howMany(there(mine[0])));
                    for (let n = FEW; n < count; n++) more.push([i, n]);
                    return mine.slice(1, 1 + count).map((x) => whaleIn(there(x)));
                });
                for (const some of chunks(more, AT_ONCE)) (await put(server, some.map(([i, n]) => nth(part[i], n)))).forEach((x, k) => all[some[k][0]].push(whaleIn(there(x))));
                return all;
            });
            part.forEach((w, i) => out.set(w, lists[i].sort((x, y) => x - y)));
        }
        return out;
    }

    function staked(): Promise<Staked[]> {
        return line()(async (server) => {
            const [count] = await put(server, [[OG, BALANCE_OF + word(CLUB)]]);
            const all: number[] = [], out = new Map<number, Staked>();
            /* side by side, that takes 3 seconds instead of 12 */
            await Promise.all(chunks(Array.from({ length: howMany(there(count)) }, (_, n) => n), AT_ONCE).map(async (part) => {
                (await put(server, part.map((n): Question => [OG, NTH_OF + word(CLUB) + word(n)]))).forEach((x) => all.push(whaleIn(there(x))));
            }));
            const here = new Set(all);
            await Promise.all(chunks([...here], AT_ONCE / 2).map(async (part) => {
                const r = await put(server, part.flatMap((w): Question[] => [[CLUB, WITH_ORCA + word(w)], [CLUB, WITH_WHALE + word(w)]]));
                part.forEach((w, i) => {
                    const orca = stake(there(r[2 * i])), pair = stake(there(r[2 * i + 1]));
                    if (orca) out.set(w, { whale: w, owner: orca.owner, first: w });
                    else if (pair) [w, pair.other].forEach((n) => { if (here.has(n)) out.set(n, { whale: n, owner: pair.owner, first: w }); });
                });
            }));
            return [...out.values()].sort((a, b) => a.whale - b.whale);
        });
    }

    /* everything, only the OG collection, or one whale of it; what is meant for something special only (rights) does not count */
    async function vaults(wallet: string): Promise<string[]> {
        return await one([[V2, COLD_V2 + word(wallet)], [V1, COLD_V1 + word(wallet)]], ([v2, v1]) => coldIn(wallet, v2, v1));
    }
    function coldIn(wallet: string, v2: Answer, v1: Answer): string[] {
        const out = new Set<string>();
        const read = (answer: Answer, wide: number, cold: number, contract: number, rights: number | null) => {
            if (!answer) return;
            for (let n = Math.min(int(answer, 1), 10 * MOST) - 1; n >= 0 && out.size < MOST; n--) {       // the newest first
                const i = 2 + n * wide, type = int(answer, i), about = who(answer, i + contract);
                const counts = type === 1 || ((type === 2 || type === 3) && about === OG);
                if (counts && (rights === null || /^0+$/.test(at(answer, i + rights)))) out.add(who(answer, i + cold));
            }
        };
        read(v2, 7, 2, 4, 3);
        read(v1, 5, 1, 3, null);
        out.delete(wallet);
        out.delete(NOBODY);
        return [...out];
    }

    /* 0xef0100…: a normal wallet with extras (EIP-7702), it signs like all others */
    async function isContract(wallet: string): Promise<boolean> {
        const code = await line()((server) => rpc(server, 'eth_getCode', [wallet, 'latest']));
        return typeof code === 'string' && code.length > 2 && !code.toLowerCase().startsWith('0xef0100');
    }

    return { owners, delegated, balances, holdings, staked, vaults, isContract };
}
export type Chain = ReturnType<typeof createChain>;
