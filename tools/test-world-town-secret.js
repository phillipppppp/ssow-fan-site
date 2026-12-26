/* Checks tools/world-town-secret.js with pretend servers: nothing leaves this computer.
     node tools/test-world-town-secret.js */
'use strict';

const assert = require('assert');
const fs = require('fs');
const { share } = require('./world-town-secret.js');

let passed = 0, failed = 0;
function test(name, run) { try { run(); passed++; console.log('ok    ' + name); } catch (e) { failed++; console.log('FAIL  ' + name + '\n        ' + String(e.message).split('\n').slice(0, 6).join('\n        ')); } }

/* answer: { whoami, cloudflare, supabase }: what they say, or nothing when it works */
function go(answer) {
    const did = { said: '', cloudflare: null, supabase: null, commands: [], file: null };
    did.ok = share(function (t) { did.said += t + '\n'; }, function (command, input) {
        did.commands.push(command);
        if (/whoami$/.test(command)) return { ok: true, text: answer.whoami || 'You are logged in' };
        if (/secret put SECRET$/.test(command)) { did.cloudflare = input; return { ok: !answer.cloudflare, text: (answer.cloudflare || '') + input }; }
        did.file = /--env-file "([^"]+)"$/.exec(command)[1];
        did.supabase = fs.readFileSync(did.file, 'utf8').replace(/^WORLD_TOWN_SECRET=/, '').trim();
        return { ok: !answer.supabase, text: (answer.supabase || '') + did.supabase };
    });
    return did;
}

test('both servers get the same secret, a long one', function () { const d = go({}); assert.ok(d.ok); assert.match(d.cloudflare, /^[\w-]{64}$/); assert.strictEqual(d.supabase, d.cloudflare); });
test('it is new every time', function () { assert.notStrictEqual(go({}).cloudflare, go({}).cloudflare); });
test('it is never shown, not in a command either, and no file is left', function () {
    for (const d of [go({}), go({ cloudflare: 'no: ' }), go({ supabase: 'no: ' })]) { assert.ok(!(d.said + d.commands.join()).includes(d.cloudflare)); if (d.file) assert.ok(!fs.existsSync(d.file)); }
});
test('without a login at Cloudflare nothing is changed', function () { const d = go({ whoami: 'You are not authenticated. Please run `wrangler login`.' }); assert.ok(!d.ok); assert.strictEqual(d.commands.length, 1); assert.match(d.said, /cloudflare-login\.cmd first/); });
test('when Cloudflare says no, Supabase isn’t asked', function () { const d = go({ cloudflare: 'no such account ' }); assert.ok(!d.ok); assert.strictEqual(d.supabase, null); assert.match(d.said, /did not work at Cloudflare[\s\S]*no such account/); });
test('when Supabase says no, it says that you have to do it again', function () { const d = go({ supabase: 'access denied ' }); assert.ok(!d.ok); assert.match(d.said, /did not work at Supabase[\s\S]*access denied[\s\S]*not the same yet/); });

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed ? 1 : 0;
