/* 영상 사진 모음 — 뷰어 (reference/viewer_template.html 의 화면·동작을 그대로 옮김) */
(async function () {
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fname = t => t.replace(/ /g, '_') + '_영상사진.html';
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),1800)}

/* ---------- 1. 라이브러리 불러오기 ---------- */
const IS_DRIVE = Store.kind === 'drive';
if (IS_DRIVE) { $('btnExport').hidden = true; $('btnImport').hidden = true; }
function showConnect(msg) {
  const L = $('loading'); L.innerHTML = '';
  const b = el('button', 'primary', '☁️ 구글 계정으로 연결'); b.onclick = () => Store.connect();
  L.append(el('div', null, msg || '처음 한 번 구글 계정으로 연결하면, Mac 앱이 올려 둔 사진과 캡션을 받아 와요.'), el('br'), b);
}
let lib;
try { lib = await Store.init(); }
catch (e) {
  if (e.needConnect) return showConnect();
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
  '<b>💾 수정본 저장</b>은 캡션이 반영된 단독 HTML 파일을 만들어요.' }));
ch.sections.forEach((s, si0) => {
  const si = si0 + 1, sec = el('section'); sec.id = 's' + si; sec.dataset.title = s.title;
  const h2 = el('h2'); h2.append(el('span', 'qz', s.title), ' ');
  const pb = el('button', null, '▶ 여기부터'); pb.dataset.present = si + '-1'; h2.append(pb); sec.append(h2);
  const cnt = s.blocks.reduce((n, b) => n + b.images.length, 0);
  sec.append(el('div', 'meta', `사진 ${cnt}장 · 케이스 ${s.blocks.length}개`));
  if (s.note) sec.append(el('div', 'snote qz', s.note));
  s.blocks.forEach((b, bi0) => {
    const bid = si + '-' + (bi0 + 1), blk = el('div', 'block'); blk.dataset.b = bid;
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
    bline.append(bc, bb); blk.append(imgs, bline); sec.append(blk); nblk++;
  });
  main.append(sec);
  const t = el('a', 'qz', s.title.replace(/ \(.*?\)/g, '')); t.href = '#s' + si; $('toc').append(t);
});
$('subtitle').textContent = (ch.subtitle ? ch.subtitle + ' · ' : '') + `사진 ${nimg}장 · 케이스 ${nblk}개`;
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
  Store.onRemote(keys=>{if(editing)return;let n=0;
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
  document.querySelectorAll('.qz.reveal').forEach(e=>e.classList.remove('reveal'));try{localStorage.setItem('yeongsang:quiz',on?'1':'')}catch(e){}}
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
        bl.push(`<div class="block" data-b="${bid}"><div class="imgs" style="--c:${c}">${figs.join('')}</div><div class="bline"><div class="bcap cap" data-k="${esc(bc.dataset.k)}">${esc(bc.textContent)}</div><button data-present="${bid}" title="여기부터 프레젠테이션">▶</button></div></div>`);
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

/* presentation: one block per page */
let pcur=-1;
function layout(n,W,H,ratios){let best=null;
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
  $('pCap').textContent=b.querySelector('.bcap').textContent;$('pCap').classList.remove('reveal');$('pSec').classList.remove('reveal');
  $('pSec').textContent=b.closest('section').dataset.title;$('pCount').textContent=(pcur+1)+' / '+blocks.length}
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
  $('zSec').textContent=zblock.closest('section').dataset.title;$('zCount').textContent=(i+1)+' / '+zlist.length}
function openZoom(block,i){zblock=block;zlist=[...block.querySelectorAll('figure')];$('zoom').classList.toggle('one',zlist.length<2);$('zoom').classList.add('open');document.body.style.overflow='hidden';
  zshow(i);$('zHint').style.opacity=1;setTimeout(()=>$('zHint').style.opacity=0,2500)}
function closeZoom(){$('zoom').classList.remove('open');zcur=-1;if(pcur<0)document.body.style.overflow=''}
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
  if(zcur>=0){if(e.key==='Escape')closeZoom();else if(e.key==='ArrowRight')zshow(zcur+1);else if(e.key==='ArrowLeft')zshow(zcur-1);
    else if(e.key==='+'||e.key==='=')zoomAt(s*1.4,innerWidth/2,innerHeight/2);else if(e.key==='-')zoomAt(s/1.4,innerWidth/2,innerHeight/2);else if(e.key==='0')reset();else if(e.key==='c'||e.key==='C')$('pCapBtn').click();
    else if(e.key==='q'||e.key==='Q')$('btnQuiz').click();return}
  if(e.key==='q'||e.key==='Q'){$('btnQuiz').click();return}
  if(pcur>=0){if(e.key==='Escape')closePresent();else if(['ArrowRight','PageDown',' '].includes(e.key)){e.preventDefault();pnext()}else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();pprev()}else if(e.key==='c'||e.key==='C')$('pCapBtn').click()}});
window.addEventListener('resize',()=>{if(zcur>=0)reset();if(pcur>=0)renderPresent()});
document.addEventListener('fullscreenchange',()=>setTimeout(()=>{if(zcur>=0)reset();if(pcur>=0)renderPresent()},80));
if(location.hash){const t=document.querySelector(location.hash);if(t)t.scrollIntoView()}
/* 구글에 잠깐 다녀왔으면 보던 위치로 */
{const y=GDrive.takeScroll();if(y)setTimeout(()=>window.scrollTo(0,y),50)}
/* 앱으로 돌아왔을 때 구글 출입증(1시간)이 끝났으면 저절로 다시 받아 옴 — 프레젠테이션·확대·수정 중엔 안 함 */
document.addEventListener('visibilitychange',async()=>{
  if(document.visibilityState!=='visible'||pcur>=0||zcur>=0||editing||GDrive.valid()||!GDrive.wasConnected())return;
  await Store.flushNow();GDrive.silentIfNeeded();});
})();
