/* Складає запитання з фактів. Нічого не знає про екран і про розклад. */
(function (root) {
  const D = root.DATA, F = D.facts, BY = {};
  F.forEach(f => { BY[f.id] = f; });
  const GROUPS = D.groups.map(g => new Set(g));

  const hasImg = f => !!(f.img && root.IMG && root.IMG[f.id]);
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
    bio(f, r) {                             // упізнати за біографією (поле why)
      const w = near(f, F, 3, r, x => !share(x.name, f.why));
      return w && one(f, 'bio', 'Упізнай за біографією', f.why, { t: f.name, note: cap(f.text) }, w.map(x => ({ t: x.name, note: cap(x.text), id: x.id })), r);
    },
    face(f, r) {                            // портрет: програма вимагає впізнавати 54 особи
      const w = near(f, F, 3, r, x => x.portrait) || near(f, F, 3, r);
      return w && { ...one(f, 'face', 'Портрет', 'Хто це?', { t: f.name, note: cap(f.text) }, w.map(x => ({ t: x.name, note: cap(x.text), id: x.id })), r), img: f.id };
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
    look(f, r) {                            // що на зображенні: варіанти того самого виду
      const s = F.filter(x => x.kind === 'monument' && x.id !== f.id && x.vis === f.vis && x.name !== f.name && !grouped(f, x)).map(x => [Math.abs(x.theme - f.theme) + r() * 3, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      const w = shuffle(s.slice(0, 6), r).slice(0, 3);
      return w.length === 3 ? { ...one(f, 'look', "Пам'ятка", 'Що на зображенні?', { t: cap(f.name), note: cap(f.text) }, w.map(x => ({ t: cap(x.name), note: cap(x.text), id: x.id })), r), img: f.id } : null;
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
    /* три із семи: події певних років або пам'ятки одного місця */
    three(f, r, known) {
      let right, wrong, prompt, label = 'Обери три правильні відповіді';
      const item = (x, t, note) => ({ id: x.id, t, note });
      if (f.mon) {
        const pool = known ? MONS.filter(known) : MONS, place = !!f.mon.p, key = x => place ? x.mon.p : x.mon.a;
        const same = pool.filter(x => key(x) === key(f) && x.id !== f.id);
        if (same.length < 2) return null;
        right = [f, ...shuffle(same, r).slice(0, 2)];
        wrong = pool.filter(x => key(x) && key(x) !== key(f) && right.every(y => place ? placeOk(y, x) : sameCraft(y, x))).map(x => [Math.abs(x.theme - f.theme) + r() * 8, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 4);
        if (wrong.length < 4) return null;
        prompt = place ? `Які три пам'ятки розташовані тут: ${key(f)}?` : `Які три роботи створив цей автор: ${key(f)}?`;
        const t = x => `${x.mon.n} (${x.when})`, note = x => place ? cap(x.mon.p) : x.mon.a;
        right = right.map(x => item(x, t(x), note(x))); wrong = wrong.map(x => item(x, t(x), note(x)));
      } else {
        const ok = x => x.iv[0] > 0 && !(x.no || []).includes('seq'), pool = DATES.filter(x => ok(x) && (!known || known(x))), i = pool.indexOf(f);
        if (i < 0 || pool.length < 7) return null;
        const k = Math.max(0, Math.min(pool.length - 3, i - Math.floor(r() * 3)));
        right = pool.slice(k, k + 3);
        const a = Math.floor(Math.min(...right.map(x => x.iv[0]))), b = Math.floor(Math.max(...right.map(x => x.iv[1])));
        wrong = pool.filter(x => x.iv[1] < a || x.iv[0] >= b + 1).map(x => [Math.abs(RANK[x.id] - RANK[f.id]) + r() * 4, x]).sort((p, q) => p[0] - q[0]).map(x => x[1]).slice(0, 4);
        if (wrong.length < 4 || [...right, ...wrong].some((x, n, l) => l.some((y, m) => m > n && (grouped(x, y) || nameOf(x) === nameOf(y))))) return null;
        prompt = a === b ? `Які три події сталися ${a} року?` : `Які три події сталися в ${a}–${b} роках?`;
        const g = x => item(x, cap(nameOf(x)), dateNote(x)); right = right.map(g); wrong = wrong.map(g);
      }
      return { type: 'three', form: 'three', id: f.id, label, prompt, right: right.map(x => x.id), options: shuffle([...right.map(x => ({ ...x, ok: true })), ...wrong], r) };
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
    else if (f.kind === 'date') l = ['when', 'event', 'seq', f.iv[0] > 0 && !(f.no || []).includes('seq') && 'three', 'pair'].filter(Boolean);
    else if (f.kind === 'person') l = ['who', f.portrait && hasImg(f) && 'face', 'desc', f.bio && 'bio', 'pair'].filter(Boolean);
    else if (f.kind === 'term') l = ['term', 'def', 'pair'];
    else {
      const m = f.mon; l = [];
      if (m.d || /Євангеліє|Ізборник/.test(m.n) && m.q) l.push('what');
      if (m.p) l.push('place');
      if (m.a) l.push('author');
      if (m.whom) l.push('whom');
      if (m.epoch) l.push('epoch');
      if (hasImg(f)) l.splice(1, 0, 'look');
      const key = x => m.p ? x.mon && x.mon.p === m.p : x.mon && x.mon.a === m.a;
      if ((m.p || m.a) && F.filter(key).length >= 3) l.push('three');
      if (m.g !== 'find' && (m.p || m.a)) l.push('pair');
    }
    return l.filter(x => !(f.no || []).includes(x));
  }
  /* Наступне запитання про факт. turn - скільки разів його вже питали, known(x) - чи учень уже бачив факт x.
     Послідовність і пари складаємо лише з баченого: інакше учень вгадував би.
     Сюди ж пізніше додаються складені вручну завдання (D.tasks) і зображення. */
  function make(f, turn, known, simple, typed) {   // simple: лише одна відповідь із чотирьох; typed: де можна, учень пише відповідь сам
    const r = Math.random, l = formsOf(f).filter(x => !simple || !['seq', 'pair', 'three'].includes(x));
    for (let i = 0; i < l.length; i++) {
      const form = l[(turn + i) % l.length], t = typed && TYPED[form] && TYPED[form](f);
      const q = t || FORMS[form](f, r, known); if (q) return q;
    }
    return null;
  }

  /* ---- власна відповідь: рік цифрами або ім'я. Це справжнє пригадування: варіантів немає. ---- */
  const norm = s => s.toLowerCase().replace(/ё/g, 'е').replace(/ґ/g, 'г').replace(/[i]/g, 'і').replace(/[ʼ'’`]/g, '').replace(/["«»().,!?–—-]/g, ' ').replace(/\s+/g, ' ').trim();
  function yearOf(f) {                     // рік, якщо в даті він один: «1648», «22 червня 1941»; не для проміжків і давнини
    const m = String(f.when).match(/\d{3,4}/g);
    return m && m.length === 1 && !/н\. е\.|ст\.|тис/.test(f.when) ? m[0] : null;
  }
  const PEOPLE = F.filter(f => f.kind === 'person'), WORDS = {};
  const mainName = f => f.name.replace(/\s*\(.*?\)/g, '');
  PEOPLE.forEach(f => new Set(norm(mainName(f)).split(' ')).forEach(w => { WORDS[w] = (WORDS[w] || 0) + 1; }));
  function namesOf(f) {                     // що зарахувати: повне ім'я, слово, яке є лише в цієї особи, варіант у дужках
    if (/,| і /.test(f.name)) return null;
    const main = norm(mainName(f)), alt = (f.name.match(/\((.*?)\)/) || [])[1], out = new Set([main]);
    main.split(' ').filter(w => w.length > 2 && WORDS[w] === 1 && !/(ович|евич|івна)$/.test(w) || main.split(' ').length === 1).forEach(w => out.add(w));
    if (alt) { const a = norm(alt); out.add(a); out.add(a.split(' ').pop()); out.add(main.split(' ').pop() + ' ' + a); out.add(norm(f.name)); }
    return { accept: [...out], full: main.includes(' ') && [...out].every(x => x.includes(' ')) };
  }
  function lev(a, b) {
    const d = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
    return d[b.length];
  }
  function judge(q, text) {                 // 'ok' | 'bad'
    if (q.input === 'year') return (text.match(/\d+/) || [])[0] === q.year ? 'ok' : 'bad';
    const t = norm(text); if (!t) return 'bad';
    if (q.accept.includes(t)) return 'ok';
    const near = x => lev(t, x) <= (x.length >= 10 ? 2 : x.length >= 5 ? 1 : 0);
    if (!q.accept.some(near)) return 'bad';
    return OTHERS().some(([id, x]) => id !== q.id && (x === t || near(x))) ? 'bad' : 'ok';   // описку прощаємо, лише якщо вона не схожа на іншу особу
  }
  let others = null;
  const OTHERS = () => others || (others = PEOPLE.flatMap(f => { const n = namesOf(f); return n ? n.accept.map(x => [f.id, x]) : [[f.id, norm(mainName(f))]]; }));
  function typedName(f, form, label, prompt, img) {
    const n = namesOf(f); if (!n) return null;
    return { type: 'type', input: 'name', form, id: f.id, label, prompt, img, answer: f.name, note: cap(f.text), accept: n.accept,
      hint: n.full ? "Напиши ім'я та прізвище." : "Напиши ім'я або прізвище." };
  }
  const TYPED = {
    when: f => { const y = !f.dates && yearOf(f); return y && { type: 'type', input: 'year', form: 'when', id: f.id, label: 'У якому році це сталося?', prompt: cap(nameOf(f)), answer: f.when, year: y, note: cap(f.text), hint: 'Напиши рік цифрами.' }; },
    who: f => typedName(f, 'who', 'Про кого йдеться?', cap(descOf(f))),
    bio: f => typedName(f, 'bio', 'Упізнай за біографією', f.why),
    face: f => hasImg(f) ? typedName(f, 'face', 'Портрет', 'Хто це?', f.id) : null,
  };
  /* Пробний тест за будовою НМТ: 20 + 4 + 3 + 3 завдання, 54 бали. Складений із фактів тренажера, не офіційний. */
  function exam(r) {
    const used = new Set(), per = {}, out = [];
    const take = (pool, form, k) => {       // факт із теми, яка досі траплялася найрідше
      const l = shuffle(pool.filter(f => !used.has(f.id)), r).sort((a, b) => (per[a.theme] || 0) - (per[b.theme] || 0));
      for (const f of l) {
        const fr = typeof form === 'function' ? form(f) : form; if (!formsOf(f).includes(fr)) continue;
        const q = FORMS[fr](f, r); if (!q) continue;
        const ids = q.type === 'seq' ? q.right : q.type === 'three' ? q.options.map(x => x.id) : q.type === 'pairs' ? q.right.map(x => x.id) : [f.id];
        if (q.type !== 'pairs' && ids.some(i => used.has(i))) continue;
        ids.forEach(i => used.add(i)); per[f.theme] = (per[f.theme] || 0) + 1; return { ...q, part: k };
      }
      return null;
    };
    const kind = k => F.filter(f => f.kind === k), era = (a, b) => DATES.filter(f => f.theme >= a && f.theme <= b && f.iv[0] > 0);
    const mix = (...l) => () => l[Math.floor(r() * l.length)], pics = F.some(hasImg);
    const seq = [[3, 10], [11, 20], [21, 32]].map(e => take(era(...e), 'seq', 3)), three = [[3, 12], [13, 23], [24, 32]].map(e => take(era(...e), 'three', 4));
    const pairs = [take(DATES.filter(f => f.iv[0] > 0), 'pair', 2), take(kind('person'), 'pair', 2), take(kind('term'), 'pair', 2), take(MONS, 'pair', 2)];
    const one = [];
    const add = (n, pool, form) => { for (let i = 0; i < n; i++) one.push(take(pool, form, 1)); };
    add(5, DATES, mix('when', 'event')); add(3, kind('person'), pics ? 'face' : 'who'); add(2, F.filter(f => f.bio), 'bio'); add(2, kind('person'), mix('who', 'desc'));
    add(5, kind('term'), mix('term', 'def')); add(3, MONS, pics ? 'look' : f => formsOf(f)[0]);
    out.push(...one.filter(Boolean).sort((a, b) => BY[a.id].theme - BY[b.id].theme), ...pairs, ...seq, ...three);
    return out.filter(Boolean);
  }
  /* Бали за правилами НМТ 2026 */
  function points(q, a) {
    if (!a) return 0;
    if (q.type === 'one') return a.pick != null && q.options[a.pick].ok ? 1 : 0;
    if (q.type === 'pairs') return q.left.filter(x => a.pairs[x.id] === x.id).length;
    if (q.type === 'three') return q.right.filter(i => a.set.includes(i)).length;
    const ok = q.right.map((x, i) => a.order[i] === x);
    return ok.every(Boolean) ? 3 : ok[0] && ok[3] ? 2 : ok[0] || ok[3] ? 1 : 0;
  }
  const worth = q => ({ one: 1, pairs: 4, seq: 3, three: 3 })[q.type];
  const SCALE = [100, 105, 110, 115, 120, 125, 130, 132, 134, 136, 138, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 154, 156, 158, 160, 163, 166, 168, 169, 170, 172, 173, 175, 177, 179, 181, 183, 185, 188, 191, 194, 197, 200];
  const scale = n => n < 9 ? null : SCALE[n - 9];   // 9 балів - 100, 54 - 200; менше 9 - не складено
  root.Q = { TYPED, judge, namesOf, yearOf, exam, points, worth, scale, hasImg, dot, BY, FORMS, DATES, formsOf, make, cap, nameOf, descOf, compatible, share, apart, shuffle };
})(typeof window === 'undefined' ? this : window);
