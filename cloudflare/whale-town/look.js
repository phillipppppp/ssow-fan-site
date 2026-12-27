/* What a whale looks like: its official picture and its traits, from the public IPFS servers, the same ones as in
   world/whale-art.js. → { art: the PNG in letters, traits: { Hat: 'Halo', ... } }. Throws when nobody has it.
   Its number, its name and the address of its picture stay here. */

const COLLECTION = 'QmYsgzpjiefYzYBY27mvb7y7RS8hpAKbGgN6HSYPvcZR1Q';
const SERVERS = ['https://ipfs.filebase.io/ipfs/', 'https://ipfs2.seadn.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/'];
const PATIENCE = 6000, ABOUT = 8000, PICTURE = 100000;       /* ms; bytes at the most (a picture has about 12,000) */
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

async function ask(servers, path, most, read) {
    for (const server of servers) {
        try {
            const res = await fetch(server + path, { signal: AbortSignal.timeout(PATIENCE) });
            if (!res.ok || Number(res.headers.get('Content-Length') || 0) > most) { await res.body?.cancel(); continue; }
            const bytes = new Uint8Array(await res.arrayBuffer());
            if (bytes.length <= most) return read(bytes);
        } catch { /* the next one */ }
    }
    throw new Error('no server has it');
}

export async function lookOf(number, own) {
    const servers = own ? own.split(' ') : SERVERS;
    const about = await ask(servers, COLLECTION + '/' + number, ABOUT, (bytes) => {
        const all = JSON.parse(new TextDecoder().decode(bytes)), traits = {}, fine = (s) => typeof s === 'string' && s.length <= 60;
        all.attributes.slice(0, 12).forEach((one) => { if (fine(one.trait_type) && fine(one.value)) traits[one.trait_type] = one.value; });
        return { traits, picture: /ipfs(?::\/\/|\/)(?:ipfs\/)?(\w{20,80})$/.exec(all.image)[1] };
    });
    const art = await ask(servers, about.picture, PICTURE, (bytes) => {
        if (!PNG.every((b, i) => bytes[i] === b)) throw new Error('not a picture');
        let text = '';
        for (let i = 0; i < bytes.length; i += 8190) text += btoa(String.fromCharCode(...bytes.subarray(i, i + 8190)));      /* a multiple of 3: the pieces fit together */
        return text;
    });
    return { art, traits: about.traits };
}
