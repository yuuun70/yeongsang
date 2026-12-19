/* 영상 사진 모음 — 뷰어 (reference/viewer_template.html 의 화면·동작을 그대로 옮김) */
(async function () {
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fname = t => t.replace(/ /g, '_') + '_영상사진.html';
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),1800)}

/* ---------- 1. 라이브러리 불러오기 ---------- */
const IS_DRIVE = Store.kind === 'drive';
if (IS_DRIVE) { $('btnExport').hidden = true; $('btnImport').hidden = true; $('btnShare').hidden = true; }
function showConnect(msg) {
  const L = $('loading'); L.innerHTML = '';
  const b = el('button', 'primary', '☁️ 구글 계정으로 연결'); b.onclick = () => Store.connect();
  L.append(el('div', null, msg || '처음 한 번 구글 계정으로 연결하면, Mac 앱이 올려 둔 사진과 캡션을 받아 와요.'), el('br'), b);
}
let lib;
try { lib = await Store.init(); }
catch (e) {
  if (e.needConnect) return showConnect();
  if (e.needShared) {   /* 친구: 공유받은 사진 폴더를 읽을 권한 받기 */
    const L = $('loading'); L.innerHTML = '';
    const b = el('button', 'primary', '📂 공유받은 사진 열기'); b.onclick = () => Store.connectShared();
    L.append(el('div', null, '공유받은 사진을 보려면, 구글 드라이브의 공유 파일을 읽는 권한을 한 번 허락해 주세요.'), el('br'),
      el('small', null, '"Google에서 확인하지 않은 앱" 화면이 나오면 [고급] → [이동]을 누르세요. 캡션을 고치면 내 드라이브에만 저장돼요.'), el('br'), el('br'), b);
    return;
  }
  $('loading').innerHTML = '';
  if (IS_DRIVE) $('loading').append('사진 모음을 열 수 없어요. ', el('br'), el('small', null, e.message || String(e)));
  else $('loading').append('라이브러리를 열 수 없어요. ', el('b', null, 'tools/serve.py'), ' 서버가 켜져 있는지 확인해 주세요.', el('br'), el('small', null, String(e)));
  return;
}
const chapters = lib.chapters || [];
if (!chapters.length) { $('loading').textContent = '라이브러리에 장이 없어요. 먼저 가져오기를 실행하세요.'; return; }
const want = new URLSearchParams(location.search).get('ch') || localStorage.getItem('yeongsang:lastch');
const ch = chapters.find(c => c.id === want) || chapters[0];
const CID = ch.id;
try { localStorage.setItem('yeongsang:lastch', CID); } catch (e) {}
if (Store.ensureChapter) {
  try {
    await Store.ensureChapter(CID, (got, total) => { $('loading').textContent = `${ch.title} 사진을 기기에 받는 중… ${Math.round(got / 1048576)} / ${Math.round(total / 1048576)}MB (처음 한 번만)`; });
  } catch (e) {
    if (e.needConnect) return showConnect('이 장의 사진을 받으려면 구글 연결이 필요해요.');
    $('loading').textContent = '사진을 받지 못했어요: ' + e.message; return;
  }
}

/* ---------- 2. 화면 만들기 (03_build_viewer_html.py 와 같은 구조) ---------- */
const capText = (key, orig) => { const v = Store.caption(CID, key); return v != null ? v : (orig || ''); };
let nimg = 0, nblk = 0;
document.title = ch.title + ' 영상 사진 모음';
$('title').firstChild.textContent = ch.title + ' 영상 사진 모음';
chapters.forEach(c => {
  const a = el('a', c.id === CID ? 'active' : null, c.title);
  a.href = '?ch=' + encodeURIComponent(c.id);
  $('chtabs').append(a);
});
const main = $('main'); main.innerHTML = '';
main.append(Object.assign(el('div', 'notice'), { innerHTML:
  '사진을 누르면 확대돼요 (휠·핀치 줌, 드래그 이동, 더블클릭 2.5배). <b>▶ 프레젠테이션</b>은 같은 케이스 사진을 한 페이지에 모아 한 장씩 넘겨요 (←/→ · 스와이프 · 화면 양옆 클릭, C 키로 캡션 가리기, Esc 종료). ' +
  '<b>✏️ 캡션 수정</b>을 켜면 케이스 캡션과 사진별 캡션을 고칠 수 있고 라이브러리에 바로 저장돼요. <b>🙈 답 가리기</b>를 켜면 캡션·질환명이 흐려지고, 마우스를 올리거나 톡 누르면 보여요 (Q 키). ' +
  '<b>🎯 퀴즈</b>는 케이스를 섞어서 사진을 보고 질환을 맞히는 문제를 내요 (장 여러 개를 섞을 수도 있어요). <b>💾 수정본 저장</b>은 캡션이 반영된 단독 HTML 파일을 만들어요.' }));
/* 오답 기록 (탭·퀴즈 공용): 틀리면 n+1, 예전에 틀린 문제를 맞히면 ok */
function getWrong(cid, key) { try { const t = Store.caption(cid, 'wrong:' + key); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
function recordResult(cid, key, ok) { if (!key) return; const w = getWrong(cid, key);
  if (!ok) Store.setCaption(cid, 'wrong:' + key, JSON.stringify({ n: ((w && w.n) || 0) + 1, ok: false }));
  else if (w && w.n && !w.ok) Store.setCaption(cid, 'wrong:' + key, JSON.stringify({ n: w.n, ok: true })); }
/* 문제 장(족보·사진단답): 채점·푼 위치·오답·☆ 체크 — 모두 캡션 저장 통로로 저장 → Mac·iPhone 맞춤, 계정마다 따로
   prog:<k> 족보 "변형.번호h|m" 목록 / 사진단답 "o"|"x" · wrong:<k> {"n":틀린 횟수,"ok":다시 맞힘} · pos 마지막으로 푼 문제 · chk:<k> ☆ */
const HASVS = ch.sections.some(s => s.blocks.some(b => b.vs));                       // 족보처럼 보기가 있는 장 (단원 제목은 안 가림)
const STUDY = ch.sections.some(s => s.blocks.some(b => b.quiz && (b.vs || b.quiz.pick)));
const LAB = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const isChk = key => Store.caption(CID, 'chk:' + key) === '1';
const getProg = key => Store.caption(CID, 'prog:' + key) || '';
function qEl(b) {
  const d = el('div', 'bq'); d.dataset.text = b.q;
  if (!b.vs) { d.textContent = b.q; return d; }
  const lines = b.q.split('\n'), head = (lines[0].match(/^\[[^\]]*\]/) || [''])[0], src = lines.filter(l => l.startsWith('출제: ')).pop();
  b.vs.forEach((v, vi) => {
    const vv = el('div', 'vv'); vv.append(el('div', 'vq', (vi === 0 && head ? head + ' ' : '') + v.s));
    const need = v.any ? 1 : v.ans.length;
    if (v.ans.length > 1) vv.append(el('div', 'need', v.any ? `답 ${v.ans.length}개 중 1개만 골라도 돼요` : `답 ${v.ans.length}개`));
    const ol = el('ol', 'op'); ol.dataset.need = need; ol.dataset.vi = vi;
    v.o.forEach((o, i) => { const li = el('li', v.ans.includes(i) ? 'ok' : null); li.dataset.i = i; li.append(el('i', null, LAB[i] || (i + 1) + ')'), o); ol.append(li); });
    vv.append(ol); d.append(vv);
  });
  if (src) d.append(el('div', 'vsrc', src));
  return d;
}
function blkDone(blk, on) { blk.classList.toggle('done', on); blk.querySelectorAll('.cap.qz').forEach(c => c.classList.toggle('reveal', on)); }
/* 한 블록의 상태를 Store에서 읽어 그림 (처음·누를 때·다른 기기 반영 때 모두 여기) */
function paint(blk) {
  const k = blk.dataset.k, cb = blk.querySelector('.chkb');
  if (cb) { const on = isChk(k); cb.textContent = on ? '★ 체크됨' : '☆ 체크'; cb.classList.toggle('on', on); blk.classList.toggle('chk', on); }
  const p = getProg(k); let solved = false;
  if (blk.dataset.kind === 'vs') {
    blk.querySelectorAll('.op li').forEach(l => l.classList.remove('hit', 'miss'));
    p.split(' ').filter(Boolean).forEach(t => { const m = t.match(/^(\d+)\.(\d+)([hm])$/); if (!m) return;
      const li = blk.querySelector(`.op[data-vi="${m[1]}"] li[data-i="${m[2]}"]`); if (li) li.classList.add(m[3] === 'h' ? 'hit' : 'miss'); });
    solved = [...blk.querySelectorAll('.op')].some(ol => ol.querySelectorAll('.hit,.miss').length >= +ol.dataset.need);
  } else if (blk.dataset.kind === 'sg') {
    solved = p === 'o' || p === 'x';
    blk.querySelectorAll('.sg button').forEach(b => b.classList.toggle('on', b.dataset.sg === p));
  }
  blk.classList.toggle('solved', solved);
  if (solved) blkDone(blk, true); else if (blk.classList.contains('done') && !blk.dataset.peek) blkDone(blk, false);
  const w = getWrong(CID, k), wb = blk.querySelector('.wbadge');
  if (wb) { wb.hidden = !(w && w.n); if (w && w.n) wb.firstChild.textContent = `❌ ${w.n}번 틀림` + (w.ok ? ' · ✔ 다시 맞힘' : ''); }
  blk.classList.toggle('wrong', !!(w && w.n));
}
if (STUDY) {
  const bar = el('div', 'jkbar'); bar.id = 'jkbar';
  const mk = (id, t) => { const b = el('button', null, t); b.id = id; bar.append(b); return b; };
  mk('jkGo', '📍 이어서 풀기'); mk('jkOnly', '☆ 체크한 것만'); mk('jkWrong', '❌ 오답만'); mk('jkAgain', '↺ 다시 풀기'); mk('jkReset', '체크 모두 지우기');
  bar.append(el('span', 'jkn'), el('span', 'jkhint', HASVS ? '🙈 답 가리기를 켜고 보기를 누르면 바로 채점돼요. 푼 문제·오답은 저장돼서 iPhone과 맞춰져요.' : '🙈 답 가리기를 켜고 가린 답을 눌러 확인한 뒤 ⭕/❌를 누르세요. 푼 문제·오답은 저장돼서 iPhone과 맞춰져요.'));
  main.append(bar);
}
ch.sections.forEach((s, si0) => {
  const si = si0 + 1, sec = el('section'); sec.id = 's' + si; sec.dataset.title = s.title;
  const h2 = el('h2'); h2.append(el('span', HASVS ? null : 'qz', s.title), ' ');
  const pb = el('button', null, '▶ 여기부터'); pb.dataset.present = si + '-1'; h2.append(pb); sec.append(h2);
  const cnt = s.blocks.reduce((n, b) => n + b.images.length, 0);
  sec.append(el('div', 'meta', `사진 ${cnt}장 · 케이스 ${s.blocks.length}개`));
  if (s.note) sec.append(el('div', HASVS ? 'snote' : 'snote qz', s.note));
  s.blocks.forEach((b, bi0) => {
    const bid = si + '-' + (bi0 + 1), blk = el('div', 'block'); blk.dataset.b = bid; blk.dataset.k = b.capkey;
    const n = b.images.length, imgs = el('div', 'imgs');
    imgs.setAttribute('style', '--c:' + (n === 1 ? 1 : (n === 2 || n === 4) ? 2 : 3));
    b.images.forEach(im => {
      const fig = el('figure'); fig.dataset.w = im.w; fig.dataset.h = im.h; fig.dataset.file = im.file;
      const wrap = el('div', 'imgwrap'), img = el('img');
      img.loading = 'lazy'; img.decoding = 'async'; img.alt = ''; img.src = Store.imgURL(CID, im.file);
      wrap.append(img); fig.append(wrap);
      const ic = el('div', 'icap cap qz', capText(im.key, im.cap)); ic.dataset.k = im.key; fig.append(ic);
      imgs.append(fig); nimg++;
    });
    const bline = el('div', 'bline');
    const bc = el('div', 'bcap cap qz', capText(b.capkey, b.cap)); bc.dataset.k = b.capkey;
    const bb = el('button', null, '▶'); bb.dataset.present = bid; bb.title = '여기부터 프레젠테이션';
    bline.append(bc);
    if (STUDY) { const cb = el('button', 'chkb'); cb.title = '다시 볼 문제로 표시'; bline.append(cb); }
    bline.append(bb); if (n) blk.append(imgs); if (b.q) blk.append(qEl(b)); blk.append(bline);   // q: 문제 문장 (답 가리기에도 보임)
    if (STUDY && (b.vs || (b.quiz && b.quiz.pick))) {
      blk.dataset.kind = b.vs ? 'vs' : 'sg';
      const foot = el('div', 'sfoot');
      if (!b.vs) { const sg = el('div', 'sg'); sg.append(el('span', null, '스스로 채점:'));
        [['o', '⭕ 맞음'], ['x', '❌ 틀림']].forEach(([v, t]) => { const x = el('button', null, t); x.dataset.sg = v; sg.append(x); }); foot.append(sg); }
      const wb = el('span', 'wbadge'); wb.hidden = true; const wx = el('button', 'wx', '오답에서 빼기 ×'); wb.append(el('span'), wx); foot.append(wb);
      blk.append(foot);
    }
    sec.append(blk); nblk++;
  });
  main.append(sec);
  const t = el('a', HASVS ? null : 'qz', s.title.replace(/ \(.*?\)/g, '')); t.href = '#s' + si; $('toc').append(t);
});
$('subtitle').textContent = (ch.subtitle ? ch.subtitle + ' · ' : '') + `사진 ${nimg}장 · 케이스 ${nblk}개`;
if (STUDY) {
  let mode = null;   // null | 'chk' | 'wrong'
  const allB = () => [...document.querySelectorAll('main .block')], qB = () => allB().filter(b => b.dataset.kind);
  const cnt = () => {
    const B = qB(), nc = allB().filter(b => b.classList.contains('chk')).length, nw = B.filter(b => b.classList.contains('wrong')).length;
    document.querySelector('#jkbar .jkn').textContent = `푼 문제 ${B.filter(b => b.classList.contains('solved')).length} / ${B.length} · 체크 ${nc} · 오답 ${nw}`;
    $('jkOnly').textContent = mode === 'chk' ? `★ 체크한 것만 (${nc}) — 전체 보기` : '☆ 체크한 것만';
    $('jkWrong').textContent = mode === 'wrong' ? `❌ 오답만 (${nw}) — 전체 보기` : `❌ 오답만 (${nw})`;
    $('jkGo').disabled = !Store.caption(CID, 'pos');
  };
  const filt = () => {
    allB().forEach(b => b.classList.toggle('gone', mode === 'chk' ? !b.classList.contains('chk') : mode === 'wrong' ? !b.classList.contains('wrong') : false));
    document.querySelectorAll('main section').forEach((sec, i) => { const any = !!sec.querySelector('.block:not(.gone)'); sec.classList.toggle('gone', !any); const t = $('toc').children[i]; if (t) t.classList.toggle('gone', !any); });
    $('jkOnly').classList.toggle('on', mode === 'chk'); $('jkWrong').classList.toggle('on', mode === 'wrong'); cnt();
  };
  const setMode = m => { mode = mode === m ? null : m; filt(); scrollTo(0, 0); };
  $('jkOnly').onclick = () => setMode('chk');
  $('jkWrong').onclick = () => setMode('wrong');
  // 위쪽 사진이 늦게 읽히면 위치가 밀리므로, 잠깐 동안 몇 번 다시 맞춤
  const goTo = blk => { const fix = () => scrollTo(0, blk.getBoundingClientRect().top + scrollY - (document.querySelector('header').offsetHeight || 0) - 10);
    fix(); [150, 400, 800, 1300, 2000].forEach(t => setTimeout(fix, t)); blk.classList.add('flash'); setTimeout(() => blk.classList.remove('flash'), 2200); };
  $('jkGo').onclick = () => {
    const B = qB().filter(b => !b.classList.contains('gone')), i = B.findIndex(b => b.dataset.k === Store.caption(CID, 'pos'));
    const nx = B.slice(i + 1).find(b => !b.classList.contains('solved')) || B.find(b => !b.classList.contains('solved')) || B[i];
    if (nx) goTo(nx);
  };
  $('jkAgain').onclick = () => {
    const bs = qB().filter(b => !b.classList.contains('gone') && getProg(b.dataset.k));
    if (!bs.length) { allB().forEach(b => { delete b.dataset.peek; blkDone(b, false); }); return; }
    if (!confirm(`보이는 문제 중 푼 문제 ${bs.length}개의 채점 기록을 지울까요?\n(오답 횟수와 ☆ 체크는 남아요)`)) return;
    bs.forEach(b => { Store.setCaption(CID, 'prog:' + b.dataset.k, ''); delete b.dataset.peek; b.classList.remove('sgopen'); paint(b); }); cnt();
  };
  $('jkReset').onclick = () => { const bs = allB().filter(b => b.classList.contains('chk')); if (!bs.length || !confirm(`체크 ${bs.length}개를 모두 지울까요?`)) return; bs.forEach(b => { Store.setCaption(CID, 'chk:' + b.dataset.k, ''); paint(b); }); filt(); };
  const solvedNow = (blk, ok) => { recordResult(CID, blk.dataset.k, ok); Store.setCaption(CID, 'pos', blk.dataset.k); paint(blk); if (mode === 'wrong') cnt(); else cnt(); };
  main.addEventListener('click', e => {
    const blk = e.target.closest('.block'); if (!blk) return;
    if (e.target.closest('.chkb')) { Store.setCaption(CID, 'chk:' + blk.dataset.k, isChk(blk.dataset.k) ? '' : '1'); paint(blk); mode === 'chk' ? filt() : cnt(); return; }
    if (e.target.closest('.wx')) { Store.setCaption(CID, 'wrong:' + blk.dataset.k, ''); paint(blk); mode === 'wrong' ? filt() : cnt(); return; }
    const sgb = e.target.closest('.sg button');
    if (sgb) { if (getProg(blk.dataset.k) === sgb.dataset.sg) return; Store.setCaption(CID, 'prog:' + blk.dataset.k, sgb.dataset.sg); solvedNow(blk, sgb.dataset.sg === 'o'); return; }
    const li = e.target.closest('.op li'); if (!li || editing) return;
    const ol = li.parentNode;
    if (!document.body.classList.contains('quiz') || blk.classList.contains('done') || li.matches('.hit,.miss')) return;
    const hit = li.classList.contains('ok');
    Store.setCaption(CID, 'prog:' + blk.dataset.k, (getProg(blk.dataset.k) + ` ${ol.dataset.vi}.${li.dataset.i}${hit ? 'h' : 'm'}`).trim());
    paint(blk);
    if (ol.querySelectorAll('.hit,.miss').length >= +ol.dataset.need) solvedNow(blk, !ol.querySelector('.miss'));
  });
  // 가려진 정답을 직접 눌러 열면: 족보는 정답 보기에 ✓, 사진단답은 ⭕/❌ 버튼이 나옴 (한 번 더 누르면 닫힘)
  document.addEventListener('click', e => { const c = e.target.closest('main .bcap.qz'); if (!c) return; const blk = c.closest('.block');
    setTimeout(() => { const on = c.classList.contains('reveal'); if (on) blk.dataset.peek = '1'; else delete blk.dataset.peek;
      if (!blk.classList.contains('solved')) blk.classList.toggle('done', on); if (on) blk.classList.add('sgopen'); }); }, true);
  window.studyRemote = keys => { let n = 0; keys.forEach(k => { const m = k.match(/^([^|]*)\|(chk|prog|wrong):(.*)$/); if (!m || m[1] !== CID) return;
    const b = document.querySelector(`main .block[data-k="${CSS.escape(m[3])}"]`); if (b) { paint(b); n++; } }); if (n) { mode ? filt() : cnt(); } };
  allB().forEach(paint); setTimeout(cnt);
}
{ const a = document.querySelector('.chtabs a.active'); if (a) a.scrollIntoView({ inline: 'center', block: 'nearest' }); }

/* ---------- 3. 저장 상태 표시 ---------- */
Store.onStatus(st => { const d = $('syncDot'); d.classList.toggle('err', st === 'error');
  d.textContent = st === 'saving' ? '저장 중…' : st === 'error' ? '⚠︎ 저장 안 됨 (서버 꺼짐?)' : st === 'saved' ? '✓ 저장됨' : st === 'local' ? '✓ 기기에 저장됨 (연결되면 드라이브에도 저장)' : '';
  if (st === 'saved') { clearTimeout(d.t); d.t = setTimeout(() => { if (d.textContent === '✓ 저장됨') d.textContent = ''; }, 2000); } });
window.addEventListener('pagehide', () => Store.flushNow());

/* ---------- 4. 뷰어 동작 (viewer_template 그대로, 저장만 Store 사용) ---------- */
const blocks=[...document.querySelectorAll('.block')];
const capEls=[...document.querySelectorAll('main .cap')];
const capOf=k=>document.querySelector('main .cap[data-k="'+CSS.escape(k)+'"]');
const persistEl=c=>Store.setCaption(CID,c.dataset.k,c.textContent);

/* editing */
let editing=false;
function setEdit(on){editing=on;document.body.classList.toggle('editing',on);$('btnEdit').classList.toggle('on',on);$('pEditBtn').classList.toggle('on',on);$('btnEdit').textContent=on?'✅ 수정 끝':'✏️ 캡션 수정';
  capEls.forEach(c=>c.contentEditable=on?'true':'false');$('pCap').contentEditable=on?'true':'false';document.querySelectorAll('#pGrid .pic').forEach(p=>p.contentEditable=on?'true':'false');
  if(pcur>=0)renderPresent();if(!on)Store.flushNow()}
$('btnEdit').onclick=()=>{setEdit(!editing);if(editing)toast('캡션을 눌러서 고치세요')};

/* ☁️ 구글 드라이브 연동 상태 */
{
  const B=$('btnCloud');let last={state:'off'};
  const ago=t=>{const m=Math.round((Date.now()-t)/60000);return m<1?'방금':m+'분 전'};
  const show=c=>{last=c;B.classList.toggle('warn',c.state==='connect'||c.state==='error');
    B.textContent=c.state==='off'?'☁️ 연결':c.state==='connect'?'☁️ 다시 연결':c.state==='busy'?'☁️ '+c.msg:c.state==='error'?'☁️ ⚠︎ 동기화 오류':'☁️ ✓';
    B.title=c.state==='ok'?'구글 드라이브와 맞춰짐 ('+ago(c.at)+') — 누르면 지금 다시 맞춤':c.state==='error'?c.msg:c.state==='off'?'구글 드라이브에 연결해서 iPhone·iPad와 맞추기':'';};
  Store.onCloud(show);
  B.onclick=()=>{if(last.state==='off'||last.state==='connect')Store.connect();
    else if(last.state==='busy')toast(last.msg);
    else{if(last.state==='error')toast('⚠︎ '+last.msg);Store.syncNow();}};
  /* 다른 기기에서 고친 캡션이 들어오면 화면에도 반영 (고치는 중엔 건드리지 않음) */
  Store.onRemote(keys=>{if(window.studyRemote)studyRemote(keys);if(editing)return;let n=0;
    keys.forEach(k=>{const [cid,...rest]=k.split('|');if(cid!==CID)return;const c=capOf(rest.join('|'));if(c){c.textContent=Store.caption(CID,rest.join('|'));n++}});
    if(n){if(pcur>=0)renderPresent();toast(`다른 기기에서 고친 캡션 ${n}개를 반영했어요`)}});
}
$('pEditBtn').onclick=()=>setEdit(!editing);
function enterBlur(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.target.blur()}e.stopPropagation()}
capEls.forEach(c=>{c.addEventListener('input',()=>persistEl(c));c.addEventListener('keydown',enterBlur)});
$('pCap').addEventListener('input',()=>{if(pcur>=0){const c=capOf(blocks[pcur].querySelector('.bcap').dataset.k);c.textContent=$('pCap').textContent;persistEl(c)}});
$('pCap').addEventListener('keydown',enterBlur);

/* 답 가리기 (Q) */
function setQuiz(on){document.body.classList.toggle('quiz',on);$('btnQuiz').classList.toggle('on',on);$('btnQuiz').textContent=on?'🙉 답 보이기':'🙈 답 가리기';
  document.querySelectorAll('.qz.reveal').forEach(e=>e.classList.remove('reveal'));document.querySelectorAll('.block.done:not(.solved)').forEach(b=>{b.classList.remove('done');delete b.dataset.peek});document.querySelectorAll('.block.solved .cap.qz').forEach(c=>c.classList.add('reveal'));document.querySelectorAll('.block.sgopen:not(.solved)').forEach(b=>b.classList.remove('sgopen'));try{localStorage.setItem('yeongsang:quiz',on?'1':'')}catch(e){}}
$('btnQuiz').onclick=()=>setQuiz(!document.body.classList.contains('quiz'));
setQuiz(localStorage.getItem('yeongsang:quiz')==='1');
document.addEventListener('click',e=>{if(!document.body.classList.contains('quiz')||editing)return;
  const q=e.target.closest('.qz');if(!q||q.closest('nav.toc'))return;   // 목차는 그대로 이동
  if(!q.classList.contains('reveal')){q.classList.add('reveal');e.preventDefault();e.stopPropagation()}else q.classList.remove('reveal')},true);

/* save: 캡션이 반영된 단독 HTML (기존 파일과 같은 형식) */
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const toDataURL=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob)});
let saving=false;
$('btnSave').onclick=async()=>{
  if(saving)return;saving=true;if(editing)setEdit(false);
  try{
    toast('파일을 만드는 중… (사진이 많으면 몇 초 걸려요)');
    const tpl=await fetch('viewer_template.html',{cache:'no-cache'}).then(r=>r.text());
    const tabs=chapters.map(c=>`<a href="${esc(fname(c.title))}"${c.id===CID?' class=active':''}>${esc(c.title)}</a>`).join('');
    const secs=[],toc=[];
    for(const [i,sec] of [...document.querySelectorAll('main section')].entries()){
      const si=i+1,bl=[];
      for(const b of sec.querySelectorAll('.block')){
        const figs=[];
        for(const f of b.querySelectorAll('figure')){
          const blob=await fetch(f.querySelector('img').src).then(r=>{if(!r.ok)throw new Error('사진을 읽지 못했어요');return r.blob()});
          const src=await toDataURL(blob);const ic=f.querySelector('.icap');
          figs.push(`<figure data-w="${f.dataset.w}" data-h="${f.dataset.h}"><div class="imgwrap"><img loading="lazy" decoding="async" src="${src}" alt=""></div><div class="icap cap" data-k="${esc(ic.dataset.k)}">${esc(ic.textContent)}</div></figure>`);
        }
        const n=figs.length,c=n===1?1:(n===2||n===4)?2:3,bc=b.querySelector('.bcap'),bid=b.dataset.b;
        const bq=b.querySelector('.bq');
        bl.push(`<div class="block" data-b="${bid}">${n?`<div class="imgs" style="--c:${c}">${figs.join('')}</div>`:''}${bq?`<div style="margin-top:10px;font-size:14px;line-height:1.55;white-space:pre-wrap;background:#f4f1ea;border-radius:8px;padding:8px 10px">${esc(bq.dataset.text||bq.textContent)}</div>`:''}<div class="bline"><div class="bcap cap" data-k="${esc(bc.dataset.k)}">${esc(bc.textContent)}</div><button data-present="${bid}" title="여기부터 프레젠테이션">▶</button></div></div>`);
      }
      const t=sec.dataset.title;
      secs.push(`<section id="s${si}" data-title="${esc(t)}"><h2>${esc(t)} <button data-present="${si}-1">▶ 여기부터</button></h2>${sec.querySelector('.meta').outerHTML}${sec.querySelector('.snote')?`<div class="meta" style="color:#4a463f">${esc(sec.querySelector('.snote').textContent)}</div>`:''}${bl.join('')}</section>`);
      toc.push(`<a href="#s${si}">${esc(t.replace(/ \(.*?\)/g,''))}</a>`);
    }
    const full=ch.title+' 영상 사진 모음';
    const html=tpl.split('__TITLE__').join(esc(full)).replace('__COUNT__',String(nimg)).replace('__BLOCKS__',String(nblk))
      .replace('__CHTABS__',()=>tabs).replace('__TOC__',()=>toc.join('')).replace('__SECTIONS__',()=>secs.join('\n')).replace('__KEY__',()=>JSON.stringify(CID));
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));a.download=fname(ch.title);
    document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},10000);
    toast('캡션이 반영된 HTML을 저장했어요 (다운로드 폴더)');
  }catch(e){toast('저장 실패: '+e.message)}finally{saving=false}
};

/* 📦 한꺼번에 내보내기 (Mac 서버) */
{
  const P=$('expPanel'),list=$('exList');let job=null,pollT=null;
  chapters.forEach(c=>{const l=el('label'),cb=el('input');cb.type='checkbox';cb.checked=true;cb.value=c.id;l.append(cb,' '+c.title);list.append(l)});
  const boxes=()=>[...list.querySelectorAll('input')];
  $('exAll').onclick=()=>boxes().forEach(b=>b.checked=true);$('exNone').onclick=()=>boxes().forEach(b=>b.checked=false);
  $('exThis').onclick=()=>boxes().forEach(b=>b.checked=b.value===CID);
  $('btnExport').onclick=()=>{if(editing)setEdit(false);P.hidden=false};
  $('exClose').onclick=()=>{P.hidden=true};P.addEventListener('click',e=>{if(e.target===P)P.hidden=true});
  async function poll(){clearTimeout(pollT);const j=(await fetch('../api/jobs').then(r=>r.json()).catch(()=>({})))[job];
    if(!j){$('exStat').textContent='상태를 알 수 없어요';$('exGo').disabled=false;return}
    if(j.state==='완료'){$('exStat').textContent=`✅ 끝났어요: HTML ${j.html}개 · 사진 zip ${j.zip}개 (사진 ${j.images}장) → 다운로드 › 영상사진모음_내보내기 › ${j.out.split('/').pop()}`;$('exOpen').hidden=false;$('exGo').disabled=false}
    else if(j.state==='실패'){$('exStat').textContent='⚠︎ 실패: '+(j.msg||'');$('exGo').disabled=false}
    else{$('exStat').textContent=j.state+' …';pollT=setTimeout(poll,700)}}
  $('exGo').onclick=async()=>{const ids=boxes().filter(b=>b.checked).map(b=>b.value);const html=$('exHtml').checked,zip=$('exZip').checked;
    if(!ids.length||(!html&&!zip)){$('exStat').textContent='장과 내보낼 종류를 하나 이상 골라 주세요';return}
    $('exGo').disabled=true;$('exOpen').hidden=true;$('exStat').textContent='고친 캡션 저장 중…';await Store.flushNow();
    try{const r=await fetch('../api/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:ids.length===chapters.length?[]:ids,html,zip})}).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()});
      job=r.job;poll()}catch(e){$('exStat').textContent='⚠︎ 내보내기를 시작하지 못했어요 (서버를 다시 켜 주세요): '+e.message;$('exGo').disabled=false}};
  $('exOpen').onclick=()=>fetch('../api/open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({job})});
}

/* 🎯 퀴즈
   - 족보·사진단답 장: 블록의 quiz 데이터로 출제 (실제 시험 보기·정답 번호 / 보기가 없으면 같은 유형의 다른 답으로 보기 만들기)
   - 강의 장: 케이스 사진을 모두 보여 주고 질환(섹션 제목) 고르기 */
const Exam=(()=>{
  const P=$('examPanel'),list=$('emList'),SL=$('emSecs'),O=$('exam'),G=$('eGrid'),CH=$('eChoices'),CFG='yeongsang:examcfg';
  let qs=[],qi=0,score=0,wrong=[],answered=false,cfg=null,res=null,sel=new Set();
  const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const capLib=(cid,key,orig)=>{const v=Store.caption(cid,key);return v!=null?v:(orig||'')};
  const norm=t=>String(t).replace(/\s+/g,'').toLowerCase();
  let saved={};try{saved=JSON.parse(localStorage.getItem(CFG)||'{}')}catch(e){}
  /* 범위 → 문제 재료(case) 목록 */
  const chkd=(cid,b)=>Store.caption(cid,'chk:'+b.capkey)==='1';
  function casesOf(c,offSecs,photoOnly){const off=new Set(offSecs||[]),oc=$('emChk').checked,ow=$('emWrong').checked;
    return c.sections.flatMap((s,si)=>off.has(si)?[]:s.blocks.filter(b=>(b.quiz||b.images.length)&&(!photoOnly||b.images.length)&&(!oc||chkd(c.id,b))&&(!ow||((getWrong(c.id,b.capkey)||{}).n>0))).map(b=>({cid:c.id,ch:c.title,sec:s.title,si,b})))}
  const titlesOf=c=>[...new Set(c.sections.filter(s=>s.blocks.some(b=>b.images.length&&!b.quiz)).map(s=>s.title))];
  /* ---------- 시작 창 ---------- */
  const has=id=>chapters.some(c=>c.id===id);
  const defIds=(saved.ids||[]).filter(has).length?(saved.ids||[]).filter(has):(['jokbo','photo-sa'].filter(has).length?['jokbo','photo-sa'].filter(has):[CID]);
  let offs=saved.offs||{};   // 장id → 뺀 단원 번호들
  chapters.forEach(c=>{const l=el('label'),cb=el('input');cb.type='checkbox';cb.value=c.id;cb.checked=defIds.includes(c.id);l.append(cb,' '+c.title);list.append(l)});
  if(saved.photo)$('emPhoto').checked=true;
  if(saved.n){const r=document.querySelector(`input[name=emN][value="${saved.n}"]`);if(r)r.checked=true}
  const boxes=()=>[...list.querySelectorAll('input')],picked=()=>boxes().filter(b=>b.checked).map(b=>b.value);
  /* 고른 장마다 단원/분류 목록 (펼쳐서 고르기) */
  function drawSecs(){SL.innerHTML='';
    chapters.filter(c=>picked().includes(c.id)&&c.sections.length>1).forEach(c=>{
      const d=el('details'),sm=el('summary'),off=new Set(offs[c.id]||[]);
      const on=c.sections.length-off.size;sm.textContent=`${c.title} — 단원 ${on}/${c.sections.length}`;d.append(sm);
      const bt=el('div','chs');const a=el('button',null,'모두'),z=el('button',null,'하나도 안 함');bt.append(a,z);d.append(bt);
      const box=el('div','chlist');
      c.sections.forEach((s,si)=>{const l=el('label'),cb=el('input');cb.type='checkbox';cb.checked=!off.has(si);
        const n=casesOf({...c,sections:[s]},[],$('emPhoto').checked).length;l.append(cb,` ${s.title} `,el('small',null,`(${n})`));
        cb.onchange=()=>{const o=new Set(offs[c.id]||[]);cb.checked?o.delete(si):o.add(si);offs[c.id]=[...o];sm.textContent=`${c.title} — 단원 ${c.sections.length-o.size}/${c.sections.length}`;updN()};box.append(l)});
      a.onclick=()=>{offs[c.id]=[];drawSecs();updN();SL.querySelectorAll('details').forEach(x=>{if(x.firstChild.textContent.startsWith(c.title))x.open=true})};
      z.onclick=()=>{offs[c.id]=c.sections.map((_,i)=>i);drawSecs();updN();SL.querySelectorAll('details').forEach(x=>{if(x.firstChild.textContent.startsWith(c.title))x.open=true})};
      d.append(box);SL.append(d)})}
  const allCases=ids=>chapters.filter(c=>ids.includes(c.id)).flatMap(c=>casesOf(c,offs[c.id],$('emPhoto').checked));
  const updN=()=>{const n=allCases(picked()).length;$('emAllN').textContent=`(${n}문제)`;$('emCount').textContent=n?`고른 범위: ${n}문제`:'고른 범위에 문제가 없어요'};
  list.addEventListener('change',()=>{drawSecs();updN()});$('emPhoto').onchange=$('emChk').onchange=$('emWrong').onchange=()=>{drawSecs();updN()};
  $('emAll').onclick=()=>{boxes().forEach(b=>b.checked=true);drawSecs();updN()};
  $('emThis').onclick=()=>{boxes().forEach(b=>b.checked=b.value===CID);drawSecs();updN()};
  $('btnExam').onclick=()=>{if(editing)setEdit(false);$('emStat').textContent='';$('emGo').disabled=false;resumeBox();drawSecs();updN();P.hidden=false};
  $('emClose').onclick=()=>P.hidden=true;P.addEventListener('click',e=>{if(e.target===P)P.hidden=true});
  $('emGo').onclick=async()=>{
    const ids=picked(),n=(document.querySelector('input[name=emN]:checked')||{}).value||'20';
    if(!ids.length){$('emStat').textContent='장을 하나 이상 골라 주세요';return}
    if(!allCases(ids).length){$('emStat').textContent='고른 범위에 문제가 없어요';return}
    try{localStorage.setItem(CFG,JSON.stringify({ids,offs,n,photo:$('emPhoto').checked}))}catch(e){}
    if(!await prep(ids))return;
    cfg={ids,n};begin(allCases(ids),n);
  };
  /* iPhone: 고른 장의 사진 묶음을 먼저 받음 */
  async function prep(ids){
    $('emGo').disabled=true;
    try{
      if(Store.ensureChapter)for(const id of ids){const c=chapters.find(c=>c.id===id);if(!c)continue;
        $('emStat').textContent=c.title+' 사진 준비 중…';
        await Store.ensureChapter(id,(got,total)=>{$('emStat').textContent=`${c.title} 사진을 기기에 받는 중… ${Math.round(got/1048576)} / ${Math.round(total/1048576)}MB`})}
    }catch(e){$('emStat').textContent=e.needConnect?'⚠︎ 이 장의 사진을 받으려면 ☁️ 구글 연결이 필요해요':'⚠︎ 사진을 받지 못했어요: '+e.message;$('emGo').disabled=false;return false}
    $('emGo').disabled=false;$('emStat').textContent='';P.hidden=true;return true}
  /* ---------- 이어하기: 진행 상태를 '_|quiz' 캡션으로 저장 (기기끼리 맞춤) ---------- */
  const loadSt=()=>{try{const t=Store.caption('_','quiz');return t?JSON.parse(t):null}catch(e){return null}};
  function saveSt(){if(!qs.length||res)return;const nx=answered?qi+1:qi;
    if(nx>=qs.length){Store.setCaption('_','quiz','');return}
    Store.setCaption('_','quiz',JSON.stringify({t:Date.now(),ids:cfg.ids,n:cfg.n,qi:nx,score,wrong:wrong.map(q=>qs.indexOf(q)),
      qs:qs.map(q=>{const e={c:q.cid,k:q.b.capkey};if(q.vi!=null)e.vi=q.vi;if(q.shuf)e.o=q.opts;if(q.pickedIdx)e.p=q.pickedIdx;return e})}))}
  function resumeBox(){const st=loadSt(),box=$('emResume');
    if(!st||!st.qs||st.qi>=st.qs.length){box.hidden=true;return}
    const names=st.ids.map(id=>(chapters.find(c=>c.id===id)||{}).title).filter(Boolean).join(', ');
    $('emResumeTxt').textContent=`진행 중인 퀴즈: ${st.qi+1} / ${st.qs.length}번째 · 맞음 ${st.score}${names?' · '+names:''}`;box.hidden=false}
  $('emResumeDrop').onclick=()=>{if(confirm('진행 중인 퀴즈를 버릴까요?')){Store.setCaption('_','quiz','');resumeBox()}};
  $('emResumeGo').onclick=async()=>{const st=loadSt();if(!st)return;
    const map=new Map();chapters.forEach(c=>c.sections.forEach((s,si)=>s.blocks.forEach(b=>map.set(c.id+'|'+b.capkey,{cid:c.id,ch:c.title,sec:s.title,si,b}))));
    if(!await prep(st.ids))return;
    cfg={ids:st.ids,n:st.n};
    const keep=[];st.qs.forEach((e,i)=>{const k=map.get(e.c+'|'+e.k);if(k)keep.push([i,make(k,e)])});   // 없어진 문제는 건너뜀
    const idx=new Map(keep.map(([i,q],j)=>[i,j]));qs=keep.map(([,q])=>q);
    wrong=(st.wrong||[]).filter(i=>idx.has(i)).map(i=>qs[idx.get(i)]);
    let nq=0;for(const [i] of keep){if(i<st.qi)nq++}qi=nq;score=st.score||0;
    if(qi>=qs.length){Store.setCaption('_','quiz','');resumeBox();return}
    O.classList.add('open');document.body.style.overflow='hidden';show()};
  /* ---------- 문제 만들기 ---------- */
  /* 보기가 없는 문제: 같은 단원·같은 유형의 다른 답 → 같은 장의 같은 유형 → 다른 장의 같은 유형 */
  function pickPool(k){const c=chapters.find(c=>c.id===k.cid),qz=k.b.quiz,out=[],seen=new Set([norm(qz.pick)]);
    const add=bs=>shuffle(bs.filter(b=>b.quiz&&b.quiz.pick&&b.quiz.pool===qz.pool).map(b=>b.quiz.pick)).forEach(t=>{if(!seen.has(norm(t))){seen.add(norm(t));out.push(t)}});
    add(c.sections[k.si].blocks);add(c.sections.flatMap(s=>s.blocks));chapters.filter(x=>x.id!==c.id).forEach(x=>add(x.sections.flatMap(s=>s.blocks)));
    if(out.length<3)add(chapters.flatMap(x=>x.sections.flatMap(s=>s.blocks)).map(b=>b.quiz&&b.quiz.pick?{quiz:{pick:b.quiz.pick,pool:qz.pool}}:b));
    return out.slice(0,3)}
  function make(k,sv){const qz=k.b.quiz,q=Object.assign({},k,{picked:null,dom:null});sv=sv||{};
    if(qz&&qz.opts){const vs=qz.vars&&qz.vars.length?qz.vars:null;q.vi=vs?(sv.vi!=null&&vs[sv.vi]?sv.vi:Math.floor(Math.random()*vs.length)):null;const v=vs?vs[q.vi]:qz;   // 비슷한 문제(변형) 중 하나
      q.text=v.s||v.q;q.opts=v.o||v.opts.slice();q.ok=new Set(v.ans);q.any=!!v.any}
    else if(qz&&qz.pick){q.text=qz.q||'이 사진의 답은?';q.shuf=1;q.opts=sv.o&&sv.o.includes(qz.pick)?sv.o:shuffle([qz.pick,...pickPool(k)]);q.ok=new Set([q.opts.indexOf(qz.pick)])}
    else{const c=chapters.find(c=>c.id===k.cid);
      const others=shuffle(chapters.filter(x=>x.id!==k.cid&&cfg.ids.includes(x.id))).concat(shuffle(chapters.filter(x=>x.id!==k.cid&&!cfg.ids.includes(x.id))));
      const pool=[...new Set([...shuffle(titlesOf(c)),...others.flatMap(x=>shuffle(titlesOf(x)))])].filter(t=>t!==k.sec);
      q.text='이 케이스의 질환은?';q.shuf=1;q.opts=sv.o&&sv.o.includes(k.sec)?sv.o:shuffle([k.sec,...pool.slice(0,3)]);q.ok=new Set([q.opts.indexOf(k.sec)])}
    q.multi=q.ok.size>1&&!q.any;q.answerText=[...q.ok].sort((a,b)=>a-b).map(i=>q.opts[i]).join(' / ');
    if(sv.p){q.pickedIdx=sv.p;q.picked=sv.p.map(i=>q.opts[i]).join(' / ')}return q}
  function begin(cases,n){
    qs=shuffle(cases.slice());if(n!=='all')qs=qs.slice(0,+n);
    qs=qs.map(k=>make(k));qi=0;score=0;wrong=[];answered=false;res=null;saveSt();
    O.classList.add('open');document.body.style.overflow='hidden';show();
  }
  /* 확대 화면(openZoom)이 쓰는 모양(section > .block > figure) — 답하기 전엔 답·캡션 비움 */
  function dom(q){if(q.dom)return q.dom;
    const sec=el('section'),blk=el('div','block');sec.append(blk);
    q.b.images.forEach(im=>{const f=el('figure');f.dataset.w=im.w;f.dataset.h=im.h;const img=el('img');img.alt='';img.src=Store.imgURL(q.cid,im.file);
      f.append(img,el('div','icap'));blk.append(f)});
    blk.append(el('div','bcap'));return q.dom={sec,blk}}
  function fillCaps(q,on){const d=dom(q);d.sec.dataset.title=on?q.ch+' · '+(q.b.quiz?q.answerText:q.sec):'🎯 퀴즈 — 답을 고르면 정답이 보여요';
    [...d.blk.querySelectorAll('figure')].forEach((f,i)=>{const im=q.b.images[i];f.querySelector('.icap').textContent=on?capLib(q.cid,im.key,im.cap):''});
    d.blk.querySelector('.bcap').textContent=on?capLib(q.cid,q.b.capkey,q.b.cap):''}
  function grid(){const q=qs[qi],d=dom(q),figs=[...d.blk.querySelectorAll('figure')];G.innerHTML='';O.classList.toggle('noimg',!figs.length);if(!figs.length)return;
    const ratios=figs.map(f=>(+f.dataset.w||4)/(+f.dataset.h||3)),hasPic=answered&&figs.some(f=>f.querySelector('.icap').textContent.trim());
    const L=layout(figs.length,G.clientWidth||innerWidth-20,(G.clientHeight||innerHeight-300)-(hasPic?22*Math.ceil(figs.length/2):0),ratios);
    G.style.gridTemplateColumns='repeat('+L.c+',minmax(0,1fr))';G.style.gridTemplateRows='repeat('+L.r+',minmax(0,1fr))';
    figs.forEach((f,i)=>{const cell=el('div','pcell'),pi=el('div','pi'),im=el('img');im.src=f.querySelector('img').src;pi.append(im);pi.onclick=()=>openZoom(d.blk,i);cell.append(pi);
      if(answered)cell.append(el('div','pic',f.querySelector('.icap').textContent));G.append(cell)})}
  function chkPaint(){const b=$('eChk'),q=qs[qi];b.hidden=!!res||!q;if(q&&!res){const on=chkd(q.cid,q.b);b.textContent=on?'★':'☆';b.classList.toggle('on',on)}}
  $('eChk').onclick=()=>{const q=qs[qi];if(!q||res)return;Store.setCaption(q.cid,'chk:'+q.b.capkey,chkd(q.cid,q.b)?'':'1');chkPaint()};
  function top(){$('eTop').textContent=res?'🎯 퀴즈 결과':`🎯 ${qi+1} / ${qs.length}`;$('eScore').textContent=res?'':`맞음 ${score}`}
  function show(){if(res){res.remove();res=null}
    CH.hidden=false;$('eFoot').hidden=false;$('eQ').hidden=false;
    answered=false;sel=new Set();const q=qs[qi];O.classList.toggle('noimg',!q.b.images.length);fillCaps(q,false);top();
    $('eQ').textContent=q.text+(q.any?`  (답 ${q.ok.size}개 중 1개만 고르기)`:q.multi&&!/답\s*\d+\s*개/.test(q.text)?`  (답 ${q.ok.size}개)`:'');chkPaint();
    CH.innerHTML='';CH.classList.toggle('many',q.opts.length>6);q.opts.forEach((t,i)=>{const b=el('button');b.append(el('span','n',String(i+1)),t);b.onclick=()=>choose(i);CH.append(b)});
    $('eFb').textContent=q.multi?`정답을 ${q.ok.size}개 골라서 확인을 누르세요`:(q.b.images.length?'사진을 누르면 확대돼요':'보기를 고르세요');
    $('eNext').textContent='확인';$('eNext').hidden=!q.multi;grid();
    const nx=qs[qi+1];if(nx)nx.b.images.forEach(im=>{new Image().src=Store.imgURL(nx.cid,im.file)})}   // 다음 문제 사진 미리 읽기
  function choose(i){if(answered||res)return;const q=qs[qi];
    if(!q.multi){sel=new Set([i]);answer();return}
    sel.has(i)?sel.delete(i):sel.add(i);CH.children[i].classList.toggle('sel',sel.has(i));
    $('eFb').textContent=`${sel.size}개 골랐어요 (정답 ${q.ok.size}개) — 확인을 누르세요`}
  function answer(){if(answered||res||!sel.size)return;answered=true;const q=qs[qi];
    q.pickedIdx=[...sel];q.picked=q.pickedIdx.sort((a,b)=>a-b).map(i=>q.opts[i]).join(' / ');
    const ok=q.any?[...sel].every(i=>q.ok.has(i)):sel.size===q.ok.size&&[...sel].every(i=>q.ok.has(i));
    if(ok)score++;else wrong.push(q);
    recordResult(q.cid,q.b.capkey,ok);saveSt();const wr=getWrong(q.cid,q.b.capkey);
    [...CH.children].forEach((b,j)=>{b.disabled=true;b.classList.remove('sel');if(q.ok.has(j))b.classList.add('right');else if(sel.has(j))b.classList.add('wrong')});
    fillCaps(q,true);top();
    const fb=$('eFb');fb.innerHTML='';
    fb.append(ok?el('span','ok','⭕ 정답!'):el('span','ng','❌ 틀렸어요'),' ',el('span','ch',q.ch+' · '+q.sec));
    const bc=capLib(q.cid,q.b.capkey,q.b.cap);
    if(!ok&&!/^\s*정답\s*:/.test(bc))fb.append('\n정답: '+q.answerText);
    if(bc)fb.append('\n'+bc);
    if(q.b.q){const src=(q.b.q.match(/출제: .*/)||[''])[0];if(src)fb.append('\n'+src)}
    if(wr&&wr.n)fb.append(el('div','ewr',ok?`✔ 예전에 ${wr.n}번 틀렸던 문제를 맞혔어요`:`❌ 오답 노트에 기록 (지금까지 ${wr.n}번 틀림)`));
    $('eNext').textContent=qi===qs.length-1?'결과 보기 ›':'다음 ›';$('eNext').hidden=false;grid()}
  function next(){if(!answered){if(qs[qi]&&qs[qi].multi)answer();return}if(qi<qs.length-1){qi++;show()}else result()}
  function result(){Store.setCaption('_','quiz','');$('eChk').hidden=true;CH.hidden=true;$('eFoot').hidden=true;$('eQ').hidden=true;O.classList.remove('noimg');G.innerHTML='';
    res=el('div','eres');$('eStage').append(res);top();
    const pct=Math.round(score/qs.length*100);
    res.append(el('h3',null,`${score} / ${qs.length}  (${pct}%)`),el('div','sub',wrong.length?`틀린 문제 ${wrong.length}개 — 누르면 크게 볼 수 있어요`:'모두 맞혔어요! 🎉'));
    const bs=el('div','btns');
    if(wrong.length){const b=el('button','primary','틀린 문제만 다시 풀기');b.onclick=()=>begin(wrong.map(q=>({cid:q.cid,ch:q.ch,sec:q.sec,si:q.si,b:q.b})),'all');bs.append(b)}
    if(wrong.length){const b=el('button',null,'틀린 문제 모두 ☆ 체크');b.onclick=()=>{wrong.forEach(q=>Store.setCaption(q.cid,'chk:'+q.b.capkey,'1'));b.textContent=`☆ ${wrong.length}개 체크했어요`;b.disabled=true};bs.append(b)}
    const again=el('button',wrong.length?null:'primary','새로 섞어서 다시');again.onclick=()=>begin(allCases(cfg.ids),cfg.n);
    const cl=el('button',null,'닫기');cl.onclick=close;bs.append(again,cl);res.append(bs);
    const wl=el('div','wl');
    wrong.forEach(q=>{const w=el('div','wi'),tx=el('div','tx');
      if(q.b.images.length){const th=el('div','th'),img=el('img');img.src=Store.imgURL(q.cid,q.b.images[0].file);th.append(img);w.append(th);w.onclick=()=>openZoom(dom(q).blk,0)}
      else w.style.cursor='default';
      tx.append(el('div','qq',q.text.length>90?q.text.slice(0,90)+'…':q.text),el('div','a','정답: '+q.answerText),el('div','m','내 답: '+q.picked),el('div','c',q.ch+' · '+q.sec+(q.b.images.length>1?` · 사진 ${q.b.images.length}장`:'')));
      w.append(tx);wl.append(w)});
    res.append(wl)}
  function close(){O.classList.remove('open','noimg');if(res){res.remove();res=null}G.innerHTML='';qs=[];document.body.style.overflow=''}
  $('eClose').onclick=close;$('eNext').onclick=next;
  return{
    isOpen:()=>O.classList.contains('open'),
    panelOpen:()=>!P.hidden,closePanel:()=>{P.hidden=true},
    key(e){if(e.key==='Escape'){close();return}if(res)return;
      if(/^[1-9]$/.test(e.key)){const i=+e.key-1;if(i<CH.children.length)choose(i)}
      else if(['Enter','ArrowRight',' '].includes(e.key)){e.preventDefault();next()}},
    resize(){if(O.classList.contains('open')&&!res&&qs.length)grid()},
    cur:()=>qs[qi]   // 확인용
  };
})();

window.__exam=Exam;   // 확인(자동 시험)용

/* 👥 공유 (Mac): 공유 폴더를 볼 수 있는 사람 관리 */
{
  const P=$('shPanel'),L=$('shList'),st=t=>$('shStat').textContent=t;
  async function load(){L.innerHTML='';
    if(!GDrive.valid()){L.append(el('div','none','먼저 위쪽 ☁️ 버튼으로 구글에 연결해 주세요.'));return}
    st('불러오는 중…');
    try{const ps=await Store.shareList();st('');
      if(!ps.length)L.append(el('div','none','아직 공유한 사람이 없어요.'));
      ps.forEach(p=>{const it=el('div','it'),b=el('button',null,'빼기');it.append(el('span',null,p.emailAddress||p.displayName||p.type),el('small',null,p.role==='reader'?'보기 전용':p.role));
        b.onclick=async()=>{b.disabled=true;st('빼는 중…');try{await Store.shareRemove(p.id);await load();st('공유를 뺐어요')}catch(e){st('⚠︎ '+e.message);b.disabled=false}};it.append(b);L.append(it)});
    }catch(e){st('⚠︎ '+(e.auth?'구글 연결이 필요해요 (☁️ 다시 연결)':e.message))}}
  $('btnShare').onclick=()=>{if(editing)setEdit(false);st('');P.hidden=false;load()};
  $('shClose').onclick=()=>P.hidden=true;P.addEventListener('click',e=>{if(e.target===P)P.hidden=true});
  $('shAdd').onclick=async()=>{const m=$('shEmail').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)){st('이메일 주소를 확인해 주세요');return}
    if(!GDrive.valid()){st('먼저 ☁️ 구글에 연결해 주세요');return}
    $('shAdd').disabled=true;st('공유하는 중…');
    try{await Store.shareAdd(m);$('shEmail').value='';await load();st('✅ '+m+' 에게 보기 전용으로 공유했어요')}catch(e){st('⚠︎ 공유하지 못했어요: '+e.message)}finally{$('shAdd').disabled=false}};
  $('shEmail').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')$('shAdd').click()});
}

/* presentation: one block per page */
let pcur=-1;
function layout(n,W,H,ratios){let best=null;if(!n)return{c:1,r:1,area:0};
  for(let c=1;c<=n;c++){const r=Math.ceil(n/c),cw=(W-(c-1)*8)/c,ch=(H-(r-1)*8)/r;let area=0;
    ratios.forEach(a=>{const w=Math.min(cw,ch*a);area+=w*(w/a)});if(!best||area>best.area)best={c,r,area}}return best}
function renderPresent(){const b=blocks[pcur];const figs=[...b.querySelectorAll('figure')];const g=$('pGrid');g.innerHTML='';
  const ratios=figs.map(f=>(+f.dataset.w||4)/(+f.dataset.h||3));
  const hasPic=figs.some(f=>f.querySelector('.icap').textContent.trim());
  const L=layout(figs.length,g.clientWidth||innerWidth-20,(g.clientHeight||innerHeight-140)-(hasPic?22*Math.ceil(figs.length/2):0),ratios);
  g.style.gridTemplateColumns='repeat('+L.c+',minmax(0,1fr))';g.style.gridTemplateRows='repeat('+L.r+',minmax(0,1fr))';
  figs.forEach((f,i)=>{const cell=document.createElement('div');cell.className='pcell';
    const pi=document.createElement('div');pi.className='pi';const im=document.createElement('img');im.src=f.querySelector('img').src;pi.appendChild(im);
    pi.onclick=()=>openZoom(b,i);cell.appendChild(pi);
    const pc=document.createElement('div');pc.className='pic qz';pc.textContent=f.querySelector('.icap').textContent;
    if(editing){pc.contentEditable='true';if(!pc.textContent)pc.style.display='block';pc.dataset.ph='1'}
    pc.addEventListener('input',()=>{const ic=f.querySelector('.icap');ic.textContent=pc.textContent;persistEl(ic)});pc.addEventListener('keydown',enterBlur);
    cell.appendChild(pc);g.appendChild(cell)});
  const bq=b.querySelector('.bq');$('pQ').textContent=bq?(bq.dataset.text||bq.textContent):'';$('present').classList.toggle('noimg',!figs.length);
  $('pCap').textContent=b.querySelector('.bcap').textContent;$('pCap').classList.remove('reveal');$('pSec').classList.remove('reveal');
  $('pSec').classList.toggle('qz',!HASVS);$('pSec').textContent=b.closest('section').dataset.title;$('pCount').textContent=(pcur+1)+' / '+blocks.length}
function present(i){pcur=Math.max(0,Math.min(blocks.length-1,i));$('present').classList.add('open');document.body.style.overflow='hidden';renderPresent();
  if(document.documentElement.requestFullscreen&&!document.fullscreenElement){document.documentElement.requestFullscreen().catch(()=>{})}}
function closePresent(){$('present').classList.remove('open');document.body.style.overflow='';const b=blocks[pcur];pcur=-1;
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});if(b)b.scrollIntoView({block:'center'})}
const pnext=()=>{if(pcur<blocks.length-1){pcur++;renderPresent()}},pprev=()=>{if(pcur>0){pcur--;renderPresent()}};
$('btnPresent').onclick=()=>present(0);
document.querySelectorAll('[data-present]').forEach(b=>b.onclick=()=>present(blocks.indexOf(document.querySelector('.block[data-b="'+b.dataset.present+'"]'))));
$('pClose').onclick=closePresent;$('pL').onclick=pprev;$('pR').onclick=pnext;
$('pCapBtn').onclick=()=>{$('present').classList.toggle('hidecap');$('zoom').classList.toggle('hidecap',$('present').classList.contains('hidecap'));$('pCapBtn').classList.toggle('on',$('present').classList.contains('hidecap'))};
/* swipe in presentation */
{let sx=null,sy=0,st=0;const ps=$('pStage');
 ps.addEventListener('pointerdown',e=>{sx=e.clientX;sy=e.clientY;st=Date.now()});
 ps.addEventListener('pointerup',e=>{if(sx==null)return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.3&&Date.now()-st<700){dx<0?pnext():pprev()}sx=null})}

/* zoom viewer */
let zlist=[],zcur=-1,zblock=null,s=1,tx=0,ty=0,bw=0,bh=0;const zs=$('zStage'),zi=$('zImg');
function fit(){const W=zs.clientWidth,H=zs.clientHeight,nw=zi.naturalWidth||1,nh=zi.naturalHeight||1;const r=Math.min(W/nw,H/nh);bw=nw*r;bh=nh*r;zi.style.width=bw+'px';zi.style.height=bh+'px'}
function apply(){zi.style.transform=`translate(${tx}px,${ty}px) scale(${s})`;zs.classList.toggle('zoomed',s>1.01)}
function reset(){fit();s=1;tx=(zs.clientWidth-bw)/2;ty=(zs.clientHeight-bh)/2;apply()}
function clamp(){const W=zs.clientWidth,H=zs.clientHeight,w=bw*s,h=bh*s;tx=w<=W?(W-w)/2:Math.min(0,Math.max(W-w,tx));ty=h<=H?(H-h)/2:Math.min(0,Math.max(H-h,ty))}
function zoomAt(ns,cx,cy){ns=Math.min(10,Math.max(1,ns));const r=zs.getBoundingClientRect();const px=cx-r.left,py=cy-r.top;tx=px-(px-tx)*(ns/s);ty=py-(py-ty)*(ns/s);s=ns;clamp();apply()}
function zshow(i){if(i<0||i>=zlist.length)return;zcur=i;const f=zlist[i];zi.onload=reset;zi.src=f.querySelector('img').src;if(zi.complete)reset();
  const ic=f.querySelector('.icap').textContent.trim(),bc=zblock.querySelector('.bcap').textContent;$('zCap').textContent=ic?ic+'\n'+bc:bc;
  $('zCap').classList.remove('reveal');$('zSec').classList.remove('reveal');
  $('zSec').classList.toggle('qz',!HASVS);$('zSec').textContent=zblock.closest('section').dataset.title;$('zCount').textContent=(i+1)+' / '+zlist.length}
function openZoom(block,i){zblock=block;zlist=[...block.querySelectorAll('figure')];$('zoom').classList.toggle('one',zlist.length<2);$('zoom').classList.add('open');document.body.style.overflow='hidden';
  zshow(i);$('zHint').style.opacity=1;setTimeout(()=>$('zHint').style.opacity=0,2500)}
function closeZoom(){$('zoom').classList.remove('open');zcur=-1;if(pcur<0&&!Exam.isOpen())document.body.style.overflow=''}
document.querySelectorAll('.block').forEach(b=>b.querySelectorAll('figure').forEach((f,i)=>f.querySelector('.imgwrap').onclick=()=>openZoom(b,i)));
$('zClose').onclick=closeZoom;$('zReset').onclick=reset;$('zL').onclick=e=>{e.stopPropagation();zshow(zcur-1)};$('zR').onclick=e=>{e.stopPropagation();zshow(zcur+1)};
zs.addEventListener('wheel',e=>{e.preventDefault();zoomAt(s*Math.exp(-e.deltaY*0.0015),e.clientX,e.clientY)},{passive:false});
const pts=new Map();let start=null,pinch=null,lastTap=0,moved=false;
zs.addEventListener('pointerdown',e=>{if(e.target.classList.contains('navz'))return;zs.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=false;
  if(pts.size===1)start={x:e.clientX,y:e.clientY,tx,ty,t:Date.now()};
  if(pts.size===2){const [a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),s}}});
zs.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pts.size===2&&pinch){const [a,b]=[...pts.values()];zoomAt(pinch.s*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d,(a.x+b.x)/2,(a.y+b.y)/2);moved=true;return}
  if(pts.size===1&&start){const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)+Math.abs(dy)>6)moved=true;if(s>1.01){tx=start.tx+dx;ty=start.ty+dy;clamp();apply()}}});
function up(e){if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(pts.size<2)pinch=null;
  if(pts.size===0&&start){const dx=e.clientX-start.x,dy=e.clientY-start.y,dt=Date.now()-start.t;
    if(s<=1.01&&Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.3&&dt<700){dx<0?zshow(zcur+1):zshow(zcur-1)}
    else if(!moved){const now=Date.now();if(now-lastTap<300){s>1.01?reset():zoomAt(2.5,e.clientX,e.clientY);lastTap=0}else lastTap=now}
    start=null}}
zs.addEventListener('pointerup',up);zs.addEventListener('pointercancel',up);

/* keys & resize */
document.addEventListener('keydown',e=>{const t=document.activeElement;if(t&&t.isContentEditable)return;
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(!$('expPanel').hidden){if(e.key==='Escape')$('expPanel').hidden=true;return}
  if(Exam.panelOpen()){if(e.key==='Escape')Exam.closePanel();return}
  if(!$('shPanel').hidden){if(e.key==='Escape')$('shPanel').hidden=true;return}
  if(zcur>=0){if(e.key==='Escape')closeZoom();else if(e.key==='ArrowRight')zshow(zcur+1);else if(e.key==='ArrowLeft')zshow(zcur-1);
    else if(e.key==='+'||e.key==='=')zoomAt(s*1.4,innerWidth/2,innerHeight/2);else if(e.key==='-')zoomAt(s/1.4,innerWidth/2,innerHeight/2);else if(e.key==='0')reset();else if(e.key==='c'||e.key==='C')$('pCapBtn').click();
    else if(e.key==='q'||e.key==='Q')$('btnQuiz').click();return}
  if(Exam.isOpen()){Exam.key(e);return}
  if(e.key==='q'||e.key==='Q'){$('btnQuiz').click();return}
  if(pcur>=0){if(e.key==='Escape')closePresent();else if(['ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();pnext()}else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();pprev()}else if(e.key==='c'||e.key==='C')$('pCapBtn').click()}});
window.addEventListener('resize',()=>{if(zcur>=0)reset();if(pcur>=0)renderPresent();Exam.resize()});
document.addEventListener('fullscreenchange',()=>setTimeout(()=>{if(zcur>=0)reset();if(pcur>=0)renderPresent()},80));
if(location.hash){const t=document.querySelector(location.hash);if(t)t.scrollIntoView()}
/* 구글에 잠깐 다녀왔으면 보던 위치로 */
{const y=GDrive.takeScroll();if(y)setTimeout(()=>window.scrollTo(0,y),50)}
/* 앱으로 돌아왔을 때 구글 출입증(1시간)이 끝났으면 저절로 다시 받아 옴 — 프레젠테이션·확대·수정 중엔 안 함 */
document.addEventListener('visibilitychange',async()=>{
  if(document.visibilityState!=='visible'||pcur>=0||zcur>=0||editing||GDrive.valid()||!GDrive.wasConnected())return;
  await Store.flushNow();GDrive.silentIfNeeded();});
})();
