/* Складає запитання з фактів. Нічого не знає про екран і про розклад. */
(function (root) {
  const D = root.DATA, F = D.facts, BY = {};
  F.forEach(f => { BY[f.id] = f; });
  const GROUPS = D.groups.map(g => new Set(g));

  const cap = s => s.replace(/^[«"(]*[а-яіїєґ]/, c => c.toUpperCase());
  const descOf = f => f.desc || f.text;
  const nameOf = f => f.label || f.name;
  const shuffle = (a, r) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Чи видає один текст другий: спільна основа помітного слова
  const COMMON = new Set('украї держа війсь козац народ радян росій захід вікон перш друга новий велик історі голов систе політ руськ місто битва церкв газет спілк'.split(' '));
  const stems = s => (s.toLowerCase().match(/[а-яіїєґ'’]+/g) || []).filter(w => w.length > 4).map(w => w.slice(0, 5)).filter(w => !COMMON.has(w));
  const memo = {};
  const stemSet = s => memo[s] || (memo[s] = new Set(stems(s)));
  const share = (a, b) => { const B = stemSet(b); for (const w of stemSet(a)) if (B.has(w)) return true; return false; };

  const grouped = (a, b) => GROUPS.some(g => g.has(a.id) && g.has(b.id));
  const apart = (a, b) => a.iv[1] < b.iv[0] || b.iv[1] < a.iv[0];
  function compatible(a, b) {              // чи можна поставити b хибним варіантом до a
    if (a.id === b.id || a.kind !== b.kind || grouped(a, b)) return false;
    if (a.kind === 'date') return apart(a, b) && nameOf(a) !== nameOf(b);
    if (a.kind === 'person' && !!a.fem !== !!b.fem) return false;
    if (b.custom) return false;
    return !share(a.name, descOf(b)) && !share(b.name, descOf(a));
  }

  const DATES = F.filter(f => f.kind === 'date').sort((a, b) => a.iv[0] - b.iv[0] || a.sort - b.sort);
  const RANK = {}; DATES.forEach((f, i) => { RANK[f.id] = i; });
  const isRange = f => /–/.test(f.when);
  function distance(a, b) {                // що менше, то ближча доба і схожіший вигляд
    if (a.kind === 'date') return Math.abs(RANK[a.id] - RANK[b.id]) + (isRange(a) !== isRange(b) ? 12 : 0);
    let d = Math.abs(a.theme - b.theme);
    if (a.kind === 'term' && a.cat !== b.cat) d += 14;
    if (a.tat && !b.tat) d += 60;
    if (!a.tat && b.tat) d += 8;
    return d;
  }
  function near(f, pool, n, r, ok) {       // n сумісних між собою фактів, найближчих за добою
    const c = pool.filter(x => compatible(f, x) && (!ok || ok(x))).map(x => [distance(f, x) + r() * 3, x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
    const head = shuffle(c.slice(0, n + 4), r).concat(c.slice(n + 4)), out = [];
    for (const x of head) { if (out.length === n) break; if (out.every(o => descOf(o) !== descOf(x) && (!ok || !ok.pair || ok.pair(o, x)))) out.push(x); }
    return out.length === n ? out : null;
  }

  const dot = t => cap(t).replace(/\.?$/, '. ');   // «XII ст.» уже має крапку
  const dateNote = f => dot(f.when) + cap(f.text);
  const eventNote = f => `${cap(nameOf(f))}: ${f.text}`;
  const one = (f, form, label, prompt, right, wrong, r, sub) => ({
    type: 'one', form, id: f.id, label, prompt, sub,
    options: shuffle([{ ...right, ok: true }, ...wrong], r)
  });

  /* ---- пам'ятки ---- */
  const MONS = F.filter(f => f.mon);
  const monTitle = f => f.mon.n;
  const full = f => `${f.name} (${f.when})`;
  const PLACES = MONS.filter(f => f.mon.p), AUTHORS = MONS.filter(f => f.mon.a);
  function placeOk(f, x) {
    const a = f.mon, b = x.mon;
    if (a.p === b.p || (a.g || '') !== (b.g || '') && (a.g === 'find' || b.g === 'find')) return false;
    if ((a.nop || []).includes(b.p) || (b.nop || []).includes(a.p)) return false;
    return !share(a.n, b.p);
  }
  function uniq(list, key) { const s = new Set(); return list.filter(x => !s.has(key(x)) && s.add(key(x))); }
  function nearMon(f, pool, key, ok, n, r) {
    const c = uniq(pool.filter(x => x.id !== f.id && key(x) !== key(f) && ok(f, x)).map(x => [Math.abs(x.theme - f.theme) + r() * 2, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]), key);
    return c.length < n ? null : shuffle(c.slice(0, n + 2), r).slice(0, n);
  }
  const sameCraft = (f, x) => f.mon.g === x.mon.g && x.mon.a.split(' ').pop() !== f.mon.a.split(' ').pop();

  const FORMS = {
    /* дати */
    when(f, r) {
      if (f.dates) return one(f, 'when', 'Коли це сталося?', cap(nameOf(f)), { t: f.when, note: cap(f.text) }, f.dates.map(d => ({ t: d[0], note: cap(d[1]) })), r);
      const ok = () => true; ok.pair = (a, b) => a.when !== b.when;
      const w = near(f, DATES, 3, r, ok);
      return w && one(f, 'when', 'Коли це сталося?', cap(nameOf(f)), { t: f.when, note: cap(f.text) }, w.map(x => ({ t: x.when, note: eventNote(x), id: x.id })), r);
    },
    event(f, r) {
      const ok = () => true; ok.pair = (a, b) => nameOf(a) !== nameOf(b);
      const w = near(f, DATES, 3, r, ok);
      return w && one(f, 'event', 'Яка подія відповідає цій даті?', cap(f.when), { t: cap(nameOf(f)), note: cap(f.text) }, w.map(x => ({ t: cap(nameOf(x)), note: dateNote(x), id: x.id })), r);
    },
    /* особи */
    who(f, r) {
      const w = near(f, F, 3, r);
      return w && one(f, 'who', 'Про кого йдеться?', cap(descOf(f)), { t: f.name, note: cap(f.text) }, w.map(x => ({ t: x.name, note: cap(x.text), id: x.id })), r);
    },
    desc(f, r) {
      const w = near(f, F, 3, r);
      return w && one(f, 'desc', 'Який опис правильний?', f.name, { t: cap(descOf(f)), note: 'Так, це ' + f.name }, w.map(x => ({ t: cap(descOf(x)), note: 'Це ' + x.name, id: x.id })), r);
    },
    custom(f, r) {
      const c = f.custom;
      return one(f, 'custom', c.label, c.prompt, { t: c.ok, note: cap(f.text) }, c.bad.map(b => ({ t: b[0], note: b[1] })), r);
    },
    /* поняття */
    term(f, r) {
      const w = near(f, F, 3, r);
      return w && one(f, 'term', 'Яке поняття описано?', cap(descOf(f)), { t: cap(f.name), note: cap(f.text) }, w.map(x => ({ t: cap(x.name), note: cap(x.text), id: x.id })), r);
    },
    def(f, r) {
      const w = near(f, F, 3, r);
      return w && one(f, 'def', 'Що означає це поняття?', cap(f.name), { t: cap(descOf(f)), note: 'Так, це ' + f.name }, w.map(x => ({ t: cap(descOf(x)), note: 'Це ' + x.name, id: x.id })), r);
    },
    /* пам'ятки */
    place(f, r) {
      const w = nearMon(f, PLACES, x => x.mon.p, placeOk, 3, r), find = f.mon.g === 'find';
      return w && one(f, 'place', find ? 'Де це знайдено?' : "Де ця пам'ятка?", f.mon.n, { t: cap(f.mon.p), note: cap(f.text) }, w.map(x => ({ t: cap(x.mon.p), note: full(x), id: x.id })), r, f.when);
    },
    author(f, r) {
      const w = nearMon(f, AUTHORS, x => x.mon.a, sameCraft, 3, r);
      return w && one(f, 'author', f.mon.q || (f.mon.g === 'arch' ? 'Хто архітектор?' : 'Хто автор?'), f.mon.n, { t: f.mon.a, note: cap(f.text) }, w.map(x => ({ t: x.mon.a, note: full(x), id: x.id })), r, f.when);
    },
    what(f, r) {
      const w = shuffle(f.mon.bad, r).slice(0, 3).map(i => BY[i] ? { t: monTitle(BY[i]), note: cap(BY[i].text), id: i } : { t: cap(D.extra[i][0]), note: cap(D.extra[i][1]) });
      return one(f, 'what', f.mon.q ? 'Обери правильну книгу' : "Яку пам'ятку описано?", f.mon.q || cap(f.mon.d), { t: monTitle(f), note: cap(f.text) }, w, r);
    },
    whom(f, r) {
      const w = shuffle(f.mon.bad, r).slice(0, 3).map(i => ({ t: BY[i].name, note: cap(BY[i].text), id: i }));
      return one(f, 'whom', f.mon.q, f.mon.n, { t: BY[f.mon.whom].name, note: cap(f.text) }, w, r, f.when);
    },
    epoch(f, r) {
      const w = ['02t01', '02t02', '02t06'].map(i => ({ t: cap(BY[i].name), note: cap(BY[i].text), id: i }));
      return one(f, 'epoch', 'До якого періоду належить?', f.mon.n, { t: cap(f.when), note: cap(f.text) }, w, r);
    },
    /* послідовність: чотири події, проміжки яких не перетинаються */
    seq(f, r, known) {
      const ok = x => !(x.no || []).includes('seq'); ok.pair = compatible;
      const w = near(f, known ? DATES.filter(known) : DATES, 3, r, ok);
      if (!w) return null;
      const right = [f, ...w].sort((a, b) => a.iv[0] - b.iv[0]);
      let items = shuffle(right, r); if (items.every((x, i) => x === right[i])) items = items.reverse();
      return { type: 'seq', form: 'seq', id: f.id, label: 'Розстав події за часом', items: items.map(x => ({ id: x.id, t: cap(nameOf(x)), when: x.when })), right: right.map(x => x.id) };
    },
    /* логічні пари: чотири до п'яти */
    pair(f, r, known) {
      const ok = x => !(x.no || []).includes('pair'); ok.pair = compatible;
      let w, left, right, label;
      if (f.mon) {
        const place = !!f.mon.p, pool = (place ? PLACES : AUTHORS), key = x => place ? x.mon.p : x.mon.a;
        const good = (a, b) => place ? placeOk(a, b) : sameCraft(a, b);
        const pick = (from, have, n) => {
          const c = from.filter(x => x.id !== f.id).map(x => [Math.abs(x.theme - f.theme) + r() * 5, x]).sort((a, b) => a[0] - b[0]), out = [];
          for (const [, x] of c) { if (out.length < n && [...have, ...out].every(a => a.id !== x.id && key(a) !== key(x) && a.mon.n !== x.mon.n && good(a, x))) out.push(x); }
          return out.length === n ? out : null;
        };
        w = pick(known ? pool.filter(known) : pool, [f], 3); if (!w) return null;
        const extra = pick(pool, [f, ...w], 1); if (!extra) return null;
        left = x => `${x.mon.n} (${x.when})`; right = x => cap(key(x)); label = place ? "Добери місце до пам'ятки" : 'Добери автора до твору';
        w = w.concat(extra);
      } else {
        const a = near(f, known ? F.filter(known) : F, 3, r, ok); if (!a) return null;
        const free = x => ok(x) && a.every(y => compatible(x, y)), b = near(f, F, 1, r, free); if (!b) return null;
        w = a.concat(b);
        left = f.kind === 'date' ? x => cap(x.when) : x => cap(x.name);
        right = f.kind === 'date' ? x => cap(nameOf(x)) : x => cap(descOf(x));
        label = f.kind === 'date' ? 'Добери подію до дати' : f.kind === 'person' ? 'Добери опис до особи' : 'Добери значення до поняття';
      }
      const four = shuffle([f, ...w.slice(0, 3)], r), extra = w[3];
      return { type: 'pairs', form: 'pair', id: f.id, label, left: four.map(x => ({ id: x.id, t: left(x) })), right: shuffle([...four, extra], r).map(x => ({ id: x.id, t: right(x), name: left(x) })), extra: extra.id };
    }
  };

  function formsOf(f) {
    let l;
    if (f.custom) l = ['custom'];
    else if (f.kind === 'date') l = ['when', 'event', 'seq', 'pair'];
    else if (f.kind === 'person') l = ['who', 'desc', 'pair'];
    else if (f.kind === 'term') l = ['term', 'def', 'pair'];
    else {
      const m = f.mon; l = [];
      if (m.d || /Євангеліє|Ізборник/.test(m.n) && m.q) l.push('what');
      if (m.p) l.push('place');
      if (m.a) l.push('author');
      if (m.whom) l.push('whom');
      if (m.epoch) l.push('epoch');
      if (m.g !== 'find' && (m.p || m.a)) l.push('pair');
    }
    return l.filter(x => !(f.no || []).includes(x));
  }
  /* Наступне запитання про факт. turn - скільки разів його вже питали, known(x) - чи учень уже бачив факт x.
     Послідовність і пари складаємо лише з баченого: інакше учень вгадував би.
     Сюди ж пізніше додаються складені вручну завдання (D.tasks) і зображення. */
  function make(f, turn, known, r) {
    r = r || Math.random;
    const l = formsOf(f);
    for (let i = 0; i < l.length; i++) { const q = FORMS[l[(turn + i) % l.length]](f, r, known); if (q) return q; }
    return null;
  }
  root.Q = { dot, BY, FORMS, DATES, formsOf, make, cap, nameOf, descOf, compatible, share, apart, shuffle };
})(typeof window === 'undefined' ? this : window);
