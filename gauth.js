/* 구글 로그인 + 드라이브 '숨은 앱 공간'(appDataFolder) — Mac 앱·iPhone/iPad 앱 공통
   - 앱을 열 때: 연결한 적이 있고 시간이 지났으면 페이지 이동 방식으로 조용히 다시 연결 (iOS 홈 화면 앱에서 시험 통과)
   - 버튼으로 연결: 팝업 방식 (안 되면 페이지 이동)
   - 토큰은 1시간짜리, 이 기기에만 저장 */
window.GDrive = (function () {
  const CLIENT_ID = '784740513284-ukm00obkutdtl2cuan8be29b0tu5kvab.apps.googleusercontent.com';
  /* 권한: 숨은 앱 공간(캡션) + 이 앱이 만든 파일(공유 폴더 올리기·공유하기).
     공유받은 사진을 읽는 사람(친구)만 '드라이브 읽기'를 추가로 받음 (READ 표시가 켜진 기기) */
  const G = 'https://www.googleapis.com/auth/', BASE = [G + 'drive.appdata', G + 'drive.file'], READS = G + 'drive.readonly';
  const RD = 'yeongsang:gread';
  const scopeStr = () => BASE.concat(ls.get(RD) ? [READS] : []).join(' ');
  const TK = 'yeongsang:gtok', HINT = 'yeongsang:ghint', WAS = 'yeongsang:gconnected', TRY = 'yeongsang:gsilent', ST = 'yeongsang:gstate';
  const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
  const ls = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch (e) {} }, del(k) { try { localStorage.removeItem(k) } catch (e) {} } };
  let tok = null; try { tok = JSON.parse(ls.get(TK) || 'null') } catch (e) {}
  let needConnect = false, lastErr = '', returnY = 0;
  const redirectURI = location.origin + location.pathname;

  function setTok(t, sec, scope) { tok = { t, exp: Date.now() + sec * 1000, scope: scope || '' }; ls.set(TK, JSON.stringify(tok)); ls.set(WAS, '1'); ls.del(TRY); needConnect = false;
    // 어느 계정인지 기억 → 다음 조용한 연결 때 구글이 계정을 묻지 않게 (구글에만 보냄)
    fetch(API + '/about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + t } }).then(r => r.ok ? r.json() : null)
      .then(j => { if (j && j.user && j.user.emailAddress) ls.set(HINT, j.user.emailAddress); }).catch(() => {});
  }
  const has = s => !!(tok && (' ' + tok.scope + ' ').includes(' ' + s + ' '));
  const valid = () => !!(tok && tok.exp > Date.now() + 60000 && BASE.every(has));   // 예전(권한이 적은) 출입증은 다시 연결

  /* 페이지 이동 방식에서 돌아왔을 때 주소의 #access_token 읽기 */
  function handleReturn() {
    const h = location.hash;
    if (!/access_token=|error=/.test(h)) return;
    const p = new URLSearchParams(h.slice(1)); let saved = {};
    try { saved = JSON.parse(ls.get(ST) || '{}') } catch (e) {}
    ls.del(ST);
    if (p.get('state') && p.get('state') === saved.state) {
      if (p.get('access_token')) setTok(p.get('access_token'), +p.get('expires_in') || 3600, p.get('scope'));
      else { needConnect = true; lastErr = p.get('error') || ''; }
    }
    history.replaceState(null, '', location.pathname + (saved.back || ''));
    returnY = +saved.y || 0;
  }

  function go(prompt) {
    const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
    ls.set(ST, JSON.stringify({ state, back: location.search, y: Math.round(window.scrollY || 0) }));
    const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    const q = { client_id: CLIENT_ID, redirect_uri: redirectURI, response_type: 'token', scope: scopeStr(), state, include_granted_scopes: 'true' };
    if (prompt) q.prompt = prompt;
    if (ls.get(HINT)) q.login_hint = ls.get(HINT);
    Object.entries(q).forEach(([k, v]) => u.searchParams.set(k, v));
    location.replace(u.toString());
    return new Promise(() => {});   // 페이지가 넘어가므로 끝나지 않음
  }

  async function online() {
    if (navigator.onLine === false) return false;
    try {
      const c = new AbortController(); const t = setTimeout(() => c.abort(), 4000);
      await fetch(API + '/about?fields=kind', { cache: 'no-store', signal: c.signal }); clearTimeout(t); return true;   // 401 이어도 인터넷은 됨
    } catch (e) { return false; }
  }

  /* 앱을 열 때: 연결한 적 있는데 토큰이 끝났으면 조용히 다시 연결 (3분 안에 이미 시도했으면 건너뜀 → 무한 반복 방지) */
  /* soonMs: 출입증이 이 시간 안에 끝날 예정이어도 미리 바꿈 (앱을 열 때 15분) */
  async function silentIfNeeded(soonMs = 0) {
    if (!ls.get(WAS) || needConnect) return false;
    if (tok && BASE.every(has) && tok.exp > Date.now() + Math.max(60000, soonMs)) return false;
    const last = +ls.get(TRY) || 0;
    if (Date.now() - last < 180000) { needConnect = true; return false; }
    if (!(await online())) return false;
    ls.set(TRY, String(Date.now()));
    return go('none');
  }

  /* 버튼으로 연결: 구글 스크립트를 미리 불러 둬야 팝업이 막히지 않음 */
  let gisReady = null;
  function prepare() {
    if (gisReady || valid()) return;
    gisReady = new Promise(res => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => res(true); s.onerror = () => res(false); document.head.append(s); });
  }
  /* read=true: 공유받은 사진을 읽을 권한까지 받기 (친구용) */
  function connect(onDone, read) {
    if (read) ls.set(RD, '1');
    const prompt = ls.get(WAS) ? '' : 'consent';   // 새로 필요한 권한은 구글이 알아서 다시 물어봄
    if (window.google && google.accounts && google.accounts.oauth2) {
      google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: scopeStr(), login_hint: ls.get(HINT) || undefined,
        callback: r => { if (r.error) { lastErr = r.error; return; } setTok(r.access_token, +r.expires_in || 3600, r.scope); onDone && onDone(); },
        error_callback: e => { if (e && e.type === 'popup_failed_to_open') go(prompt); }   // 창을 직접 닫은 경우엔 그대로 둠
      }).requestAccessToken({ prompt });
    } else go(prompt);
  }

  async function api(url, opt = {}) {
    if (!valid()) { const e = new Error('구글 연결이 필요해요'); e.auth = true; throw e; }
    const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + tok.t, ...(opt.headers || {}) } });
    if (r.status === 401) { tok = null; ls.del(TK); const e = new Error('구글 연결이 끝났어요'); e.auth = true; throw e; }
    if (r.status === 403) { const t = await r.text();
      if (/insufficient|scope/i.test(t)) { tok = null; ls.del(TK); const e = new Error('구글 권한이 부족해요. 다시 연결해 주세요'); e.auth = true; throw e; }
      throw new Error('드라이브 오류 403 ' + t.slice(0, 160)); }
    if (!r.ok) throw new Error('드라이브 오류 ' + r.status + ' ' + (await r.text()).slice(0, 160));
    return r;
  }

  /* 파일 목록: 이름 → 가장 최근 파일 */
  async function list() {
    const out = {}, dups = []; let page = '';
    do {
      const r = await (await api(`${API}/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,size,modifiedTime)${page ? '&pageToken=' + encodeURIComponent(page) : ''}`)).json();
      for (const f of r.files) {
        const o = out[f.name];
        if (!o || f.modifiedTime > o.modifiedTime) { if (o) dups.push(o); out[f.name] = f; } else dups.push(f);
      }
      page = r.nextPageToken || '';
    } while (page);
    Object.defineProperty(out, '_dups', { value: dups });   // 같은 이름이 여러 개면 오래된 것들 (정리용)
    return out;
  }
  const getText = async id => (await api(`${API}/files/${id}?alt=media`, { cache: 'no-store' })).text();
  async function getBlob(id, onProg, total) {
    const r = await api(`${API}/files/${id}?alt=media`, { cache: 'no-store' });
    if (!r.body || !r.body.getReader) return r.blob();
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProg && onProg(got, total); }
    return new Blob(parts);
  }
  /* 올리기: 작은 것은 한 번에, 큰 것은 이어 올리기 방식(진행률 표시) */
  async function put(name, blob, id, onProg, parent) {
    const meta = id ? {} : { name, parents: [parent || 'appDataFolder'] };
    if (blob.size < 4e6) {
      const fd = new FormData();
      fd.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' })); fd.append('file', blob);
      return (await api(`${UP}/files${id ? '/' + id : ''}?uploadType=multipart&fields=id,name,size,modifiedTime`, { method: id ? 'PATCH' : 'POST', body: fd })).json();
    }
    const init = await api(`${UP}/files${id ? '/' + id : ''}?uploadType=resumable&fields=id,name,size,modifiedTime`, {
      method: id ? 'PATCH' : 'POST', body: JSON.stringify(meta),
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': blob.type || 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size) }
    });
    const upId = init.headers.get('X-GUploader-UploadID');   // 브라우저가 Location 을 못 읽는 경우 대비
    const loc = init.headers.get('Location') || (upId && `${UP}/files${id ? '/' + id : ''}?uploadType=resumable&upload_id=${encodeURIComponent(upId)}`);
    if (!loc) throw new Error('드라이브 올리기 주소를 못 받았어요');
    return new Promise((res, rej) => {
      const x = new XMLHttpRequest(); x.open('PUT', loc);
      x.upload.onprogress = e => onProg && onProg(e.loaded, blob.size);
      x.onload = () => x.status < 300 ? res(JSON.parse(x.responseText || '{}')) : rej(new Error('올리기 실패 ' + x.status));
      x.onerror = () => rej(new Error('올리기 중 인터넷이 끊겼어요')); x.send(blob);
    });
  }
  const del = id => api(`${API}/files/${id}`, { method: 'DELETE' }).catch(() => {});

  /* ---------- 공유 폴더 (내 드라이브의 일반 폴더 → 친구에게 보기 전용 공유) ---------- */
  const SHARED_LIB = 'yeongsang-shared-library.json', FOLDER = 'application/vnd.google-apps.folder';
  /* 내 것 우선, 없으면 공유받은 것 중 가장 최근 것. 반환 {lib:파일, folder:폴더id, mine} 또는 null */
  async function findShared() {
    const q = encodeURIComponent(`name='${SHARED_LIB}' and trashed=false`);
    const r = await (await api(`${API}/files?q=${q}&spaces=drive&pageSize=100&fields=files(id,name,size,parents,modifiedTime,ownedByMe)`, { cache: 'no-store' })).json();
    const fs = (r.files || []).filter(f => f.parents && f.parents.length).sort((a, b) => (b.ownedByMe - a.ownedByMe) || (a.modifiedTime < b.modifiedTime ? 1 : -1));
    return fs.length ? { lib: fs[0], folder: fs[0].parents[0], mine: !!fs[0].ownedByMe } : null;
  }
  async function findMyFolder(name) {
    const q = encodeURIComponent(`name='${name.replace(/'/g, "\\'")}' and mimeType='${FOLDER}' and trashed=false and 'me' in owners`);
    const r = await (await api(`${API}/files?q=${q}&spaces=drive&fields=files(id,modifiedTime)`)).json();
    return r.files && r.files[0] ? r.files[0].id : null;
  }
  async function makeFolder(name) {
    return (await (await api(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER }) })).json()).id;
  }
  /* 폴더 안 파일: 이름 → 가장 최근 파일 (_dups: 오래된 중복) */
  async function listFolder(folder) {
    const out = {}, dups = []; let page = '';
    const q = encodeURIComponent(`'${folder}' in parents and trashed=false`);
    do {
      const r = await (await api(`${API}/files?q=${q}&spaces=drive&pageSize=1000&fields=nextPageToken,files(id,name,size,modifiedTime)${page ? '&pageToken=' + encodeURIComponent(page) : ''}`, { cache: 'no-store' })).json();
      for (const f of r.files) { const o = out[f.name]; if (!o || f.modifiedTime > o.modifiedTime) { if (o) dups.push(o); out[f.name] = f; } else dups.push(f); }
      page = r.nextPageToken || '';
    } while (page);
    Object.defineProperty(out, '_dups', { value: dups });
    return out;
  }
  const perms = async folder => ((await (await api(`${API}/files/${folder}/permissions?fields=permissions(id,type,role,emailAddress,displayName)`, { cache: 'no-store' })).json()).permissions || []);
  const share = (folder, email) => api(`${API}/files/${folder}/permissions?sendNotificationEmail=false&fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'user', role: 'reader', emailAddress: email }) }).then(r => r.json());
  const unshare = (folder, id) => api(`${API}/files/${folder}/permissions/${id}`, { method: 'DELETE' });

  /* 캡션 합치기: 드라이브 captions.json ⊕ 이 기기 → 늦게 고친 쪽이 이김. 바뀐 게 있으면 드라이브에 다시 저장 */
  function merge(into, from) { let ch = false; for (const k in from) { const v = from[k]; if (!v || typeof v.text !== 'string') continue; if (!into[k] || (+v.t || 0) > (+into[k].t || 0)) { into[k] = v; ch = true; } } return ch; }
  async function syncCaptions(local, files) {
    files = files || await list();
    const f = files['captions.json'];
    let drive = {}; if (f) { try { drive = JSON.parse(await getText(f.id)) } catch (e) { drive = {} } }
    const all = Object.assign({}, drive);
    if (merge(all, local) || !f) await put('captions.json', new Blob([JSON.stringify(all)], { type: 'application/json' }), f && f.id);
    return all;
  }

  return {
    handleReturn, silentIfNeeded, prepare, connect, valid, online, list, getText, getBlob, put, del, syncCaptions, merge,
    SHARED_LIB, findShared, findMyFolder, makeFolder, listFolder, perms, share, unshare,
    canReadShared: () => has(READS), wantsRead: () => !!ls.get(RD),
    wasConnected: () => !!ls.get(WAS), takeScroll: () => { const y = returnY; returnY = 0; return y; }, needsConnect: () => needConnect || (!valid() && !!ls.get(WAS)), lastError: () => lastErr
  };
})();
