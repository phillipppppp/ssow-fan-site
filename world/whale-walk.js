/* ============================================================
   Whale World — makes a Pixel Whale walk and breathe.

   Takes the official picture (100 x 100 art pixels) and the
   whale's traits, cuts it into the parts that move (head, body,
   arms, legs, clothes, whatever it holds) and draws the frames:

     walk  6 frames, 0.1 s each: the knees bend, the feet take
           turns, the arms swing with anything they hold, and the
           body goes down a little with every step
     idle  4 frames, 0.15 s each: a breathing wave, head first,
           then the body, then the hands

   The walk is redrawn, not slid: whale-poses.js says for every spot
   of a bent leg or arm which spot of the standing whale to copy. So
   all whales take the same steps, each in its own skin and clothes.
   Dresses, coats and the short cape hang over the legs and arms, and
   a trident goes through the fist.

   The breathing and many of the measurements come from the Whale
   Fetcher bot (its animate.py). The ground shows through halos,
   hoops and glass, and writing on clothes still reads right when a
   whale walks left. tools/test-world-whales.js checks all of it.

   Works in the browser (window.WhaleWalk) and in Node.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-parts.js'), require('./whale-poses.js'));
    else root.WhaleWalk = factory(root.WhaleParts, root.WhalePoses);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Parts, Poses) {
    'use strict';

    const N = 100;                       /* the picture is N x N art pixels */
    const PAD_X = 6, PAD_Y = 4;          /* empty columns on both sides, for a swinging trident, and rows above */
    const W = N + 2 * PAD_X, H = N + PAD_Y;      /* a finished frame: the feet stand on its last row */
    const SOLID = 0xff000000;

    /* ---------- where things are, in art pixels ---------- */

    const NECK = 46;                     /* rows above this are the head and the hat */
    const FEET_TOP = 90;                 /* breathing leaves the feet alone from here down */
    const FEET_X = 49;                   /* the column between the two shoes */
    const ARM_TOP = 66;                  /* the arms move from here down ... */
    const UPPER_ARM_TOP = 56;            /* ... and lean from here, so they bend instead of breaking */
    const TORSO_LEFT = 35, TORSO_RIGHT = 64;   /* the body behind the arms; further out is empty */
    const ARMPIT = 64, NEAR_SIDE = 37, SIDE = 62;   /* from the armpits down the body ends at these columns, so
                                            the ground shows when an arm swings away from it */
    const SEAM = 2;                      /* a hand that moves down pulls the sleeve this many rows along */

    /* Money Bags: the second bag hangs from the far hand, behind the body. The picture shows
       only a slice of it, from column SLICE on, and its knot, from column KNOT on. The rest
       comes from the first bag, which ends at BAG_RIGHT: the second one is the same,
       SECOND_BAG columns further. */
    const SLICE = 61, SLICE_END = 67, KNOT = 72, BAG_RIGHT = 30, SECOND_BAG = 37;

    /* King of the Sea: the long cape is the same on every whale. Its left and
       right edge from row 57 down, also where the arms and legs hide it; the first
       nine rows are behind the short cape and only show when an arm swings away. */
    const CAPED = 'King of the Sea', CAPE_TOP = 57;
    const CAPE_LEFT = [28, 28, 28, 28, 27, 27, 27, 26, 26, 24, 24, 24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 27, 27, 28, 28, 29,
        29, 29, 29, 30, 30, 31, 31, 31, 31, 31, 31, 31, 32, 32, 32, 32, 33];
    const CAPE_RIGHT = [66, 67, 67, 67, 68, 68, 68, 69, 69, 69, 69, 69, 69, 69, 69, 69, 68, 68, 68, 67, 67, 67, 66, 66, 66, 66,
        66, 66, 66, 66, 66, 66, 65, 65, 65, 65, 65, 65, 65, 65, 65, 65, 65];
    const CAPE_INSIDE = opaque(0xa50000), CAPE_EDGE = opaque(0xcb1f37);
    const SHORT_CAPE_ENDS = 69;          /* below its lower corners the hands come out */

    /* ---------- the moves ---------- */

    /* walk: every step is its own drawing (whale-poses.js). For each spot of the legs
       and arms it says which spot of the standing whale to copy, so knees and elbows
       bend and every whale keeps its own clothes. The rest goes down with the body.
       reach: how far the legs come to the left and to the right, row by row. */
    const STEPS = Poses.steps.map(function (pose) {
        const legs = places(pose.legs);
        return {
            drop: pose.drop, nod: pose.nod, hand: pose.hand, tip: pose.tip, farHand: pose.farHand,
            legs: legs, rips: places(pose.rips), nearArm: places(pose.nearArm), farArm: places(pose.farArm),
            reach: ends(legs.filter(function (at, k) { return k % 2 === 0; }))
        };
    });
    const HIP = 74;                      /* the legs are drawn from this row down, */
    const NEAR_ARM = 57;                 /* the near arm from this one, */
    const FAR_ARM = 50, FAR_SIDE = 61;   /* and the far one from this row and column, */
    const FAR_ARMPIT = 70;               /* behind the body from here down */

    /* the arms and legs of the standing whale: their outline and the rest */
    const LIMBS = Object.keys(Poses.standing).map(function (name) {
        return { edge: spots(Poses.standing[name].edge), inside: spots(Poses.standing[name].inside) };
    });
    const NEAR_HAND = shape(Poses.standing.nearArm.edge + ';' + Poses.standing.nearArm.inside);
    const FAR_HAND = shape(Poses.standing.farArm.edge + ';' + Poses.standing.farArm.inside);
    const LEGS = ends(spots(Poses.standing.nearLeg.edge).concat(spots(Poses.standing.farLeg.edge)));

    /* Student: the backpack goes on behind the near arm, up to the armpit, in its dark blue */
    const BACKPACK = spots('64:32-36;65:32-36;66:32-36;67:32-36;68:32-36;69:32-36;70:33-36;71:34-36'), PACK_BLUE = opaque(0x323751);

    /* two pairs of trousers have ripped knees; a bent leg would pull the rips out of shape, so they go on top */
    const RIPPED = ['Raver', 'Rockstar'], RIPS = shape(Poses.rips);

    /* idle: head, body and hands, in pixels down */
    const IDLE = [[0, 0, 0], [-1, 0, 0], [-1, -1, 0], [0, 0, -1]];

    /* rows "y:x:codes" of a drawing -> [spot, the spot it copies, spot, ...] */
    function places(rows) {
        const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-', MIDDLE = 32, list = [];
        rows.split(';').forEach(function (row) {
            const parts = row.split(':');
            for (let k = 0; k < parts[2].length; k += 2) {
                const at = parts[0] * N + Number(parts[1]) + k / 2;
                list.push(at, at + LETTERS.indexOf(parts[2][k]) - MIDDLE + (LETTERS.indexOf(parts[2][k + 1]) - MIDDLE) * N);
            }
        });
        return list;
    }

    /* the first and last column of a list of spots, row by row */
    function ends(list) {
        const left = new Array(N).fill(N), right = new Array(N).fill(-1);
        list.forEach(function (i) {
            const x = i % N, y = (i / N) | 0;
            left[y] = Math.min(left[y], x); right[y] = Math.max(right[y], x);
        });
        return { left: left, right: right };
    }

    /* ---------- shapes and layers ----------
       A shape is a yes/no for each art pixel. A layer holds a colour for
       each art pixel, as 0xAABBGGRR; 0 is empty, and only glass and glow
       are see-through (AA below 255). */

    function shape(rows) {
        const s = new Uint8Array(N * N);
        rows.split(';').forEach(function (row) {
            const parts = row.split(':');
            parts[1].split(',').forEach(function (run) {
                const ends = run.split('-').map(Number);
                s.fill(1, parts[0] * N + ends[0], parts[0] * N + (ends.length > 1 ? ends[1] : ends[0]) + 1);
            });
        });
        return s;
    }

    /* the art pixels of a shape, as a list */
    function spots(rows) {
        const list = [];
        shape(rows).forEach(function (yes, i) { if (yes) list.push(i); });
        return list;
    }

    const BODY = shape(Parts.body);      /* the bare whale's outline, filled in */
    const ARM = { near: shape(Parts.arm.near), far: shape(Parts.arm.far) };              /* with room for a sleeve */
    const BARE_ARM = { near: shape(Parts.bareArm.near), far: shape(Parts.bareArm.far) };
    const TORSO = shape(Parts.torso);
    const ITEMS = {};
    Object.keys(Parts.items).forEach(function (name) {
        ITEMS[name] = { held: Parts.items[name].kind === 'held', shape: shape(Parts.items[name].shape) };
    });

    /* Clothes that hang over the legs (a dress, a robe, a coat), or over the arms (the
       short cape): the shape of the cloth, by outfit. */
    const CLOTHES = {};
    Object.keys(Parts.clothes).forEach(function (name) { CLOTHES[name] = shape(Parts.clothes[name]); });

    const SHORT_CAPE = ends(spots(Parts.clothes[CAPED]));
    for (let y = 0; y < N; y++) if (y < NECK || y >= SHORT_CAPE_ENDS) { SHORT_CAPE.left[y] = 0; SHORT_CAPE.right[y] = N; }

    /* What hangs from the head below the neck line: it moves with the head. Of the fish bowl
       also the row above that line, because its rim is wider than the neck. */
    const HANGS = {
        Hat: {
            'Fish Bowl': shape('45:29-71;46:30-69;47:31-70;48:32-70;49:35-70;50:38-69;51:42-68;52:45-67;53:49-62'),
            'Mouse Ears': shape('46:50-52')
        },
        Mouth: {
            'Pipe': shape('46:63-73;47:63-73;48:64-72;49:65-71;50:66-70'),
            'Fish': shape('46:68')
        }
    };

    /* See-through colours by trait: their own colour, how strong they are, and where */
    const GLASS = {};
    Object.keys(Parts.glass).forEach(function (name) {
        GLASS[name] = Parts.glass[name].map(function (g) { return { colour: g.colour, strength: g.strength, spots: spots(g.shape) }; });
    });

    /* Laser beams run on to the edge of the picture. On a map they would end in a
       hard cut, so they fade out over the last pixels: how far a spot is from its end. */
    const FADE = 12;
    const BEAMS = {
        'Laser': { spots: spots(Parts.beams['Laser']), toEnd: function (x) { return N - 1 - x; } },
        'Green Lasers': { spots: spots(Parts.beams['Green Lasers']), toEnd: function (x, y) { return y; } }
    };

    function layer() { return new Uint32Array(N * N); }

    /* whale-marks.js gives some spots a colour of their own, to find them again on the finished frames.
       Wherever colours are compared, such a spot counts as the colour it really has. */
    let marked = null;                   /* its own colour -> the real one, while such a whale is made */
    function real(c) { return marked && marked.get(c) || c; }

    /* 0xRRGGBB as a layer colour */
    function opaque(c) { return (SOLID | (c & 255) << 16 | c & 0xff00 | c >> 16) >>> 0; }

    function isSolid(c) { return c >>> 24 === 255; }

    /* a see-through colour on top of another colour */
    function over(c, below) {
        const a = (c >>> 24) / 255, b = (below >>> 24) / 255 * (1 - a);
        const mix = function (shift) { return Math.round(((c >> shift & 255) * a + (below >> shift & 255) * b) / (a + b)) << shift; };
        return (Math.round((a + b) * 255) << 24 | mix(16) | mix(8) | mix(0)) >>> 0;
    }

    /* the part of a layer where keep(x, y, index) is true */
    function only(from, keep) {
        const out = layer();
        for (let i = 0; i < from.length; i++) if (from[i] && keep(i % N, (i / N) | 0, i)) out[i] = from[i];
        return out;
    }

    function add(to, from) { for (let i = 0; i < from.length; i++) if (from[i]) to[i] = from[i]; }

    /* the background's colour: the most common one along the edge of the picture */
    function backgroundOf(art) {
        const count = new Map();
        for (let i = 0; i < N; i++) {
            [i, (N - 1) * N + i, i * N, i * N + N - 1].forEach(function (p) { count.set(art[p], (count.get(art[p]) || 0) + 1); });
        }
        return [...count].sort(function (p, q) { return q[1] - p[1]; })[0][0];
    }

    /* The picture without its background. Everything in exactly the
       background's colour goes, also where a halo, a hoop or an arm closes
       it in: no hat, outfit or item uses those colours. Only the whale's own
       shape always stays, because a light blue whale can stand on light blue.
       Glass and glow become see-through again. wholeBeams: laser beams keep their
       strength up to the edge of the picture. */
    function cutOut(art, traits, wholeBeams) {
        const background = backgroundOf(art), whale = layer();
        for (let i = 0; i < whale.length; i++) {
            if (art[i] !== background || BODY[i]) whale[i] = opaque(art[i]);
        }

        /* Glass shows the background through it, mixed in. A spot with exactly
           that mix has nothing else behind the glass. */
        const NEAR = 3;
        [traits.Hat, traits.Eyes].forEach(function (name) {
            (GLASS[name] || []).forEach(function (g) {
                const mixed = [16, 8, 0].map(function (shift, k) { return g.strength * g.colour[k] + (1 - g.strength) * (background >> shift & 255); });
                const glass = (Math.round(g.strength * 255) << 24 | g.colour[2] << 16 | g.colour[1] << 8 | g.colour[0]) >>> 0;
                g.spots.forEach(function (i) {
                    if ([16, 8, 0].every(function (shift, k) { return Math.abs((art[i] >> shift & 255) - mixed[k]) <= NEAR; })) whale[i] = glass;
                });
            });
        });
        /* The outermost glow of a beam is so weak (1%) that it is only the background, one shade off */
        const beam = BEAMS[traits.Eyes];
        if (beam) beam.spots.forEach(function (i) {
            if (!BODY[i] && [16, 8, 0].every(function (shift) { return Math.abs((art[i] >> shift & 255) - (background >> shift & 255)) <= NEAR; })) whale[i] = 0;
        });
        if (beam && !wholeBeams) beam.spots.forEach(function (i) {
            const left = (beam.toEnd(i % N, (i / N) | 0) + 1) / (FADE + 1);
            if (left < 1) whale[i] = (Math.round((whale[i] >>> 24) * left) << 24 | whale[i] & 0xffffff) >>> 0;
        });
        return whale;
    }

    /* Colours the empty spots marked in `holes`, growing in from the pixels
       around them one ring at a time; looks up and down first, or sideways first. */
    function fill(l, holes, sideways) {
        const steps = sideways ? [-1, 1, -N, N] : [-N, N, -1, 1];
        let todo = [];
        holes.forEach(function (hole, i) { if (hole) todo.push(i); });
        while (todo.length) {
            const ring = [], left = [];
            todo.forEach(function (i) {
                const from = steps.find(function (d) {
                    const j = i + d;
                    return j >= 0 && j < N * N && (d === N || d === -N || ((j / N) | 0) === ((i / N) | 0)) && isSolid(l[j]);
                });
                if (from === undefined) left.push(i); else ring.push([i, l[i + from]]);
            });
            if (!ring.length) return;
            ring.forEach(function (r) { l[r[0]] = r[1]; });
            todo = left;
        }
    }

    /* a test: is there something of this layer on both sides of a spot (and above and below)? */
    function between(l, upAndDown) {
        const left = new Array(N).fill(N), right = new Array(N).fill(-1), top = new Array(N).fill(N), bottom = new Array(N).fill(-1);
        l.forEach(function (c, i) {
            if (!c) return;
            const x = i % N, y = (i / N) | 0;
            left[y] = Math.min(left[y], x); right[y] = Math.max(right[y], x);
            top[x] = Math.min(top[x], y); bottom[x] = Math.max(bottom[x], y);
        });
        return function (x, y) { return left[y] < x && x < right[y] && (!upAndDown || (top[x] < y && y < bottom[x])); };
    }

    /* The spots in this list that the layer does not have get the colour of the nearest
       one that it has: an arm goes on under a cape or behind a trident. */
    function mend(l, list) {
        const known = list.filter(function (i) { return l[i]; }), found = [];
        list.forEach(function (i) {
            if (l[i]) return;
            const x = i % N, y = (i / N) | 0;
            let nearest = Infinity, c = 0;
            known.forEach(function (j) {
                const dx = j % N - x, dy = ((j / N) | 0) - y, far = dx * dx + dy * dy;
                if (far < nearest) { nearest = far; c = l[j]; }
            });
            found.push([i, c]);
        });
        found.forEach(function (one) { l[one[0]] = one[1]; });
    }

    /* Behind the fingers an item goes on, from its part on one side of the hand to the part on
       the other side. If it ends at the hand, it still goes on for a little: on some steps the
       hand is drawn a little smaller. */
    function behindFingers(held, hand) {
        const WIDEST = 12, UNDER = 2, out = layer();
        for (let y = NEAR_ARM; y < N; y++) {
            let last = -1;
            for (let x = 0; x < N; x++) {
                const i = y * N + x;
                if (!held[i]) continue;
                let fingers = false;
                for (let j = last + 1; j < i && last >= 0; j++) fingers = fingers || !!hand[j];
                if (fingers && i - last <= WIDEST) for (let j = last + 1; j < i; j++) out[j] = held[j - last < i - j ? last : i];
                else for (let j = i - 1; j >= i - UNDER && hand[j] && !held[j]; j--) out[j] = held[i];
                last = i;
            }
        }
        return out;
    }

    /* the colours of the dark line around the standing whale, below its head */
    function edgeColours(whale) {
        const found = new Set();
        for (let i = FAR_ARM * N; i < (N - 1) * N; i++) {
            if (whale[i] && (!whale[i - 1] || !whale[i + 1] || !whale[i - N] || !whale[i + N])) found.add(real(whale[i]));
        }
        return found;
    }

    /* the whole long cape, taken out of the whale: it hangs behind everything else */
    function takeCape(whale) {
        const cape = layer(), short = CLOTHES[CAPED];
        const each = function (does) {
            CAPE_LEFT.forEach(function (left, row) {
                for (let x = left; x <= CAPE_RIGHT[row]; x++) {
                    const i = (CAPE_TOP + row) * N + x;
                    does(i, short[i] ? 0 : real(whale[i]), x === left || x === CAPE_RIGHT[row]);
                }
            });
        };
        let edge = CAPE_EDGE, inside = CAPE_INSIDE;      /* as they are on this whale: marked or not */
        each(function (i, c) { if (c === CAPE_EDGE) edge = whale[i]; else if (c === CAPE_INSIDE) inside = whale[i]; });
        each(function (i, c, side) {
            cape[i] = c === CAPE_EDGE || side ? edge : inside;
            if (c === CAPE_EDGE || c === CAPE_INSIDE) whale[i] = 0;
        });
        return cape;
    }

    /* ---------- one whale, cut into the parts that move ---------- */

    function cut(art, traits) {
        const whale = cutOut(art, traits);
        const item = ITEMS[traits.Fin], caped = traits.Outfit === CAPED;
        const cape = caped ? takeCape(whale) : layer();
        const isHeld = function (i) { return !!item && item.held && !!item.shape[i]; };
        const isWorn = function (i) { return !!item && !item.held && !!item.shape[i]; };

        /* Each arm with its sleeve; a golden or ice arm is a sleeve too. Around a cape
           the room for the sleeve would grab cape, so there only the arm itself moves. */
        const zone = caped ? BARE_ARM : ARM;
        const arm = {}, upper = {}, seam = {};
        ['near', 'far'].forEach(function (side) {
            const near = side === 'near';
            arm[side] = only(whale, function (x, y, i) { return (zone[side][i] && !isHeld(i)) || (near && y >= ARM_TOP && isWorn(i)); });
            upper[side] = only(whale, function (x, y, i) {
                return y >= UPPER_ARM_TOP && y < ARM_TOP && ((near && isWorn(i)) || (!caped && !isHeld(i) && (near ? x <= 36 : x >= 63)));
            });
            /* behind the edge of a vest or a dress the far arm goes on in its own colour */
            if (!near) for (let y = UPPER_ARM_TOP; y < ARMPIT; y++) {
                const row = upper.far.subarray(y * N, (y + 1) * N), sleeve = row.slice(TORSO_RIGHT + 1).map(real);
                for (let x = TORSO_RIGHT; x > SIDE; x--) if (!sleeve.includes(real(row[x]))) row[x] = row[x + 1];
            }
            /* the last row of the sleeve again; below a cape, the first rows of the arm */
            seam[side] = only(arm[side], function (x, y) { return caped && y < ARM_TOP + SEAM; });
            for (let x = 0; x < N; x++) {
                for (let k = 0; k < SEAM && !caped; k++) seam[side][(ARM_TOP + k) * N + x] = upper[side][(ARM_TOP - 1) * N + x];
            }
        });
        const bags = traits.Fin === 'Money Bags';
        const slice = only(whale, function (x, y, i) { return bags && isHeld(i) && x >= SLICE; });
        const held = only(whale, function (x, y, i) { return isHeld(i) && !slice[i]; });
        /* standing, no more of the second bag than the picture shows; walking, all of it */
        const secondBag = slice.slice(), wholeBag = only(slice, function (x) { return x <= SLICE_END || x >= KNOT; });
        if (bags) held.forEach(function (c, i) {
            const there = i + SECOND_BAG;
            if (!c || i % N > BAG_RIGHT || slice[there]) return;
            wholeBag[there] = c;
            if (whale[there]) secondBag[there] = c;
        });
        add(wholeBag, behindFingers(wholeBag, FAR_HAND));

        /* The body that stays, with whatever the hands covered filled in.
           The far shoulder is part of both, so the arm can lean away from it. */
        const moving = layer();
        [arm.near, arm.far, upper.near, upper.far, held, slice].forEach(function (l) { add(moving, l); });
        const shoulder = function (x, y) { return y >= UPPER_ARM_TOP && y < ARMPIT && x > SIDE && x <= TORSO_RIGHT; };
        const rest = only(whale, function (x, y, i) { return !moving[i] || (shoulder(x, y) && !held[i]); });
        const inside = between(rest, true);
        fill(rest, moving.map(function (c, i) {
            if (!c || rest[i] || slice[i]) return 0;
            const x = i % N, y = (i / N) | 0;
            const besideBody = y >= UPPER_ARM_TOP && (x < (y < ARMPIT ? TORSO_LEFT : NEAR_SIDE) || x > (y < ARMPIT ? TORSO_RIGHT : SIDE));
            /* beside a caped body there is the long cape */
            return besideBody ? (inside(x, y) && !caped ? 1 : 0) : (inside(x, y) || TORSO[i] ? 1 : 0);
        }));

        /* The head with all that hangs from it, and the body below that */
        const hangs = [HANGS.Hat[traits.Hat], HANGS.Mouth[traits.Mouth]].filter(Boolean);
        const hanging = function (i) { return hangs.some(function (s) { return s[i]; }); };
        const head = only(rest, function (x, y, i) { return y < NECK || hanging(i); });
        if (hangs.length) {
            const covered = rest.map(function (c, i) { return c && hanging(i) && BODY[i] ? 1 : 0; });
            rest.forEach(function (c, i) { if (hanging(i)) rest[i] = 0; });
            fill(rest, covered);
        }

        /* For the walk: the arms and legs in their own colours, also where clothes or an item
           hide them, and those clothes and items on their own. A jewel on a golden or icy
           hand sticks out of the hand, so it is a part too. */
        const cloth = CLOTHES[traits.Outfit] || new Uint8Array(N * N);
        const isRip = function (i) { return !!RIPS[i] && RIPPED.includes(traits.Outfit); };
        const limbs = only(whale, function (x, y, i) { return !isHeld(i) && !cloth[i] && !hanging(i) && !isRip(i); });
        LIMBS.forEach(function (limb) { mend(limbs, limb.edge); mend(limbs, limb.inside); });

        /* Some clothes are wider than the bare arm. What touches the body there stays on it: a backpack
           behind the arm. The rest is the dark edge of a sleeve, so the arm's own edge beside it gets that colour. */
        const wide = only(whale, function (x, y, i) {
            const near = y >= NEAR_ARM && (arm.near[i] || upper.near[i]) && !NEAR_HAND[i];
            const far = y >= FAR_ARM && y < FAR_ARMPIT && x >= FAR_SIDE && !FAR_HAND[i];
            return (near || far) && !isHeld(i) && !isWorn(i) && !cloth[i] && !hanging(i);
        });
        const behindArm = layer(), onBody = function (i) { return !!rest[i] || !!behindArm[i] || (i < NEAR_ARM * N && !!upper.near[i]); };
        if (traits.Outfit === 'Student') BACKPACK.forEach(function (i) { behindArm[i] = PACK_BLUE; });
        for (let y = NEAR_ARM; y < N; y++) {
            for (let i = (y + 1) * N - 1; i >= y * N; i--) if (wide[i] && (onBody(i + 1) || onBody(i - N))) behindArm[i] = wide[i];
        }
        wide.forEach(function (c, i) {
            if (c && !behindArm[i]) [i - 1, i + 1].forEach(function (j) { if (NEAR_HAND[j] || FAR_HAND[j]) limbs[j] = c; });
        });

        return {
            cape: cape, arm: arm, upper: upper, seam: seam, held: held, secondBag: secondBag, wholeBag: wholeBag, rest: rest, head: head,
            limbs: limbs, rips: only(whale, function (x, y, i) { return isRip(i); }),
            uncovered: only(limbs, function (x, y, i) { return !isHeld(i); }),
            behindArm: behindArm, behindFingers: behindFingers(held, NEAR_HAND), lines: edgeColours(whale),
            jewel: only(whale, function (x, y, i) { return isWorn(i) && y >= ARM_TOP && !NEAR_HAND[i]; }),
            skirt: only(rest, function (x, y, i) { return cloth[i] && y >= HIP; }),
            shortCape: only(whale, function (x, y, i) { return cloth[i] && y < HIP; })
        };
    }

    /* ---------- drawing the frames ---------- */

    /* draws a layer on a frame, moved down by dy and to the right by dx */
    function draw(frame, l, dy, dx) {
        for (let y = 0; y < N; y++) {
            const fy = y + dy + PAD_Y;
            if (fy < 0 || fy >= H) continue;
            for (let x = 0; x < N; x++) {
                const c = l[y * N + x], fx = x + (dx || 0) + PAD_X, p = fy * W + fx;
                if (!c || fx < 0 || fx >= W) continue;
                frame[p] = isSolid(c) || !frame[p] ? c : over(c, frame[p]);
            }
        }
    }

    /* One limb of a step, in the colours of a layer. Bending puts some spots beside others than
       before. A single one that lies alone now, or sticks out of an edge, and did not do so on
       the standing whale, takes the colour around it.
       shows(spot, the spot it copies): only these are drawn. */
    function bend(list, l, shows) {
        const bent = layer();
        for (let k = 0; k < list.length; k += 2) bent[list[k]] = l[list[k + 1]];
        const loose = [];
        for (let k = 0; k < list.length; k += 2) if (isLoose(bent, list[k]) && !isLoose(l, list[k + 1])) loose.push(list[k]);
        loose.forEach(function (i) { bent[i] = bent[i - 1]; });
        for (let k = 0; k < list.length && shows; k += 2) if (!shows(list[k], list[k + 1])) bent[list[k]] = 0;
        return bent;
    }

    /* a test: the same other colour is left and right of this spot, and above and below it, or on one
       of these sides while the other is all in its own colour? The spots of a line are not loose. */
    function isLoose(l, i) {
        const at = function (j) { return real(l[j]); }, c = at(i), other = at(i - 1);
        if (!c || !other || c === other || at(i + 1) !== other) return false;
        const row = function (j) {
            if (at(j - 1) === c && at(j) === c && at(j + 1) === c) return 'own';
            return at(j) === other && at(j - 1) !== c && at(j + 1) !== c ? 'other' : '';
        };
        const above = row(i - N), below = row(i + N);
        return !!above && !!below && !(above === 'own' && below === 'own');
    }

    /* A dress, a robe or a coat hangs over the legs and goes down with the body. Where a
       leg comes past its side, the cloth goes along: its outline moves out in a straight
       line, with plain cloth behind it, and the pattern stays where it is. */
    function hang(frame, cloth, step) {
        const rows = [], put = function (x, y, c) { frame[(y + step.drop + PAD_Y) * W + x + PAD_X] = c; };
        for (let y = HIP; y < N; y++) {
            let from = 0, to = N - 1;
            while (from < N && !cloth[y * N + from]) from++;
            if (from === N) continue;
            while (!cloth[y * N + to]) to--;
            /* where a leg can be seen beside the cloth already, it does not go around that leg */
            rows.push({
                y: y, was: [from, to], around: [from <= LEGS.left[y], to >= LEGS.right[y]],
                now: [Math.min(from, step.reach.left[y + step.drop]), Math.max(to, step.reach.right[y + step.drop])]
            });
        }
        draw(frame, cloth, step.drop);
        [0, 1].forEach(function (k) {
            const free = rows.findIndex(function (row) { return !row.around[k]; }), some = free < 0 ? rows : rows.slice(0, free), out = k ? 1 : -1;
            if (some.every(function (row) { return row.now[k] === row.was[k]; })) return;
            const side = some.map(function (row) { return row.now[k]; }).map(function (x, r, all) {
                let most = x * out;
                for (let a = 0; a < r; a++) for (let b = r + 1; b < all.length; b++) most = Math.max(most, (all[a] + (all[b] - all[a]) * (r - a) / (b - a)) * out);
                return Math.round(most * out);
            });
            some.forEach(function (row, r) {
                if (side[r] === row.was[k]) return;
                const edge = cloth[row.y * N + row.was[k]], plain = usual(cloth, row.was[k] - out, row.y, -out);
                const beyond = function (x, other) { return other !== undefined && (x - other) * out > 0; };
                for (let x = row.was[k]; x !== side[r] + out; x += out) put(x, row.y, x === side[r] || beyond(x, side[r - 1]) || beyond(x, side[r + 1]) ? edge : plain);
            });
        });
    }

    /* the most common colour near a spot: some columns on in one direction, and a row up and down */
    function usual(l, x, y, way) {
        const count = new Map();
        let best = 0;
        for (let dy = -1; dy <= 1; dy++) {
            for (let k = 0; k < 4; k++) {
                const c = l[(y + dy) * N + x + k * way], kind = real(c);
                if (!c) continue;
                count.set(kind, (count.get(kind) || 0) + 1);
                if (!best || count.get(kind) > count.get(real(best))) best = c;
            }
        }
        return best;
    }

    /* Where the near arm swings back the ground shows between it and the body, further up than on the
       picture if a wide sleeve touches the shirt there. The dark line on both sides goes on, up to the top. */
    function lineGap(frame, lines, down) {
        const LEFT = 20, RIGHT = 41, TOP = 60, BOTTOM = 76;      /* somewhere in here is the gap */
        let arm = 0, body = 0;                                  /* the last colour of the line on either side */
        for (let y = BOTTOM; y >= TOP; y--) {
            const row = (y + down + PAD_Y) * W + PAD_X;
            let right = row + RIGHT, left;
            while (right > row + LEFT && frame[right - 1]) right--;
            for (left = right - 1; left > row + LEFT && !frame[left];) left--;
            if (left <= row + LEFT) continue;                    /* no gap in this row */
            if (lines.has(real(frame[left]))) arm = frame[left]; else if (arm) frame[left] = arm;
            if (lines.has(real(frame[right]))) body = frame[right]; else if (body) frame[right] = body;
            for (let p = left + 1 - W; p < right - W; p++) if (frame[p] && !lines.has(real(frame[p])) && body) frame[p] = body;
        }
    }

    /* Between moving parts a gap of a few pixels can open, closed in on all sides.
       On a map that looks like dirt, so it takes the darkest colour beside it, like
       an outline. Not in the face, where a gap belongs to the picture. */
    function closeSpecks(frame) {
        const MOST = 3, FROM = (NECK + 8 + PAD_Y) * W, checked = new Uint8Array(W * H);
        const light = function (v) { const c = real(v); return (c & 255) + (c >> 8 & 255) + (c >> 16 & 255); };
        for (let p = FROM; p < frame.length - W; p++) {
            if (frame[p] || checked[p] || !frame[p - 1]) continue;
            const gap = [p];
            let darkest = 0;
            checked[p] = 1;
            for (let k = 0; k < gap.length && gap.length <= MOST; k++) {
                [-1, 1, -W, W].forEach(function (d) {
                    const q = gap[k] + d, c = frame[q];
                    if (c && isSolid(c) && (!darkest || light(c) < light(darkest))) darkest = c;
                    if (!c && !gap.includes(q)) { gap.push(q); checked[q] = 1; }
                });
            }
            if (gap.length <= MOST) gap.forEach(function (q) { frame[q] = darkest; });
        }
    }

    /* every frame of a whale that looks to the right */
    function lookingRight(art, traits) {
        const whale = cut(art, traits);
        const blank = function () { return new Uint32Array(W * H); };

        /* under everything: the sleeves, as far as a hand that stays down pulls them out */
        const seams = function (f, dy, down) {
            ['near', 'far'].forEach(function (side) { draw(f, only(whale.seam[side], function (x, y) { return y < ARM_TOP + dy - down; }), down); });
        };
        /* the upper arm moves with the body, the rest with the hand; the near
           hand also brings whatever is held */
        const hand = function (f, side, dy, down) {
            draw(f, whale.upper[side], down);
            draw(f, whale.arm[side], dy);
            if (side === 'near') draw(f, whale.held, dy);
        };

        const body = only(whale.rest, function (x, y, i) {       /* and the head's last row, without glass */
            return y < FEET_TOP && (y >= NECK || (y === NECK - 1 && isSolid(whale.rest[i])));
        });
        const feet = only(whale.rest, function (x, y) { return y >= FEET_TOP - 1; });                /* and the body's last row */
        const hem = only(whale.cape, function (x, y) { return y >= FEET_TOP - 1; });
        const cape = only(whale.cape, function (x, y) { return y < FEET_TOP; });
        const idle = IDLE.map(function (move) {
            const f = blank();
            draw(f, hem, 0);
            draw(f, cape, move[1]);
            seams(f, move[2], move[1]);
            draw(f, whale.secondBag, move[2]);
            draw(f, feet, 0);
            hand(f, 'far', move[2], move[1]);
            draw(f, body, move[1]);
            draw(f, whale.head, move[0]);
            hand(f, 'near', move[2], move[1]);
            return f;
        });

        /* The body without the legs and the far arm. Of the head's last row only what stands on the
           body: the edge of a wide hat would stay behind when the head nods. */
        const torso = only(body, function (x, y, i) {
            return y < HIP && (y < FAR_ARM || x < FAR_SIDE || (y >= FAR_ARMPIT && !FAR_HAND[i])) && (y >= NECK || !!whale.rest[i + N]);
        });
        const shoulder = only(whale.upper.near, function (x, y) { return y < NEAR_ARM; });
        const caped = traits.Outfit === CAPED;
        /* nothing of an arm shows beside the short cape that covers it */
        const beside = function (at) { const x = at % N, y = (at / N) | 0; return x < SHORT_CAPE.left[y] || x > SHORT_CAPE.right[y]; };
        const arm = function (at) { return !caped || !beside(at); };
        const fingers = function (at, from) { return arm(at) && !!whale.uncovered[from]; };
        const walk = STEPS.map(function (step) {
            const f = blank(), down = step.drop, dx = step.hand[0], dy = down + step.hand[1];
            draw(f, whale.cape, down);
            draw(f, whale.wholeBag, down + step.farHand[1], step.farHand[0]);
            draw(f, bend(step.farArm, whale.limbs, arm), down);
            draw(f, torso, down);
            draw(f, shoulder, down);
            draw(f, whale.behindArm, down);
            draw(f, bend(step.legs, whale.limbs), 0);
            draw(f, bend(step.rips, whale.rips), 0);
            hang(f, whale.skirt, step);
            /* the hand, what it holds, and again the fingers and whatever else is in front of that */
            draw(f, bend(step.nearArm, whale.limbs, arm), down);
            lineGap(f, whale.lines, down);
            const inFront = f.slice();
            draw(f, whale.behindFingers, dy, dx);
            draw(f, whale.held, dy, dx);
            for (let k = 0; k < step.nearArm.length; k += 2) {
                const at = step.nearArm[k], p = (((at / N) | 0) + down + PAD_Y) * W + at % N + PAD_X;
                if (fingers(at, step.nearArm[k + 1])) f[p] = inFront[p];
            }
            draw(f, whale.jewel, down + step.tip[1], step.tip[0]);
            draw(f, whale.shortCape, down);
            draw(f, whale.head, down, step.nod);
            closeSpecks(f);
            return f;
        });

        return { idle: idle, walk: walk };
    }

    /* Writing on clothes and bags: where it starts, its ink, and the colours it
       may cover (the first one is left where ink goes away). On a held bag only the
       item's own spots count, because clothes can have the same colours. Nothing else
       on the whales can be read: every outfit, hat and item was looked at, enlarged. */
    const BAG = {
        x: 21, y: 76, ink: 0x0a5d45, on: [0xb15c51, 0xd77e4b], held: true,
        rows: ['..#.#..', '.######', '#.#.#..', '#.#.#..', '.#####.', '..#.#.#', '..#.#.#', '######.', '..#.#..']
    };
    const WRITING = {
        Outfit: {
            'Basketball': [{
                x: 47, y: 57, ink: 0xfcfcfc, on: [0xffd800],
                rows: ['.####.....###.', '######...####.', '##..##...####.', '....##..##.##.', '..####..##.##.',
                    '.####..#######', '###....#######', '######.....##.', '######.....##.']
            }],
            'Rockstar': [{ x: 50, y: 56, ink: 0xc3cbdb, on: [0x252a32], rows: ['########.#', '###.##.##.', '#.######.#'] }]
        },
        Fin: { 'Bag Holder': [BAG], 'Money Bags': [BAG, Object.assign({}, BAG, { x: BAG.x + SECOND_BAG })] }
    };

    /* The same picture with its writing mirrored, so it reads right again once
       the whale is flipped. What lies over the writing, like the tip of a hood,
       stays on top. A whale with nothing to read comes back as it is. */
    function writingMirrored(art, traits) {
        const all = [].concat(WRITING.Outfit[traits.Outfit] || [], WRITING.Fin[traits.Fin] || []);
        if (!all.length) return art;
        const copy = art.slice();
        all.forEach(function (text) {
            text.rows.forEach(function (row, y) {
                for (let x = 0; x < row.length; x++) {
                    const i = (text.y + y) * N + text.x + x, was = art[i];
                    if ((was !== text.ink && !text.on.includes(was)) || (text.held && !ITEMS[traits.Fin].shape[i])) continue;
                    if (row[row.length - 1 - x] === '#') copy[i] = text.ink;
                    else if (was === text.ink) copy[i] = text.on[0];
                }
            });
        });
        return copy;
    }

    function flipped(frame) {
        const out = new Uint32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = frame[y * W + W - 1 - x];
        return out;
    }

    /* The one thing this file does: a picture (100 x 100 numbers, 0xRRGGBB) and
       its traits in, finished frames out, as RGBA pixels. The feet stand on
       feet.x, feet.y in every frame that looks right, and on w - 1 - feet.x
       in the ones that look left. `head` says for every frame how far the head
       went forward and down, for things that go along with it.
       marks: only for whale-marks.js, which colours are marked (nothing: none). */
    function frames(art, traits, marks) {
        marked = marks || null;
        const right = lookingRight(art, traits), turned = writingMirrored(art, traits);
        const left = turned === art ? right : lookingRight(turned, traits);
        marked = null;
        const bytes = function (f) { return new Uint8ClampedArray(f.buffer); };
        const both = function (action) {
            return { right: right[action].map(bytes), left: left[action].map(flipped).map(bytes) };
        };
        return {
            w: W, h: H,
            feet: { x: FEET_X + PAD_X, y: N + PAD_Y },
            idle: Object.assign({ ms: 150, head: IDLE.map(function (move) { return [0, move[0]]; }) }, both('idle')),
            walk: Object.assign({ ms: 100, head: STEPS.map(function (step) { return [step.nod, step.drop]; }) }, both('walk'))
        };
    }

    /* also the bare whale's shape and its near arm (a yes/no for each art pixel) for drawing a guest,
       and the picture without its background for whale-effects.js */
    return { frames: frames, body: BODY, nearArm: BARE_ARM.near, cutOut: cutOut, backgroundOf: backgroundOf };
});
