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
  const blank = () => ({ v: 1, seen: false, p: {}, ses: null, done: {}, first: 0 });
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
    root.replaceChildren(h('main.screen', null, top, h('div.body', null, body), foot && h('div.foot', null, foot)));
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
  const weave = () => h('div.block.strip', null, weaveBars(), h('p', null, '32 теми: смужка росте, коли засвоюєш тему.'));
  const weaveBars = () => h('div.weave', { 'aria-hidden': 'true' }, D.themes.map((_, i) => { const s = stat(ofTheme(i + 1)); return h('i', { style: `--p:${Math.round((s.learned + (s.started - s.learned) * .35) / s.all * 100)}%` }); }));

  /* ---------- інструкція і головна ---------- */
  const screens = {};
  const STEPS = [['Щодня тисни «Почати»', 'Тренажер сам вирішить, що повторити, а що вивчити.'], ['Відповідай близько 25 хвилин', 'Спершу згадай відповідь, потім обери варіант.'], ['Не бійся помилятися', 'Забуте питатиму частіше, засвоєне – рідше.']];
  screens.how = () => show(h('div.top'), [title('Як це працює'), say('Прочитай три пункти й тисни кнопку внизу.'), h('ol.steps', null, STEPS.map(s => h('li', null, h('b', null, s[0]), h('span', null, s[1]))))],
    btn('main', 'Зрозуміло', () => { st.seen = true; save(); go('home'); }));

  screens.home = () => {
    const s = stat(F), pl = planNow(), open = unfinished(), nothing = !open && !pl.rep.length && !pl.fresh.length;
    const links = h('nav.links', { 'aria-label': 'Розділи' },
      [['chrono', 'Моя хронологія', `${Q.DATES.length} дат`], ['map', 'Карта тем', `засвоєно ${s.learned} із ${s.all}`], ['settings', 'Налаштування', '']].map(l => btn('', [h('b', null, l[1]), h('span', null, l[2])], () => go(l[0]))));
    const head = h('div.top', null, h('span.say', null, 'НМТ · історія України'));
    const warn = !canSave && h('p.note.warn', null, 'Цей браузер не зберігає прогрес. Відкрий тренажер у звичайному вікні, не в приватному.');
    if ((st.done[today()] && !open) || nothing) {
      const n = nextDays()[0];
      return show(head, [title('На сьогодні все'), say(n ? `Наступне заняття ${dayName(n[0])}: повторимо ${nFacts(n[1])}.` : 'Усе повторено.'), weave(), warn, links],
        [btn('main', 'Погортати хронологію', () => go('chrono')), !nothing && btn('quiet', 'Хочу позайматися ще', start)]);
    }
    const left = open ? st.ses.q.slice(st.ses.i) : null;
    const rep = open ? left.filter(x => x.k !== 'new').length : pl.rep.length, fresh = open ? left.length - rep : pl.fresh.length;
    show(head, [title(open ? 'Заняття не закінчено' : 'Заняття на сьогодні'), say(open ? 'Тисни «Продовжити»: почнемо з того самого місця.' : 'Тисни «Почати» і відповідай близько 25 хвилин.'),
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
    if (s.sec > S.SECONDS * 1.1) { s.q = s.q.slice(0, s.i).concat(s.q.slice(s.i).filter(x => x.k === 'again')); save(); }   // час вийшов: лишаємо тільки незакриті помилки
    if (s.i >= s.q.length) { live = null; st.done[today()] = 1; save(); return go('finish'); }
    const item = s.q[s.i], f = BY[item.id];
    live = { item, f, step: 'card', t: Date.now() };
    if (item.k !== 'new' || started(f)) makeQuestion();
    lesson();
  }
  function makeQuestion() {
    const p = st.p[live.f.id];
    live.q = Q.make(live.f, p ? p.n : 0, x => started(x) || x.id === live.f.id);
    live.step = live.q.type === 'one' ? 'recall' : live.q.type;
    live.order = []; live.pairs = {}; live.at = 0;
  }
  // results: [[id, 'ok' | 'bad'], ...]; у послідовності й парах відповідь стосується кількох фактів
  function record(results) {
    const s = st.ses, day = today(), main = live.f.id, before = [];
    live.step = 'result'; live.good = results.every(r => r[1] === 'ok');
    s.sec += Math.min(90, (Date.now() - live.t) / 1000); s.i++;
    const waiting = id => s.q.slice(s.i).find(x => x.id === id);
    for (const [id, res] of results) {
      const w = waiting(id), kind = id === main ? live.item.k : w && w.k === 'again' ? 'again' : 'rep';
      if (id !== main && res === 'ok' && (!w || w.k !== 'rep')) continue;         // супутній факт зараховуємо, лише коли його й так мали питати
      before.push([id, st.p[id]]);
      st.p[id] = S.answer(st.p[id], kind, res, day);
      if (w) s.q = s.q.filter((x, i) => i < s.i || x.id !== id);
      if (res === 'bad') { S.comeBack(s.q, s.i, id); if (!s.bad.includes(id)) s.bad.push(id); }
    }
    live.before = before;
    if (live.good) s.ok++;
    if (s.i >= s.q.length) st.done[day] = 1;
    save();
  }
  function guessed() {
    live.before.forEach(([id, p]) => { st.p[id] = S.answer(p, 'rep', 'guess', today()); });
    st.ses.ok--; live.guess = true; save(); lesson(); 
  }
  const source = f => h('p.src', null, f.url && /Вікіпедія/.test(f.src) ? ['Джерело: ', h('a', { href: f.url, target: '_blank', rel: 'noopener' }, f.src)] : 'Підручник: ' + f.src);

  function lesson(stay) {
    if (!live) return unfinished() ? nextItem() : go('home');
    const s = st.ses, { f, q, step } = live, answered = step === 'result';
    const top = [h('div.top', null, btn('back', '← Вийти', () => { live = null; go('home'); }), h('span.count', null, `${answered ? s.i : s.i + 1} із ${s.q.length}`)), h('div.bar', null, h('i', { style: `width:${s.i / s.q.length * 100}%` }))];
    if (step === 'card') return show(top, [say("Прочитай і запам'ятай."), h('article.card', null,
      h('p.tag', null, `Новий факт · тема ${f.theme}`), f.when && h('p.when', null, cap(f.when)), title(cap(f.name)), h('p', null, cap(f.text)),
      f.why && [h('hr'), h('h2', null, 'Чому це важливо'), h('p', null, f.why)], source(f))],
      btn('main', 'Готово, запитуй', () => { makeQuestion(); lesson(); }));

    const askBox = focus => h('div.ask' + (q.form === 'event' ? '.date' : q.prompt.length > 70 ? '.long' : ''), null, h('p.tag', null, q.label), focus ? title(q.prompt) : h('h1', null, q.prompt), q.sub && h('p.sub', null, cap(q.sub)));
    if (step === 'recall') return show(top, [askBox(true), say('Спробуй згадати відповідь без підказок.')], btn('main', 'Показати варіанти', () => { live.step = 'choose'; lesson(); }));
    if (step === 'choose') return show(top, [askBox(true), say('Торкнись правильного варіанта.'), h('div.options', null, q.options.map(o => btn('opt', o.t, () => { live.pick = o; record([[f.id, o.ok ? 'ok' : 'bad']]); lesson(); })))]);

    const check = r => { r.sort((a, b) => (b[0] === f.id) - (a[0] === f.id)); record(r); lesson(); };
    if (step === 'seq') {
      const o = live.order;
      return show(top, [h('div.ask', null, h('p.tag', null, 'Послідовність'), title(q.label)), say('Торкайся подій від найдавнішої до найновішої.'),
        h('div.options', null, q.items.map(x => { const k = o.indexOf(x.id); return btn('opt.row' + (k >= 0 ? '.picked' : ''), [h('span.num', null, k >= 0 ? String(k + 1) : ''), h('span', null, x.t)], () => { if (k >= 0) o.splice(k); else o.push(x.id); lesson(true); }, { 'aria-pressed': String(k >= 0) }); }))],
        btn('main', o.length < 4 ? `Обрано ${o.length} із 4` : 'Перевірити', () => check(q.right.map((id, i) => [id, o[i] === id ? 'ok' : 'bad'])), { disabled: o.length < 4 }), stay);
    }
    if (step === 'pairs') {
      const m = live.pairs, cur = q.left[live.at], done = q.left.every(x => m[x.id]);
      const set = id => { for (const k in m) if (m[k] === id) delete m[k]; m[cur.id] = id; const free = q.left.findIndex(x => !m[x.id]); if (free >= 0) live.at = free; lesson(true); };
      return show(top, [h('div.ask' + (f.kind === 'date' ? '.date' : ''), null, h('p.tag', null, q.label),
        h('div.slots', { role: 'group', 'aria-label': 'Пари' }, q.left.map((x, i) => btn((m[x.id] ? 'set' : 'un') + (i === live.at ? '.now' : ''), i + 1 + (m[x.id] ? ' ✓' : ''), () => { live.at = i; lesson(true); }, { 'aria-label': `Пара ${i + 1}: ${x.t}` }))), title(cur.t)),
        say(done ? 'Усі пари складено. Перевір або зміни.' : 'Торкнись того, що сюди підходить. Один варіант зайвий.'),
        h('div.options', null, q.right.map(x => { const k = q.left.findIndex(l => m[l.id] === x.id); return btn('opt.row' + (k >= 0 ? '.picked' : ''), [h('span.num', null, k >= 0 ? String(k + 1) : ''), h('span', null, x.t)], () => set(x.id), { 'aria-pressed': String(k >= 0) }); }))],
        btn('main', done ? 'Перевірити' : `Складено ${Object.keys(m).length} із 4`, () => check(q.left.map(x => [x.id, m[x.id] === x.id ? 'ok' : 'bad'])), { disabled: !done }), stay);
    }

    /* відповідь */
    const good = live.good;
    const verdict = h('p.verdict.' + (live.guess ? 'warn' : good ? 'good' : 'bad'), { tabIndex: -1, role: 'status' }, live.guess ? 'Не зараховано: запитаю завтра' : good ? 'Правильно' : 'Поки що неправильно');
    let body;
    if (q.type === 'one') body = [askBox(), h('div.options', null, q.options.map(o => h('div.opt' + (o.ok ? '.good' : o === live.pick ? '.bad' : ''), null, (o.ok || o === live.pick) && h('em', null, o.ok ? '✓ Правильна відповідь' : '✗ Твоя відповідь'), h('strong', null, o.t), h('small', null, o.note))))];
    else if (q.type === 'seq') body = [h('p.tag', null, 'Правильний порядок'), h('div.options', null, q.right.map((id, i) => {
      const ok = live.order[i] === id, x = BY[id];
      return h('div.opt.row.' + (ok ? 'good' : 'bad'), null, h('span.num', null, String(i + 1)), h('div', null, h('span.yr', null, cap(x.when)), h('strong', null, cap(Q.nameOf(x))), !ok && h('em', null, `✗ У твоїй відповіді: місце ${live.order.indexOf(id) + 1}`), h('small', null, cap(x.text))));
    }))];
    else {
      const extra = q.right.find(x => x.id === q.extra);
      body = [h('p.tag', null, 'Правильні пари'), h('div.options', null, q.left.map(l => {
        const ok = live.pairs[l.id] === l.id, find = id => q.right.find(x => x.id === id).t;
        return h('div.opt.' + (ok ? 'good' : 'bad'), null, h('strong', null, l.t), find(l.id), !ok && h('small', null, '✗ Твоя відповідь: ' + find(live.pairs[l.id])));
      }), h('div.opt', null, h('em', null, 'Зайвий варіант'), h('strong', null, extra.t), h('small', null, 'Насправді це: ' + extra.name)))];
    }
    show(top, [verdict, !good && say('Запитаю про це ще раз сьогодні й завтра.'), body, f.why && h('section.block', null, h('h2', null, 'Чому це важливо'), h('p', null, f.why)), source(f),
      btn('quiet', 'Повідомити про помилку', () => { reportOn = f; reportQ = q; go('report'); })],
      [btn('main', 'Далі', nextItem), good && !live.guess && live.item.k !== 'again' && btn('quiet', 'Насправді це було навмання', guessed)], stay);
  }
  screens.lesson = () => lesson();

  screens.finish = () => {
    const s = st.ses; if (!s) return go('home');
    const days = nextDays().slice(0, 4), bad = s.bad.map(i => BY[i]).filter(Boolean);
    show(h('div.top'), [title('На сьогодні все'), say("Повертайся завтра: так запам'ятається надовго."),
      h('div.today', null, h('div', null, h('b', null, String(s.ok)), h('span', null, word(s.ok, 'правильна відповідь', 'правильні відповіді', 'правильних відповідей'))), h('div', null, h('b', null, String(bad.length)), h('span', null, word(bad.length, 'факт із помилкою', 'факти з помилкою', 'фактів із помилкою')))),
      days.length > 0 && h('section', null, h('h2', null, 'Коли запитаю знову'), h('ul.plain', null, days.map(d => h('li', null, `${cap(dayName(d[0]))}: ${nFacts(d[1])}`)))),
      bad.length > 0 && h('section', null, h('h2', null, 'Завтра повторимо помилки'), h('ul.plain', null, bad.map(f => h('li', null, (f.when ? Q.dot(f.when) : '') + cap(f.name)))))],
      btn('main', 'На головну', () => go('home')));
  };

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
    show(backTo('home'), [title('Карта тем'), say('Торкнись теми, щоб побачити її факти.'), h('div.themes', null, D.themes.map((name, i) => {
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
    show(backTo('map', 'Карта тем'), [h('p.tag', null, `Тема ${theme}`), title(D.themes[theme - 1]), say(left ? 'Переглянь факти або тисни «Вчити цю тему».' : 'Усі факти цієї теми вже в роботі: вони прийдуть на повторення.'),
      KINDS.map(([k, name]) => { const l = list.filter(f => f.kind === k); return l.length > 0 && h('section.facts', null, h('h2', null, name), l.map(f => h('div', null, h('strong', null, (f.when ? Q.dot(f.when) : '') + cap(f.name)), h('p', null, cap(f.text)), started(f) && h('p.st' + (learned(f) ? '' : '.w'), null, learned(f) ? 'Засвоєно' : `Запитаю ${dayName(st.p[f.id].d)}`)))); })],
      btn('main', left ? 'Вчити цю тему' : 'До карти тем', () => left ? studyTheme() : go('map')));
  };

  /* ---------- налаштування ---------- */
  screens.settings = () => show(backTo('home'), [title('Налаштування'), say('Обери вигляд або потрібний пункт.'),
    h('section.block', null, h('h2', null, 'Вигляд'), h('div.seg', { role: 'group', 'aria-label': 'Вигляд' }, [['dark', 'Темний'], ['light', 'Світлий']].map(x => btn('', x[1], () => { setLook(x[0]); screens.settings(); }, { 'aria-pressed': String(look() === x[0]) })))),
    h('nav.links', null, [['export', 'Зберегти прогрес кодом'], ['import', 'Ввести код з іншого телефона'], ['how', 'Як це працює'], ['report', 'Повідомити про помилку']].map(x => btn('', h('b', null, x[1]), () => { reportOn = reportQ = null; go(x[0]); }))),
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
      if (got) { st = Object.assign(blank(), { seen: true, p: got.p, first: got.first }); save(); return go('home'); }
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
    const text = () => ['Тренажер НМТ: помилка', f && `Факт ${f.id}: ${f.name}${f.when ? ' (' + f.when + ')' : ''}`, q && `Завдання: ${q.label} ${q.prompt || ''}`, list && 'Варіанти: ' + list.map(o => o.t).join(' / '), 'Що не так: ' + (a.value.trim() || '(не написано)')].filter(Boolean).join('\n');
    const b = btn('main', 'Скопіювати повідомлення', () => { const tmp = h('textarea', { value: text(), style: 'position:fixed;top:0;opacity:0' }); document.body.append(tmp); copy(tmp, b, 'Скопійовано. Надішли вчителю').then(() => tmp.remove()); });
    show(f && live ? backTo('lesson', 'До заняття') : backTo('settings', 'Налаштування'), [title('Повідомити про помилку'), say('Напиши, що не так, скопіюй повідомлення і надішли вчителю.'), f && h('p.note.warn', null, cap(f.name)), a], b);
  };

  /* ---------- перехід між екранами ---------- */
  function render() {
    const name = st.seen ? location.hash.slice(1) || 'home' : 'how';
    if (name !== 'lesson' && name !== 'report') live = null;
    (Object.hasOwn(screens, name) ? screens[name] : screens.home)();
  }
  window.addEventListener('hashchange', render);
  render();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || LOCAL)) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
