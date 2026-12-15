/* Розклад повторень. Дні - цілі номери днів за місцевим часом. */
(function (root) {
  const GAPS = [1, 3, 7, 16, 35, 60];      // днів до наступного разу: після 0, 1, 2, 3... успіхів
  const LEARNED = 3;                       // успіхів у різні дні, щоб факт став засвоєним
  const MAX_REPEAT = 48, MAX_NEW = 15, MIN_NEW = 6, SECONDS = 25 * 60, T_REPEAT = 20, T_NEW = 70;   // нове: картка, запитання і ще одне за кілька хвилин
  const ORDER = ['date', 'person', 'term', 'monument'], CHUNK = { date: 3, person: 3, term: 3, monument: 2 };

  const dayOf = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const isLearned = p => !!p && p.s >= LEARNED;

  /* Відповідь на факт. kind: 'new' - одразу після картки, 'rep' - повторення, 'again' - повернення після помилки.
     result: 'ok' | 'bad' | 'guess'. Успіх зараховується лише за повторення, не частіше разу на день. */
  function answer(p, kind, result, day) {
    p = p ? { ...p } : { s: 0, d: day + 1, l: 0, n: 0 };
    p.n++;
    if (result === 'bad') { if (kind === 'rep') p.s = Math.max(0, Math.min(p.s, LEARNED) - 1); p.d = day + 1; }
    else if (kind === 'rep' && result === 'ok') {
      if (p.l !== day) { p.s++; p.l = day; }
      p.d = day + GAPS[Math.min(p.s, GAPS.length - 1)];
    } else p.d = day + 1;
    return p;
  }
  // Нові факти: тема за темою, усередині теми невеликими блоками одного виду
  function newOrder(facts, progress, first) {
    const out = [];
    const themes = [...new Set(facts.map(f => f.theme))].sort((a, b) => a - b);
    if (first) { themes.splice(themes.indexOf(first), 1); themes.unshift(first); }
    for (const t of themes) {
      const q = {}; ORDER.forEach(k => { q[k] = facts.filter(f => f.theme === t && f.kind === k && !progress[f.id]); });
      while (ORDER.some(k => q[k].length)) ORDER.forEach(k => out.push(...q[k].splice(0, CHUNK[k])));
    }
    return out;
  }
  function plan(facts, progress, day, first) {
    const due = facts.filter(f => progress[f.id] && progress[f.id].d <= day).sort((a, b) => isLearned(progress[a.id]) - isLearned(progress[b.id]) || progress[a.id].d - progress[b.id].d);
    const rep = due.slice(0, MAX_REPEAT);
    const n = due.length > MAX_REPEAT ? MIN_NEW : Math.max(MIN_NEW, Math.min(MAX_NEW, Math.floor((SECONDS - rep.length * T_REPEAT) / T_NEW)));
    return { due: due.length, rep, fresh: newOrder(facts, progress, first).slice(0, n) };
  }
  // Черга: повторення впереміш, нове блоками по чотири між ними
  function queue(pl, rnd) {
    const rep = pl.rep.slice(); for (let i = rep.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rep[i], rep[j]] = [rep[j], rep[i]]; }
    const blocks = []; for (let i = 0; i < pl.fresh.length; i += 4) blocks.push(pl.fresh.slice(i, i + 4));
    const out = [], per = Math.ceil(rep.length / (blocks.length + 1));
    blocks.forEach((b, i) => { rep.slice(i * per, (i + 1) * per).forEach(f => out.push({ id: f.id, k: 'rep' })); b.forEach(f => out.push({ id: f.id, k: 'new' })); });
    rep.slice(blocks.length * per).forEach(f => out.push({ id: f.id, k: 'rep' }));
    return out;
  }
  // Помилку повертаємо за кілька запитань, у тому самому занятті
  function comeBack(q, pos, id) {
    if (q.slice(pos).some(x => x.id === id)) return;
    q.splice(Math.min(q.length, pos + 4), 0, { id, k: 'again' });
  }
  root.S = { GAPS, LEARNED, SECONDS, dayOf, isLearned, answer, newOrder, plan, queue, comeBack };
})(typeof window === 'undefined' ? this : window);
