/* ============================================================
   Cigar Lounge — the advanced settings form, the level table and
   the tournament clock. Shared by practice (poker.js) and the
   tables with friends (poker-online.js).

   LoungeSettings.mount(opts) adds a collapsed "Advanced settings"
   section under a form's simple options. Until a preset is picked
   the simple options rule, exactly as before. Picking Quick,
   Standard, Deep Stack or Custom turns it on; editing any field
   makes it Custom; "Back to simple" turns it off. What the host
   picked is remembered in this browser.

   Everything is checked with PokerStructure (poker-structure.js),
   the same code the dealer runs, and every number a host typed is
   shown as text, never as markup.
   ============================================================ */

(function () {
    'use strict';

    const PS = window.PokerStructure;
    const fmt = PS.fmt;

    function el(tag, cls, text) {
        const n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined && text !== null) n.textContent = text;
        return n;
    }

    function read(store) {
        try { return JSON.parse(window.localStorage.getItem(store)); } catch (e) { return null; }
    }
    function write(store, value) {
        try { window.localStorage.setItem(store, JSON.stringify(value)); } catch (e) { /* fine */ }
    }

    let uid = 0;

    /* one labelled control: <label class="Field"><span class="Field-label">…</span>control</label> */
    function field(label, control, hint) {
        const f = el('label', 'Field Adv-field');
        const l = el('span', 'Field-label', label);
        if (hint) l.appendChild(el('span', 'Hint', ' ' + hint));
        f.append(l, control);
        return f;
    }
    function num(k, min, max, step) {
        const i = el('input');
        i.type = 'number';
        i.inputMode = 'numeric';
        i.min = String(min);
        i.max = String(max);
        i.step = String(step || 1);
        i.dataset.k = k;
        return i;
    }
    function select(k, options) {
        const s = el('select');
        s.dataset.k = k;
        options.forEach(function (o) {
            const opt = el('option', '', o[1]);
            opt.value = String(o[0]);
            s.appendChild(opt);
        });
        return s;
    }

    /* ---------------------------------------------------------
       The form
       --------------------------------------------------------- */

    /* opts: {
         root:        where the section goes
         mode:        'practice' | 'online'
         store:       localStorage key for { on, adv }
         simple:      () => ({ chips, speed })      today's options, for "Custom" from scratch
         simpleEls:   [elements]                     greyed out while advanced is on
         players:     () => number                   for the auto schedule (bots + you, seats, sign-ups)
         tournament:  () => bool                     (online) shows "Expected players"
         onChange:    fn
       } */
    function mount(o) {
        const online = o.mode !== 'practice';
        const id = 'adv' + (++uid);
        let on = false;
        let adv = PS.preset('standard', o.mode);
        let shown = null;            /* the last check: { adv, errors, warnings, structure } */

        const saved = o.store ? read(o.store) : null;
        if (saved && saved.adv) {
            adv = PS.clean(saved.adv, o.mode).adv;
            on = !!saved.on;
        }

        /* ---------- markup ---------- */
        const details = el('details', 'Adv');
        const sum = el('summary', 'Adv-sum');
        const sumTitle = el('span', 'Adv-title', 'Advanced settings');
        const sumState = el('span', 'Adv-state');
        sum.append(sumTitle, sumState);
        details.appendChild(sum);
        const body = el('div', 'Adv-body');
        details.appendChild(body);

        const presets = el('div', 'Adv-presets');
        presets.setAttribute('role', 'group');
        presets.setAttribute('aria-label', 'Preset');
        const presetBtns = {};
        [['quick', 'Quick (Turbo)'], ['standard', 'Standard'], ['deep', 'Deep Stack'], ['custom', 'Custom']].forEach(function (p) {
            const b = el('button', 'Chip', p[1]);
            b.type = 'button';
            b.dataset.preset = p[0];
            b.setAttribute('aria-pressed', 'false');
            presetBtns[p[0]] = b;
            presets.appendChild(b);
        });
        const offBtn = el('button', 'Btn Adv-off', 'Back to simple');
        offBtn.type = 'button';
        presets.appendChild(offBtn);
        body.appendChild(presets);
        const note = el('p', 'Adv-note');
        body.appendChild(note);

        const grid = el('div', 'Adv-grid');
        body.appendChild(grid);

        /* chips */
        const gChips = el('fieldset', 'Adv-group');
        gChips.appendChild(el('legend', 'Adv-legend', 'Starting chips'));
        const chipsIn = num('chips', 200, 100000, 100);
        chipsIn.setAttribute('aria-label', 'Starting chips');
        const chipRow = el('div', 'Adv-chiprow');
        PS.CHIPS.forEach(function (c) {
            const b = el('button', 'Chip Chip--small', fmt(c));
            b.type = 'button';
            b.dataset.chips = String(c);
            chipRow.appendChild(b);
        });
        gChips.append(chipRow, field('Custom amount', chipsIn));
        grid.appendChild(gChips);

        /* blinds */
        const gBlinds = el('fieldset', 'Adv-group');
        gBlinds.appendChild(el('legend', 'Adv-legend', 'Blinds'));
        const schedRow = el('div', 'Adv-chiprow');
        schedRow.setAttribute('role', 'group');
        schedRow.setAttribute('aria-label', 'Blind schedule');
        const schedAuto = el('button', 'Chip Chip--small', 'Auto schedule');
        schedAuto.type = 'button';
        schedAuto.dataset.schedule = 'auto';
        const schedCustom = el('button', 'Chip Chip--small', 'My own levels');
        schedCustom.type = 'button';
        schedCustom.dataset.schedule = 'custom';
        schedRow.append(schedAuto, schedCustom);
        gBlinds.appendChild(schedRow);
        const sbIn = num('sb', 1, 100000, 1);
        const bbIn = num('bb', 2, 100000, 2);
        const blindPair = el('div', 'Adv-pair');
        blindPair.append(field('Small blind', sbIn), field('Big blind', bbIn));
        const levelIn = num('level', 2, 30, 1);
        const targetSel = select('target', PS.TARGETS.map(function (m) { return [m, PS.duration(m * 60000)]; }));
        const playersIn = num('players', 2, PS.MAX_PLAYERS, 1);
        const fLevel = field(online ? 'Level length' : 'Level length', levelIn, online ? 'minutes, 2–30' : 'hands, 2–30');
        const fTarget = field('Target length', targetSel, online ? '' : 'about 30 s a hand');
        const fPlayers = field('Expected players', playersIn, 'for the preview; the real count is used at the start');
        const fBlinds = el('div', 'Adv-blinds');
        fBlinds.appendChild(blindPair);
        gBlinds.append(fBlinds, fLevel, fTarget, fPlayers);
        grid.appendChild(gBlinds);

        /* antes */
        const gAntes = el('fieldset', 'Adv-group');
        gAntes.appendChild(el('legend', 'Adv-legend', 'Antes'));
        const antesSel = select('antes', [['off', 'Off'], ['classic', 'Classic ante (everyone)'], ['bb', 'Big-blind ante']]);
        antesSel.dataset.t = 's';
        const anteFromIn = num('anteFrom', 1, PS.MAX_LEVELS, 1);
        const fAnteFrom = field('Start from level', anteFromIn);
        gAntes.append(field('Ante', antesSel), fAnteFrom);
        grid.appendChild(gAntes);

        /* breaks (online) */
        const gBreaks = el('fieldset', 'Adv-group');
        gBreaks.appendChild(el('legend', 'Adv-legend', 'Breaks'));
        const breakSel = select('breakEvery', [[0, 'Off'], [2, 'Every 2 levels'], [3, 'Every 3 levels'], [4, 'Every 4 levels'], [5, 'Every 5 levels'], [6, 'Every 6 levels'], [8, 'Every 8 levels'], [10, 'Every 10 levels']]);
        const breakMinIn = num('breakMin', 1, 30, 1);
        const fBreakMin = field('Break length', breakMinIn, 'minutes');
        gBreaks.append(field('Breaks', breakSel), fBreakMin);
        if (online) grid.appendChild(gBreaks);

        /* rebuys + add-on */
        const gRebuy = el('fieldset', 'Adv-group');
        gRebuy.appendChild(el('legend', 'Adv-legend', 'Rebuys'));
        const rebuySel = select('rebuys', [[0, 'Off'], [1, '1 per player'], [2, '2 per player'], [3, '3 per player'], [5, '5 per player'], [10, '10 per player']]);
        const rebuyChipsIn = num('rebuyChips', 100, 100000, 100);
        const rebuyLevelsIn = num('rebuyLevels', 1, PS.MAX_LEVELS, 1);
        const addonSel = select('addonOn', [[0, 'Off'], [1, 'On']]);
        const addonIn = num('addon', 100, 100000, 100);
        const fRebuyChips = field('Rebuy chips', rebuyChipsIn);
        const fRebuyLevels = field('During the first', rebuyLevelsIn, 'levels');
        const fAddon = field('Add-on', addonSel, 'once, when the rebuys end');
        const fAddonChips = field('Add-on chips', addonIn);
        gRebuy.append(field('Rebuys', rebuySel), fRebuyChips, fRebuyLevels, fAddon, fAddonChips);
        grid.appendChild(gRebuy);

        /* late registration (online) */
        const gLate = el('fieldset', 'Adv-group');
        gLate.appendChild(el('legend', 'Adv-legend', 'Late registration'));
        const lateOpts = [[0, 'Off']];
        for (let i = 1; i <= 10; i++) lateOpts.push([i, 'Until level ' + i + ' ends']);
        const lateSel = select('late', lateOpts);
        gLate.appendChild(field('Join after the start', lateSel));
        if (online) grid.appendChild(gLate);

        /* action timer */
        const gTimer = el('fieldset', 'Adv-group');
        gTimer.appendChild(el('legend', 'Adv-legend', 'Action timer'));
        const turnSel = select('turn', (online ? PS.TURNS_ONLINE : PS.TURNS_PRACTICE).map(function (s) {
            return [s, s ? s + ' seconds' + (online && s === 25 ? ' (today’s)' : '') : 'Off (today’s)'];
        }));
        const bankSel = select('bank', PS.BANKS.map(function (s) { return [s, s ? s + ' s for the whole game' : 'Off']; }));
        const fBank = field('Time bank', bankSel);
        gTimer.append(field('Per decision', turnSel, 'then check or fold'), fBank);
        grid.appendChild(gTimer);

        const msgs = el('ul', 'Adv-msgs');
        msgs.setAttribute('aria-live', 'polite');
        body.appendChild(msgs);

        /* the level table */
        const levels = el('details', 'Levels');
        const levelsSum = el('summary', 'Levels-sum');
        levels.appendChild(levelsSum);
        const levelsWrap = el('div', 'Levels-wrap');
        levels.appendChild(levelsWrap);
        const levelTools = el('div', 'Levels-tools');
        const addLevel = el('button', 'Btn', '+ Add a level');
        addLevel.type = 'button';
        const fillAuto = el('button', 'Btn', 'Fill from the auto schedule');
        fillAuto.type = 'button';
        levelTools.append(addLevel, fillAuto);
        levels.appendChild(levelTools);

        o.root.textContent = '';
        o.root.append(details, levels);
        details.id = id;

        /* ---------- reading and writing ---------- */

        function players() { return Math.max(2, Math.min(PS.MAX_PLAYERS, (o.players && o.players()) || 2)); }
        function autoPlayers() {
            if (online && o.tournament && o.tournament()) return adv.players || 10;
            return players();
        }

        function fill() {
            body.querySelectorAll('[data-k]').forEach(function (n) {
                const k = n.dataset.k;
                if (k === 'addonOn') { n.value = adv.addon ? '1' : '0'; return; }
                if (k === 'players') { n.value = String(adv.players || 10); return; }
                if (document.activeElement === n) return;      // don't fight the typing
                n.value = String(adv[k]);
            });
        }

        function check() {
            const r = PS.clean(adv, o.mode);
            const rv = PS.review(r.adv, autoPlayers(), o.mode);
            shown = { adv: r.adv, errors: r.errors, warnings: r.warnings.concat(rv.warnings), structure: rv.structure };
            return shown;
        }

        function save() { if (o.store) write(o.store, { on: on, adv: adv }); }

        function render() {
            const c = check();
            const tour = online && o.tournament && o.tournament();
            Object.keys(presetBtns).forEach(function (k) { presetBtns[k].setAttribute('aria-pressed', on && adv.preset === k ? 'true' : 'false'); });
            offBtn.hidden = !on;
            details.classList.toggle('is-on', on);
            sumState.textContent = on ? 'On · ' + (PS.PRESETS[adv.preset] ? PS.PRESETS[adv.preset].label : 'Custom') : 'Off';
            note.textContent = on
                ? 'These settings replace the simple options above.'
                : 'Off — the simple options above are used, just like before. Pick a preset to change the structure.';
            grid.hidden = !on;
            (o.simpleEls || []).forEach(function (n) { n.disabled = on; });
            (o.simpleEls || []).forEach(function (n) { const f = n.closest('.Field'); if (f) f.classList.toggle('is-muted', on); });

            const custom = adv.schedule === 'custom';
            schedAuto.setAttribute('aria-pressed', custom ? 'false' : 'true');
            schedCustom.setAttribute('aria-pressed', custom ? 'true' : 'false');
            fBlinds.hidden = custom;
            fTarget.hidden = custom;
            fPlayers.hidden = custom || !tour;
            fAnteFrom.hidden = adv.antes === 'off';
            fBreakMin.hidden = !adv.breakEvery;
            fRebuyChips.hidden = !adv.rebuys;
            fRebuyLevels.hidden = !adv.rebuys;
            fAddon.hidden = !adv.rebuys;
            fAddonChips.hidden = !adv.rebuys || !adv.addon;
            fBank.hidden = !adv.turn;
            chipRow.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', Number(b.dataset.chips) === adv.chips ? 'true' : 'false'); });
            fill();

            msgs.textContent = '';
            if (on) {
                c.errors.forEach(function (t) { msgs.appendChild(el('li', 'is-error', t)); });
                c.warnings.forEach(function (t) { msgs.appendChild(el('li', 'is-warn', t)); });
            }

            /* the preview: today's levels when off, the new ones when on */
            const S = on ? c.structure : PS.simple(o.simple().chips, o.simple().speed, o.mode);
            levelsSum.textContent = 'Blind levels · ' + S.levels.length + ' levels' + (online ? ' · ' + timeline(S) : '') +
                (on && !custom && tour ? ' · for about ' + autoPlayers() + ' players' : '');
            levelTools.hidden = !(on && custom);
            levelsWrap.textContent = '';
            levelsWrap.appendChild(table(S, o.mode, on && custom ? { edit: adv, antes: adv.antes !== 'off', anteFrom: adv.anteFrom } : null));
            if (o.onChange) o.onChange();
        }

        /* any edit makes it Custom */
        function changed(k, v) {
            adv[k] = v;
            adv.preset = 'custom';
            on = true;
            save();
            render();
        }

        body.addEventListener('input', function (e) {
            const n = e.target;
            if (!n.dataset || !n.dataset.k) return;
            const k = n.dataset.k;
            if (k === 'addonOn') { changed('addon', n.value === '1' ? (adv.addon || adv.chips) : 0); return; }
            const v = n.dataset.t === 's' ? n.value : Number(n.value);
            if (n.tagName === 'SELECT') changed(k, v);
            else { adv[k] = v; adv.preset = 'custom'; on = true; save(); refreshChecks(); }
        });
        /* number boxes settle (and redraw the table) when you leave them */
        body.addEventListener('change', function (e) {
            const n = e.target;
            if (n.tagName !== 'INPUT') return;
            adv = check().adv;                              // pulled back into range
            adv.preset = 'custom';
            save();
            if (document.activeElement === n) n.blur();
            render();
        });
        levels.addEventListener('input', function (e) {
            const n = e.target;
            if (!n.dataset || n.dataset.lv === undefined) return;
            const row = Number(n.dataset.lv);
            const col = Number(n.dataset.col);
            adv.levels[row][col] = Math.max(0, Math.round(Number(n.value) || 0));
            if (row === 0 && col < 2) { adv.sb = adv.levels[0][0]; adv.bb = adv.levels[0][1]; }
            adv.preset = 'custom';
            save();
            refreshChecks();
        });
        /* (the table isn't redrawn while you edit it, so Tab moves cell to cell) */
        levels.addEventListener('click', function (e) {
            const b = e.target.closest('button[data-drop]');
            if (!b) return;
            adv.levels.splice(Number(b.dataset.drop), 1);
            if (!adv.levels.length) adv.levels.push([10, 20, 0]);
            adv.preset = 'custom';
            save();
            render();
        });

        /* warnings only, while typing: the inputs stay put */
        function refreshChecks() {
            const c = check();
            msgs.textContent = '';
            c.errors.forEach(function (t) { msgs.appendChild(el('li', 'is-error', t)); });
            c.warnings.forEach(function (t) { msgs.appendChild(el('li', 'is-warn', t)); });
            sumState.textContent = 'On · Custom';
            Object.keys(presetBtns).forEach(function (k) { presetBtns[k].setAttribute('aria-pressed', k === 'custom' ? 'true' : 'false'); });
            if (o.onChange) o.onChange();
        }

        presets.addEventListener('click', function (e) {
            const b = e.target.closest('button[data-preset]');
            if (!b) return;
            const p = b.dataset.preset;
            if (p === 'custom') {
                if (!on) {
                    const s = o.simple();
                    adv = PS.fromSimple(s.chips, s.speed, o.mode);
                }
                adv.preset = 'custom';
            } else {
                adv = PS.preset(p, o.mode);
            }
            on = true;
            levels.open = true;
            save();
            render();
        });
        offBtn.addEventListener('click', function () { on = false; save(); render(); });
        chipRow.addEventListener('click', function (e) {
            const b = e.target.closest('button[data-chips]');
            if (!b) return;
            changed('chips', Number(b.dataset.chips));
        });
        schedRow.addEventListener('click', function (e) {
            const b = e.target.closest('button[data-schedule]');
            if (!b) return;
            if (b.dataset.schedule === 'custom' && adv.schedule !== 'custom') {
                /* start the list from what the auto schedule would deal */
                adv.levels = check().structure.levels.map(function (l) { return [l[0], l[1], adv.antes !== 'off' ? l[2] : 0]; });
            }
            levels.open = true;
            changed('schedule', b.dataset.schedule);
        });
        addLevel.addEventListener('click', function () {
            const last = adv.levels[adv.levels.length - 1] || [10, 20, 0];
            const bb = PS.niceBB(last[1] * 1.5, last[1]);
            adv.levels.push([bb / 2, bb, last[2] ? Math.min(bb, Math.round(last[2] * bb / last[1])) : 0]);
            adv.preset = 'custom';
            save();
            render();
        });
        fillAuto.addEventListener('click', function () {
            const a = Object.assign({}, adv, { schedule: 'auto' });
            const S = PS.build(PS.clean(a, o.mode).adv, autoPlayers(), o.mode);
            adv.levels = S.levels.map(function (l) { return [l[0], l[1], l[2]]; });
            adv.preset = 'custom';
            save();
            render();
        });

        render();

        return {
            /* { on, adv, errors, warnings, structure } — adv is what to send */
            value: function () { const c = check(); return { on: on, adv: on ? c.adv : null, errors: on ? c.errors : [], warnings: on ? c.warnings : [], structure: on ? c.structure : null }; },
            isOn: function () { return on; },
            refresh: render,
            /* load settings from somewhere else (the waiting room's table) */
            set: function (a) {
                if (a) { adv = PS.clean(a, o.mode).adv; on = true; } else on = false;
                render();
            },
            open: function () { details.open = true; levels.open = true; }
        };
    }

    /* "1 h 36 min to the last level" */
    function timeline(S) {
        const seg = PS.segments(S);
        const last = seg[seg.length - 1];
        return PS.duration(last.start) + ' to the last level';
    }

    /* ---------------------------------------------------------
       The level table (read-only, or editable for "My own levels")
       --------------------------------------------------------- */

    function table(S, mode, edit) {
        const online = mode !== 'practice';
        const t = el('table', 'Levels-table');
        const head = el('tr');
        ['Level', 'Small blind', 'Big blind', 'Ante', online ? 'Starts' : 'Hands'].forEach(function (h) { head.appendChild(el('th', '', h)); });
        if (edit) head.appendChild(el('th', 'is-tool', ''));
        const thead = el('thead');
        thead.appendChild(head);
        t.appendChild(thead);
        const tb = el('tbody');
        const target = S.target ? S.target * 60000 : 0;
        let marked = false;
        PS.rows(S, mode).forEach(function (r) {
            const tr = el('tr');
            if (r.kind === 'break') {
                tr.className = 'is-break';
                const td = el('td', '', 'Break · ' + PS.duration(r.len));
                td.colSpan = 4;
                tr.append(td, el('td', '', clockText(r.start)));
                if (edit) tr.appendChild(el('td'));
                tb.appendChild(tr);
                return;
            }
            const i = r.no - 1;
            tr.appendChild(el('td', '', String(r.no)));
            if (edit) {
                const row = edit.edit.levels[i] || [r.sb, r.bb, 0];
                [0, 1, 2].forEach(function (col) {
                    const td = el('td');
                    if (col === 2 && (!edit.antes || i < edit.anteFrom - 1)) { td.textContent = '—'; tr.appendChild(td); return; }
                    const inp = el('input');
                    inp.type = 'number';
                    inp.inputMode = 'numeric';
                    inp.min = col === 2 ? '0' : '1';
                    inp.value = String(col === 2 ? (row[2] || '') : row[col]);
                    if (col === 2) inp.placeholder = String(r.ante);
                    inp.dataset.lv = String(i);
                    inp.dataset.col = String(col);
                    inp.setAttribute('aria-label', 'Level ' + r.no + ' ' + ['small blind', 'big blind', 'ante'][col]);
                    td.appendChild(inp);
                    tr.appendChild(td);
                });
            } else {
                tr.append(el('td', '', fmt(r.sb)), el('td', '', fmt(r.bb)), el('td', '', r.ante ? fmt(r.ante) : '—'));
            }
            if (online) {
                const td = el('td', '', clockText(r.start));
                if (target && !marked && r.start + r.len > target && i < S.levels.length) {
                    marked = true;
                    tr.classList.add('is-target');
                    td.appendChild(el('span', 'Levels-tag', 'target'));
                }
                tr.appendChild(td);
            } else {
                tr.appendChild(el('td', '', i === S.levels.length - 1 ? r.from + '+' : r.from + '–' + (r.from + r.len - 1)));
            }
            if (edit) {
                const td = el('td', 'is-tool');
                const b = el('button', 'Levels-drop', '×');
                b.type = 'button';
                b.dataset.drop = String(i);
                b.setAttribute('aria-label', 'Remove level ' + r.no);
                if (edit.edit.levels.length > 1) td.appendChild(b);
                tr.appendChild(td);
            }
            tb.appendChild(tr);
        });
        t.appendChild(tb);
        return t;
    }

    function clockText(ms) {
        const m = Math.round(ms / 60000);
        return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
    }

    /* ---------------------------------------------------------
       The rules card: what a table plays, for everyone who opens
       the link, before they sit down (and in the waiting room)
       --------------------------------------------------------- */

    function card(root, S, mode, opts) {
        opts = opts || {};
        root.textContent = '';
        let box = el('div', 'Rules');
        /* folded away during play, so the table stays near the top */
        if (opts.folded) {
            const fold = el('details', 'Rules-fold');
            const s = el('summary', 'Rules-sum', opts.title || 'Table settings');
            fold.appendChild(s);
            fold.appendChild(box);
            root.appendChild(fold);
        } else if (opts.title) box.appendChild(el('p', 'Rules-title', opts.title));
        const ul = el('ul', 'Rules-list');
        PS.describe(S, mode).forEach(function (line) { ul.appendChild(el('li', '', line)); });
        box.appendChild(ul);
        const d = el('details', 'Levels');
        if (opts.open) d.open = true;
        const s = el('summary', 'Levels-sum', 'Blind levels · ' + S.levels.length + ' levels' + (mode !== 'practice' ? ' · ' + timeline(S) : '') + (opts.note ? ' · ' + opts.note : ''));
        d.appendChild(s);
        const w = el('div', 'Levels-wrap');
        w.appendChild(table(S, mode, null));
        d.appendChild(w);
        box.appendChild(d);
        if (!opts.folded) root.appendChild(box);
        return box;
    }

    /* ---------------------------------------------------------
       The tournament clock over the table
       --------------------------------------------------------- */

    function clock(root) {
        if (root.loungeClock) return root.loungeClock;       /* practice and online share one */
        root.textContent = '';
        function cell(label, cls) {
            const c = el('div', 'Clock-cell' + (cls ? ' ' + cls : ''));
            const l = el('span', 'Clock-label', label);
            const v = el('strong', 'Clock-value');
            c.append(l, v);
            root.appendChild(c);
            return { box: c, label: l, value: v };
        }
        const level = cell('Level', 'Clock-level');
        const blinds = cell('Blinds', 'Clock-blinds');
        const next = cell('Next level', 'Clock-next');
        const time = cell('Time left', 'Clock-time');
        const brk = cell('Next break', 'Clock-break');
        const pause = el('button', 'Btn Clock-pause', 'Pause');
        pause.type = 'button';
        root.appendChild(pause);
        let onPause = null;
        pause.addEventListener('click', function () { if (onPause) onPause(); });

        /* info: { index, level: [sb,bb,ante], next, inBreak, left (ms | hands, Infinity), unit: 'ms'|'hands',
                   breakIn (ms, -1 none), paused, canPause, onPause } */
        function update(info) {
            root.classList.toggle('is-paused', !!info.paused);
            root.classList.toggle('is-break', !!info.inBreak);
            level.value.textContent = info.inBreak ? 'Break' : String(info.index + 1);
            blinds.label.textContent = info.inBreak ? 'Back with' : 'Blinds';
            const b = info.inBreak ? info.next : info.level;
            blinds.value.textContent = b ? fmt(b[0]) + '/' + fmt(b[1]) + (b[2] ? ' · ante ' + fmt(b[2]) : '') : '—';
            next.box.hidden = info.inBreak;
            next.value.textContent = info.next ? fmt(info.next[0]) + '/' + fmt(info.next[1]) + (info.next[2] ? ' · ante ' + fmt(info.next[2]) : '') : 'last level';
            time.label.textContent = info.paused ? 'Paused' : (info.inBreak ? 'Break ends in' : 'Next level in');
            if (info.left === Infinity || !info.next && !info.inBreak) time.value.textContent = '—';
            else time.value.textContent = info.unit === 'hands' ? info.left + (info.left === 1 ? ' hand' : ' hands') : PS.clock(info.left);
            brk.box.hidden = !(info.breakIn >= 0) || info.inBreak;
            if (info.breakIn >= 0) brk.value.textContent = 'in ' + PS.clock(info.breakIn);
            pause.hidden = !info.canPause;
            pause.textContent = info.paused ? 'Resume' : 'Pause';
            pause.setAttribute('aria-pressed', info.paused ? 'true' : 'false');
            onPause = info.onPause || null;
        }
        root.loungeClock = { update: update };
        return root.loungeClock;
    }

    /* ---------------------------------------------------------
       An offer in the action bar: rebuy or add-on
       --------------------------------------------------------- */

    function offer(root) {
        if (root.loungeOffer) return root.loungeOffer;
        let key = '';
        const text = el('p', 'Offer-text');
        const btns = el('div', 'Offer-btns');
        const left = el('span', 'Offer-left');
        root.textContent = '';
        root.append(text, left, btns);
        /* o: { key, text, until (Date.now() ms or 0), actions: [{ label, primary, run }] } or null */
        function show(o) {
            if (!o) { root.hidden = true; key = ''; return; }
            root.hidden = false;
            left.textContent = o.until ? PS.clock(Math.max(0, o.until - Date.now())) : '';
            if (o.key === key) return;
            key = o.key;
            text.textContent = o.text;
            btns.textContent = '';
            o.actions.forEach(function (a) {
                const b = el('button', 'Btn' + (a.primary ? ' Btn--primary' : ''), a.label);
                b.type = 'button';
                b.addEventListener('click', function () {
                    btns.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
                    Promise.resolve(a.run()).then(function () { btns.querySelectorAll('button').forEach(function (x) { x.disabled = false; }); });
                });
                btns.appendChild(b);
            });
        }
        root.loungeOffer = { show: show };
        return root.loungeOffer;
    }

    window.LoungeSettings = { mount: mount, card: card, clock: clock, offer: offer, table: table };
})();
