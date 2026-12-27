/* ============================================================
   Whale World — where the lists of bad words for the chat are.

       const texts = require('./world-words.js').read();     one text for each list, or [] without them

   They are private: in the folder whale-chat beside this project, never
   in the public repo and never on the page. How they are written is
   explained at the top of filipino-words.txt. What reads them:
   cloudflare/whale-town/chat-rules.js. WORLD_WORDS: another folder, for
   tests.
   ============================================================ */

'use strict';

const fs = require('fs');
const path = require('path');

const FOLDER = process.env.WORLD_WORDS || path.join(__dirname, '..', '..', 'whale-chat'), FILES = ['filipino-words.txt', 'english-words.txt'];

/* both or none: with half of the words the chat would only look safe */
function read(folder) {
    try { return FILES.map(function (f) { return fs.readFileSync(path.join(folder || FOLDER, f), 'utf8'); }); } catch (e) { return []; }
}

module.exports = { read: read, FOLDER: FOLDER, FILES: FILES };
