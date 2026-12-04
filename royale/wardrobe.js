/* ============================================================
   Whale Royale — which 3D pieces each trait is made of.

   Every trait value an SSoW whale can have is written out here.
   There is no guessing: a value that isn't listed, or whose pieces
   aren't in the model file, counts as missing. Players are told
   ("Coming soon: Halo") and tools/check-whales.js fails.

       Royale.wardrobe.dress(traits)            [{ piece, from: 'Hat', paint }]
       Royale.wardrobe.missing(traits, has)     ['Halo', ...]    has(piece): is it in the model?
   ============================================================ */

(function (root) {
    'use strict';
    const R = root.Royale = root.Royale || {};

    /* ---------- what things are made of: colour, metal, roughness, glow;
       noInk: no outline, fine: a thin outline for small things lying on the skin, flat: not lit ---------- */

    const SKINS = {
        'Light Blue': { c: '#add4db' }, 'Light Gray': { c: '#d0d4d3' }, Tan: { c: '#f1e3c6' }, 'Dark Gray': { c: '#5f6a71', rough: 0.9 }, White: { c: '#fdfdfb' },
        Pink: { c: '#e38691' }, Black: { c: '#182023', rough: 1 }, Blue: { c: '#015e89', rough: 1 }, Red: { c: '#aa352e', rough: 0.9 },
        Lightning: { c: '#f3dc3a', rough: 0.7, glow: 0.04 },
        Ice: { c: '#6fb9cb', rough: 0.4, kind: 2 },
        Gold: { c: '#e2952f', metal: 1, rough: 0.5 },
        Trippy: { c: '#4fa35a', kind: 1, glow: 0.06 },
        'Mega Bot': { c: '#5aa6cd', metal: 0.15, rough: 0.5, kind: 3 }
    };

    const PAINT = {
        eye: { c: '#f7f5ee', rough: 0.25 }, pupil: { c: '#0b0b10', rough: 0.1, noInk: 1 }, line: { c: '#2b2f36', noInk: 1 }, gum: { c: '#231b20', noInk: 1 }, ink: { c: '#060608', rough: 1, noInk: 1, flat: 1 },
        teeth: { c: '#ffffff', rough: 0.3, glow: 0.16, noInk: 1 }, stubble: { c: '#4a4a50', noInk: 1 }, bolt: { c: '#fffdf2', glow: 1, noInk: 1 }, spark: { c: '#fff7c0', glow: 0.5, noInk: 1 },
        shoe: { c: '#17181d' }, sole: { c: '#ece8df' }, pearl: { c: '#f3efe6', rough: 0.2, metal: 0.1 }, steel: { c: '#3a7fb5', metal: 0.5, rough: 0.35 },
        gold: { c: '#ffc338', metal: 1, rough: 0.4 }, gem: { c: '#5b3d94', rough: 0.08, glow: 0.12 }, ring: { c: '#b9c2cc', metal: 0.9, rough: 0.35, fine: 1 },
        straw: { c: '#e9c667', rough: 0.9 }, red: { c: '#c23b2e' }, khaki: { c: '#cdb6a0', rough: 0.9 }, cord: { c: '#3f3026', noInk: 1 }, white: { c: '#f5f4f0' },
        navy: { c: '#1e2f5f' }, seanavy: { c: '#1d2d5c', rough: 0.9 }, seawhite: { c: '#eceef0', noInk: 1 }, bandana: { c: '#0d6aa0', rough: 0.95 }, plaid: { c: '#363c3f', rough: 1 }, plaid2: { c: '#15191b', noInk: 1 },
        piratefelt: { c: '#1b2426', rough: 1 }, bone: { c: '#e3d29a', rough: 0.6, fine: 1 }, mohawk: { c: '#c23a31', rough: 0.9 }, patch: { c: '#162126', rough: 1 },
        leather: { c: '#73391c', rough: 0.9 }, leather2: { c: '#33201a', noInk: 1 }, blue: { c: '#1279b0' }, maroon: { c: '#661d27', rough: 0.95 },
        black: { c: '#1b1c22' }, green: { c: '#4f9a3c' }, yellow: { c: '#f9d12a', rough: 0.35 },
        visor: { c: '#181b24', rough: 0.12 }, led: { c: '#8fd6ff', glow: 0.7, noInk: 1 }, earlight: { c: '#dfeeb4', glow: 0.45, noInk: 1 }, rubber: { c: '#23262e' }, gloss: { c: '#14151b', rough: 0.14 }, shine: { c: '#eef4fa', glow: 0.35, noInk: 1 }, greyshine: { c: '#93999c', rough: 0.2, noInk: 1 },
        lens: { c: '#bfe6f2', rough: 0.05, noInk: 1 }, cigar: { c: '#3d2420', rough: 0.85 }, paper: { c: '#d9a441', noInk: 1 }, ember: { c: '#f2694e', glow: 0.35 },
        wood: { c: '#d8a468' }, sapphire: { c: '#12699f', rough: 0.08, glow: 0.1, noInk: 1 }, bead: { c: '#12699f', rough: 0.08, glow: 0.1, fine: 1 }, cream: { c: '#f3e6bd', rough: 0.3, noInk: 1 }, emerald: { c: '#4f8238', rough: 0.08, glow: 0.08, fine: 1 }, trinket: { c: '#f3cb45', metal: 1, rough: 0.4, fine: 1 },
        cap: { c: '#1a2a2d', rough: 0.9 }, logo: { c: '#4fb0d8', noInk: 1 }, fur: { c: '#42474a', rough: 1 }, felt: { c: '#1f3036', rough: 1 }, brass: { c: '#d08a1f', noInk: 1 },
        helmet: { c: '#1d2f66', rough: 0.2 }, gilt: { c: '#e0bd3c', rough: 0.35 }, feather: { c: '#f1f1ef' }, bunny: { c: '#eeeceb' }, earpink: { c: '#d3b1bc', noInk: 1 }, scarf: { c: '#eeeceb' },
        wizard: { c: '#5c2a19', rough: 0.95 }, wizard2: { c: '#3d190e', noInk: 1 }, purple: { c: '#75558f', rough: 0.8 }, leopard: { c: '#c98726', noInk: 1 }, spots: { c: '#4c2a10', noInk: 1 }, jet: { c: '#141313', rough: 0.9 },
        iron: { c: '#70767a', rough: 0.4 }, iron2: { c: '#565c60', rough: 0.4 }, silk: { c: '#1e282b', rough: 0.45 }, silk2: { c: '#35444a', rough: 0.3, noInk: 1 }, grape: { c: '#6d4f93' }, propeller: { c: '#3a97c9', rough: 0.3 },
        halo: { c: '#e8c93f', glow: 0.25, fine: 1 }, halo2: { c: '#fffbe0', glow: 0.5, noInk: 1 }, flame: { glow: 0.14, fade: [[1.82, '#ffe95a'], [1.93, '#f59a2e'], [2.06, '#dc3b28']] },
        holo: { c: '#7ad3dc', glass: 0.52, glow: 0.4 }, hololine: { c: '#d4f8fb', glow: 0.5, noInk: 1 }, leafgold: { c: '#f0a52c', rough: 0.3 }, velvet: { c: '#a8321f', rough: 0.95 }, sapphire2: { c: '#2f8fc9', rough: 0.1, noInk: 1 },
        bowl: { c: '#9fdcd4', glass: 0.10, rim: 1 }, water: { c: '#5fb9b4', glass: 0.22 }, rim: { c: '#bfe3dd', glass: 0.55, rim: 1 }, goldfish: { c: '#ef9a35', rough: 0.4 }, bubble: { c: '#d9f5f2', glass: 0.4, rim: 1 },
        spiral: { c: '#0b0b10', noInk: 1, flat: 1 }, navyframe: { c: '#14405f', rough: 0.35 }, heartframe: { c: '#1f7fae', rough: 0.35 }, pane: { c: '#a9dbe0', glass: 0.45 }, heartlens: { c: '#b3211c', glass: 0.72 }, shade: { c: '#15181b', rough: 0.2, noInk: 1 },
        galaxy: { glass: 0.74, mix: ['#3b4f9c', '#7a6bc0', '#a9d4ee', '#26356f', '#5f8fd0'] }, pinklens: { glass: 0.80, fade: [[1.50, '#7c4a94'], [1.61, '#d82368']] }, shine2: { c: '#ffffff', glass: 0.5 }, shine3: { c: '#8f9ca0', glass: 0.35 },
        card: { c: '#f0efee' }, blueray: { c: '#2b8fbf', noInk: 1 }, redray: { c: '#c23a34', noInk: 1 }, flesh: { c: '#dfb28c', rough: 0.4 }, amber: { c: '#e39b34', rough: 0.15, noInk: 1 }, paleshine: { c: '#f6f1cd', noInk: 1 },
        scar: { c: '#b4627a', fine: 1 }, stitch: { c: '#e8d9a8', fine: 1 }, socket: { c: '#565b61', rough: 0.45 }, redlens: { c: '#e0302a', glow: 0.35, rough: 0.1 },
        beam: { c: '#fffef0', glow: 1, noInk: 1 }, beamred: { c: '#ffd94a', glow: 0.6, noInk: 1 }, glowred: { c: '#ea3f22', glow: 0.5, noInk: 1 }, beamgreen: { c: '#eef27a', glow: 0.6, noInk: 1 }, glowgreen: { c: '#74d236', glow: 0.5, noInk: 1 },
        gumpink: { c: '#e6b3bd', noInk: 1 }, mouthpink: { c: '#b34f7f', noInk: 1 }, tongue: { c: '#cb7aab', rough: 0.35, fine: 1 }, tongue2: { c: '#8a4470', noInk: 1 }, bigteeth: { c: '#eeefee', rough: 0.3, noInk: 1 }, twig: { c: '#6d3a22', fine: 1 },
        wrap: { c: '#23130f', noInk: 1 }, briar: { c: '#6b241d', rough: 0.45 }, silver: { c: '#cfd4d8', rough: 0.25, fine: 1 }, fishgrey: { c: '#b4bcc2', rough: 0.3 }, fishteal: { c: '#1f7488', rough: 0.35 },
        sack: { c: '#8a5f45', rough: 0.95 }, dollar: { c: '#4c7a35', noInk: 1 }, redgem: { c: '#c7302f', rough: 0.08, fine: 1 }, greengem: { c: '#2f9a4b', rough: 0.08, fine: 1 }, bluegem: { c: '#2a94c4', rough: 0.08, fine: 1 }, purplegem: { c: '#7a4a9c', rough: 0.08, fine: 1 },
        ice1: { c: '#c9eef6', rough: 0.05 }, ice2: { c: '#5cb8dd', rough: 0.05 }, comic: { c: '#6a2a6e' }, page: { c: '#f4f1ea', noInk: 1 }, comicpink: { c: '#d04a92', noInk: 1 }, comicgreen: { c: '#7fc23f', noInk: 1 }, comicgold: { c: '#f0c63a', noInk: 1 },
        tear: { c: '#39a6e6', rough: 0.05, glow: 0.15, noInk: 1 }
    };

    /* ---------- the lists. Pieces are named as in tools/whale3d ---------- */

    const HATS = {
        'Fisherman Hat': 'fisherman_hat', 'Seaman Hat': 'seaman_hat', Beanie: 'beanie', 'Cowboy Hat': 'cowboy_hat', 'Sushi Chef': 'sushi_chef', 'Graduation Cap': 'graduation_cap',
        Bandana: 'bandana', Fez: 'fez', 'Jesters Hat': 'jesters_hat', 'Pirate Hat': 'pirate_hat', Mohawk: 'mohawk', 'SSoW Cap': 'ssow_cap', Commie: 'commie', 'Winged Helmet': 'winged_helmet',
        'Bunny Ears': 'bunny_ears scarf', Headphones: 'headphones', 'Wizard Hat': 'wizard_hat', 'Pimp Hat': 'pimp_hat', 'Mouse Ears': 'mouse_ears', 'Knight Helmet': 'knight_helmet scarf', 'Top Hat': 'top_hat',
        Spinner: 'spinner', 'Straw Hat': 'straw_hat', Halo: 'halo', Flames: 'flames', 'Hologram Hat': 'hologram_hat', 'Gold Laurel Wreath': 'laurel', 'Crown of Neptune': 'neptune', 'Fish Bowl': 'fish_bowl'
    };

    /* these can be worn further back, to make room for goggles */
    const TIPS = /fisherman|seaman|beanie|cowboy|sushi|graduation|bandana|fez|jesters|pirate|ssow|commie|winged|wizard|pimp|top_hat|spinner|straw|mouse|neptune|laurel/;

    /* lid: how the eye is held. front: it looks ahead. draw: a line instead of an open eye. add: what is worn over it. covers: the eyes can't be seen at all.
       back: how far (in degrees) a hat moves back for it */
    const RED = '#dc3a34';
    const EYES = {
        Unamused: { lid: 'half' }, Haughty: { lid: 'haughty', front: 1 }, Skeptical: { lid: 'skeptical', front: 1 }, Sleepy: { lid: 'sleepy' }, Angry: { lid: 'angry', front: 1 }, Sad: { lid: 'sad', front: 1, add: 'tears' },
        Closed: { lid: 'shut', draw: 'lash_closed' }, Shy: { lid: 'shut', draw: 'lash_shy' }, Bloodshot: { lid: 'half', eye: RED }, Stoned: { lid: 'sleepy', eye: '#e0605a' },
        Tripping: { lid: 'wide', draw: 'spiral' }, 'Ego Death': { lid: 'half', draw: 'spiral', eye: '#1f7f72', line: { mix: ['#e9d9a4', '#d96d7c', '#5fc08f', '#e9d9a4', '#7a62b0'], noInk: 1 } }, Cyborg: { lid: 'half', add: 'cyborg' },
        Glasses: { lid: 'half', add: 'glasses', back: 4 }, Eyepatch: { lid: 'half', add: 'eyepatch' }, 'Heart Eyes': { lid: 'half', add: 'heart_eyes', back: 4 }, 'Battle Scar': { lid: 'half', add: 'battle_scar' },
        'Colored Lenses': { lid: 'half', add: 'colored_lenses', back: 4 }, 'Ski Mask': { add: 'ski_mask', covers: 1, back: 12 }, 'Circle Shades': { add: 'circle_shades', covers: 1, back: 4 }, '3D Glasses': { add: 'glasses_3d', covers: 1, back: 6 },
        'Pimp Glasses': { lid: 'half', add: 'pimp_glasses', back: 4 }, 'Groucho Glasses': { lid: 'half', add: 'groucho', back: 4 }, Monocle: { lid: 'half', add: 'monocle' },
        VR: { add: 'vr', covers: 1, back: 10 }, 'Turtle Glasses': { add: 'turtle_glasses', covers: 1, back: 5 }, Laser: { lid: 'half', add: 'laser' }, 'Green Lasers': { lid: 'half', add: 'green_lasers' }
    };

    /* the colours of a grill's blocks, from the middle to the corner of the smile */
    const GRILLS = {
        'Grill Smile': ['#e3e4e4', '#d2d4d5', '#e6e7e7', '#d6d8d9', '#c9cccd', '#dfe0e0'], 'Gold Grill': ['#f5c33c', '#f0992a', '#f8cf52', '#ef962a', '#f6c23a', '#ee8f28'],
        'Ice Grill': ['#3fb7dc', '#2a6fa8', '#5fd0e6', '#2f7cb4', '#46bcdc', '#2a6fa8'], 'Rainbow Grill': ['#7a4a9a', '#1f86bb', '#4f9f3d', '#f0cf2e', '#d8382c', '#c92f2b']
    };
    function blocks(colours) { const p = {}; colours.forEach(function (c, i) { p['grill' + i] = { c: c, rough: 0.12, noInk: 1 }; }); return p; }
    const MOUTHS = {
        Unamused: 'mouth_line', Cheeky: 'cheeky', Grin: 'grin', 'Lip Bite': 'lip_bite', Laughing: 'laugh', 'Tongue Out': 'mouth_line tongue_out', Fish: 'mouth_line fish',
        Toothpick: 'lip_bite toothpick', Cigar: 'mouth_line cigar', Pipe: 'mouth_line pipe', 'Unshaved Unamused': 'mouth_line stubble', 'Unshaved Toothpick': 'mouth_line stubble toothpick', 'Unshaved Cigar': 'mouth_line stubble cigar',
        'Grill Smile': 'grill', 'Ice Grill': 'grill', 'Gold Grill': 'grill', 'Rainbow Grill': 'grill'
    };

    const RINGS = {
        'Silver Stud': 'stud', 'Gold Stud': 'stud', 'Silver Hoop': 'hoop', 'Gold Hoop': 'hoop', 'Round Diamond': 'round_diamond', Diamond: 'diamond', Cross: 'cross', Chandelier: 'chandelier', 'Third Eye': 'third_eye'
    };

    /* crystal hands, and what they hold. stand: how the whale stands when it has nothing else to do */
    const CRYSTAL = { blue: ['#2f9ed1', '#8fd3ea', '#1c79ad'], gold: ['#eba646', '#f8dba0', '#fff1d2'], pale: ['#9cc3cf', '#d4e6e2', '#6ba4c4'] };
    const FINS = {
        Trident: { hands: 'crystal_r', add: 'trident', crystal: 'blue', stand: 'hold' }, Staff: { hands: 'crystal_r', add: 'staff', crystal: 'blue', stand: 'hold' },
        'Bag Holder': { hands: 'crystal_r crystal_l', add: 'bag_holder', crystal: 'gold', stand: 'carry' }, 'Money Bags': { hands: 'crystal_r crystal_l', add: 'money_bags', crystal: 'gold', stand: 'carry' },
        Jewels: { hands: 'crystal_r crystal_l', add: 'jewels', crystal: 'gold', stand: 'carry' }, 'Diamond Hands': { hands: 'crystal_r crystal_l', add: 'diamond_hands', crystal: 'blue', stand: 'carry' },
        'Punks Comic': { hands: 'crystal_r crystal_l', add: 'punks_comic', crystal: 'pale', stand: 'carry' }
    };

    /* ---------- one whale ---------- */

    function dress(t) {
        const out = [{ piece: 'body', from: 'Skin', paint: 0 }, { piece: 'blowhole', from: 'Skin', paint: 0 }];
        function add(from, names, paint) { if (names) names.split(' ').forEach(function (n) { out.push({ piece: n, from: from, paint: paint || 0 }); }); }

        const e = EYES[t.Eyes || 'Unamused'];
        if (e && !e.covers) {
            add('Eyes', 'eyes lid_' + e.lid, e.eye && { eye: { c: e.eye, rough: 0.25 } });
            add('Eyes', e.draw || (e.front ? 'pupil_front' : 'pupil'), e.line && { spiral: e.line });
        }
        if (e) add('Eyes', e.add);

        add('Mouth', MOUTHS[t.Mouth || 'Unamused'], GRILLS[t.Mouth] && blocks(GRILLS[t.Mouth]));           /* a Mega Bot has no Mouth trait: just the line */
        add('Hat', HATS[t.Hat], t.Hat === 'Knight Helmet' && { scarf: PAINT.iron });
        if (e && e.back && TIPS.test(HATS[t.Hat])) out[out.length - 1].back = e.back;
        add('Blowhole Ring', RINGS[t['Blowhole Ring']], /^Gold/.test(t['Blowhole Ring']) && { ring: PAINT.trinket });
        const fin = FINS[t.Fin];
        if (fin) {
            const p = {};
            CRYSTAL[fin.crystal].forEach(function (c, i) { p['crystal' + i] = { c: c, rough: 0.08 }; });
            add('Fin', fin.hands, p);
            add('Fin', fin.add, fin.stand === 'hold' && { gold: { c: '#eea236', metal: 1, rough: 0.4 } });
            if (fin.stand === 'carry') out[out.length - 1].held = 1;        /* put away when the hands are busy */
        }
        if (t.Skin === 'Lightning') add('Skin', 'bolts');
        if (t.Skin === 'Mega Bot') add('Skin', 'robot');

        const o = R.outfits.all[t.Outfit];
        if (o) {
            const scarf = /scarf/.test(HATS[t.Hat]);
            o.wear.split(' ').forEach(function (n) {
                if (scarf && /^(collar|shawl|cowl|rollneck|hood|cords|pearls)$/.test(n)) return;        /* under the scarf */
                const under = o.under && /trousers|shorts/.test(n);                       /* worn under a coat: plain */
                add('Outfit', n, { trim: { c: o.trim || o.top, rough: 0.75 }, cloth: under ? { c: o.under, rough: 0.8 } : null });
            });
        }
        return out;
    }

    const LISTS = { Skin: SKINS, Hat: HATS, Eyes: EYES, Mouth: MOUTHS, 'Blowhole Ring': RINGS, Fin: FINS };

    function missing(t, has) {
        const gone = new Set();
        Object.keys(t).forEach(function (type) { if (!(type === 'Outfit' ? R.outfits.all : LISTS[type])[t[type]]) gone.add(type); });
        dress(t).forEach(function (w) { if (!has(w.piece)) gone.add(w.from); });
        return Array.from(gone, function (type) { return t[type]; });
    }

    R.wardrobe = { skins: SKINS, paint: PAINT, dress: dress, missing: missing, stand: function (t) { return (FINS[t.Fin] || { stand: 'idle' }).stand; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
