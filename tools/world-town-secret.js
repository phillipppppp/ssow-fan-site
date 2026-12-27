/* ============================================================
   Whale World — the secret that only our two servers know: the login
   server at Supabase and the room at Cloudflare. With it one locks the
   pass of a player, and the other opens it.

   The owner double-clicks tools/world-town-secret.cmd, after the login
   at Cloudflare. A new secret is made, put into both, and forgotten. It
   is never shown, and it isn't kept on this computer. Doing it again
   makes a new one for both: whoever is walking then comes back in a few
   minutes.

   Nothing goes online by this. tools/test-world-town-secret.js checks it.
   ============================================================ */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const PROJECT = 'brinxceqiczxanmxvoph', ROOM = path.join(__dirname, '..', 'cloudflare', 'whale-town');
const WRANGLER = 'npx -y wrangler@4.177.0', SUPABASE = 'npx -y supabase@2.119.0';

/* → { ok, text: what it said }. The secret goes in through the keyboard line or a file, never as a word of the command: others could see that. */
function real(command, input) {
    const r = spawnSync(command, { cwd: ROOM, shell: true, encoding: 'utf8', input: input || '', windowsHide: true, timeout: 180000, env: Object.assign({}, process.env, { WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: 'true' }) });
    return { ok: r.status === 0, text: String(r.stdout || '') + String(r.stderr || '') };
}

/* say: writes a line. run: like real(). → did it work? */
function share(say, run) {
    const secret = crypto.randomBytes(48).toString('base64url');
    const trouble = function (where, text) {
        say('\n  That did not work at ' + where + '. Tell Claude what it says here:\n');
        say(text.split(secret).join('(secret)').trim().split('\n').slice(-12).map(function (l) { return '    ' + l; }).join('\n'));
        return false;
    };
    say('\n  This makes one secret for the two servers of Whale World.\n  You will not see it, and nobody else will.\n\n  1 of 3  Is this computer logged in at Cloudflare?');
    const who = run(WRANGLER + ' whoami');
    if (!who.ok || /not authenticated|not logged in/i.test(who.text)) { say('\n  Not yet. Double-click tools\\cloudflare-login.cmd first, then this file again.\n  Nothing has changed.'); return false; }
    say('          Yes.\n\n  2 of 3  Into Cloudflare...');
    const there = run(WRANGLER + ' secret put SECRET', secret);
    if (!there.ok) return trouble('Cloudflare', there.text);
    say('          Done.\n\n  3 of 3  Into Supabase...');
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'whale-')), file = path.join(folder, 'one');
    let here;
    try {
        fs.writeFileSync(file, 'WORLD_TOWN_SECRET=' + secret + '\n', { mode: 0o600 });
        here = run(SUPABASE + ' secrets set --project-ref ' + PROJECT + ' --env-file "' + file + '"');
    } finally { fs.rmSync(folder, { recursive: true, force: true }); }
    if (!here.ok) { trouble('Supabase', here.text); say('\n  The two are not the same yet. Start this file again when it is fixed.'); return false; }
    say('          Done.\n\n  Both servers know the same secret now. Nothing is online yet.\n  You can close this window and tell Claude: done.');
    return true;
}

module.exports = { share: share };

if (require.main === module) process.exitCode = share(function (t) { console.log(t); }, real) ? 0 : 1;
