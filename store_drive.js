/* 데이터 저장소 (iPhone·iPad 앱) — 구글 드라이브 숨은 공간 ↔ 이 기기(IndexedDB)
   - library.json·장별 사진 묶음을 받아 기기에 보관 → 인터넷 없이도 보임
   - 사진은 묶음에서 원본 바이트 그대로 잘라 보여 줌 (재압축 없음)
   - 캡션: 기기에 먼저 저장, 연결돼 있으면 드라이브와 합침 (늦게 고친 쪽이 이김) */
window.Store = (function () {
  const PENDING = 'yeongsang:pending';
  let caps = {}, pending = {}, lib = null, packs = {}, urls = {}, synced = false;   // packs: 장id → {blob, idx(파일→위치)}
  try { pending = JSON.parse(localStorage.getItem(PENDING) || '{}') } catch (e) {}
  let statusCb = () => {}, cloudCb = () => {}, remoteCb = () => {}, timer = null;
  let cloud = { state: 'off' };
  const setCloud = c => { cloud = c; cloudCb(c); };
  const savePending = () => { try { localStorage.setItem(PENDING, JSON.stringify(pending)) } catch (e) {} };
  const mb = n => (n / 1048576).toFixed(n > 1e7 ? 0 : 1);

  /* ---------- 기기 저장소 (IndexedDB) ---------- */
  const dbp = new Promise((res, rej) => {
    const r = indexedDB.open('yeongsang', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('packs'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const idb = (store, mode, fn) => dbp.then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('기기 저장 실패 (공간 부족?)'));
  }));
  const kvGet = k => idb('kv', 'readonly', s => s.get(k));
  const kvSet = (k, v) => idb('kv', 'readwrite', s => s.put(v, k));
  const packGet = h => idb('packs', 'readonly', s => s.get(h));
  const packSet = (h, b) => idb('packs', 'readwrite', s => s.put(b, h));
  const packKeys = () => idb('packs', 'readonly', s => s.getAllKeys());
  const packDel = h => idb('packs', 'readwrite', s => s.delete(h));

  const needConnect = () => { const e = new Error('구글 연결이 필요해요'); e.needConnect = true; return e; };

  const needShared = () => { const e = new Error('공유받은 사진을 읽을 권한이 필요해요'); e.needShared = true; return e; };

  /* 드라이브에서 최신 장 목록 받기:
     공유 폴더(내 것 또는 공유받은 것) → 없으면 예전 방식(내 숨은 공간) */
  let files = null;
  async function refreshLibrary() {
    let f = null;
    const sh = await GDrive.findShared();
    if (sh) { files = await GDrive.listFolder(sh.folder); f = sh.lib; }
    else {
      files = await GDrive.list(); f = files['library.json'];
      if (!f && !lib) {
        if (!GDrive.canReadShared()) throw needShared();
        throw new Error('공유받은 사진이 없어요. 사진 주인에게 이 구글 계정으로 공유해 달라고 부탁하세요.');
      }
    }
    if (!f) return;
    if (f.modifiedTime !== await kvGet('libmod') || !lib) {
      lib = JSON.parse(await GDrive.getText(f.id));
      await kvSet('lib', lib); await kvSet('libmod', f.modifiedTime);
    }
  }

  async function download(ch, onProg) {
    if (!GDrive.valid()) throw needConnect();
    if (!files) await refreshLibrary();
    const f = files[ch.pack.name];
    if (!f) throw new Error(ch.title + ' 사진이 드라이브에 아직 없어요. 사진 주인의 Mac 앱이 다 올릴 때까지 기다려 주세요.');
    const blob = await GDrive.getBlob(f.id, onProg, ch.pack.size);
    if (blob.size !== ch.pack.size) throw new Error(ch.title + ' 사진을 덜 받았어요. 다시 시도해 주세요.');
    await packSet(ch.pack.hash, new Blob([blob], { type: 'application/octet-stream' }));
    return packGet(ch.pack.hash);    // 기기에 저장된 것을 다시 읽어 메모리를 아낌
  }

  /* 나머지 장도 뒤에서 차례로 받기 + 안 쓰는 묶음 지우기 */
  let bgRunning = false;
  async function background() {
    if (bgRunning || !GDrive.valid() || !lib) return; bgRunning = true;
    try {
      const have = new Set(await packKeys());
      const todo = lib.chapters.filter(c => !have.has(c.pack.hash));
      const total = todo.reduce((s, c) => s + c.pack.size, 0); let done = 0;
      for (const [i, c] of todo.entries()) {
        await download(c, got => setCloud({ state: 'busy', msg: `다른 장 사진 받는 중 ${i + 1}/${todo.length} · ${mb(done + got)}/${mb(total)}MB` }));
        done += c.pack.size;
      }
      const used = new Set(lib.chapters.map(c => c.pack.hash));
      for (const h of await packKeys()) if (!used.has(h)) await packDel(h);
      setCloud({ state: 'ok', at: Date.now() });
    } catch (e) { setCloud(e.auth || e.needConnect ? { state: 'connect' } : { state: 'error', msg: e.message }); }
    finally { bgRunning = false; }
  }

  /* 캡션 드라이브와 합치기 */
  let syncing = null;
  function sync() {
    if (!GDrive.valid()) { statusCb(Object.keys(pending).length ? 'local' : 'saved'); setCloud({ state: GDrive.wasConnected() ? 'connect' : 'off' }); return Promise.resolve(); }
    if (syncing) return syncing.then(() => Object.keys(pending).length ? sync() : null);
    syncing = (async () => {
      const send = Object.assign({}, pending), before = Object.assign({}, caps);
      try {
        if (Object.keys(send).length) statusCb('saving');
        const all = await GDrive.syncCaptions(Object.assign({}, caps, send));
        for (const k in send) if (pending[k] === send[k]) delete pending[k];
        savePending(); caps = all; GDrive.merge(caps, pending); await kvSet('caps', caps);
        const newer = Object.keys(all).filter(k => !before[k] || (+all[k].t || 0) > (+before[k].t || 0));
        if (newer.length) remoteCb(newer);
        statusCb(Object.keys(pending).length ? 'local' : 'saved');
        if (!bgRunning) setCloud({ state: 'ok', at: Date.now() });
      } catch (e) {
        statusCb('local');
        setCloud(e.auth ? { state: 'connect' } : { state: 'error', msg: e.message });
      } finally { syncing = null; }
    })();
    return syncing;
  }

  return {
    kind: 'drive',
    async init() {
      GDrive.handleReturn();
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}   // 받은 사진을 기기가 지우지 않게
      lib = await kvGet('lib') || null;
      caps = await kvGet('caps') || {}; GDrive.merge(caps, pending);
      await GDrive.silentIfNeeded(15 * 60000);                     // 시간이 지났으면 잠깐 구글에 다녀옴 (인터넷 될 때만)
      if (GDrive.valid()) { try { await refreshLibrary(); } catch (e) { if (!lib) throw e; } }
      else GDrive.prepare();
      if (!lib) throw (GDrive.valid() ? new Error('장 목록을 받지 못했어요') : needConnect());
      setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 120000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
      return lib;
    },
    /* 보려는 장의 사진 묶음 준비 (없으면 받기) — 퀴즈에서는 여러 장을 함께 열어 둠 */
    async ensureChapter(cid, onProg) {
      if (!packs[cid]) {
        const c = lib.chapters.find(c => c.id === cid);
        if (!c) throw new Error('장을 찾지 못했어요: ' + cid);
        const blob = await packGet(c.pack.hash) || await download(c, onProg);
        const idx = {};
        for (const s of c.sections) for (const b of s.blocks) for (const im of b.images) idx[im.file] = im;
        packs[cid] = { blob, idx };
      }
      if (!synced) { synced = true; setTimeout(() => sync().then(background), 1200); }
    },
    imgURL(cid, file) {
      const k = cid + '|' + file;
      if (urls[k]) return urls[k];
      const p = packs[cid], im = p && p.idx[file];
      return im ? urls[k] = URL.createObjectURL(p.blob.slice(im.o, im.o + im.n, im.mime)) : '';
    },
    caption(cid, key) { const v = caps[cid + '|' + key]; return v ? v.text : null; },
    setCaption(cid, key, text) {
      const k = cid + '|' + key, v = { text, t: Date.now() };
      caps[k] = v; pending[k] = v; savePending(); kvSet('caps', caps).catch(() => {});
      statusCb('saving'); clearTimeout(timer); timer = setTimeout(sync, 1500);
    },
    flushNow() { clearTimeout(timer); return sync(); },
    onStatus(cb) { statusCb = cb; },
    onCloud(cb) { cloudCb = cb; cb(cloud); },
    onRemote(cb) { remoteCb = cb; },
    connect() { GDrive.connect(() => location.reload()); },
    connectShared() { GDrive.connect(() => location.reload(), true); },
    syncNow: () => sync().then(background)
  };
})();
