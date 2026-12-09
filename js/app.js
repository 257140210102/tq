'use strict';
/* Luyện thi trắc nghiệm – static site (HTML/CSS/JS thuần). Không backend, không database. */
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const L = 'ABCDEFGH';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = a => ({
  get(k, d) { try { const v = a.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { a.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { a.removeItem(k); } catch { /* bỏ qua */ } }
});
const LS = store(window.localStorage), SS = store(window.sessionStorage);
const K = { users: 'quiz.users', session: 'quiz.session', hist: u => 'quiz.history.' + u, set: u => 'quiz.settings.' + u, exam: 'quiz.exam' };
const defaults = { shuffleQ: false, shuffleO: false, explain: true, theme: 'auto' };

let user = LS.get(K.session, null);   // tên đăng nhập hiện tại
let catalog = null;                   // danh mục đề (đọc từ data/catalog.txt)
let exam = null;                      // bài thi đang làm (đáp án đúng chỉ nằm trong biến này, không lưu vào storage)
let last = null;                      // kết quả bài vừa nộp (chỉ trong bộ nhớ)
let tick = null;

const getSet = () => ({ ...defaults, ...LS.get(K.set(user), {}) });
const applyTheme = () => { document.documentElement.dataset.theme = user ? getSet().theme : 'auto'; };
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const fmt = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function hashPw(pw, salt) {
  if (window.crypto && crypto.subtle) return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pw)));
  return 'b64:' + btoa(unescape(encodeURIComponent(salt + pw))); // dự phòng khi không có SubtleCrypto (rất yếu)
}

/* ---------- Đọc dữ liệu TXT bằng Fetch (đường dẫn tương đối) ---------- */
async function fetchText(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Không tải được "${url}" (HTTP ${r.status}). Kiểm tra đường dẫn trong data/catalog.txt.`);
  return r.text();
}
async function loadCatalog() {
  if (catalog) return catalog;
  const t = await fetchText('data/catalog.txt');
  catalog = t.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => {
    const [subject, topic, title, file, minutes] = l.split('|').map(s => s.trim());
    return { subject, topic, title, file, minutes: parseInt(minutes, 10) || 0 };
  }).filter(e => e.subject && e.topic && e.title && e.file);
  return catalog;
}
/* Tách đề: qs (không chứa đáp án) – key/exps (đáp án + giải thích) tách riêng để không đưa vào DOM/sessionStorage. */
function parseQuiz(text) {
  const qs = [], key = [], exps = [];
  text.replace(/^\uFEFF/, '').split(/\r?\n[ \t]*\r?\n/).forEach((block, bi) => {
    const txt = [], opts = []; let ok = -1, exp = '';
    block.split(/\r?\n/).forEach(raw => {
      const l = raw.trim(); if (!l || l.startsWith('#')) return;
      const m = l.match(/^(\*?)\s*[A-H][.)]\s+(.+)$/);
      if (m) { if (m[1]) ok = opts.length; opts.push(m[2]); }
      else if (l.startsWith('>')) exp += (exp ? ' ' : '') + l.slice(1).trim();
      else txt.push(l);
    });
    if (txt.length && opts.length >= 2 && ok >= 0) { qs.push({ text: txt.join('\n'), opts }); key.push(ok); exps.push(exp); }
    else if (txt.length || opts.length) console.warn(`Bỏ qua khối ${bi + 1}: thiếu câu hỏi, phương án hoặc dấu * đáp án đúng.`);
  });
  return { qs, key, exps };
}

/* ---------- Đăng nhập / đăng ký (chỉ lưu localStorage, KHÔNG bảo mật như server) ---------- */
function renderAuth(mode = 'login') {
  $('#top').hidden = true;
  const reg = mode === 'register';
  app.innerHTML = `<div class="card auth"><h1>${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</h1>
    <form id="f" novalidate>
      <label>Tên đăng nhập<input name="u" required autocomplete="username" autocapitalize="none"></label>
      ${reg ? '<label>Họ tên<input name="n" required autocomplete="name"></label>' : ''}
      <label>Mật khẩu<input name="p" type="password" required autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
      <p class="err" id="err" role="alert"></p>
      <button class="btn primary">${reg ? 'Tạo tài khoản' : 'Đăng nhập'}</button>
    </form>
    <p>${reg ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'} <a href="#" id="sw">${reg ? 'Đăng nhập' : 'Đăng ký'}</a></p>
    <p class="note">Tài khoản chỉ tồn tại trong trình duyệt này và không đồng bộ giữa các thiết bị. Đây không phải cơ chế bảo mật của máy chủ; đừng dùng mật khẩu thật của bạn ở nơi khác.</p></div>`;
  $('#sw').onclick = e => { e.preventDefault(); renderAuth(reg ? 'login' : 'register'); };
  $('#f').onsubmit = async ev => {
    ev.preventDefault();
    const fd = new FormData(ev.target), u = fd.get('u').trim().toLowerCase(), p = fd.get('p');
    const err = m => { $('#err').textContent = m; };
    const users = LS.get(K.users, {});
    if (!/^[a-z0-9_.-]{3,30}$/.test(u)) return err('Tên đăng nhập gồm 3–30 ký tự: chữ thường, số, _ . -');
    if (reg) {
      const name = (fd.get('n') || '').trim();
      if (!name) return err('Vui lòng nhập họ tên.');
      if (p.length < 6) return err('Mật khẩu tối thiểu 6 ký tự.');
      if (users[u]) return err('Tên đăng nhập đã tồn tại trong trình duyệt này.');
      const salt = hex(crypto.getRandomValues(new Uint8Array(8)));
      users[u] = { name, salt, hash: await hashPw(p, salt), created: Date.now() };
      if (!LS.set(K.users, users)) return err('Không lưu được: trình duyệt đang chặn localStorage.');
    } else if (!users[u] || users[u].hash !== await hashPw(p, users[u].salt)) return err('Sai tên đăng nhập hoặc mật khẩu.');
    user = u; LS.set(K.session, u); applyTheme(); go('#/home');
  };
}
function renderUser() { const u = user && LS.get(K.users, {})[user]; $('#who').textContent = u ? u.name : ''; }
$('#logout').onclick = () => { stopTimer(); user = null; exam = null; last = null; LS.del(K.session); applyTheme(); route(); };

/* ---------- Router theo hash (chạy tốt khi triển khai trong thư mục con) ---------- */
async function route() {
  stopTimer(); app.onclick = app.onchange = null;
  const page = (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0];
  if (!user || !LS.get(K.users, {})[user]) { user = null; return renderAuth(); }
  $('#top').hidden = false; renderUser(); applyTheme();
  document.querySelectorAll('#top nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + page));
  try { await ({ home: pHome, history: pHistory, settings: pSettings, exam: pExam, result: pResult }[page] || pHome)(); }
  catch (e) { app.innerHTML = `<div class="card"><h2>Có lỗi xảy ra</h2><p class="err">${esc(e.message)}</p><a class="btn" href="#/home">Về trang chủ</a></div>`; }
}

/* ---------- Trang chọn đề ---------- */
async function pHome() {
  const cat = await loadCatalog();
  const saved = SS.get(K.exam);
  const resume = saved && saved.user === user ? `<div class="card banner"><span>Bạn đang làm dở: <b>${esc(saved.meta.title)}</b></span><a class="btn primary" href="#/exam">Tiếp tục</a></div>` : '';
  const tree = {};
  cat.forEach((e, i) => { e.i = i; ((tree[e.subject] ??= {})[e.topic] ??= []).push(e); });
  app.innerHTML = '<h1>Chọn đề thi</h1>' + resume + (cat.length ? Object.entries(tree).map(([s, tp]) =>
    `<details class="card" open><summary>${esc(s)}</summary>${Object.entries(tp).map(([t, list]) =>
      `<h3>${esc(t)}</h3>${list.map(e => `<div class="ex"><div><b>${esc(e.title)}</b><div class="muted">${e.minutes ? e.minutes + ' phút' : 'Không giới hạn thời gian'}</div></div><button class="btn primary" data-i="${e.i}">Làm bài</button></div>`).join('')}`).join('')}</details>`).join('')
    : '<p class="muted">Chưa có đề nào trong data/catalog.txt.</p>');
  app.onclick = async ev => {
    const b = ev.target.closest('[data-i]'); if (!b) return;
    b.disabled = true;
    try { await startExam(cat[+b.dataset.i]); } catch (e) { b.disabled = false; alert(e.message); }
  };
}

/* ---------- Làm bài ---------- */
function persist() {
  const e = exam;
  SS.set(K.exam, { user, meta: e.meta, order: e.order, optOrder: e.optOrder, answers: e.answers, flags: e.flags, cur: e.cur, startAt: e.startAt, endAt: e.endAt });
}
async function startExam(meta) {
  const saved = SS.get(K.exam);
  if (saved && saved.user === user) {
    if (saved.meta.file === meta.file) return go('#/exam');
    if (!confirm('Đang có bài làm dở. Bỏ bài đó và bắt đầu đề mới?')) return;
  }
  const data = parseQuiz(await fetchText(meta.file));
  if (!data.qs.length) throw new Error('File đề không có câu hỏi hợp lệ: ' + meta.file);
  const s = getSet(), idx = [...data.qs.keys()], now = Date.now();
  exam = { meta, ...data, order: s.shuffleQ ? shuffle(idx) : idx, optOrder: data.qs.map(q => { const o = [...q.opts.keys()]; return s.shuffleO ? shuffle(o) : o; }),
    answers: {}, flags: {}, cur: 0, startAt: now, endAt: meta.minutes ? now + meta.minutes * 60000 : 0 };
  persist(); go('#/exam');
}
async function pExam() {
  if (!exam) {   // khôi phục sau khi tải lại trang: tải lại file đề để dựng lại đáp án trong bộ nhớ
    const s = SS.get(K.exam); if (!s || s.user !== user) return go('#/home');
    const data = parseQuiz(await fetchText(s.meta.file));
    if (data.qs.length !== s.order.length) { SS.del(K.exam); throw new Error('File đề đã thay đổi nên không thể tiếp tục bài làm dở.'); }
    exam = { ...s, ...data };
  }
  drawExam();
  tick = setInterval(updateTimer, 1000);
}
function stopTimer() { clearInterval(tick); tick = null; }
function updateTimer() {
  const el = $('#timer'); if (!el || !exam) return;
  if (!exam.endAt) { el.textContent = 'Đã làm ' + fmt((Date.now() - exam.startAt) / 1000); return; }
  const left = Math.ceil((exam.endAt - Date.now()) / 1000);
  el.textContent = 'Còn ' + fmt(Math.max(left, 0)); el.classList.toggle('low', left <= 60);
  if (left <= 0) { stopTimer(); submitExam(true); }
}
function drawExam() {
  const e = exam, n = e.order.length, qi = e.order[e.cur], q = e.qs[qi];
  app.innerHTML = `<div class="bar"><strong>${esc(e.meta.title)}</strong><span id="timer" class="timer" role="timer"></span><button class="btn danger" data-a="submit">Nộp bài</button></div>
  <div class="layout"><section class="card"><p class="muted">Câu ${e.cur + 1} / ${n}</p>
    <h2 class="qtext">${esc(q.text).replace(/\n/g, '<br>')}</h2>
    <div role="radiogroup">${e.optOrder[qi].map((id, i) => `<label class="opt ${e.answers[qi] === id ? 'sel' : ''}"><input type="radio" name="o" value="${id}" ${e.answers[qi] === id ? 'checked' : ''}><span class="k">${L[i]}</span><span>${esc(q.opts[id])}</span></label>`).join('')}</div>
    <div class="nav"><button class="btn" data-a="prev" ${e.cur === 0 ? 'disabled' : ''}>Câu trước</button><button class="btn" data-a="next" ${e.cur === n - 1 ? 'disabled' : ''}>Câu sau</button><button class="btn" data-a="flag">${e.flags[qi] ? 'Bỏ đánh dấu' : 'Đánh dấu xem lại'}</button>${e.answers[qi] != null ? '<button class="btn" data-a="clear">Bỏ chọn</button>' : ''}</div></section>
  <aside class="card"><div class="grid">${e.order.map((x, i) => `<button class="dot ${e.answers[x] != null ? 'done' : ''} ${e.flags[x] ? 'flag' : ''} ${i === e.cur ? 'cur' : ''}" data-a="go" data-i="${i}" aria-label="Câu ${i + 1}">${i + 1}</button>`).join('')}</div>
    <p class="legend">Đã làm: ${Object.keys(e.answers).length}/${n}. Gạch vàng dưới ô = đã đánh dấu.</p></aside></div>`;
  updateTimer();
  app.onclick = ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'submit') return submitExam(false);
    if (a === 'go') e.cur = +b.dataset.i;
    else if (a === 'prev') e.cur = Math.max(0, e.cur - 1);
    else if (a === 'next') e.cur = Math.min(n - 1, e.cur + 1);
    else if (a === 'flag') { if (e.flags[qi]) delete e.flags[qi]; else e.flags[qi] = 1; }
    else if (a === 'clear') delete e.answers[qi];
    persist(); drawExam();
  };
  app.onchange = ev => { if (ev.target.name === 'o') { e.answers[qi] = +ev.target.value; persist(); drawExam(); } };
}
function submitExam(auto) {
  const e = exam, n = e.qs.length, un = n - Object.keys(e.answers).length;
  if (!auto && !confirm(un ? `Còn ${un} câu chưa trả lời. Nộp bài?` : 'Nộp bài?')) return;
  stopTimer();
  let correct = 0; e.qs.forEach((_, i) => { if (e.answers[i] === e.key[i]) correct++; });   // chấm điểm ở bước nộp bài
  const rec = { id: Date.now(), date: new Date().toISOString(), title: e.meta.title, subject: e.meta.subject, topic: e.meta.topic, file: e.meta.file,
    correct, total: n, score: Math.round(correct / n * 1000) / 100, duration: Math.round((Date.now() - e.startAt) / 1000), auto: !!auto };
  const h = LS.get(K.hist(user), []); h.push(rec);
  if (!LS.set(K.hist(user), h)) alert('Không lưu được lịch sử thi vào localStorage.');
  last = { ...e, rec }; exam = null; SS.del(K.exam); go('#/result');
}

/* ---------- Kết quả, lịch sử, cài đặt ---------- */
function pResult() {
  if (!last) return go('#/history');
  const r = last.rec, s = getSet();
  app.innerHTML = `<h1>Kết quả</h1><div class="card sum"><div class="big">${r.score.toFixed(2)}<small>/10</small></div><p>${esc(r.title)}</p>
    <p>Đúng <b>${r.correct}/${r.total}</b> câu. Thời gian làm bài ${fmt(r.duration)}${r.auto ? ' (hết giờ, hệ thống tự nộp)' : ''}.</p><a class="btn primary" href="#/home">Làm đề khác</a></div><h2>Xem lại bài làm</h2>` +
    last.order.map((qi, i) => {
      const q = last.qs[qi], a = last.answers[qi], ok = a === last.key[qi];
      return `<div class="card rv ${ok ? 'ok' : 'bad'}"><p class="muted">Câu ${i + 1}: ${a == null ? 'chưa trả lời' : ok ? 'đúng' : 'sai'}</p><h3>${esc(q.text).replace(/\n/g, '<br>')}</h3>
      ${last.optOrder[qi].map((id, j) => `<div class="opt ${id === last.key[qi] ? 'right' : id === a ? 'wrong' : ''}"><span class="k">${L[j]}</span><span>${esc(q.opts[id])}</span></div>`).join('')}
      ${s.explain && last.exps[qi] ? `<p class="exp">${esc(last.exps[qi])}</p>` : ''}</div>`;
    }).join('');
}
function pHistory() {
  const h = LS.get(K.hist(user), []).slice().reverse();
  const avg = h.length ? (h.reduce((a, r) => a + r.score, 0) / h.length).toFixed(2) : '–';
  app.innerHTML = `<h1>Lịch sử thi</h1><div class="card"><p>Số lượt thi: <b>${h.length}</b>. Điểm trung bình: <b>${avg}</b>/10.</p>${h.length
    ? `<div class="tw"><table><thead><tr><th>Thời gian</th><th>Đề</th><th>Đúng</th><th>Điểm</th><th>Thời lượng</th></tr></thead><tbody>${h.map(r =>
      `<tr><td>${new Date(r.date).toLocaleString('vi-VN')}</td><td>${esc(r.subject)} – ${esc(r.title)}</td><td>${r.correct}/${r.total}</td><td><b>${r.score.toFixed(2)}</b></td><td>${fmt(r.duration)}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="muted">Chưa có lượt thi nào. Vào mục Đề thi để bắt đầu.</p>'}</div>`;
}
function pSettings() {
  const s = getSet(), u = LS.get(K.users, {})[user];
  const cb = (id, t) => `<label class="row"><input type="checkbox" id="${id}" ${s[id] ? 'checked' : ''}> ${t}</label>`;
  app.innerHTML = `<h1>Cài đặt</h1><div class="card"><label>Họ tên hiển thị<input id="nm" value="${esc(u.name)}"></label>
    ${cb('shuffleQ', 'Xáo trộn thứ tự câu hỏi')}${cb('shuffleO', 'Xáo trộn thứ tự phương án')}${cb('explain', 'Hiện giải thích khi xem lại bài')}
    <label>Giao diện<select id="theme">${[['auto', 'Theo hệ thống'], ['light', 'Sáng'], ['dark', 'Tối']].map(([v, t]) => `<option value="${v}" ${s.theme === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <p class="muted" id="saved" role="status"></p><hr>
    <button class="btn" data-a="clear">Xóa lịch sử thi</button> <button class="btn danger" data-a="del">Xóa tài khoản</button></div>`;
  app.onchange = () => {
    const users = LS.get(K.users, {}); users[user].name = $('#nm').value.trim() || users[user].name; LS.set(K.users, users);
    LS.set(K.set(user), { shuffleQ: $('#shuffleQ').checked, shuffleO: $('#shuffleO').checked, explain: $('#explain').checked, theme: $('#theme').value });
    applyTheme(); renderUser(); $('#saved').textContent = 'Đã lưu cài đặt.';
  };
  app.onclick = ev => {
    const a = ev.target.dataset.a;
    if (a === 'clear' && confirm('Xóa toàn bộ lịch sử thi của tài khoản này?')) { LS.del(K.hist(user)); $('#saved').textContent = 'Đã xóa lịch sử.'; }
    if (a === 'del' && confirm('Xóa tài khoản và toàn bộ dữ liệu liên quan trong trình duyệt này?')) {
      const users = LS.get(K.users, {}); delete users[user]; LS.set(K.users, users);
      LS.del(K.hist(user)); LS.del(K.set(user)); SS.del(K.exam); $('#logout').click();
    }
  };
}

/* ---------- Khởi động ---------- */
if (location.protocol === 'file:') $('#warn').hidden = false;
addEventListener('hashchange', route);
route();
