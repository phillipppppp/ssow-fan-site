/* Whallion: the demo dive source (milestone 2).
   Plays a Daily Dive in the browser with throwaway prompts that are
   never used in the real bank. In milestone 3 the page swaps this for
   the server source, which has the same calls:
     today()  -> { number, day, resetsAt, now, played, active }
     start()  -> { dive, step, total, prompt: { text }, endsAt, depth, now } | { done: true, now }
     answer(dive, text) -> { kind, final, tier?, points?, name?, depth, now }
     next(dive, step) -> { step, prompt: { text }, endsAt, depth, now } | { done: true, now }
       (moves on only from the given step, so a repeat never skips a prompt)
     result(dive) -> { number, depth, answers: [{ prompt, said, kind, tier, points, name, ms, rarer }] }
   Needs whallion-match.js first. */
(function (root) {
    'use strict';
    const M = root.WhallionMatch;
    const TIME = 25000, GRACE = 2000, PROMPTS = 7, DAY = 86400000;
    const STORE = 'ssow-whallion-demo';

    /* Each prompt lists its answers by starting tier, Minnow first.
       Entries are split by ";", aliases by " / ", and "!" hides an
       answer from the results screen's "rarer answer" line. */
    const RAW = [
        ['demo-lunch', 'food', 'Name something you\'d pack in a lunchbox', [
            'Sandwich / Sarnie; Apple; Crisps / Chips; Banana; Juice / Juice box',
            'Yogurt / Yoghurt; Cookie / Biscuit; Cheese; Grapes; Water bottle / Water',
            'Carrot sticks / Carrots; Granola bar / Cereal bar; Orange; Crackers; Pasta salad',
            'Boiled egg / Egg; Rice ball / Onigiri; Hummus; Pretzels; Cherry tomatoes',
            'Sushi; Dumplings; Leftovers; Fried chicken',
            'Kimchi; Spam musubi; Seaweed snacks / Seaweed; !Lumpia'], {}],
        ['demo-icecream', 'food', 'Name a flavour of ice cream', [
            'Vanilla; Chocolate; Strawberry',
            'Mint chocolate chip / Mint choc chip / Mint; Cookies and cream; Cookie dough; Salted caramel / Caramel',
            'Rocky road; Pistachio; Coffee; Neapolitan; Butter pecan; Mango',
            'Rum raisin; Matcha / Green tea; Coconut; Banana; Lemon; Raspberry ripple / Raspberry',
            'Ube; Black sesame; Lavender; Honeycomb; Durian',
            'Cheese; Avocado; Taro; Corn'], {}],
        ['demo-wheels', 'transport', 'Name something with wheels', [
            'Car; Bicycle / Bike; Bus; Truck / Lorry; Skateboard',
            'Motorcycle / Motorbike; Train; Scooter; Shopping cart / Shopping trolley / Trolley; Wheelchair',
            'Stroller / Pram / Pushchair; Roller skates / Rollerblades; Tractor; Wheelbarrow; Suitcase',
            'Office chair; Jeepney; Tricycle; Unicycle; Go-kart / Kart',
            'Airplane / Plane / Aeroplane; Rickshaw / Tuk tuk; Cannon; Hospital bed',
            'Pizza cutter; Mars rover / Rover; Grand piano; Roller coaster'], {}],
        ['demo-beach', 'nature', 'Name something you\'d find at the beach', [
            'Sand; Shells / Seashell; Waves; Sun; Umbrella / Beach umbrella',
            'Towel / Beach towel; Crab; Sunscreen / Sunblock; Seaweed; Sandcastle',
            'Lifeguard; Starfish / Sea star; Bucket; Rocks; Seagull / Gull',
            'Driftwood; Jellyfish; Coconut; Volleyball; Surfboard',
            'Sea glass; Tide pool / Rock pool; Hermit crab; Pier; Message in a bottle',
            'Sand dollar; !Ambergris; Metal detector; Turtle eggs'], {}],
        ['demo-yellow', 'words', 'Name something yellow', [
            'Banana; Sun; Lemon; Corn',
            'School bus; Taxi / Cab; Sunflower; Rubber duck; Cheese',
            'Pineapple; Mango; Egg yolk / Yolk; Butter; Highlighter',
            'Pikachu; Minion; Canary; Bee; Pencil',
            'Daffodil; Mustard; Sticky note / Post-it; Lemonade',
            'Saffron; Sulfur / Sulphur; Goldfinch; Dandelion'], {}],
        ['demo-rhyme', 'words', 'Name a word that rhymes with whale', [
            'Tail; Mail; Sail; Pail; Snail; Nail',
            'Scale; Male; Pale; Sale; Fail; Hail; Rail',
            'Trail; Jail; Bail; Kale; Gale; Tale; Veil',
            'Female; Inhale; Exhale; Detail; Email; Quail; Frail',
            'Fairy tale; Holy grail / Grail; Wholesale; Nightingale; Retail',
            'Cocktail; Ponytail; Braille; Thumbnail; Toenail'], {}],
        ['demo-sound', 'animals', 'Name a sound an animal makes', [
            'Moo; Woof / Bark; Meow / Miaow; Oink; Quack',
            'Baa / Bleat; Neigh; Roar; Hiss; Cluck; Tweet / Chirp',
            'Howl; Buzz; Growl; Purr; Ribbit / Croak; Hoot',
            'Squeak; Honk; Gobble; Cock-a-doodle-doo; Bray / Hee-haw',
            'Trumpet; Bellow; Whinny; Chatter; Click',
            'Whale song; Stridulation; Bugle; Caw; Yip'], {}],
        ['demo-toolbox', 'home', 'Name something in a toolbox', [
            'Hammer; Screwdriver; Wrench / Spanner; Nails; Pliers',
            'Tape measure / Measuring tape; Screws; Saw / Handsaw; Drill',
            'Duct tape / Tape; Spirit level / Level; Allen key / Hex key; Box cutter / Utility knife; Flashlight / Torch',
            'Sandpaper; Chisel; Zip ties / Cable ties; WD-40; Pencil',
            'Stud finder; Clamp; Socket set / Sockets; Glue gun / Hot glue gun; Wire stripper',
            'Awl; Multimeter; Feeler gauge; Caulk gun / Caulking gun'], {}],
        ['demo-uniform', 'people', 'Name a job where people wear a uniform', [
            'Police officer / Police / Cop / Policeman / Policewoman; Nurse; Firefighter / Fireman; Soldier',
            'Doctor; Pilot; Chef / Cook; Security guard / Guard; Flight attendant / Air hostess',
            'Postman / Mail carrier / Postal worker; Waiter / Waitress; Janitor / Cleaner; Paramedic; Teacher',
            'Referee; Sailor; Astronaut; Lifeguard; Courier / Delivery driver',
            'Judge; Mascot; Zookeeper; Captain; Train conductor / Conductor',
            'Jockey; Royal guard / King\'s guard / Queen\'s guard; Beekeeper; Clown'], {}],
        ['demo-party', 'sports', 'Name a party game', [
            'Musical chairs; Charades; Hide and seek; Tag',
            'Pin the tail on the donkey / Pin the tail; Pictionary; Twister; Truth or dare; Bingo',
            'Duck duck goose; Simon says; Musical statues; Limbo; Pass the parcel',
            'Spin the bottle; Sack race; Hot potato; Pinata; Uno',
            'Telephone / Chinese whispers / Broken telephone; Never have I ever; Mafia / Werewolf; Egg and spoon race; Musical bumps',
            'Pabitin; Palosebo; Sardines; Wink murder'], {}],
        ['demo-sky', 'space', 'Name something you can see in the night sky', [
            'Moon; Stars; Shooting star / Meteor',
            'Planet; Venus; Satellite; Airplane / Plane; Clouds',
            'Mars; Jupiter; Big Dipper / Plough; Orion; Milky Way',
            'Comet; Saturn; North Star / Polaris; Aurora / Northern lights / Southern lights; Bats',
            'Space station / ISS; Andromeda; Southern Cross / Crux; Pleiades / Seven Sisters; Fireworks',
            'Zodiacal light; Starlink; Noctilucent clouds; Magellanic Clouds'], {}]
    ];

    const BANK = RAW.map(function (row) {
        const answers = [];
        row[3].forEach(function (line, t) {
            line.split(';').forEach(function (entry) {
                let text = entry.trim();
                if (!text) return;
                const hidden = text.charAt(0) === '!';
                if (hidden) text = text.slice(1);
                const names = text.split(' / ').map(function (n) { return n.trim(); });
                const a = { id: answers.length + 1, name: names[0], aliases: names.slice(1), tier: t + 1 };
                if (hidden) a.hidden = true;
                answers.push(a);
            });
        });
        return { id: row[0], kind: row[1], text: row[2], answers: answers, which: row[4].which || [], not: row[4].not || [] };
    });
    const BY_ID = {};
    BANK.forEach(function (p) { BY_ID[p.id] = p; p.index = M.index(p); });

    /* a small seeded random, so a day always picks the same prompts */
    function seeded(text) {
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
        return function () {
            h = (h + 0x6D2B79F5) | 0;
            let t = Math.imul(h ^ (h >>> 15), 1 | h);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function shuffle(list, rand) {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            const x = a[i]; a[i] = a[j]; a[j] = x;
        }
        return a;
    }

    /* 7 prompts of 7 different kinds */
    function pick(day) {
        const rand = seeded('whallion-demo:' + day);
        const kinds = {};
        BANK.forEach(function (p) { (kinds[p.kind] = kinds[p.kind] || []).push(p); });
        return shuffle(Object.keys(kinds).sort(), rand).slice(0, PROMPTS).map(function (k) {
            const list = kinds[k];
            return list[Math.floor(rand() * list.length)];
        });
    }

    function dayOf(ms) { return new Date(ms).toISOString().slice(0, 10); }
    function dayNumber(first, day) { return Math.round((Date.parse(day) - Date.parse(first)) / DAY) + 1; }

    function create(options) {
        options = options || {};
        const clock = options.now || Date.now;
        const storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        let memory = null;

        function load() {
            let st = null;
            try { st = JSON.parse(storage.getItem(STORE)); } catch (e) { st = null; }
            if (!st || typeof st !== 'object' || !st.dives) st = memory || { first: null, dives: {} };
            return st;
        }
        function save(st, now) {
            const oldest = dayOf(now - 7 * DAY);
            Object.keys(st.dives).forEach(function (d) { if (d < oldest) delete st.dives[d]; });
            memory = st;
            try { storage.setItem(STORE, JSON.stringify(st)); } catch (e) { /* private mode: keep it in memory */ }
        }
        function begin(st, day) { if (!st.first || st.first > day) st.first = day; }
        function find(st, id) {
            const days = Object.keys(st.dives);
            for (let i = 0; i < days.length; i++) if (st.dives[days[i]].id === id) return st.dives[days[i]];
            throw new Error('No such dive');
        }
        /* today's dive, or yesterday's if it's still being played across midnight */
        function current(st, now) {
            const today = st.dives[dayOf(now)];
            if (today) return today;
            const before = st.dives[dayOf(now - DAY)];
            if (before && !before.done && now - before.touched < 10 * 60000) return before;
            return null;
        }
        function prompt(dive) { return BY_ID[dive.ids[dive.step]]; }
        function issue(dive, now) {
            dive.issued = now;
            dive.tried = null;
            return { dive: dive.id, step: dive.step, total: PROMPTS, prompt: { text: prompt(dive).text }, endsAt: now + TIME, depth: dive.depth, now: now };
        }
        function record(dive, entry, now) {
            entry.ms = Math.min(now - dive.issued, TIME + GRACE);
            dive.answers[dive.step] = entry;
            dive.depth += entry.points;
            dive.touched = now;
            if (dive.step === PROMPTS - 1) dive.done = true;
        }
        function advance(dive, now) {
            if (!dive.answers[dive.step]) record(dive, { said: '', kind: now - dive.issued > TIME ? 'late' : 'blank', tier: null, points: 0, id: null }, now);
            if (dive.done) return { done: true, now: now };
            dive.step++;
            return issue(dive, now);
        }

        function rarer(dive, step, entry) {
            const p = BY_ID[dive.ids[step]];
            let top = 0, options = [];
            p.answers.forEach(function (a) {
                if (a.hidden || a.tier <= (entry.tier || 0)) return;
                if (a.tier > top) { top = a.tier; options = [a]; } else if (a.tier === top) options.push(a);
            });
            if (!options.length) return null;
            return options[Math.floor(seeded(dive.id + ':' + step)() * options.length)].name;
        }
        function resultOf(dive) {
            return {
                number: dive.number,
                depth: dive.depth,
                answers: dive.answers.map(function (e, i) {
                    const a = e.id ? BY_ID[dive.ids[i]].answers[e.id - 1] : null;
                    return { prompt: BY_ID[dive.ids[i]].text, said: e.said, kind: e.kind, tier: e.tier, points: e.points, name: a ? a.name : null, ms: e.ms, rarer: rarer(dive, i, e) };
                })
            };
        }

        return {
            today: async function () {
                const now = clock(), day = dayOf(now), st = load();
                begin(st, day);
                save(st, now);
                const mine = st.dives[day], live = current(st, now);
                return {
                    number: dayNumber(st.first, day), day: day, resetsAt: Date.parse(day) + DAY, now: now,
                    played: mine && mine.done ? resultOf(mine) : null,
                    active: !!(live && !live.done)
                };
            },
            start: async function () {
                const now = clock(), day = dayOf(now), st = load();
                begin(st, day);
                let dive = current(st, now), out;
                if (!dive) {
                    dive = st.dives[day] = {
                        id: day + '-' + Math.random().toString(36).slice(2, 10), day: day, number: dayNumber(st.first, day),
                        ids: pick(day).map(function (p) { return p.id; }), step: 0, issued: now, tried: null,
                        answers: [], depth: 0, done: false, touched: now
                    };
                    out = issue(dive, now);
                } else if (dive.done) {
                    out = { done: true, now: now };
                } else if (dive.answers[dive.step]) {
                    out = advance(dive, now);
                } else {
                    out = { dive: dive.id, step: dive.step, total: PROMPTS, prompt: { text: prompt(dive).text }, endsAt: dive.issued + TIME, depth: dive.depth, now: now };
                }
                save(st, now);
                return out;
            },
            answer: async function (id, text) {
                const now = clock(), st = load(), dive = find(st, id);
                if (dive.done || dive.answers[dive.step]) throw new Error('This prompt is already answered');
                const p = prompt(dive), said = String(text == null ? '' : text).slice(0, 80);
                let entry;
                if (now - dive.issued > TIME + GRACE) {
                    entry = { said: said, kind: 'late', tier: null, points: 0, id: null };
                } else {
                    const m = M.match(p.index, said), k = M.key(said);
                    if ((m.kind === 'spell' || m.kind === 'which') && dive.tried !== k) {
                        dive.tried = k;
                        dive.touched = now;
                        save(st, now);
                        return { kind: m.kind, final: false, depth: dive.depth, now: now };
                    }
                    if (m.kind === 'answer') {
                        const a = p.answers[m.id - 1];
                        entry = { said: said, kind: 'answer', tier: a.tier, points: M.TIERS[a.tier - 1].points, id: a.id };
                    } else {
                        /* a repeated "Check your spelling?" is taken as it is */
                        entry = { said: said, kind: m.kind === 'spell' ? 'unlisted' : m.kind, tier: null, points: 0, id: null };
                    }
                }
                record(dive, entry, now);
                save(st, now);
                const out = { kind: entry.kind, final: true, tier: entry.tier, points: entry.points, depth: dive.depth, now: now };
                if (entry.id) out.name = p.answers[entry.id - 1].name;
                return out;
            },
            next: async function (id, step) {
                const now = clock(), st = load(), dive = find(st, id);
                let out;
                if (dive.done) out = { done: true, now: now };
                else if (typeof step === 'number' && dive.step > step) out = { dive: dive.id, step: dive.step, total: PROMPTS, prompt: { text: prompt(dive).text }, endsAt: dive.issued + TIME, depth: dive.depth, now: now };
                else out = advance(dive, now);
                save(st, now);
                return out;
            },
            result: async function (id) {
                const dive = find(load(), id);
                if (!dive.done) throw new Error('This dive is not finished');
                return resultOf(dive);
            }
        };
    }

    root.WhallionDemo = { BANK: BANK, TIME: TIME, GRACE: GRACE, pick: pick, create: create };
})(typeof window !== 'undefined' ? window : globalThis);
