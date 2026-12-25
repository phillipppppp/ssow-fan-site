/* ============================================================
   Whale World — the only file that talks to a wallet.

       WorldWallet.watch(changed)          looks for wallets; calls changed() when one shows up
       WorldWallet.list()                  [{ id, name, icon }], those that were found
       await WorldWallet.address(id)       which account? The wallet asks its owner
       await WorldWallet.sign(id, address, message, here)
                                           one free signature; here: { host, uri }, this page

   It knows two questions to a wallet and no others: "which account?"
   (eth_requestAccounts) and "please sign this text" (personal_sign).
   Never a transaction and never an approval.

   Before the wallet opens, fits() compares the message with the one
   text below, for exactly this page and this account. If our own server
   ever sent something else, nobody would be asked to sign it. The same
   text is in supabase/functions/whale-world/message.ts: change both
   together (tools/test-world-gate.ts compares them).

   When something goes wrong they throw an error with a `why`:
     refused   closed in the wallet       waiting   it is open already
     message   not our message            wallet    anything else
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.WorldWallet = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const LASTS = 15 * 60000;            /* a message that is valid longer than this is not from our server */
    const TIME = '(\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d\\.\\d{3}Z)';

    const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

    function wanted(here, address) {
        return here.host + ' wants you to sign in with your Ethereum account:\n' + address
            + '\n\nEnter Whale World on the SSoW fan site. This is free. It is not a transaction and gives nobody access to your wallet.'
            + '\n\nURI: ' + here.uri + '\nVersion: 1\nChain ID: 1\nNonce: ';
    }

    /* The number in the message, or null when it is not our message word for word.
       here: { host, uri, wallet }; capitals in the address make no difference. */
    function fits(message, here) {
        if (typeof message !== 'string' || !ADDRESS.test(here.wallet)) return null;
        const at = here.host.length + ' wants you to sign in with your Ethereum account:\n'.length, address = message.slice(at, at + 42), start = wanted(here, address);
        if (address.toLowerCase() !== here.wallet.toLowerCase() || !message.startsWith(start)) return null;
        const rest = new RegExp('^([0-9A-Za-z]{24})\\nIssued At: ' + TIME + '\\nExpiration Time: ' + TIME + '$').exec(message.slice(start.length));
        const lasts = rest ? Date.parse(rest[3]) - Date.parse(rest[2]) : 0;
        return lasts > 0 && lasts <= LASTS ? rest[1] : null;
    }

    /* ---------- which wallets are there ----------
       Wallets answer to a call (EIP-6963), so several can live in one browser. An older one, or the browser inside a
       wallet app, only puts itself at window.ethereum, sometimes a moment after the page has opened. */

    const found = new Map();             /* id -> { name, icon, provider } */
    let old = false, changed = function () { /* nobody listens yet */ };

    function announced(e) {
        const d = e.detail, info = d && d.info, provider = d && d.provider;
        if (!info || typeof info.uuid !== 'string' || !provider || typeof provider.request !== 'function' || found.has(info.uuid) || found.size > 20) return;
        found.set(info.uuid, { name: String(info.name || 'Wallet').slice(0, 40), icon: /^data:image\//.test(info.icon) ? info.icon : null, provider: provider });
        changed();
    }

    function lookAgain() {
        const one = window.ethereum;
        if (old || !one || typeof one.request !== 'function') return;
        old = true;
        changed();
    }

    function watch(tell) {
        changed = tell;
        window.addEventListener('eip6963:announceProvider', announced);
        window.addEventListener('ethereum#initialized', lookAgain);
        window.dispatchEvent(new Event('eip6963:requestProvider'));
        lookAgain();
        [300, 1000, 3000].forEach(function (ms) { setTimeout(lookAgain, ms); });
    }

    function list() {
        const all = Array.from(found, function (f) { return { id: f[0], name: f[1].name, icon: f[1].icon }; });
        return all.length || !old ? all : [{ id: 'old', name: window.ethereum && window.ethereum.isMetaMask ? 'MetaMask' : 'Your wallet', icon: null }];
    }

    /* ---------- the two questions ---------- */

    function wrong(why) { return Object.assign(new Error(why), { why: why }); }

    async function ask(id, method, params) {
        const provider = id === 'old' ? window.ethereum : found.has(id) ? found.get(id).provider : null;
        if (!provider) throw wrong('wallet');
        try { return await provider.request(params ? { method: method, params: params } : { method: method }); } catch (e) {
            const code = e && (e.code || e.data && e.data.originalError && e.data.originalError.code);
            throw wrong(code === 4001 || code === 'ACTION_REJECTED' || code === 4100 ? 'refused' : code === -32002 ? 'waiting' : 'wallet');
        }
    }

    async function address(id) {
        const all = await ask(id, 'eth_requestAccounts');
        if (!Array.isArray(all) || !ADDRESS.test(all[0])) throw wrong('wallet');
        return all[0];
    }

    /* gives { nonce, signature } */
    async function sign(id, wallet, message, here) {
        const nonce = fits(message, { host: here.host, uri: here.uri, wallet: wallet });
        if (!nonce) throw wrong('message');
        const text = '0x' + Array.from(new TextEncoder().encode(message), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
        const signature = await ask(id, 'personal_sign', [text, wallet]);
        if (typeof signature !== 'string') throw wrong('wallet');
        return { nonce: nonce, signature: signature };
    }

    return { fits: fits, watch: watch, list: list, address: address, sign: sign };
});
