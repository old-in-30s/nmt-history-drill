/* Екрани тренажера. Запитання складає questions.js, дні рахує schedule.js. */
(function () {
  const D = window.DATA, F = D.facts, BY = Q.BY, root = document.getElementById('app');
  const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const KINDS = [['date', 'Дати'], ['person', 'Особи'], ['term', 'Поняття'], ['monument', "Пам'ятки"]];
  const cap = Q.cap;

  /* ---------- час: на цьому комп'ютері для перевірки можна додати ?day=1 (завтра) ---------- */
  const shift = LOCAL ? parseInt(new URLSearchParams(location.search).get('day') || '0', 10) || 0 : 0;
  const today = () => S.dayOf(new Date(Date.now() + shift * 864e5));
  const MON = 'січня лютого березня квітня травня червня липня серпня вересня жовтня листопада грудня'.split(' ');
  const dayName = d => { const k = d - today(); if (k <= 0) return 'сьогодні'; if (k === 1) return 'завтра'; const t = new Date(d * 864e5); return `${t.getUTCDate()} ${MON[t.getUTCMonth()]}`; };
  const word = (n, a, b, c) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x >= 2 && x <= 4 && (y < 12 || y > 14) ? b : c; };
  const nFacts = n => `${n} ${word(n, 'факт', 'факти', 'фактів')}`;

  /* ---------- збереження ---------- */
  const KEY = 'nmt-progress';
  let canSave = true, live = null;          // live - поточне запитання на екрані
  const blank = () => ({ v: 1, seen: false, p: {}, ses: null, done: {}, first: 0, ex: null, exr: null, exams: [], time: {} });
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1 && s.p) return Object.assign(blank(), s); } catch (e) { /* зіпсований запис */ }
    return blank();
  }
  let st = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); canSave = true; } catch (e) { canSave = false; } }
  try { localStorage.setItem('nmt-test', '1'); localStorage.removeItem('nmt-test'); } catch (e) { canSave = false; }
  window.addEventListener('storage', e => { if (e.key === KEY) { st = load(); live = null; render(); } });
  const look = () => document.documentElement.dataset.theme;
  function setLook(v) {
    document.documentElement.dataset.theme = v;
    document.querySelector('meta[name=theme-color]').content = v === 'light' ? '#f4efe7' : '#1d1916';
    try { localStorage.setItem('nmt-look', v); } catch (e) { canSave = false; }
  }

  /* ---------- складання сторінки ---------- */
  function h(tag, props, ...kids) {
    const [name, ...cls] = tag.split('.'), el = document.createElement(name);
    if (cls.length) el.className = cls.join(' ');
    for (const k in props || {}) {
      const v = props[k]; if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.style.cssText = v;
      else if (k in el) el[k] = v; else el.setAttribute(k, v);
    }
    kids.flat(9).forEach(c => { if (c != null && c !== false) el.append(c); });
    return el;
  }
  const btn = (cls, text, onclick, more) => h('button' + (cls ? '.' + cls : ''), { type: 'button', onclick, ...more }, text);
  const say = t => h('p.say', null, t);
  const title = t => h('h1', { tabIndex: -1 }, t);
  function show(top, body, foot, stay) {    // stay: той самий екран, не прокручувати
    const y = window.scrollY;
    root.replaceChildren(h('main.screen', null, top, h('div.body', null, body, h('p.sign', null, 'NMT History Drill by old_in_30s')), foot && h('div.foot', null, foot)));
    if (stay) return window.scrollTo(0, y);
    window.scrollTo(0, 0); const t = root.querySelector('[tabindex="-1"]'); if (t) t.focus({ preventScroll: true });
  }
  const go = name => { if (location.hash === '#' + name) render(); else location.hash = name; };
  const backTo = (name, text) => h('div.top', null, btn('back', '← ' + (text || 'Головна'), () => go(name)));

  /* ---------- підрахунки ---------- */
  const started = f => !!st.p[f.id];
  const learned = f => S.isLearned(st.p[f.id]);
  const ofTheme = n => F.filter(f => f.theme === n);
  const stat = list => ({ all: list.length, learned: list.filter(learned).length, started: list.filter(started).length });
  const planNow = () => S.plan(F, st.p, today(), st.first);
  const unfinished = () => st.ses && st.ses.day === today() && st.ses.i < st.ses.q.length;
  function nextDays() {                     // [[день, скільки фактів], ...]
    const m = {}; Object.values(st.p).forEach(p => { const d = Math.max(p.d, today() + 1); m[d] = (m[d] || 0) + 1; });
    return Object.keys(m).map(Number).sort((a, b) => a - b).map(d => [d, m[d]]);
  }
  const weave = () => h('div.block.strip', null, weaveBars(), h('p', null, 'Кожна смужка – одна з 32 тем. Вона росте, коли ти засвоюєш факти теми.'));
  const weaveBars = () => h('div.weave', { 'aria-hidden': 'true' }, D.themes.map((_, i) => { const s = stat(ofTheme(i + 1)); return h('i', { style: `--p:${Math.round((s.learned + (s.started - s.learned) * .35) / s.all * 100)}%` }); }));

  /* ---------- інструкція і головна ---------- */
  const screens = {};
  const STEPS = [['Щодня тисни «Почати»', 'Тренажер сам вирішить, що повторити, а що вивчити.'], ['Займайся 25 хвилин', 'Спершу згадай відповідь, потім обери варіант.'], ['Не бійся помилятися', 'Забуте питатиму частіше, засвоєне – рідше.']];
  screens.how = () => show(h('div.top'), [title('Як це працює'), say('Прочитай три пункти й тисни кнопку внизу.'), h('ol.steps', null, STEPS.map(s => h('li', null, h('b', null, s[0]), h('span', null, s[1]))))],
    btn('main', 'Зрозуміло', () => { st.seen = true; save(); go('home'); }));

  screens.home = () => {
    const s = stat(F), pl = planNow(), open = unfinished(), nothing = !open && !pl.rep.length && !pl.fresh.length;
    const links = h('nav.links', { 'aria-label': 'Розділи' },
      [['chrono', 'Моя хронологія', `${Q.DATES.length} дат`], ['map', 'Мої теми', `32 теми, ${s.all} фактів`], ['exam', 'Пробний НМТ', st.ex ? 'тест триває' : st.exams.length ? `найкращий: ${Math.max(...st.exams.map(x => x[1]))} із 54` : '30 завдань'], ['settings', 'Налаштування', '']].map(l => btn('', [h('b', null, l[1]), h('span', null, l[2])], () => go(l[0]))));
    const head = h('div.top', null, h('span.say', null, 'NMT History Drill'));
    const warn = !canSave && h('p.note.warn', null, 'Цей браузер не зберігає прогрес. Відкрий тренажер у звичайному вікні, не в приватному.');
    if ((st.done[today()] && !open) || nothing) {
      const n = nextDays()[0];
      return show(head, [title('На сьогодні все'), say((st.time[today()] ? spentToday() + ' ' : '') + (n ? `Наступне заняття ${dayName(n[0])}: повторимо ${nFacts(n[1])}.` : 'Усе повторено.')), weave(), warn, links],
        [btn('main', 'Погортати хронологію', () => go('chrono')), !nothing && btn('quiet', 'Хочу позайматися ще', start)]);
    }
    const left = open ? st.ses.q.slice(st.ses.i) : null;
    const rep = open ? left.filter(x => x.k !== 'new').length : pl.rep.length, fresh = open ? left.length - rep : pl.fresh.length;
    show(head, [title(open ? 'Заняття не закінчено' : 'Заняття на сьогодні'), say(open ? 'Тисни «Продовжити»: почнемо з того самого місця.' : 'Тисни «Почати» і займайся 25 хвилин.'),
      h('div.today', null, h('div', null, h('b', null, String(rep)), h('span', null, 'повторити')), h('div', null, h('b', null, String(fresh)), h('span', null, word(fresh, 'новий факт', 'нові факти', 'нових фактів')))), weave(), warn, links],
      btn('main', open ? 'Продовжити' : 'Почати', start));
  };

  /* ---------- заняття ---------- */
  function start() {
    if (!unfinished()) { st.ses = { day: today(), q: S.queue(planNow(), Math.random), i: 0, ok: 0, bad: [], sec: 0 }; save(); }
    live = null; go('lesson');
  }
  function nextItem() {
    const s = st.ses;
    if (live && live.answered) { const read = Math.min(60, (Date.now() - live.answered) / 1000); s.sec += read; st.time[today()] = (st.time[today()] || 0) + read; save(); }   // читання пояснень теж заняття
    if (s.sec > S.SECONDS * 1.1) { s.q = s.q.slice(0, s.i).concat(s.q.slice(s.i).filter(x => x.k === 'again').slice(0, 5)); save(); }   // час вийшов: лишаємо до п'яти незакритих помилок
    if (s.i >= s.q.length) { live = null; st.done[today()] = 1; save(); return go('finish'); }
    const item = s.q[s.i], f = BY[item.id];
    live = { item, f, step: 'card', t: Date.now() };
    if (item.k !== 'new' || started(f)) makeQuestion();
    lesson();
  }
  function makeQuestion() {
    const p = st.p[live.f.id];
    const k = live.item.k, late = [3, 4, 5].includes(new Date().getMonth());   // квітень-червень: більше вигляду НМТ
    const typed = k === 'rep' && !!p && p.s >= 1 && !(late && p.n % 2);            // після першого успіху - пишемо відповідь самі
    live.q = Q.make(live.f, p ? p.n : 0, x => started(x) || x.id === live.f.id, k === 'again' || k === 'soon', typed);
    live.step = live.q.type === 'one' ? 'recall' : live.q.type;
    Object.assign(live, emptyAnswer());
  }
  // results: [[id, 'ok' | 'bad'], ...]; у послідовності й парах відповідь стосується кількох фактів
  function record(results) {
    const s = st.ses, day = today(), main = live.f.id, before = [];
    live.step = 'result'; live.good = results.every(r => r[1] === 'ok');
    const spent = Math.min(live.item.k === 'new' ? 150 : 90, (Date.now() - live.t) / 1000);   // довша пауза - учень відволікся, її не рахуємо
    s.sec += spent; st.time[day] = (st.time[day] || 0) + spent; s.i++; live.answered = Date.now();
    const waiting = id => s.q.slice(s.i).find(x => x.id === id);
    for (const [id, res] of results) {
      const w = waiting(id), kind = id === main ? live.item.k : w && w.k === 'again' ? 'again' : 'rep';
      if (id !== main && res === 'ok' && (!w || w.k !== 'rep')) continue;         // супутній факт зараховуємо, лише коли його й так мали питати
      before.push([id, st.p[id]]);
      st.p[id] = S.answer(st.p[id], kind, res, day);
      if (w) s.q = s.q.filter((x, i) => i < s.i || x.id !== id);
      if (res === 'bad') { s.back = s.back || {}; s.back[id] = (s.back[id] || 0) + 1; if (s.back[id] <= 2) { S.comeBack(s.q, s.i, id); if (id === main) live.returns = true; } if (!s.bad.includes(id)) s.bad.push(id); }
    }
    live.before = before;
    if (live.item.k === 'new' && live.good && !s.q.slice(s.i).some(x => x.id === main)) s.q.splice(Math.min(s.q.length, s.i + SOON), 0, { id: main, k: 'soon' });   // ще раз за кілька хвилин
    if (live.good) s.ok++;
    if (s.i >= s.q.length) st.done[day] = 1;
    save();
  }
  function guessed() {
    live.before.forEach(([id, p]) => { st.p[id] = S.answer(p, 'rep', 'guess', today()); });
    st.ses.ok--; live.guess = true; save(); lesson(); 
  }
  /* ---------- дошка відповідей і розбір: спільні для заняття і пробного тесту ---------- */
  const MANY = { seq: 4, pairs: 4, three: 3 }, SOON = 10;   // SOON: через скільки запитань ще раз спитати новий факт            // скільки відповідей треба дати
  const emptyAnswer = () => ({ pick: null, order: [], pairs: {}, at: 0, set: [], typed: '' });
  const filled = (q, a) => q.type === 'one' ? +(a.pick != null) : q.type === 'seq' ? a.order.length : q.type === 'three' ? a.set.length : Object.keys(a.pairs).length;
  const credit = f => `Зображення: ${f.img[0] || 'автора не вказано'}, ${f.img[1] === 'Public domain' ? 'суспільне надбання' : f.img[1]}`;
  function pic(f, alt, withCredit) {
    const [w, ht, data] = window.IMG[f.id];
    return h('figure.pic', null, h('img', { src: 'data:image/webp;base64,' + data, width: w, height: ht, alt: alt || 'Зображення до запитання' }), withCredit && h('figcaption', null, h('a', { href: f.img[2], target: '_blank', rel: 'noopener' }, credit(f))));
  }
  function testImg(q, name, big) {
    const d = window.TESTS[q.test].img[name], src = 'data:image/webp;base64,' + d[2], im = h('img.ti', { src, width: d[0], height: d[1], alt: 'Зображення до завдання' });
    if (!big) return im;
    return h('button.zoom', { type: 'button', 'aria-label': 'Збільшити зображення', onclick: () => {
      const box = h('dialog.full', { onclick: () => box.close(), onclose: () => box.remove() }, h('p', null, 'Торкнись, щоб закрити'), h('img', { src, alt: '' })); document.body.append(box); box.showModal();
    } }, im);
  }
  const inner = (q, o) => [o.img && testImg(q, o.img), o.t && h('span', null, o.t)];
  const LABEL = { one: 'Одна правильна відповідь', pairs: 'Логічні пари', seq: 'Послідовність', three: 'Три правильні відповіді із семи' };
  function heading(q, a, focus, withCredit) {
    if (q.test) {
      const last = q.body.map(b => b.p && !b.q).lastIndexOf(true);
      return [h('div.ask.long.off', null, h('p.tag', null, LABEL[q.type]), q.body.map((b, i) => b.img ? testImg(q, b.img, true) : b.q ? h('blockquote', null, b.p) : i === last ? (focus ? title(b.p) : h('h1', null, b.p)) : h('p', null, b.p))),
        q.type === 'pairs' && a && !withCredit && focus !== false && h('div.ask.long', null, h('h1', null, q.left[a.at].t))];
    }
    const head = (big, cls) => h('div.ask' + (cls || ''), null, h('p.tag', null, q.type === 'seq' ? 'Послідовність' : q.label), big);
    const t = x => focus ? title(x) : h('h1', null, x);
    if (q.type === 'seq') return head(t(q.label));
    if (q.type === 'pairs') return [head([]), h('div.ask' + (BY[q.id].kind === 'date' ? '.date' : ''), null, t(q.left[a.at].t))];
    const img = q.img && (Q.hasImg(BY[q.img]) ? pic(BY[q.img], null, withCredit) : h('p.note.warn', null, 'Зображення завантажується. Якщо воно не з\'являється, перевір інтернет.'));
    return head([t(q.prompt), q.sub && h('p.sub', null, cap(q.sub)), img], q.form === 'event' ? '.date' : q.prompt.length > 70 ? '.long' : '');
  }
  function board(q, a, again) {             // а - відповідь учня, again - перемалювати екран
    if (q.type === 'one') return [say('Торкнись правильного варіанта.'), h('div.options', null, q.options.map((o, i) => btn('opt' + (a.pick === i ? '.picked' : ''), q.test ? inner(q, o) : o.t, () => { a.pick = i; again(); }, { 'aria-pressed': String(a.pick === i) })))];
    const row = (on, mark, text, click) => btn('opt.row' + (on ? '.picked' : ''), [h('span.num', null, mark), h('div', null, text)], () => { click(); again(); }, { 'aria-pressed': String(on) });
    if (q.type === 'seq') return [say('Торкайся подій від найдавнішої до найновішої.'), h('div.options', null, q.items.map(x => { const k = a.order.indexOf(x.id); return row(k >= 0, k >= 0 ? String(k + 1) : '', q.test ? inner(q, x) : x.t, () => { if (k >= 0) a.order.splice(k); else a.order.push(x.id); }); }))];
    if (q.type === 'three') return [say('Торкнись трьох відповідей. Щоб зняти вибір, торкнись ще раз.'), h('div.options', null, q.options.map(x => { const on = a.set.includes(x.id); return row(on, on ? '✓' : '', q.test ? inner(q, x) : x.t, () => { if (on) a.set = a.set.filter(i => i !== x.id); else if (a.set.length < 3) a.set.push(x.id); }); }))];
    const m = a.pairs, done = q.left.every(x => m[x.id]), cur = q.left[a.at];
    return [h('div.slots', { role: 'group', 'aria-label': 'Пари' }, q.left.map((x, i) => btn((m[x.id] ? 'set' : 'un') + (i === a.at ? '.now' : ''), i + 1 + (m[x.id] ? ' ✓' : ''), () => { a.at = i; again(); }, { 'aria-label': `Пара ${i + 1}: ${x.t}` }))),
      say(done ? 'Усі пари складено. Перевір або зміни.' : 'Торкнись того, що сюди підходить. Один варіант зайвий.'),
      h('div.options', null, q.right.map(x => { const k = q.left.findIndex(l => m[l.id] === x.id); return row(k >= 0, k >= 0 ? String(k + 1) : '', x.t, () => { for (const i in m) if (m[i] === x.id) delete m[i]; m[cur.id] = x.id; const free = q.left.findIndex(l => !m[l.id]); if (free >= 0) a.at = free; }); }))];
  }
  function results(q, a) {                  // [[факт, 'ok' | 'bad'], ...]
    if (q.type === 'one') return [[q.id, a.pick != null && q.options[a.pick].ok ? 'ok' : 'bad']];
    if (q.type === 'seq') return q.right.map((id, i) => [id, a.order[i] === id ? 'ok' : 'bad']);
    if (q.type === 'three') return q.options.filter(x => x.ok || a.set.includes(x.id)).map(x => [x.id, x.ok && a.set.includes(x.id) ? 'ok' : 'bad']);
    return q.left.map(x => [x.id, a.pairs[x.id] === x.id ? 'ok' : 'bad']);
  }
  function review(q, a) {
    if (q.type === 'type') {
      const mine = (a.typed || '').trim(), good = mine && Q.judge(q, mine) === 'ok', exact = good && mine.toLowerCase() === String(q.answer).toLowerCase();
      return [heading(q, a, false, true), h('div.options', null,
        h('div.opt.good', null, h('em', null, '✓ Правильна відповідь'), h('strong', null, cap(q.answer)), q.note !== q.prompt && h('small', null, q.note)),
        !good && h('div.opt.bad', null, h('em', null, mine ? '✗ Твоя відповідь' : "✗ Ти не згадав"), mine && h('strong', null, mine)),
        good && !exact && q.input === 'name' && h('p.src', null, 'Твоя відповідь: ' + mine + '. Зараховано; пишеться так, як вище.'))];
    }
    if (q.type === 'one') return [heading(q, a, false, true), h('div.options', null, q.options.map((o, i) => { const mine = i === a.pick; return h('div.opt' + (o.ok ? '.good' : mine ? '.bad' : ''), null, (o.ok || mine) && h('em', null, o.ok ? '✓ Правильна відповідь' : '✗ Твоя відповідь'), q.test ? inner(q, o) : h('strong', null, o.t), !q.test && h('small', null, o.note)); }))];
    if (q.type === 'three') return [heading(q, a), h('div.options', null, q.options.map(o => { const mine = a.set.includes(o.id); return h('div.opt' + (o.ok ? mine ? '.good' : '.miss' : mine ? '.bad' : ''), null, (o.ok || mine) && h('em', null, o.ok ? mine ? '✓ Правильно' : '✓ Правильна, але не обрана' : '✗ Твоя відповідь'), q.test ? inner(q, o) : h('strong', null, o.t), !q.test && h('small', null, o.note)); }))];
    if (q.type === 'seq') return [q.test && heading(q, a, false), h('p.tag', null, 'Правильний порядок'), h('div.options', null, q.right.map((id, i) => {
      const at = a.order.indexOf(id), ok = at === i, x = q.test ? null : BY[id];
      return h('div.opt.row.' + (ok ? 'good' : 'bad'), null, h('span.num', null, String(i + 1)), h('div', null, x ? [h('span.yr', null, cap(x.when)), h('strong', null, cap(Q.nameOf(x)))] : inner(q, q.items.find(y => y.id === id)), !ok && h('em', null, at < 0 ? '✗ Місце не обрано' : `✗ У твоїй відповіді: місце ${at + 1}`), x && h('small', null, cap(x.text))));
    }))];
    const extra = q.right.find(x => x.id === q.extra), find = id => (q.right.find(x => x.id === id) || {}).t;
    return [q.test && heading(q, a, false), h('p.tag', null, 'Правильні пари'), h('div.options', null, q.left.map(l => {
      const ok = a.pairs[l.id] === l.id;
      return h('div.opt.' + (ok ? 'good' : 'bad'), null, h('strong', null, l.t), find(l.id), !ok && h('small', null, '✗ Твоя відповідь: ' + (find(a.pairs[l.id]) || 'немає')));
    }), h('div.opt', null, h('em', null, 'Зайвий варіант'), h('strong', null, extra.t), extra.name && h('small', null, 'Насправді це: ' + extra.name)))];
  }
  const source = f => h('p.src', null, f.url && /Вікіпедія/.test(f.src) ? ['Джерело: ', h('a', { href: f.url, target: '_blank', rel: 'noopener' }, f.src)] : 'Підручник: ' + f.src);

  function lesson(stay) {
    if (!live) return unfinished() ? nextItem() : go('home');
    const s = st.ses, { f, q, step } = live, answered = step === 'result';
    const top = [h('div.top', null, btn('back', '← Вийти', () => { live = null; go('home'); }), h('span.count', null, `${answered ? s.i : s.i + 1} із ${s.q.length}`)), h('div.bar', null, h('i', { style: `width:${s.i / s.q.length * 100}%` }))];
    if (step === 'card') return show(top, [say("Прочитай і запам'ятай."), h('article.card', null,
      h('p.tag', null, `Новий факт · тема ${f.theme}`), f.when && h('p.when', null, cap(f.when)), title(cap(f.name)), Q.hasImg(f) && pic(f, cap(f.name), true), h('p', null, cap(f.text)),
      f.why && [h('hr'), h('h2', null, 'Чому це важливо'), h('p', null, f.why)], source(f))],
      btn('main', 'Готово, запитуй', () => { makeQuestion(); lesson(); }));

    const askBox = focus => heading(q, live, focus);
    if (step === 'recall') return show(top, [askBox(true), say('Спробуй згадати відповідь без підказок.')], btn('main', 'Показати варіанти', () => { live.step = 'choose'; lesson(); }));
    if (step === 'choose') return show(top, [askBox(true), say('Торкнись правильного варіанта.'), h('div.options', null, q.options.map(o => btn('opt', o.t, () => { live.pick = q.options.indexOf(o); record([[f.id, o.ok ? 'ok' : 'bad']]); lesson(); })))]);

    if (step === 'type') {
      const year = q.input === 'year', inp = h('input.typein', { type: 'text', value: live.typed, inputMode: year ? 'numeric' : 'text', enterKeyHint: 'done', autocomplete: 'off', autocapitalize: 'words', spellcheck: false,
        'aria-label': year ? 'Рік' : "Ім'я", placeholder: year ? 'Рік' : "Ім'я або прізвище", oninput: e => { live.typed = e.target.value; ok.disabled = !live.typed.trim(); }, onkeydown: e => { if (e.key === 'Enter' && live.typed.trim()) send(); } });
      const send = () => { record([[f.id, Q.judge(q, live.typed)]]); lesson(); };
      const ok = btn('main', 'Перевірити', send, { disabled: !live.typed.trim() });
      show(top, [askBox(true), say(q.hint), inp], [ok, btn('quiet', "Не пам'ятаю", () => { live.typed = ''; record([[f.id, 'bad']]); lesson(); })], stay);
      return inp.focus();
    }
    const check = () => { const rs = results(q, live); rs.sort((a, b) => (b[0] === f.id) - (a[0] === f.id)); record(rs); lesson(); };
    if (MANY[step]) {
      const n = filled(q, live), need = MANY[step];
      return show(top, [heading(q, live, true), board(q, live, () => lesson(true))], btn('main', n < need ? `${step === 'pairs' ? 'Складено' : 'Обрано'} ${n} із ${need}` : 'Перевірити', check, { disabled: n < need }), stay);
    }

    /* відповідь */
    const good = live.good;
    const verdict = h('p.verdict.' + (live.guess ? 'warn' : good ? 'good' : 'bad'), { tabIndex: -1, role: 'status' }, live.guess ? 'Не зараховано: запитаю завтра' : good ? 'Правильно' : 'Поки що неправильно');
    const body = review(q, live, f);
    show(top, [verdict, !good && say(live.returns ? 'Запитаю про це ще раз сьогодні й завтра.' : 'Запитаю про це ще раз завтра.'), body, f.why && h('section.block', null, h('h2', null, 'Чому це важливо'), h('p', null, f.why)), source(f),
      btn('quiet', 'Повідомити про помилку', () => { reportOn = f; reportQ = q; go('report'); })],
      [btn('main', 'Далі', nextItem), good && !live.guess && live.item.k !== 'again' && q.type !== 'type' && btn('quiet', 'Насправді це було навмання', guessed)], stay);
  }
  screens.lesson = () => lesson();

  function spentToday() {
    const m = Math.round((st.time[today()] || 0) / 60);
    return m < 1 ? 'Час заняття сьогодні: менше хвилини.' : `Час заняття сьогодні: ${m} ${word(m, 'хвилина', 'хвилини', 'хвилин')}.`;
  }
  screens.finish = () => {
    const s = st.ses; if (!s) return go('home');
    const days = nextDays().slice(0, 4), bad = s.bad.map(i => BY[i]).filter(Boolean);
    show(h('div.top'), [title('На сьогодні все'), say(`${spentToday()} Повертайся завтра: так запам'ятається надовго.`),
      h('div.today', null, h('div', null, h('b', null, String(s.ok)), h('span', null, word(s.ok, 'правильна відповідь', 'правильні відповіді', 'правильних відповідей'))), h('div', null, h('b', null, String(bad.length)), h('span', null, word(bad.length, 'факт із помилкою', 'факти з помилкою', 'фактів із помилкою')))),
      days.length > 0 && h('section', null, h('h2', null, 'Коли запитаю знову'), h('ul.plain', null, days.map(d => h('li', null, `${cap(dayName(d[0]))}: ${nFacts(d[1])}`)))),
      bad.length > 0 && h('section', null, h('h2', null, 'Завтра повторимо помилки'), h('ul.plain', null, bad.map(f => h('li', null, (f.when ? Q.dot(f.when) : '') + cap(f.name)))))],
      btn('main', 'На головну', () => go('home')));
  };

  /* ---------- пробний НМТ ---------- */
  const PARTS = ['', 'одна відповідь', 'логічні пари', 'послідовність', 'три із семи'], PART = { one: 1, pairs: 2, seq: 3, three: 4 };
  const TESTS = [['r26', 'НМТ 2026: справжній тест', 'завдання основної сесії, зі звіту УЦОЯО'], ['z26', 'НМТ 2026: другий справжній тест', 'ще один варіант завдань 2026 року'], ['d26', 'НМТ 2026: демонстраційний варіант', 'офіційний зразок УЦОЯО'], ['mix', 'Тест із фактів тренажера', 'щоразу новий, не офіційний']];
  const testName = k => (TESTS.find(t => t[0] === k) || TESTS[TESTS.length - 1])[1];
  let chosen = null;
  // питання тесту: офіційні беремо з файла, складені з фактів збережено разом із відповідями
  const qs = e => e.test ? window.TESTS[e.test].q : e.q;
  function need(e, then) {                  // true, коли завдання вже можна показувати
    if (!e || !e.test || window.TESTS && window.TESTS[e.test]) return true;
    show(backTo('home'), [title('Тест завантажується'), say('Зачекай кілька секунд.')]);
    const fail = () => show(backTo('home'), [title('Тест не завантажився'), say('Перевір інтернет і тисни «Спробувати ще раз».')], btn('main', 'Спробувати ще раз', () => render()));
    document.head.append(h('script', { src: `test-${e.test}.js`, onload: () => { const t = window.TESTS && window.TESTS[e.test]; if (!t) return fail(); t.q.forEach(q => { q.test = e.test; }); then(); }, onerror: fail }));
    return false;
  }
  function beginExam(k) {
    if (k !== 'mix' && !need({ test: k }, () => beginExam(k))) return;
    const q = k === 'mix' ? Q.exam(Math.random) : window.TESTS[k].q;
    st.ex = { ...(k === 'mix' ? { q } : { test: k }), a: q.map(emptyAnswer), i: 0, end: Date.now() + 36e5 }; save(); go('exam');
  }
  let tick = 0, look1 = 0;                   // look1 - яке завдання розбираємо після тесту
  const clock = () => { const s = Math.max(0, Math.round((st.ex.end - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function examTop(left, text) {
    const t = h('span.count', { role: 'timer' }, clock());
    clearInterval(tick); tick = setInterval(() => { if (!t.isConnected || !st.ex) return clearInterval(tick); if (Date.now() >= st.ex.end) return endExam(); t.textContent = clock(); }, 500);
    return h('div.top', null, left, h('span.say', null, text), t);
  }
  const fmt = (n, a, b, c) => `${n} ${word(n, a, b, c)}`;
  screens.exam = stay => {
    if (st.ex && !need(st.ex, render)) return;
    if (st.ex && Date.now() >= st.ex.end) return endExam();
    if (!chosen) chosen = (TESTS.find(t => !st.exams.some(x => (x[2] || 'mix') === t[0])) || TESTS[TESTS.length - 1])[0];
    if (!st.ex) return show(backTo('home'), [title('Пробний НМТ'), say('Обери тест, знайди спокійну годину і тисни «Почати тест».'),
      h('div.options', { role: 'group', 'aria-label': 'Тести' }, TESTS.map(t => { const done = st.exams.filter(x => (x[2] || 'mix') === t[0]).map(x => x[1]); return btn('opt' + (chosen === t[0] ? '.picked' : ''), [h('strong', null, t[1]), h('small', null, cap(t[2]) + (done.length ? `. Твій результат: ${Math.max(...done)} із 54` : ''))], () => { chosen = t[0]; screens.exam(true); }, { 'aria-pressed': String(chosen === t[0]) }); })),
      h('ul.plain', null, ['30 завдань, 60 хвилин, найбільше 54 бали.', 'Підказок немає, розбір буде після завершення.', 'Завдання можна пропускати й повертатися до них.'].map(x => h('li', null, x))),
      st.exams.length > 0 && h('section', null, h('h2', null, 'Твої результати'), h('ul.plain', null, st.exams.slice(-5).reverse().map(x => h('li', null, `${dayName(x[0]) === 'сьогодні' ? 'Сьогодні' : new Date(x[0] * 864e5).getUTCDate() + ' ' + MON[new Date(x[0] * 864e5).getUTCMonth()]}: ${testName(x[2] || 'mix')}, ${x[1]} із 54, ${Q.scale(x[1]) ? Q.scale(x[1]) + ' за шкалою 100–200' : 'не складено'}`))))],
      [btn('main', 'Почати тест', () => beginExam(chosen)), st.exr && btn('quiet', 'Розбір останнього тесту', () => go('result'))], stay === true);
    const e = st.ex, all = qs(e), q = all[e.i], a = e.a[e.i], last = e.i === all.length - 1;
    show([examTop(btn('back', '← Вийти', () => go('home')), `${e.i + 1} із ${all.length}`), h('div.bar', null, h('i', { style: `width:${(e.i + 1) / all.length * 100}%` }))],
      [heading(q, a, true), board(q, a, () => { save(); screens.exam(true); })],
      [(() => {   // з останнього завдання і після переходу зі списку повертаємо до списку, а не далі по черзі
        const toList = last || e.fromList, n = filled(q, a), full = n >= (MANY[q.type] || 1);
        const text = toList ? (full ? 'Готово, до списку завдань' : n ? 'До списку, доповню пізніше' : 'Пропустити, до списку завдань') : !n ? 'Пропустити' : full ? 'Далі' : 'Далі, доповню пізніше';
        return btn('main', text, () => { if (toList) { e.fromList = false; save(); return go('tasks'); } e.i++; save(); screens.exam(); });
      })(),
        h('div.two', null, e.i > 0 && btn('quiet', '← Попереднє', () => { e.i--; e.fromList = false; save(); screens.exam(); }), btn('quiet', 'Усі завдання', () => go('tasks')))], stay === true);
  };
  screens.tasks = () => {
    if (!st.ex) return go('exam');
    if (!need(st.ex, render)) return;
    if (Date.now() >= st.ex.end) return endExam();
    const e = st.ex, ready = (q, i) => filled(q, e.a[i]) >= (MANY[q.type] || 1), all = qs(e), left = all.filter((q, i) => !ready(q, i)).length;
    show(examTop(btn('back', '← До завдань', () => go('exam')), ''), [title('Усі завдання'), say(left ? `Без повної відповіді: ${left}. Торкнись номера, щоб повернутися.` : 'На всі завдання є відповідь. Можна завершувати.'),
      h('div.grid', null, all.map((q, i) => btn(ready(q, i) ? 'set' : 'un', String(i + 1), () => { e.i = i; e.fromList = true; save(); go('exam'); }, { 'aria-label': `Завдання ${i + 1}: ${ready(q, i) ? 'відповідь є' : 'без повної відповіді'}` })))],
      btn('main', 'Завершити тест', function () { if (left && !this.sure) { this.sure = true; this.textContent = `Завершити без ${fmt(left, 'відповіді', 'відповідей', 'відповідей')}?`; return; } endExam(); }));
  };
  function endExam() {
    clearInterval(tick); const e = st.ex; if (!e) return;
    const all = qs(e), raw = all.reduce((s, q, i) => s + Q.points(q, e.a[i]), 0);
    all.forEach((q, i) => results(q, e.a[i]).forEach(([id, res]) => { if (res === 'bad' && st.p[id]) st.p[id].d = Math.min(st.p[id].d, today() + 1); }));   // помилки з уже вивченого прийдуть завтра
    st.exams.push([today(), raw, e.test || 'mix']); st.exr = { ...(e.test ? { test: e.test } : { q: e.q }), a: e.a, raw }; st.ex = null; chosen = null; save(); go('result');
  }
  screens.result = () => {
    const e = st.exr; if (!e) return go('exam'); if (!need(e, render)) return;
    const all = qs(e), sc = Q.scale(e.raw), sum = k => all.reduce((s, q, i) => PART[q.type] === k ? [s[0] + Q.points(q, e.a[i]), s[1] + Q.worth(q)] : s, [0, 0]), bad = all.findIndex((q, i) => Q.points(q, e.a[i]) < Q.worth(q));
    show(backTo('home'), [title(sc ? 'Тест складено' : 'Цього разу не складено'), say(bad < 0 ? 'Жодної помилки.' : 'Тисни «Розібрати помилки», щоб побачити правильні відповіді.'),
      h('div.today', null, h('div', null, h('b', null, String(e.raw)), h('span', null, 'балів із 54')), h('div', null, h('b', null, sc ? String(sc) : '–'), h('span', null, sc ? 'за шкалою 100–200' : 'треба щонайменше 9 балів'))),
      h('ul.plain', null, [1, 2, 3, 4].map(k => h('li', null, `${cap(PARTS[k])}: ${sum(k)[0]} із ${sum(k)[1]}`))),
      h('section.block', null, h('h2', null, 'Завдання'), h('div.grid', null, all.map((q, i) => { const p = Q.points(q, e.a[i]), w = Q.worth(q); return btn(p === w ? 'ok' : p ? 'part' : 'no', [String(i + 1), h('small', null, w > 1 ? `${p}/${w}` : p ? '✓' : '✗')], () => { look1 = i; go('review'); }, { 'aria-label': `Завдання ${i + 1}: ${p} із ${w}` }); })), h('p', null, 'Бал за шкалою пораховано за таблицею НМТ 2026 року, це лише орієнтир.'))],
      btn('main', bad < 0 ? 'На головну' : 'Розібрати помилки', () => { if (bad < 0) return go('home'); look1 = bad; go('review'); }));
  };
  screens.review = () => {
    const e = st.exr; if (!e) return go('exam'); if (!need(e, render)) return;
    const all = qs(e), q = all[look1], a = e.a[look1], p = Q.points(q, a), w = Q.worth(q), f = BY[q.id], next = all.findIndex((x, i) => i > look1 && Q.points(x, e.a[i]) < Q.worth(x));
    show(backTo('result', 'Результат'), [h('p.verdict.' + (p === w ? 'good' : p ? 'warn' : 'bad'), { tabIndex: -1 }, `Завдання ${look1 + 1}: ${p} із ${w}`), review(q, a), q.test && h('p.src', null, 'Джерело: ' + window.TESTS[q.test].src), f && q.type === 'one' && f.why && h('section.block', null, h('h2', null, 'Чому це важливо'), h('p', null, f.why)), f && q.type === 'one' && source(f),
      btn('quiet', 'Повідомити про помилку', () => { reportOn = f || null; reportQ = q; go('report'); })],
      btn('main', next < 0 ? 'До результату' : 'Наступна помилка', () => { if (next < 0) return go('result'); look1 = next; screens.review(); }));
  };
  screens.credits = () => show(backTo('settings', 'Налаштування'), [title('Джерела зображень'), say('Торкнись рядка, щоб відкрити сторінку файла.'), h('p.src', null, 'Зображення в заняттях взято з Вікісховища й української Вікіпедії, зменшено, деякі обрізано. Завдання та зображення офіційних тестів: Український центр оцінювання якості освіти. Ліцензії CC BY та CC BY-SA дозволяють використання із зазначенням автора.'),
    h('ul.plain', null, F.filter(f => f.img).map(f => h('li', null, h('a.cr', { href: f.img[2], target: '_blank', rel: 'noopener' }, cap(f.name)), h('span.src', null, ' ' + credit(f).replace('Зображення: ', '')))))], btn('main', 'Готово', () => go('settings')));

  /* ---------- Моя хронологія ---------- */
  let chronoAll = true, openRows = new Set(), allOpen = false;
  screens.chrono = stay => {
    const rows = []; let t = 0;
    const list = Q.DATES.filter(f => chronoAll || started(f)).sort((a, b) => a.sort - b.sort);
    list.forEach(f => {
      if (f.theme !== t) { t = f.theme; rows.push(h('h2', null, D.themes[t - 1])); }
      const on = allOpen !== openRows.has(f.id);
      rows.push(btn('', [h('b', null, cap(f.when)), on ? h('span', null, cap(f.name), h('small', null, cap(f.text))) : h('span.hid', { 'aria-label': 'Подію приховано' }, '· · · · ·')],
        () => { openRows.has(f.id) ? openRows.delete(f.id) : openRows.add(f.id); screens.chrono(true); }, { 'aria-expanded': String(on) }));
    });
    const seg = h('div.seg', { role: 'group', 'aria-label': 'Які дати показати' }, [[true, `Усі: ${Q.DATES.length}`], [false, `Уже вчу: ${Q.DATES.filter(started).length}`]].map(x => btn('', x[1], () => { chronoAll = x[0]; screens.chrono(true); }, { 'aria-pressed': String(chronoAll === x[0]) })));
    show(backTo('home'), [title('Моя хронологія'), say('Згадай подію за датою, а потім торкнись рядка.'), seg, list.length ? h('div.chrono', null, rows) : say("Тут з'являться дати з твоїх занять.")],
      btn('main', allOpen ? 'Сховати всі події' : 'Показати всі події', () => { allOpen = !allOpen; openRows = new Set(); screens.chrono(true); }), stay === true);
  };

  /* ---------- карта тем ---------- */
  let theme = 0;
  screens.map = () => {
    const n = (S.newOrder(F, st.p, st.first)[0] || {}).theme;
    show(backTo('home'), [title('Мої теми'), say('Торкнись теми, щоб побачити її факти.'), h('p.src', null, `Засвоєно фактів: ${stat(F).learned} із ${F.length}. Факт засвоєно після трьох правильних відповідей у різні дні.`), h('div.themes', null, D.themes.map((name, i) => {
      const s = stat(ofTheme(i + 1));
      return btn('', [h('span.n', null, String(i + 1)), h('span.t', null, name), h('div.bar', null, h('i', { style: `width:${s.learned / s.all * 100}%` })), h('small', null, s.started ? `засвоєно ${s.learned} із ${s.all}, у роботі ${s.started - s.learned}` : `${nFacts(s.all)}, ще не вивчали`)], () => { theme = i + 1; go('theme'); });
    }))], btn('main', unfinished() ? 'Продовжити заняття' : n ? `Вчити далі: тема ${n}` : 'Повторити вивчене', start));
  };
  function studyTheme() {                   // вибрана тема стає наступною, у незакінченому занятті замінює нові факти
    st.first = theme;
    if (unfinished()) {
      const s = st.ses, rest = s.q.slice(s.i), keep = rest.filter(x => x.k !== 'new'), n = Math.max(4, rest.length - keep.length);
      const fresh = S.newOrder(F, st.p, theme).slice(0, n).map(f => ({ id: f.id, k: 'new' }));
      s.q = s.q.slice(0, s.i).concat(fresh, keep);
    }
    save(); start();
  }
  screens.theme = () => {
    if (!theme) return go('map');
    const list = ofTheme(theme), s = stat(list), left = s.all - s.started;
    show(backTo('map', 'Мої теми'), [h('p.tag', null, `Тема ${theme}`), title(D.themes[theme - 1]), say(left ? 'Переглянь факти або тисни «Вчити цю тему».' : 'Усі факти цієї теми вже в роботі: вони прийдуть на повторення.'),
      KINDS.map(([k, name]) => { const l = list.filter(f => f.kind === k); return l.length > 0 && h('section.facts', null, h('h2', null, name), l.map(f => h('div', null, h('strong', null, (f.when ? Q.dot(f.when) : '') + cap(f.name)), h('p', null, cap(f.text)), started(f) && h('p.st' + (learned(f) ? '' : '.w'), null, learned(f) ? 'Засвоєно' : `Запитаю ${dayName(st.p[f.id].d)}`)))); })],
      btn('main', left ? 'Вчити цю тему' : 'До карти тем', () => left ? studyTheme() : go('map')));
  };

  /* ---------- налаштування ---------- */
  screens.settings = () => show(backTo('home'), [title('Налаштування'), say('Обери вигляд або потрібний пункт.'),
    h('section.block', null, h('h2', null, 'Вигляд'), h('div.seg', { role: 'group', 'aria-label': 'Вигляд' }, [['dark', 'Темний'], ['light', 'Світлий']].map(x => btn('', x[1], () => { setLook(x[0]); screens.settings(); }, { 'aria-pressed': String(look() === x[0]) })))),
    h('nav.links', null, [['export', 'Зберегти прогрес кодом'], ['import', 'Ввести код з іншого телефона'], ['how', 'Як це працює'], ['report', 'Повідомити про помилку'], ['credits', 'Джерела зображень']].map(x => btn('', h('b', null, x[1]), () => { reportOn = reportQ = null; go(x[0]); }))),
    h('section.block', null, h('h2', null, 'Додай тренажер на екран телефона'), h('p', null, 'iPhone: у Safari тисни «Поділитися», потім «На екран “Додому”». Android: у Chrome відкрий меню ⋮ і тисни «Додати на головний екран».'), h('p', null, 'Прогрес зберігається лише на цьому телефоні. Якщо тиждень не відкривати тренажер, Safari може його стерти. Тому додай тренажер на екран і час від часу зберігай код.')),
    !canSave && h('p.note.warn', null, 'Цей браузер не зберігає прогрес.')], btn('main', 'Готово', () => go('home')));

  /* Код прогресу: 6 байтів на факт (тема, вид і номер; успіхи й наступний день; лічильник і день останнього успіху) та контрольна сума */
  const LET = 'dptm', BASE = Math.round(Date.UTC(2026, 11, 1) / 864e5), SUM = b => b.reduce((c, x) => (c * 31 + x) % 65521, 7);
  const lim = (x, a) => Math.max(a, Math.min(4095, x));
  function encode() {
    const b = [st.first];
    for (const id in st.p) {
      const p = st.p[id], code = (+id.slice(0, 2) << 7) | (LET.indexOf(id[2]) << 5) | +id.slice(3), d = lim(p.d - BASE, 0), l = p.l ? lim(p.l - BASE + 1, 1) : 0;
      b.push(code >> 8, code & 255, (Math.min(15, p.s) << 4) | (d >> 8), d & 255, ((p.n & 15) << 4) | (l >> 8), l & 255);
    }
    const c = SUM(b); b.push(c >> 8, c & 255);
    return 'NMT1-' + btoa(b.map(x => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(text) {
    const m = text.replace(/\s+/g, '').match(/NMT1-([\w-]+)/); if (!m) return null;
    let s; try { s = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { return null; }
    const b = [...s].map(x => x.charCodeAt(0)), sum = b.splice(-2);
    if (sum.length < 2 || (sum[0] << 8 | sum[1]) !== SUM(b) || b.length % 6 !== 1) return null;
    const out = { first: b[0] <= 32 ? b[0] : 0, p: {} };
    for (let i = 1; i < b.length; i += 6) {
      const code = b[i] << 8 | b[i + 1], id = String(code >> 7).padStart(2, '0') + LET[(code >> 5) & 3] + String(code & 31).padStart(2, '0'), l = (b[i + 4] & 15) << 8 | b[i + 5];
      if (BY[id]) out.p[id] = { s: b[i + 2] >> 4, d: BASE + ((b[i + 2] & 15) << 8 | b[i + 3]), l: l ? BASE + l - 1 : 0, n: b[i + 4] >> 4 };
    }
    return out;
  }
  async function copy(area, button, done) {
    let ok = false;
    try { await navigator.clipboard.writeText(area.value); ok = true; } catch (e) { area.focus(); area.select(); try { ok = document.execCommand('copy'); } catch (e2) { /* учень скопіює вручну */ } }
    button.textContent = ok ? done : 'Не вдалося. Виділи текст і скопіюй його';
  }
  screens.export = () => {
    const n = Object.keys(st.p).length, back = backTo('settings', 'Налаштування');
    if (!n) return show(back, [title('Зберегти прогрес'), say('Зберігати ще нічого: спершу пройди заняття.')], btn('main', 'На головну', () => go('home')));
    const a = h('textarea.code', { readOnly: true, value: encode(), 'aria-label': 'Код прогресу' }), b = btn('main', 'Скопіювати код', () => copy(a, b, 'Скопійовано'));
    show(back, [title('Зберегти прогрес'), say('Скопіюй код і збережи його, наприклад, у нотатках.'), a, h('p.src', null, `У коді ${nFacts(n)}. Імені чи інших особистих даних там немає. На іншому телефоні відкрий «Налаштування», потім «Ввести код з іншого телефона».`)], b);
  };
  screens.import = () => {
    const a = h('textarea.code', { placeholder: 'NMT1-…', 'aria-label': 'Код прогресу', autocapitalize: 'off', autocomplete: 'off' }), msg = h('div', { role: 'status' });
    a.spellcheck = false;
    let got = null;
    const b = btn('main', 'Перевірити код', () => {
      if (got) { st = Object.assign(blank(), { seen: true, p: got.p, first: got.first, exams: st.exams }); save(); return go('home'); }
      got = decode(a.value); const mine = Object.keys(st.p).length;
      if (!got) return msg.replaceChildren(h('p.note.bad', null, 'Код неповний або з помилкою. Скопіюй його ще раз повністю, від NMT1 до кінця.'));
      msg.replaceChildren(h('p.note.warn', null, `У коді ${nFacts(Object.keys(got.p).length)}.` + (mine ? ` Прогрес на цьому телефоні (${nFacts(mine)}) буде замінено.` : ''))); b.textContent = 'Перенести прогрес';
    });
    a.addEventListener('input', () => { got = null; b.textContent = 'Перевірити код'; msg.replaceChildren(); });
    show(backTo('settings', 'Налаштування'), [title('Ввести код'), say('Встав код з іншого телефона і тисни кнопку.'), a, msg], b);
  };

  /* ---------- помилка в завданні: нічого не надсилається саме, учень копіює текст і пише вчителеві ---------- */
  let reportOn = null, reportQ = null;
  screens.report = () => {
    const f = reportOn, q = reportQ, a = h('textarea', { 'aria-label': 'Що не так', placeholder: 'Наприклад: тут підходять дві відповіді' });
    const list = q && (q.options || q.items || q.right);
    const text = () => ['Тренажер НМТ: помилка', f && `Факт ${f.id}: ${f.name}${f.when ? ' (' + f.when + ')' : ''}`, q && (q.test ? `Завдання: ${testName(q.test)}, № ${q.n}` : `Завдання: ${q.label} ${q.prompt || ''}`), !(q && q.test) && list && 'Варіанти: ' + list.map(o => o.t).join(' / '), 'Що не так: ' + (a.value.trim() || '(не написано)')].filter(Boolean).join('\n');
    const b = btn('main', 'Скопіювати повідомлення', () => { const tmp = h('textarea', { value: text(), style: 'position:fixed;top:0;opacity:0' }); document.body.append(tmp); copy(tmp, b, 'Скопійовано. Надішли вчителю').then(() => tmp.remove()); });
    show(f && live ? backTo('lesson', 'До заняття') : q && st.exr ? backTo('review', 'До завдання') : backTo('settings', 'Налаштування'), [title('Повідомити про помилку'), say('Напиши, що не так, скопіюй повідомлення і надішли вчителю.'), f && h('p.note.warn', null, cap(f.name)), a], b);
  };

  /* ---------- перехід між екранами ---------- */
  function render() {
    const name = st.seen ? location.hash.slice(1) || 'home' : 'how';
    if (name !== 'lesson' && name !== 'report') live = null;
    if (name !== 'exam' && name !== 'tasks') clearInterval(tick);
    (Object.hasOwn(screens, name) ? screens[name] : screens.home)();
  }
  window.addEventListener('hashchange', render);
  window.addEventListener('pics', () => { const n = location.hash.slice(1); if (n === 'exam' && st.ex) screens.exam(true); else if (n === 'review') render(); else if (n === 'lesson' && live && (live.step === 'card' || live.q.img)) lesson(true); });   // зображення завантажуються останніми
  render();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || LOCAL)) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
