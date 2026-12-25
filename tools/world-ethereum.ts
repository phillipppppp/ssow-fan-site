// ============================================================
// A pretend Ethereum for Whale World's tests and for playing on
// your own computer without a real wallet.
//
//   const eth = pretendEthereum();
//   eth.owner.set(5915, '0x…');                 who holds which whale
//   eth.stake(1, 2, '0x…'), eth.guard(3, '0x…')  a staked pair; one staked with an orca
//   eth.let('v2', '0x cold', '0x everyday')      a delegation at delegate.xyz
//   eth.mood.set(eth.servers[0], 'down')         a server that is down, slow, busy, broken, leaves holes in long lists, or a liar
//   createChain({ ask: eth.ask, servers: eth.servers })
//
// It answers like the real servers do: the whole way through the
// packed form of the calls, so chain.ts is tested as it is.
// ============================================================

import { keccak_256 } from 'npm:@noble/hashes@1.8.0/sha3';

const OG = '0x88091012eedf8dba59d08e27ed7b22008f5d6fe5', CLUB = '0x75ae4d64df4d08e5067ca7820583ef5d63d13474', MANY = '0xca11bde05977b3631167028862be2a173976ca11';
const V1 = '0x00000000000076a84fef008cdabe6409d2fe638b', V2 = '0x00000000000000447e69651d841bd8d104bed493', NOBODY = '0x' + '0'.repeat(40);

const name4 = (s: string) => Array.from(keccak_256(new TextEncoder().encode(s)).slice(0, 4), (x) => x.toString(16).padStart(2, '0')).join('');
const word = (v: string | number | bigint | boolean) => (typeof v === 'string' ? v.replace(/^0x/, '').toLowerCase() : BigInt(v).toString(16)).padStart(64, '0');

type Moods = 'down' | 'slow' | 'busy' | 'broken' | 'holes' | ((eth: Pretend) => Pretend);
type Letter = { type: number; to: string; from: string; rights: string; contract: string; id: number };
export type Pretend = {
    owner: Map<number, string>; orca: Map<number, { other: number; owner: string }>; pair: Map<number, { other: number; owner: string }>;
    v1: Letter[]; v2: Letter[]; code: Map<string, string>; mood: Map<string, Moods>; servers: string[]; asked: { server: string; calls: number }[];
    stake(a: number, b: number, who: string): void; guard(a: number, who: string): void; unstake(a: number): void;
    let(book: 'v1' | 'v2', cold: string, everyday: string, for_?: Partial<Letter>): void;
    ask(server: string, body: string, signal: AbortSignal): Promise<unknown>;
};

export function pretendEthereum(): Pretend {
    const eth: Pretend = {
        owner: new Map(), orca: new Map(), pair: new Map(), v1: [], v2: [], code: new Map(), mood: new Map(), asked: [],
        servers: ['https://one.test', 'https://two.test', 'https://three.test', 'https://four.test'],
        stake(a, b, who) { eth.owner.set(a, CLUB); eth.owner.set(b, CLUB); eth.pair.set(a, { other: b, owner: who.toLowerCase() }); },
        guard(a, who) { eth.owner.set(a, CLUB); eth.orca.set(a, { other: 77, owner: who.toLowerCase() }); },
        unstake(a) {
            const p = eth.pair.get(a), o = eth.orca.get(a);
            if (p) { eth.owner.set(a, p.owner); eth.owner.set(p.other, p.owner); eth.pair.delete(a); }
            if (o) { eth.owner.set(a, o.owner); eth.orca.delete(a); }
        },
        let(book, cold, everyday, more) { eth[book].push(Object.assign({ type: 1, to: everyday.toLowerCase(), from: cold.toLowerCase(), rights: '', contract: NOBODY, id: 0 }, more)); },
        async ask(server, body, signal) {
            const mood = eth.mood.get(server), q = JSON.parse(body);
            if (mood === 'down') throw new TypeError('nobody there');
            if (mood === 'slow') await new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
            if (mood === 'busy') return { jsonrpc: '2.0', id: q.id, error: { code: -32005, message: 'too many requests' } };
            if (mood === 'broken') return { jsonrpc: '2.0', id: q.id, result: '0x' + word(32) + word(1) };
            const world = typeof mood === 'function' ? mood(eth) : eth;
            if (q.method === 'eth_getCode') { eth.asked.push({ server, calls: 1 }); return { jsonrpc: '2.0', id: q.id, result: world.code.get(q.params[0].toLowerCase()) ?? '0x' }; }
            if (q.method !== 'eth_call' || q.params[0].to.toLowerCase() !== MANY || q.params[1] !== 'latest') throw new Error('not a question for this server: ' + body.slice(0, 200));
            const calls = open(q.params[0].data);
            eth.asked.push({ server, calls: calls.length });
            return { jsonrpc: '2.0', id: q.id, result: wrap(calls.map(([to, data], n) => (mood === 'holes' && n > 2 ? null : answer(world, to, data)))) };
        }
    };
    return eth;
}

/* aggregate3((address, bool, bytes)[]): the questions in it */
function open(data: string): [string, string][] {
    if (data.slice(2, 10) !== name4('aggregate3((address,bool,bytes)[])')) throw new Error('not aggregate3');
    const h = data.slice(10), at = (i: number) => h.slice(i * 2, i * 2 + 64), int = (i: number) => Number(BigInt('0x' + at(i)));
    const list = int(0) + 32, count = int(int(0));
    return Array.from({ length: count }, (_, k) => {
        const t = list + int(list + 32 * k), b = t + int(t + 64);
        if (int(t + 32) !== 1) throw new Error('every question may fail alone');
        return ['0x' + at(t).slice(24), '0x' + h.slice((b + 32) * 2, (b + 32 + int(b)) * 2)];
    });
}

/* (bool, bytes)[]: null is a question that failed */
function wrap(all: (string | null)[]): string {
    let heads = '', tails = '';
    all.forEach((one) => {
        heads += word(32 * all.length + tails.length / 2);
        const body = one ?? '';
        tails += word(one !== null) + word(64) + word(body.length / 2) + body.padEnd(Math.ceil(body.length / 64) * 64, '0');
    });
    return '0x' + word(32) + word(all.length) + heads + tails;
}

function answer(eth: Pretend, to: string, data: string): string | null {
    const what = data.slice(2, 10), arg = (i: number) => data.slice(10 + 64 * i, 74 + 64 * i), who = (i: number) => '0x' + arg(i).slice(24), num = (i: number) => Number(BigInt('0x' + arg(i)));
    const is = (s: string) => what === name4(s);
    const mine = (w: string) => [...eth.owner].filter((o) => o[1].toLowerCase() === w).map((o) => o[0]).sort((a, b) => a - b);
    if (to === OG && is('ownerOf(uint256)')) return eth.owner.has(num(0)) ? word(eth.owner.get(num(0))!) : null;
    if (to === OG && is('balanceOf(address)')) return word(mine(who(0)).length);
    if (to === OG && is('tokenOfOwnerByIndex(address,uint256)')) { const n = mine(who(0))[num(1)]; return n === undefined ? null : word(n); }
    if (to === CLUB && (is('whaleOrcaClub(uint256)') || is('whaleWhaleClub(uint256)'))) {
        const one = (is('whaleOrcaClub(uint256)') ? eth.orca : eth.pair).get(num(0));
        return one ? word(one.other) + word(one.owner) + word(1700000000) : word(0).repeat(3);
    }
    const fits = (d: Letter, book: number) => d.rights === '' && (d.type === 1 || (d.type === 2 && d.contract === who(2)) || (d.type === 3 && d.contract === who(2) && d.id === num(3))) && !!book;
    if (to === V2 && is('checkDelegateForERC721(address,address,address,uint256,bytes32)')) return word(eth.v2.some((d) => d.to === who(0) && d.from === who(1) && fits(d, 2)));
    if (to === V1 && is('checkDelegateForToken(address,address,address,uint256)')) return word(eth.v1.some((d) => d.to === who(0) && d.from === who(1) && fits(d, 1)));
    const list = (all: Letter[], write: (d: Letter) => string) => word(32) + word(all.length) + all.map(write).join('');
    if (to === V2 && is('getIncomingDelegations(address)')) return list(eth.v2.filter((d) => d.to === who(0)), (d) => word(d.type) + word(d.to) + word(d.from) + word(d.rights || 0) + word(d.contract) + word(d.id) + word(0));
    if (to === V1 && is('getDelegationsByDelegate(address)')) return list(eth.v1.filter((d) => d.to === who(0)), (d) => word(d.type) + word(d.from) + word(d.to) + word(d.contract) + word(d.id));
    throw new Error('the pretend Ethereum does not know this question: ' + to + ' ' + what);
}
