/* ============================================================
   Whale World — where the limits of the snowballs are.

       const text = require('./world-snow.js').read();     as cloudflare/whale-town/snow.js wants them, or '' without them

   They are private, like the lists of bad words: only on this computer
   and at Cloudflare (SNOW_LIMITS), never in the public repo. Without
   them there are no snowballs. WORLD_SNOW: another file, for tests:
   test-snow-limits.json has numbers that are made up.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');

const FILE = process.env.WORLD_SNOW || path.join(process.env.LOCALAPPDATA || '', 'whale-world', 'snow-limits.json');

function read(file) { try { return fs.readFileSync(file || FILE, 'utf8').trim(); } catch (e) { return ''; } }

module.exports = { read: read, FILE: FILE };
