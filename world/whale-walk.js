/* ============================================================
   Whale World — makes a Pixel Whale walk and breathe.

   Takes the official picture (100 x 100 art pixels) and the
   whale's traits, cuts it into the parts that move (head, body,
   arms, legs, whatever it holds) and draws the frames:

     walk  6 frames, 0.1 s each: real steps, the far leg darker on
           two frames, the body dipping one pixel twice, both
           hands swinging with anything they hold
     idle  4 frames, 0.15 s each: a breathing wave, head first,
           then the body, then the hands

   The method and the measurements come from the Whale Fetcher bot
   (its animate.py). Different here: the ground shows through halos,
   hoops and glass, the arms and the cape leave no holes or patches
   behind, golden and ice arms keep their colours, and writing on
   clothes still reads right when a whale walks left.
   tools/test-world-whales.js checks all of it.

   Works in the browser (window.WhaleWalk) and in Node.
   ============================================================ */

(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./whale-parts.js'), require('./whale-poses.js'));
    else root.WhaleWalk = factory(root.WhaleParts, root.WhalePoses);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Parts, Poses) {
    'use strict';

    const N = 100;                       /* the picture is N x N art pixels */
    const PAD = 4;                       /* empty columns and rows around it, for swinging arms and items */
    const W = N + 2 * PAD;               /* a finished frame */
    const H = N + PAD + 1;               /* one row below: a cape dips under the feet */
    const SOLID = 0xff000000;

    /* ---------- where things are, in art pixels ---------- */

    const NECK = 46;                     /* rows above this are the head and the hat */
    const FEET_TOP = 90;                 /* breathing leaves the feet alone from here down */
    const SHOES = 94;                    /* shoes move the full step; the leg above slants toward them */
    const UNDERLAP = 3;                  /* leg rows hidden behind the body, so no gap can open there */
    const FEET_X = 49;                   /* the column between the two shoes */
    const ARM_TOP = 66;                  /* the arms move from here down ... */
    const UPPER_ARM_TOP = 56;            /* ... and lean from here, so they bend instead of breaking */
    const HAND = 73;                     /* from here down an arm moves the full amount */
    const TORSO_LEFT = 35, TORSO_RIGHT = 64;   /* the body behind the arms; further out is empty */
    const ARMPIT = 64, NEAR_SIDE = 37, SIDE = 62;   /* from the armpits down the body ends at these columns, so
                                            the ground shows when an arm swings away from it */
    const SEAM = 2;                      /* a hand that moves down pulls the sleeve this many rows along */
    const FAR_LEG_SHADE = 0.72;

    /* Money Bags: the second bag hangs behind the body, and the picture shows only a
       slice of it, in these columns. The rest comes from the first bag, which ends at
       BAG_RIGHT: the second one is the same, SECOND_BAG columns further. */
    const SLICE_LEFT = 61, SLICE_RIGHT = 68, BAG_RIGHT = 30, SECOND_BAG = 37;

    /* Where the legs start to move, for the outfits that cover them and for shorts
       with a hem: a row, or 'cape' (the legs step in front of it). Everything else
       moves from the hips. */
    const LEGS = {
        'Actress': 91, 'Astronaut': 86, 'Barista': 90, 'Caveman': 86, 'Construction Worker': 86, 'Crusader': 87,
        'Doctor': 89, 'Philosopher': 88, 'Play Boy': 88, 'Sun Dress': 88, 'Tech CEO': 88, 'King of the Sea': 'cape'
    };
    const HIPS = 84;

    /* King of the Sea: the long cape is the same on every whale. Its left and
       right edge from row 66 down, also where the hands and legs hide it. */
    const CAPE_TOP = 66;
    const CAPE_LEFT = [24, 24, 24, 24, 24, 24, 24, 25, 25, 25, 26, 26, 27, 27, 28, 28, 29,
        29, 29, 29, 30, 30, 31, 31, 31, 31, 31, 31, 31, 32, 32, 32, 32, 33];
    const CAPE_RIGHT = [69, 69, 69, 69, 69, 69, 69, 68, 68, 68, 67, 67, 67, 66, 66, 66, 66,
        66, 66, 66, 66, 66, 66, 65, 65, 65, 65, 65, 65, 65, 65, 65, 65, 65];
    const CAPE_INSIDE = opaque(0xa50000), CAPE_EDGE = opaque(0xcb1f37);

    /* the legs, row by row from 81: near leg from, to, far leg from, to
       (rows 88 and 99 are one wider for the sparks of the Lightning skin) */
    const LEG_ROWS = [
        [38, 48, 51, 62], [38, 48, 51, 62], [38, 48, 51, 62], [38, 48, 51, 62], [38, 48, 52, 62],
        [37, 47, 52, 62], [37, 47, 53, 61], [37, 47, 53, 61], [37, 46, 52, 60], [37, 46, 52, 60],
        [37, 46, 52, 60], [37, 46, 52, 60], [37, 46, 52, 60], [36, 45, 52, 61], [35, 45, 53, 62],
        [35, 46, 53, 63], [34, 47, 52, 64], [34, 47, 52, 64], [34, 47, 52, 65]
    ];
    const LEG_FIRST = 81;

    /* ---------- the moves ---------- */

    /* walk: every step is its own drawing (whale-poses.js). For each spot of the legs
       and arms it says which spot of the standing whale to copy, so knees and elbows
       bend and every whale keeps its own clothes. The rest goes down with the body. */
    const STEPS = Poses.map(function (pose) {
        return { drop: pose.drop, nod: pose.nod, hand: pose.hand, legs: places(pose.legs), nearArm: places(pose.nearArm), farArm: places(pose.farArm) };
    });
    const HIP = 74;                      /* the legs are drawn from this row down, */
    const NEAR_ARM = 57;                 /* the near arm from this one, */
    const FAR_ARM = 50, FAR_SIDE = 61;   /* and the far one from this row and column, */
    const FAR_ARMPIT = 70;               /* behind the body from here down */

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

    /* What hangs from the head below the neck line: it moves with the head. */
    const HANGS = {
        Hat: {
            'Fish Bowl': shape('46:30-69;47:31-70;48:32-70;49:35-70;50:38-69;51:42-68;52:45-67;53:49-62'),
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

    function isEmpty(l) { return !l.some(function (c) { return c; }); }

    /* The picture without its background. Everything in exactly the
       background's colour goes, also where a halo, a hoop or an arm closes
       it in: no hat, outfit or item uses those colours. Only the whale's own
       shape always stays, because a light blue whale can stand on light blue.
       Glass and glow become see-through again. */
    function cutOut(art, traits) {
        const count = new Map();
        for (let i = 0; i < N; i++) {
            [i, (N - 1) * N + i, i * N, i * N + N - 1].forEach(function (p) { count.set(art[p], (count.get(art[p]) || 0) + 1); });
        }
        const background = [...count].sort(function (p, q) { return q[1] - p[1]; })[0][0];
        const whale = layer();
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
        const beam = BEAMS[traits.Eyes];
        if (beam) beam.spots.forEach(function (i) {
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

    function legSide(x, y) {
        const r = LEG_ROWS[y - LEG_FIRST];
        if (!r) return null;
        return x >= r[0] && x <= r[1] ? 'near' : x >= r[2] && x <= r[3] ? 'far' : null;
    }

    /* the first row with nothing beside the legs or between them, below it */
    function freeLegs(body) {
        const start = function (near) {
            let top = 0;
            for (let y = N - 1; y >= HIPS; y--) {
                const r = LEG_ROWS[y - LEG_FIRST], row = y * N;
                for (let x = r[1] + 1; x < r[2]; x++) if (body[row + x]) return top;
                if (body[row + (near ? r[0] - 1 : r[3] + 1)]) return top;
                top = y;
            }
            return top;
        };
        const near = start(true), far = start(false);
        return near && far ? Math.max(near, far) : HIPS;
    }

    /* the whole long cape, taken out of the whale: it hangs behind everything else */
    function takeCape(whale) {
        const cape = layer();
        CAPE_LEFT.forEach(function (left, row) {
            for (let x = left; x <= CAPE_RIGHT[row]; x++) {
                const i = (CAPE_TOP + row) * N + x, c = whale[i];
                cape[i] = c === CAPE_EDGE || x === left || x === CAPE_RIGHT[row] ? CAPE_EDGE : CAPE_INSIDE;
                if (c === CAPE_EDGE || c === CAPE_INSIDE) whale[i] = 0;
            }
        });
        return cape;
    }

    /* ---------- one whale, cut into the parts that move ---------- */

    function cut(art, traits) {
        const whale = cutOut(art, traits);
        const item = ITEMS[traits.Fin], caped = LEGS[traits.Outfit] === 'cape';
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
                const row = upper.far.subarray(y * N, (y + 1) * N), sleeve = row.slice(TORSO_RIGHT + 1);
                for (let x = TORSO_RIGHT; x > SIDE; x--) if (!sleeve.includes(row[x])) row[x] = row[x + 1];
            }
            /* the last row of the sleeve again; below a cape, the first rows of the arm */
            seam[side] = only(arm[side], function (x, y) { return caped && y < ARM_TOP + SEAM; });
            for (let x = 0; x < N; x++) {
                for (let k = 0; k < SEAM && !caped; k++) seam[side][(ARM_TOP + k) * N + x] = upper[side][(ARM_TOP - 1) * N + x];
            }
        });
        const bags = traits.Fin === 'Money Bags';
        const slice = only(whale, function (x, y, i) { return bags && isHeld(i) && x >= SLICE_LEFT && x <= SLICE_RIGHT; });
        const held = only(whale, function (x, y, i) { return isHeld(i) && !slice[i]; });
        const secondBag = slice.slice();
        if (bags) held.forEach(function (c, i) {
            const there = i + SECOND_BAG;
            if (c && i % N <= BAG_RIGHT && whale[there] && !slice[there]) secondBag[there] = c;
        });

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
            return inside(x, y) || (!besideBody && TORSO[i]) ? 1 : 0;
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

        /* The legs, and the coat or dress they covered */
        const legTop = Math.min(SHOES, caped ? HIPS : LEGS[traits.Outfit] || freeLegs(rest));
        const legs = {};
        ['near', 'far'].forEach(function (side) {
            legs[side] = only(rest, function (x, y) { return y >= legTop - UNDERLAP && legSide(x, y) === side; });
        });
        const isLeg = function (x, y) { return y >= legTop && legSide(x, y) !== null; };
        const body = only(rest, function (x, y) { return !isLeg(x, y); });
        const beside = between(body);
        fill(body, rest.map(function (c, i) {
            const x = i % N, y = (i / N) | 0;
            return c && !caped && isLeg(x, y) && beside(x, y) ? 1 : 0;
        }), true);

        return {
            cape: cape, arm: arm, upper: upper, seam: seam, held: held, secondBag: secondBag, legs: legs, rest: rest,
            armTop: { near: isEmpty(upper.near) ? ARM_TOP : UPPER_ARM_TOP, far: isEmpty(upper.far) ? ARM_TOP : UPPER_ARM_TOP },
            legTop: legTop,
            limbs: only(whale, function (x, y, i) { return !isHeld(i); }),
            head: head,
            above: only(body, function (x, y) { return y >= NECK && y < legTop; }),    /* drawn over the legs */
            behind: only(body, function (x, y) { return y >= legTop; })                /* drawn behind them */
        };
    }

    /* ---------- drawing the frames ---------- */

    /* rows from `top` lean further and further, the full amount from row `full` on */
    function slant(amount, top, full) {
        return function (y) {
            if (y < top) return 0;
            const v = amount * Math.min(1, (y - top + 1) / (full - top + 1));
            return Math.sign(v) * Math.floor(Math.abs(v) + 0.5);
        };
    }

    function straight(dx) { return function () { return dx; }; }

    /* draws a layer on a frame, moved down by dy and sideways by dx(row) */
    function draw(frame, l, dy, dx, recolour) {
        for (let y = 0; y < N; y++) {
            const fy = y + dy + PAD, shift = dx ? dx(y) : 0;
            if (fy < 0 || fy >= H) continue;
            for (let x = 0; x < N; x++) {
                const c = l[y * N + x], fx = x + shift + PAD, p = fy * W + fx;
                if (!c || fx < 0 || fx >= W) continue;
                frame[p] = isSolid(c) || !frame[p] ? (recolour ? recolour(c) : c) : over(c, frame[p]);
            }
        }
    }

    /* draws one limb of a step, in the colours of a layer, moved down by dy */
    function pose(frame, list, l, dy) {
        for (let k = 0; k < list.length; k += 2) {
            const at = list[k], c = l[list[k + 1]];
            if (c) frame[(((at / N) | 0) + dy + PAD) * W + at % N + PAD] = c;
        }
    }

    /* A lifted leg goes up behind the clothes. In the rows above their hem nothing
       of it may show beside them. */
    function hideBeside(clothes, legs, rows) {
        for (let y = 0; y < rows; y++) {
            let left = y * W, right = left + W - 1;
            while (left <= right && !clothes[left]) legs[left++] = 0;
            while (right > left && !clothes[right]) legs[right--] = 0;
        }
    }

    /* Trousers close up when the legs come together: an empty spot with leg
       right below it, and leg or body close by on both sides, takes the colour below. */
    function closeGaps(frame, legs) {
        const REACH = 6, filled = [];
        const taken = function (p) { return frame[p] || legs[p]; };
        for (let y = 93; y >= 84; y--) {
            for (let x = 30; x < 69; x++) {
                const p = (y + PAD) * W + x + PAD, below = legs[p + W] || filled[p + W];
                if (taken(p) || filled[p] || !below) continue;
                let left = false, right = false;
                for (let k = 1; k <= REACH; k++) {
                    left = left || !!(taken(p - k) || filled[p - k]);
                    right = right || !!(taken(p + k) || filled[p + k]);
                }
                if (left && right) filled[p] = below;
            }
        }
        filled.forEach(function (c, p) { frame[p] = c; });
    }

    /* Between moving parts a gap of a few pixels can open, closed in on all sides.
       On a map that looks like dirt, so it takes the darkest colour beside it, like
       an outline. Not in the face, where a gap belongs to the picture. */
    function closeSpecks(frame) {
        const MOST = 3, FROM = (NECK + 8 + PAD) * W, checked = new Uint8Array(W * H);
        const light = function (c) { return (c & 255) + (c >> 8 & 255) + (c >> 16 & 255); };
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
        const lean = function (side, dx) { return slant(dx, whale.armTop[side], HAND); };

        /* under everything: the sleeves, as far as a lower hand pulls them out */
        const seams = function (f, dx, dy, down) {
            ['near', 'far'].forEach(function (side) {
                const pulled = only(whale.seam[side], function (x, y) { return y < ARM_TOP + dy - down; });
                draw(f, pulled, down, lean(side, dx));
            });
        };
        /* the upper arm moves with the body, the rest with the hand; the near
           hand also brings whatever is held */
        const hand = function (f, side, dx, dy, down) {
            draw(f, whale.upper[side], down, lean(side, dx));
            draw(f, whale.arm[side], dy, lean(side, dx));
            if (side === 'near') draw(f, whale.held, dy, straight(dx));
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
            seams(f, 0, move[2], move[1]);
            draw(f, whale.secondBag, move[2]);
            draw(f, feet, 0);
            hand(f, 'far', 0, move[2], move[1]);
            draw(f, body, move[1]);
            draw(f, whale.head, move[0]);
            hand(f, 'near', 0, move[2], move[1]);
            return f;
        });

        const torso = only(body, function (x, y) { return y < HIP && (y < FAR_ARM || y >= FAR_ARMPIT || x < FAR_SIDE); });
        const shoulder = only(whale.upper.near, function (x, y) { return y < NEAR_ARM; });
        const walk = STEPS.map(function (step) {
            const f = blank(), down = step.drop, held = straight(step.hand[0]);
            draw(f, whale.cape, down);
            draw(f, whale.secondBag, down + step.hand[1], held);
            pose(f, step.farArm, whale.limbs, down);
            draw(f, torso, down);
            draw(f, shoulder, down);
            pose(f, step.legs, whale.rest, 0);
            draw(f, whale.head, down, straight(step.nod));
            pose(f, step.nearArm, whale.limbs, down);
            draw(f, whale.held, down + step.hand[1], held);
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
       in the ones that look left. */
    function frames(art, traits) {
        const right = lookingRight(art, traits), turned = writingMirrored(art, traits);
        const left = turned === art ? right : lookingRight(turned, traits);
        const bytes = function (f) { return new Uint8ClampedArray(f.buffer); };
        const both = function (action) {
            return { right: right[action].map(bytes), left: left[action].map(flipped).map(bytes) };
        };
        return {
            w: W, h: H,
            feet: { x: FEET_X + PAD, y: N + PAD },
            idle: Object.assign({ ms: 150 }, both('idle')),
            walk: Object.assign({ ms: 100 }, both('walk'))
        };
    }

    /* also the bare whale's shape and its near arm (a yes/no for each art pixel), for drawing a guest */
    return { frames: frames, body: BODY, nearArm: BARE_ARM.near };
});
