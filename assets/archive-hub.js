/* ============================================================================
 * 루아에프앤비(밥상충전소) 통합 영구 작업 DB 보관함(Firebase Firestore Archive)
 * + Google Drive / Google Sheets 대용량 파일 자동 백업 허브
 * ============================================================================ */
(() => {
  const ARCHIVE_CACHE_KEY = 'ruah_archive_cache_v1';
  const DRIVE_URL_KEY = 'ruah_drive_bridge_url_v1';
  const DRIVE_LINKS_KEY = 'ruah_drive_known_links_v1';
  const FB_LOCAL_CONFIG_KEY = 'ruah_firebase_local_config_v1';
  const WORKSPACE_ID_KEY = 'ruah_workspace_id_v1';
  const EDITOR_NAME_KEY = 'ruah_editor_name_v1';

  const KIND_META = {
    product_bundle: { label: '상품 3종', bg: '#DCEFE0', color: '#1D5B45', emoji: '🚀', page: 'detail-builder.html' },
    topic_bundle:   { label: '주제 2종', bg: '#D6F0F0', color: '#005254', emoji: '✨', page: 'blog-generator.html?mode=topic' },
    detail:         { label: '상세페이지', bg: '#E6F2E8', color: '#274F33', emoji: '🛍️', page: 'detail-builder.html' },
    blog:           { label: '블로그', bg: '#E3F2F2', color: '#00696B', emoji: '📝', page: 'blog-generator.html' },
    shorts:         { label: '숏츠 영상', bg: '#FFF0DC', color: '#8A4B00', emoji: '🎬', page: 'shorts-generator.html' },
    task_done:      { label: '업무 완료', bg: '#EFF2EE', color: '#3E4840', emoji: '✅', page: 'index.html' },
    settlement:     { label: '정산 백업', bg: '#F2EBF8', color: '#583A7A', emoji: '💰', page: 'index.html' }
  };

  let cachedFbToken = '';
  let cachedFbExp = 0;
  let archiveCache = readLocalCache();
  let activeModalTab = 'archive'; // 'archive' | 'drive'
  let activeFilterKind = 'all';
  let activeSearchQuery = '';

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
  }

  function getStaticConfig() {
    return window.RUAH_CLOUD_CONFIG || {};
  }

  function getFirebaseConfig() {
    try {
      const local = JSON.parse(localStorage.getItem(FB_LOCAL_CONFIG_KEY));
      if (local && local.apiKey && local.projectId) return local;
    } catch {
      // ignore
    }
    const stat = getStaticConfig().FIREBASE_CONFIG;
    if (stat && stat.apiKey && stat.projectId) return stat;
    return null;
  }

  function getWorkspaceId() {
    const saved = (localStorage.getItem(WORKSPACE_ID_KEY) || '').trim();
    const fallback = (getStaticConfig().WORKSPACE_ID || 'ruah-main').trim();
    const cleaned = (saved || fallback || 'ruah-main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);
    return cleaned.length >= 3 ? cleaned : 'ruah-main';
  }

  function getStudioSecret() {
    return String(getStaticConfig().ACCESS_PIN || 'ruah2026').trim();
  }

  function getEditorName() {
    return (localStorage.getItem(EDITOR_NAME_KEY) || '사내 직원').trim().slice(0, 40) || '사내 직원';
  }

  function getDriveBridgeUrl() {
    const shared = String(getStaticConfig().DRIVE_BRIDGE_URL || '').trim().replace(/\/+$/, '');
    const seenSharedKey = 'ruah_drive_shared_seen_v1';
    try {
      const prevSeen = (localStorage.getItem(seenSharedKey) || '').trim();
      if (shared && prevSeen !== shared) {
        localStorage.setItem(seenSharedKey, shared);
        localStorage.removeItem(DRIVE_URL_KEY);
        localStorage.removeItem(DRIVE_LINKS_KEY);
      }
    } catch {
      // ignore
    }
    const local = (localStorage.getItem(DRIVE_URL_KEY) || '').trim();
    return (local || shared).replace(/\/+$/, '');
  }

  function isDeletedArchiveRecord(rec) {
    if (!rec) return true;
    const tags = Array.isArray(rec.tags) ? rec.tags : [];
    if (tags.includes('__deleted__')) return true;
    if (String(rec.summary || '').trim() === '[취소 삭제됨]') return true;
    return false;
  }

  function readLocalCache() {
    try {
      const parsed = JSON.parse(localStorage.getItem(ARCHIVE_CACHE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.filter(r => !isDeletedArchiveRecord(r)) : [];
    } catch {
      return [];
    }
  }

  function writeLocalCache(list) {
    archiveCache = Array.isArray(list) ? list.slice(0, 120) : [];
    try {
      localStorage.setItem(ARCHIVE_CACHE_KEY, JSON.stringify(archiveCache));
    } catch {
      // Trim heavy payload strings in local cache if quota tight
      try {
        const lean = archiveCache.map(r => ({ ...r, payload: String(r.payload || '').slice(0, 12000) }));
        localStorage.setItem(ARCHIVE_CACHE_KEY, JSON.stringify(lean.slice(0, 50)));
      } catch {
        // ignore
      }
    }
    updateSidebarArchiveBadge();
  }

  function showArchiveToast(text) {
    const toast = document.getElementById('toast');
    const toastText = document.getElementById('toastText');
    if (toast && toastText) {
      toastText.textContent = text;
      toast.classList.remove('hidden-toast');
      setTimeout(() => toast.classList.add('hidden-toast'), 3600);
      return;
    }
    let el = document.getElementById('ruah-arc-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ruah-arc-toast';
      el.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147482650;background:#171D18;color:#ECF3EA;padding:12px 16px;border-radius:10px;font-size:13px;font-weight:600;box-shadow:0 12px 28px rgba(0,0,0,0.22);max-width:380px;';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.display = 'none'; }, 3600);
  }

  function fmtKstDate(isoStr) {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 16);
      return new Intl.DateTimeFormat('ko-KR', {
        year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
      }).format(d);
    } catch {
      return String(isoStr).slice(0, 16);
    }
  }

  function stripHeavyBase64(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(stripHeavyBase64);
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 4000) {
        out[k] = ''; // Omit multi-hundred KB data URLs from text archive DB (stored in Google Drive instead!)
      } else if (v && typeof v === 'object') {
        out[k] = stripHeavyBase64(v);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  /* ── Firebase Anonymous Auth + Firestore Archive REST API ─── */
  async function getFirebaseIdToken() {
    if (cachedFbToken && Date.now() < cachedFbExp - 60000) return cachedFbToken;
    const cfg = getFirebaseConfig();
    if (!cfg || !cfg.apiKey) throw new Error('Firebase 설정이 없습니다.');
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnSecureToken: true })
      }
    );
    if (!res.ok) throw new Error(`Firebase 인증 실패 (${res.status})`);
    const data = await res.json();
    cachedFbToken = data.idToken;
    cachedFbExp = Date.now() + (Number(data.expiresIn || 3600) * 1000);
    return cachedFbToken;
  }

  function archiveCollectionUrl() {
    const cfg = getFirebaseConfig();
    if (!cfg || !cfg.projectId) return '';
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/ruah_workspaces/${encodeURIComponent(getWorkspaceId())}/archive`;
  }

  function toFirestoreValue(val) {
    if (Array.isArray(val)) {
      return { arrayValue: { values: val.map(v => toFirestoreValue(v)) } };
    }
    if (val && typeof val === 'object') {
      const fields = {};
      for (const [k, v] of Object.entries(val)) {
        fields[k] = toFirestoreValue(v);
      }
      return { mapValue: { fields } };
    }
    return { stringValue: String(val ?? '') };
  }

  function fromFirestoreValue(v) {
    if (!v || typeof v !== 'object') return '';
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('booleanValue' in v) return Boolean(v.booleanValue);
    if ('timestampValue' in v) return v.timestampValue;
    if (v.arrayValue && Array.isArray(v.arrayValue.values)) {
      return v.arrayValue.values.map(fromFirestoreValue);
    }
    if (v.mapValue && v.mapValue.fields) {
      const obj = {};
      for (const [k, fv] of Object.entries(v.mapValue.fields)) {
        obj[k] = fromFirestoreValue(fv);
      }
      return obj;
    }
    return '';
  }

  function decodeArchiveDoc(doc) {
    const f = doc?.fields;
    if (!f) return null;
    const rec = {};
    for (const [k, v] of Object.entries(f)) {
      rec[k] = fromFirestoreValue(v);
    }
    if (!rec.id) {
      rec.id = String(doc.name || '').split('/').pop() || '';
    }
    rec.tags = Array.isArray(rec.tags) ? rec.tags : [];
    rec.driveFiles = Array.isArray(rec.driveFiles) ? rec.driveFiles : [];
    return rec;
  }

  function normalizeRecord(input) {
    const nowIso = new Date().toISOString();
    const validKinds = ['product_bundle', 'topic_bundle', 'detail', 'blog', 'shorts', 'task_done', 'settlement'];
    const kind = validKinds.includes(input.kind) ? input.kind : 'detail';
    const rawId = String(input.id || `arc_${nowIso.slice(0, 10).replace(/-/g, '')}_${Math.random().toString(36).slice(2, 8)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 72);

    let payloadStr = '';
    if (typeof input.payload === 'string') {
      payloadStr = input.payload;
    } else if (input.payloadObj && typeof input.payloadObj === 'object') {
      payloadStr = JSON.stringify(stripHeavyBase64(input.payloadObj));
    }
    if (payloadStr.length > 880000) {
      payloadStr = payloadStr.slice(0, 880000);
    }

    const tags = (Array.isArray(input.tags) ? input.tags : [])
      .map(t => String(t || '').replace(/^#/, '').trim().slice(0, 32))
      .filter(Boolean)
      .slice(0, 20);

    const driveFiles = (Array.isArray(input.driveFiles) ? input.driveFiles : [])
      .filter(df => df && df.name && df.url)
      .slice(0, 20)
      .map(df => ({ name: String(df.name).slice(0, 120), url: String(df.url).slice(0, 480) }));

    return {
      id: rawId.length >= 4 ? rawId : `arc_${Date.now().toString(36)}`,
      kind,
      title: String(input.title || '제목 없는 작업').trim().slice(0, 155) || '제목 없는 작업',
      brand: String(input.brand || '').trim().slice(0, 75),
      category: String(input.category || '').trim().slice(0, 75),
      source: String(input.source || 'studio').trim().slice(0, 36) || 'studio',
      actor: String(input.actor || getEditorName()).trim().slice(0, 75) || '사내 직원',
      summary: String(input.summary || '').trim().slice(0, 390),
      tags,
      payload: payloadStr,
      driveFolderUrl: String(input.driveFolderUrl || '').trim().slice(0, 490),
      driveFiles,
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso
    };
  }

  async function saveArchiveRecord(input) {
    const rec = normalizeRecord(input);

    // Update local cache immediately
    const mergedLocal = [rec, ...archiveCache.filter(r => r.id !== rec.id)];
    writeLocalCache(mergedLocal);

    // Push to Firestore `/archive/{id}`
    const baseUrl = archiveCollectionUrl();
    if (!baseUrl) return { ok: true, localOnly: true, record: rec };

    try {
      const token = await getFirebaseIdToken();
      const fields = {};
      for (const [k, v] of Object.entries(rec)) {
        fields[k] = toFirestoreValue(v);
      }
      const res = await fetch(`${baseUrl}/${encodeURIComponent(rec.id)}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ fields })
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        return {
          ok: false,
          localSaved: true,
          record: rec,
          rulesNeeded: res.status === 403,
          error: res.status === 403
            ? 'Firebase 콘솔에서 새 firestore.rules(archive 규칙)를 먼저 게시해 주세요.'
            : `Firestore 저장 오류 (${res.status}): ${errBody.slice(0, 100)}`
        };
      }
      return { ok: true, record: rec };
    } catch (err) {
      return { ok: false, localSaved: true, record: rec, error: err.message };
    }
  }

  async function fetchArchiveRecords() {
    const baseUrl = archiveCollectionUrl();
    if (!baseUrl) return archiveCache;
    try {
      const token = await getFirebaseIdToken();
      const res = await fetch(`${baseUrl}?pageSize=100`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return archiveCache;
      const data = await res.json();
      const docs = Array.isArray(data.documents)
        ? data.documents.map(decodeArchiveDoc).filter(d => d && !isDeletedArchiveRecord(d))
        : [];
      const sorted = docs.sort((a, b) =>
        String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
      );
      writeLocalCache(sorted);
      return sorted;
    } catch {
      return archiveCache;
    }
  }

  function normalizeCancelKey(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[\s_\-\/\\()[\]{}:*?"<>|#%·,.]+/g, '')
      .trim();
  }

  function extractCancelTargetName(taskText = '', explicitTarget = '') {
    const direct = String(explicitTarget || '').trim();
    if (direct) return direct;
    let s = String(taskText || '').trim();
    // Strip leading task number / status bracket badges: "[AI 초안 완료 · 검수 대기] ..."
    s = s.replace(/^#\d+\s*/, '');
    s = s.replace(/^(?:\[[^\]]+\]\s*)+/, '');
    // Split on em-dash / en-dash / " — " / " - " description suffix
    s = s.split(/\s+[—–-]\s+/)[0].trim();
    // Strip trailing boilerplate action words
    s = s
      .replace(/\s*(?:상세페이지|상세\s*8섹션|상세·블로그·숏츠|상세\s*블로그\s*숏츠|블로그·숏츠|블로그\s*숏츠|3종\s*제작|3종\s*생성|3종\s*일괄\s*제작|2종\s*제작|2종\s*생성|유입형\s*블로그·숏츠\s*2종\s*제작|완전자동\s*제작|풀로\s*진행|제작|생성|초안\s*완료|검수\s*대기)[\s\S]*$/i, '')
      .trim();
    return s;
  }

  async function deleteArchiveRecordById(rec) {
    const baseUrl = archiveCollectionUrl();
    if (!baseUrl || !rec || !rec.id) return { ok: false, mode: 'local' };
    try {
      const token = await getFirebaseIdToken();
      const docUrl = `${baseUrl}/${encodeURIComponent(rec.id)}`;
      const delRes = await fetch(docUrl, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (delRes.ok || delRes.status === 404) {
        return { ok: true, mode: 'hard_delete' };
      }
      // Fallback before new firestore.rules are published: wipe payload & mark __deleted__
      const nowIso = new Date().toISOString();
      const tombFields = encodeArchiveFields({
        ...rec,
        summary: '[취소 삭제됨]',
        tags: ['__deleted__'],
        payload: '{}',
        driveFolderUrl: '',
        driveFiles: [],
        updatedAt: nowIso
      });
      const patchRes = await fetch(docUrl, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ fields: tombFields })
      });
      return { ok: patchRes.ok, mode: patchRes.ok ? 'soft_purge' : 'error' };
    } catch {
      return { ok: false, mode: 'error' };
    }
  }

  async function purgeCancelledWork({ targetName = '', taskText = '', taskNo = 0, reason = '취소' } = {}) {
    const cleanTarget = extractCancelTargetName(taskText, targetName);
    const targetNorm = normalizeCancelKey(cleanTarget);
    const taskTagNorm = taskNo ? normalizeCancelKey(`#${taskNo}`) : '';

    const allRecords = await fetchArchiveRecords().catch(() => archiveCache.slice());
    const matched = allRecords.filter(r => {
      if (!r || isDeletedArchiveRecord(r)) return false;
      const titleNorm = normalizeCancelKey(r.title);
      if (taskTagNorm && String(r.title || '').includes(`#${taskNo}`)) return true;
      if (targetNorm && targetNorm.length >= 2) {
        if (titleNorm === targetNorm) return true;
        if (targetNorm.length >= 4 && titleNorm.includes(targetNorm)) return true;
        if (titleNorm.length >= 4 && targetNorm.includes(titleNorm)) return true;
      }
      return false;
    });

    const folderUrls = [];
    const fileUrls = [];
    for (const r of matched) {
      if (r.driveFolderUrl) folderUrls.push(r.driveFolderUrl);
      if (Array.isArray(r.driveFiles)) {
        for (const f of r.driveFiles) {
          if (f && f.url) fileUrls.push(f.url);
        }
      }
    }

    let dbDeletedCount = 0;
    for (const r of matched) {
      const del = await deleteArchiveRecordById(r);
      if (del.ok) dbDeletedCount++;
    }
    const matchedIds = new Set(matched.map(r => r.id));
    if (matchedIds.size) {
      writeLocalCache(archiveCache.filter(r => !matchedIds.has(r.id)));
    }

    // Trash Google Drive folders/files + delete matching ledger sheet rows
    let driveResult = { ok: false, foldersTrashed: 0, filesTrashed: 0, sheetRowsDeleted: 0 };
    if (getDriveBridgeUrl() && (cleanTarget || folderUrls.length || fileUrls.length)) {
      driveResult = await postToDriveBridge({
        action: 'delete_archive',
        targetName: cleanTarget,
        folderUrls,
        fileUrls,
        reason
      }).catch(() => ({ ok: false, foldersTrashed: 0, filesTrashed: 0, sheetRowsDeleted: 0 }));
    }

    // Clear active studio drafts & IndexedDB cache if they match the cancelled product/topic
    let draftsCleared = false;
    try {
      const sp = JSON.parse(localStorage.getItem('ruah_shared_product_v1') || 'null');
      const spNorm = normalizeCancelKey(sp?.productName || '');
      if (spNorm && targetNorm && (spNorm === targetNorm || (targetNorm.length >= 4 && spNorm.includes(targetNorm)) || (spNorm.length >= 4 && targetNorm.includes(spNorm)))) {
        ['ruah_detail_draft_v1', 'ruah_shared_product_v1', 'ruah_blog_draft_v2', 'ruah_shorts_draft_v1'].forEach(k => {
          localStorage.removeItem(k);
        });
        if (window.RuahWorkCache && typeof window.RuahWorkCache.clearAll === 'function') {
          await window.RuahWorkCache.clearAll().catch(() => {});
        }
        draftsCleared = true;
      }
      const st = JSON.parse(localStorage.getItem('ruah_shared_topic_v1') || 'null');
      const stNorm = normalizeCancelKey(st?.topicTitle || '');
      if (stNorm && targetNorm && (stNorm === targetNorm || (targetNorm.length >= 4 && stNorm.includes(targetNorm)))) {
        ['ruah_topic_blog_draft_v1', 'ruah_shared_topic_v1', 'ruah_topic_shorts_draft_v1'].forEach(k => {
          localStorage.removeItem(k);
        });
        draftsCleared = true;
      }
    } catch {
      // ignore localStorage cleanup error
    }

    // Clean matching PC auto-worker queues (autoJobs / reviewQueue) & enqueue local output folder cleanup
    let queueRemoved = 0;
    try {
      const meta = JSON.parse(localStorage.getItem('ruah_meta_v1') || '{}');
      let changed = false;
      const matchesTarget = name => {
        const n = normalizeCancelKey(name);
        if (!n || !targetNorm) return false;
        return n === targetNorm || (targetNorm.length >= 4 && n.includes(targetNorm)) || (n.length >= 4 && targetNorm.includes(n));
      };
      if (Array.isArray(meta.autoJobs)) {
        const before = meta.autoJobs.length;
        meta.autoJobs = meta.autoJobs.filter(j => !matchesTarget(j.productName));
        if (meta.autoJobs.length !== before) {
          queueRemoved += before - meta.autoJobs.length;
          changed = true;
        }
      }
      if (Array.isArray(meta.reviewQueue)) {
        const before = meta.reviewQueue.length;
        meta.reviewQueue = meta.reviewQueue.filter(r => !matchesTarget(r.productName));
        if (meta.reviewQueue.length !== before) {
          queueRemoved += before - meta.reviewQueue.length;
          changed = true;
        }
      }
      if (cleanTarget) {
        if (!Array.isArray(meta.cleanupQueue)) meta.cleanupQueue = [];
        meta.cleanupQueue.unshift({
          id: `cln_${Date.now().toString(36)}`,
          targetName: cleanTarget,
          reason: String(reason || '취소').slice(0, 80),
          createdAt: new Date().toISOString()
        });
        meta.cleanupQueue = meta.cleanupQueue.slice(0, 20);
        changed = true;
      }
      if (changed) {
        localStorage.setItem('ruah_meta_v1', JSON.stringify(meta));
      }
    } catch {
      // ignore meta queue cleanup error
    }

    return {
      ok: true,
      targetName: cleanTarget,
      dbDeletedCount,
      foldersTrashed: Number(driveResult?.foldersTrashed || 0),
      filesTrashed: Number(driveResult?.filesTrashed || 0),
      sheetRowsDeleted: Number(driveResult?.sheetRowsDeleted || 0),
      queueRemoved,
      draftsCleared
    };
  }

  /* ── Google Drive & Sheets Bridge (Apps Script) ───────────── */
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf('base64,');
        resolve(idx >= 0 ? res.slice(idx + 7) : res);
      };
      reader.onerror = () => reject(new Error('파일 인코딩 실패'));
      reader.readAsDataURL(blob);
    });
  }

  function getWorkerUrl() {
    const local = (localStorage.getItem('ruah_telegram_worker_url_v1') || '').trim();
    const shared = String(getStaticConfig().TELEGRAM_WORKER_URL || '').trim();
    return (local || shared).replace(/\/+$/, '');
  }

  async function postToDriveBridge(payloadObj) {
    const driveUrl = getDriveBridgeUrl();
    if (!driveUrl) {
      return { ok: false, notConfigured: true, error: '구글 드라이브 브릿지 주소(DRIVE_BRIDGE_URL)가 아직 설정되지 않았습니다.' };
    }

    const rememberLinks = data => {
      if (data && data.ok && (data.rootFolderUrl || data.ledgerUrl || data.folderUrl)) {
        try {
          const prev = JSON.parse(localStorage.getItem(DRIVE_LINKS_KEY) || '{}');
          localStorage.setItem(DRIVE_LINKS_KEY, JSON.stringify({
            rootFolderUrl: data.rootFolderUrl || prev.rootFolderUrl || '',
            ledgerUrl: data.ledgerUrl || prev.ledgerUrl || ''
          }));
        } catch {
          // ignore
        }
      }
    };

    // Priority 1: Route via Cloudflare Worker CORS-safe proxy (/api/drive) — avoids browser 302 CORS errors on script.google.com!
    const workerUrl = getWorkerUrl();
    if (workerUrl) {
      try {
        const res = await fetch(`${workerUrl}/api/drive`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Studio-Secret': getStudioSecret()
          },
          body: JSON.stringify({ secret: getStudioSecret(), driveUrl, ...payloadObj })
        });
        if (res.status !== 404) {
          const data = await res.json().catch(() => ({ ok: false, error: `프록시 응답 오류 (HTTP ${res.status})` }));
          rememberLinks(data);
          return data;
        }
      } catch {
        // fall through to direct fetch
      }
    }

    // Priority 2: Direct Apps Script POST fallback
    try {
      const res = await fetch(driveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ secret: getStudioSecret(), ...payloadObj })
      });
      const text = await res.text();
      let data = {};
      try { data = JSON.parse(text); } catch { data = { ok: false, error: 'Apps Script 응답 파싱 실패 (배포 권한을 "모든 사용자"로 확인하세요)' }; }
      rememberLinks(data);
      return data;
    } catch (err) {
      return {
        ok: false,
        error: `${err.message || '연결 오류'} — Apps Script 액세스 권한이 "모든 사용자"인지 확인하시고, Cloudflare Worker v2.2.4 배포 후 다시 시도해 주세요.`
      };
    }
  }

  async function uploadFileToDrive({ blob, dataUrl, fileName, mimeType, folderName, kind, title, brand, category, summary }) {
    let base64 = '';
    if (dataUrl) {
      const idx = String(dataUrl).indexOf('base64,');
      base64 = idx >= 0 ? String(dataUrl).slice(idx + 7) : String(dataUrl);
    } else if (blob) {
      base64 = await blobToBase64(blob);
    }
    if (!base64) return { ok: false, error: '업로드할 파일 데이터가 없습니다.' };

    // Apps Script comfortable single-upload ceiling (~28MB raw / ~38MB base64)
    if (base64.length > 38 * 1024 * 1024) {
      return { ok: false, error: '파일 용량이 28MB를 초과해 직접 다운로드 후 구글 드라이브에 올려주세요.' };
    }

    const kindLabel = KIND_META[kind]?.label || kind || '파일 백업';
    return await postToDriveBridge({
      action: 'upload',
      folderName: folderName || title || '기타_작업',
      fileName,
      mimeType: mimeType || blob?.type || 'application/octet-stream',
      base64,
      kind,
      kindLabel,
      title: title || folderName || fileName,
      brand: brand || '',
      category: category || '',
      actor: getEditorName(),
      summary: summary || `${fileName} 백업`
    });
  }

  /* ── Snapshot Current Studio Page & Save to Archive + Drive ── */
  function captureCurrentPageSnapshot() {
    const path = (window.location.pathname || '').toLowerCase();
    try {
      if (path.includes('detail-builder')) {
        const draft = JSON.parse(localStorage.getItem('ruah_detail_draft_v3') || 'null');
        const shared = JSON.parse(localStorage.getItem('ruah_shared_product_v1') || 'null');
        const title = draft?.productName || shared?.productName || '상세페이지 초안';
        return {
          kind: 'detail',
          title,
          brand: draft?.productBrand || shared?.productBrand || '',
          category: draft?.category || shared?.category || '',
          summary: `${title} 8섹션 상세페이지 스냅샷 (${draft?.sections?.hero?.title?.replace(/\n/g, ' ') || ''})`.slice(0, 180),
          tags: draft?.insight?.keywords || shared?.keywords || [],
          payloadObj: { detail_draft: draft, shared_product: shared }
        };
      }
      if (path.includes('blog-generator')) {
        const isTopicTab = document.querySelector('.source-mode-tab[data-source="topic"]')?.getAttribute('aria-selected') === 'true';
        if (isTopicTab) {
          const td = JSON.parse(localStorage.getItem('ruah_topic_blog_draft_v1') || 'null');
          const st = JSON.parse(localStorage.getItem('ruah_shared_topic_v1') || 'null');
          const title = td?.topic?.title || td?.post?.title || '독립 주제 블로그';
          return {
            kind: 'blog',
            title,
            brand: '독립 주제',
            category: td?.topic?.category || '',
            summary: `독립 주제 네이버 블로그: ${td?.post?.title || title}`.slice(0, 180),
            tags: td?.post?.hashtags || td?.subKeywords || [],
            payloadObj: { isTopic: true, topic_blog_draft: td, shared_topic: st }
          };
        }
        const bd = JSON.parse(localStorage.getItem('ruah_blog_draft_v2') || 'null');
        const sp = JSON.parse(localStorage.getItem('ruah_shared_product_v1') || 'null');
        const title = bd?.linkedProductName || sp?.productName || bd?.post?.title || '상품 블로그';
        return {
          kind: 'blog',
          title,
          brand: sp?.productBrand || '',
          category: sp?.category || '',
          summary: `네이버 SEO 블로그: ${bd?.post?.title || title}`.slice(0, 180),
          tags: bd?.post?.hashtags || bd?.subKeywords || [],
          payloadObj: { isTopic: false, blog_draft: bd, shared_product: sp }
        };
      }
      if (path.includes('shorts-generator')) {
        const isTopicTab = document.querySelector('.shorts-source-tab[data-shorts-source="topic"]')?.getAttribute('aria-selected') === 'true';
        if (isTopicTab) {
          const ts = JSON.parse(localStorage.getItem('ruah_topic_shorts_draft_v1') || 'null');
          const title = ts?.topic?.title || '독립 주제 숏츠';
          return {
            kind: 'shorts',
            title,
            brand: '독립 주제',
            category: ts?.topic?.category || '',
            summary: `30초 4컷 숏츠: ${(ts?.scenes || []).map(s => s.caption).join(' / ')}`.slice(0, 180),
            tags: ts?.topic?.hashtags || [],
            payloadObj: { isTopic: true, topic_shorts_draft: ts }
          };
        }
        const sd = JSON.parse(localStorage.getItem('ruah_shorts_draft_v1') || 'null');
        const sp = JSON.parse(localStorage.getItem('ruah_shared_product_v1') || 'null');
        const title = sd?.linkedProductName || sp?.productName || '상품 숏츠';
        return {
          kind: 'shorts',
          title,
          brand: sp?.productBrand || '',
          category: sp?.category || '',
          summary: `30초 4컷 숏츠: ${(sd?.scenes || []).map(s => s.caption).join(' / ')}`.slice(0, 180),
          tags: sp?.keywords || [],
          payloadObj: { isTopic: false, shorts_draft: sd, shared_product: sp }
        };
      }
      const rows = JSON.parse(localStorage.getItem('ruah_settlement_rows_v1') || '[]');
      return {
        kind: 'settlement',
        title: `정산 내역 스냅샷 (${new Date().toISOString().slice(0, 10)})`,
        brand: '밥상충전소 자사몰',
        category: '정산 대시보드',
        summary: `누적 주문 ${rows.length}건 정산 기록 아카이브`,
        tags: ['정산', '자사몰'],
        payloadObj: { rowCount: rows.length, savedDate: new Date().toISOString().slice(0, 10) }
      };
    } catch {
      return { kind: 'detail', title: '스튜디오 작업 기록', summary: '수동 아카이브 저장', tags: [], payloadObj: {} };
    }
  }

  async function archiveCurrentWork({ kind, title, brand, category, summary, tags, payloadObj, fileBlob, fileDataUrl, fileName, mimeType, folderName } = {}) {
    const snap = title ? { kind, title, brand, category, summary, tags, payloadObj } : captureCurrentPageSnapshot();
    let driveFolderUrl = '';
    const driveFiles = [];
    let driveNotice = '';

    if (getDriveBridgeUrl()) {
      if (fileBlob || fileDataUrl) {
        const upRes = await uploadFileToDrive({
          blob: fileBlob,
          dataUrl: fileDataUrl,
          fileName: fileName || `${snap.title}.bin`,
          mimeType,
          folderName: folderName || snap.title,
          kind: snap.kind,
          title: snap.title,
          brand: snap.brand,
          category: snap.category,
          summary: snap.summary
        });
        if (upRes.ok) {
          driveFolderUrl = upRes.folderUrl || '';
          if (upRes.fileUrl) driveFiles.push({ name: upRes.fileName || fileName, url: upRes.fileUrl });
          driveNotice = ' + 구글 드라이브 업로드 완료!';
        } else {
          driveNotice = ` (드라이브 업로드 실패: ${upRes.error})`;
        }
      } else {
        const logRes = await postToDriveBridge({
          action: 'log_only',
          folderName: folderName || snap.title,
          kind: snap.kind,
          kindLabel: KIND_META[snap.kind]?.label || snap.kind,
          title: snap.title,
          brand: snap.brand || '',
          category: snap.category || '',
          actor: getEditorName(),
          summary: snap.summary || ''
        });
        if (logRes.ok) {
          driveFolderUrl = logRes.folderUrl || '';
          driveNotice = ' + 구글 시트 대장 기록 완료!';
        }
      }
    }

    const dbRes = await saveArchiveRecord({
      ...snap,
      source: 'studio',
      actor: getEditorName(),
      driveFolderUrl,
      driveFiles
    });

    if (dbRes.ok) {
      showArchiveToast(`📚 작업 DB 보관함에 저장 완료!${driveNotice}`);
    } else if (dbRes.rulesNeeded) {
      showArchiveToast(`로컬 보관함에 저장됨 (Firebase 콘솔에서 새 firestore.rules 게시 필요)${driveNotice}`);
    } else {
      showArchiveToast(`로컬 보관함에 저장됨 (${dbRes.error || '클라우드 확인 필요'})${driveNotice}`);
    }
    return { dbRes, driveFolderUrl, driveFiles };
  }

  /* ── Restore Archived Work Back Into Active Studio ────────── */
  async function restoreArchiveRecord(record) {
    if (!record || !record.payload) {
      showArchiveToast('이 기록에는 복원할 텍스트 초안 데이터가 없습니다.');
      return;
    }
    let parsed = null;
    try {
      parsed = JSON.parse(record.payload);
    } catch {
      showArchiveToast('보관된 초안 데이터 파싱에 실패했습니다.');
      return;
    }

    const nowMs = Date.now();
    const cacheTasks = [];
    let targetUrl = KIND_META[record.kind]?.page || 'detail-builder.html';
    if (parsed.detail_draft) {
      const obj = { ...parsed.detail_draft, savedAtMs: nowMs };
      try { localStorage.setItem('ruah_detail_draft_v3', JSON.stringify(obj)); } catch {}
      if (window.RuahWorkCache) cacheTasks.push(window.RuahWorkCache.saveDraft('detail', obj, { productKey: obj.productName }));
    }
    if (parsed.shared_product) {
      const obj = { ...parsed.shared_product, savedAtMs: nowMs };
      try { localStorage.setItem('ruah_shared_product_v1', JSON.stringify(obj)); } catch {}
      if (window.RuahWorkCache) cacheTasks.push(window.RuahWorkCache.saveDraft('shared_product', obj, { productKey: obj.productName }));
    }
    if (parsed.blog_draft) {
      const obj = { ...parsed.blog_draft, savedAtMs: nowMs };
      try { localStorage.setItem('ruah_blog_draft_v2', JSON.stringify(obj)); } catch {}
      if (window.RuahWorkCache) cacheTasks.push(window.RuahWorkCache.saveDraft('blog_product', obj, { productKey: obj.linkedProductName }));
    }
    if (parsed.topic_blog_draft) {
      const obj = { ...parsed.topic_blog_draft, savedAtMs: nowMs };
      try { localStorage.setItem('ruah_topic_blog_draft_v1', JSON.stringify(obj)); } catch {}
      if (window.RuahWorkCache) cacheTasks.push(window.RuahWorkCache.saveDraft('blog_topic', obj, { productKey: obj.topic?.title }));
      if (record.kind === 'blog' || record.kind === 'topic_bundle') targetUrl = 'blog-generator.html?mode=topic';
    }
    if (parsed.shared_topic) {
      const obj = { ...parsed.shared_topic, savedAtMs: nowMs };
      try { localStorage.setItem('ruah_shared_topic_v1', JSON.stringify(obj)); } catch {}
      if (window.RuahWorkCache) cacheTasks.push(window.RuahWorkCache.saveDraft('shared_topic', obj, { productKey: obj.title }));
    }
    if (parsed.shorts_draft) {
      const obj = { ...parsed.shorts_draft, savedAtMs: nowMs };
      try { localStorage.setItem('ruah_shorts_draft_v1', JSON.stringify(obj)); } catch {}
      if (window.RuahWorkCache) cacheTasks.push(window.RuahWorkCache.saveDraft('shorts_product', obj, { productKey: obj.linkedProductName }));
    }
    if (parsed.topic_shorts_draft) {
      const obj = { ...parsed.topic_shorts_draft, savedAtMs: nowMs };
      try { localStorage.setItem('ruah_topic_shorts_draft_v1', JSON.stringify(obj)); } catch {}
      if (window.RuahWorkCache) cacheTasks.push(window.RuahWorkCache.saveDraft('shorts_topic', obj, { productKey: obj.topic?.title }));
      if (record.kind === 'shorts') targetUrl = 'shorts-generator.html?mode=topic';
    }

    if (cacheTasks.length) {
      await Promise.all(cacheTasks).catch(() => {});
    }
    showArchiveToast(`'${record.title}' 초안을 스튜디오로 복원했습니다! 해당 페이지로 이동합니다…`);
    setTimeout(() => { window.location.href = targetUrl; }, 450);
  }

  function exportArchiveCsv(records) {
    const headers = ['완료일시', '유형', '상품명/주제', '브랜드', '카테고리', '담당자', '출처', '요약', '키워드', '구글드라이브 폴더', '저장 파일'];
    const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      headers.map(esc).join(','),
      ...records.map(r => [
        fmtKstDate(r.updatedAt || r.createdAt),
        KIND_META[r.kind]?.label || r.kind,
        r.title,
        r.brand,
        r.category,
        r.actor,
        r.source,
        r.summary,
        (r.tags || []).join(' '),
        r.driveFolderUrl || '',
        (r.driveFiles || []).map(f => `${f.name}(${f.url})`).join(' | ')
      ].map(esc).join(','))
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `루아_작업DB_아카이브_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showArchiveToast(`작업 DB ${records.length}건을 엑셀(CSV)로 내보냈습니다.`);
  }

  /* ── Sidebar Button & Badge ──────────────────────────────── */
  function updateSidebarArchiveBadge() {
    const badge = document.getElementById('sidebar-archive-badge');
    if (!badge) return;
    const count = archiveCache.length;
    const hasDrive = Boolean(getDriveBridgeUrl());
    if (count > 0) {
      badge.textContent = hasDrive ? `${count}건·GD` : `${count}건`;
      badge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-success-container text-light-on-success-container';
    } else if (hasDrive) {
      badge.textContent = '드라이브';
      badge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-secondary-container text-light-on-secondary-container';
    } else {
      badge.textContent = 'DB';
      badge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-surface-container text-light-on-surface-variant';
    }
  }

  function injectSidebarArchiveButton() {
    const sidebar = document.getElementById('app-sidebar');
    if (!sidebar || document.getElementById('sidebar-archive-btn')) return;
    const footer = sidebar.querySelector('div.border-t');
    if (!footer) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'sidebar-archive-btn';
    btn.className = 'w-full flex items-center justify-between gap-sm px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary transition-colors duration-state-change text-left';
    btn.innerHTML = `
      <span class="flex items-center gap-sm min-w-0">
        <span class="material-symbols-outlined text-light-primary text-title-md shrink-0" aria-hidden="true">inventory_2</span>
        <span class="font-label text-label-md text-light-on-surface truncate">작업 DB · 드라이브</span>
      </span>
      <span id="sidebar-archive-badge" class="px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-surface-container text-light-on-surface-variant">DB</span>
    `;
    btn.addEventListener('click', () => openArchiveModal('archive'));
    footer.insertBefore(btn, footer.firstChild);
    updateSidebarArchiveBadge();
  }

  /* ── Archive DB & Google Drive Modal ─────────────────────── */
  function getFilteredRecords() {
    const q = activeSearchQuery.trim().toLowerCase();
    return archiveCache.filter(r => {
      if (activeFilterKind !== 'all' && r.kind !== activeFilterKind) return false;
      if (!q) return true;
      const hay = `${r.title || ''} ${r.brand || ''} ${r.category || ''} ${r.summary || ''} ${(r.tags || []).join(' ')} ${r.actor || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function renderArchiveModalContent() {
    const body = document.getElementById('ruah-arc-modal-body');
    if (!body) return;

    document.querySelectorAll('[data-arc-tab]').forEach(btn => {
      const on = btn.dataset.arcTab === activeModalTab;
      btn.style.background = on ? '#335337' : '#F3F6F2';
      btn.style.color = on ? '#FFFFFF' : '#424841';
    });

    if (activeModalTab === 'drive') {
      const curUrl = getDriveBridgeUrl();
      let knownLinks = {};
      try { knownLinks = JSON.parse(localStorage.getItem(DRIVE_LINKS_KEY) || '{}'); } catch {}

      body.innerHTML = `
        <div style="padding:14px;border-radius:12px;background:#F5FBF2;border:1px solid #C8DEC9;display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:13.5px;font-weight:700;color:#1D5B45;">☁️ Google Drive &amp; Google Sheets 자동 백업 연동</div>
          <p style="margin:0;font-size:12px;color:#424841;line-height:1.55;">
            대표님(또는 공용) 구글 계정에 <code>google-drive-bridge/Code.gs</code>를 무료 웹 앱으로 1회 배포하면, 직원 전원이 별도 로그인 없이 <b>상세 PNG · 블로그 ZIP · 숏츠 영상 · 정산 엑셀</b>을 월별/상품별 폴더에 원클릭 저장하고 <b>구글 시트(루아_업무완료_대장)</b>에 자동 누적할 수 있습니다.
          </p>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <label for="ruah-drive-url-inp" style="font-size:11.5px;font-weight:700;color:#171D18;">Google Apps Script 웹 앱 URL</label>
            <input id="ruah-drive-url-inp" type="url" value="${escapeHtml(curUrl)}" placeholder="https://script.google.com/macros/s/AKfycb.../exec" style="width:100%;padding:9px 11px;border:1px solid #B7C5B8;border-radius:8px;font-size:12px;font-family:monospace;background:#FFFFFF;">
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <button type="button" id="ruah-drive-save-btn" style="border:0;background:#335337;color:#FFF;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;">주소 저장</button>
            <button type="button" id="ruah-drive-ping-btn" style="border:1px solid #00696B;background:#FFF;color:#00696B;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;">연결 테스트</button>
            <span id="ruah-drive-status-msg" style="font-size:12px;font-weight:600;color:#1D5B45;"></span>
          </div>
          ${(knownLinks.rootFolderUrl || knownLinks.ledgerUrl) ? `
            <div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:6px;border-top:1px dashed #B7CEB9;">
              ${knownLinks.rootFolderUrl ? `<a href="${escapeHtml(knownLinks.rootFolderUrl)}" target="_blank" rel="noopener" style="padding:6px 10px;border-radius:8px;background:#FFF;border:1px solid #9EC4A3;color:#1D5B45;font-size:12px;font-weight:700;text-decoration:none;">📁 루아업무자동화_아카이브 폴더 열기 ↗</a>` : ''}
              ${knownLinks.ledgerUrl ? `<a href="${escapeHtml(knownLinks.ledgerUrl)}" target="_blank" rel="noopener" style="padding:6px 10px;border-radius:8px;background:#FFF;border:1px solid #8CC6C7;color:#005254;font-size:12px;font-weight:700;text-decoration:none;">📊 루아_업무완료_대장 시트 열기 ↗</a>` : ''}
            </div>
          ` : ''}
        </div>

        <div style="padding:14px;border-radius:12px;background:#F8FBF7;border:1px solid #DCE4DC;font-size:12px;color:#424841;line-height:1.65;">
          <b style="color:#171D18;">📌 3분 설치 순서 (google-drive-bridge/README.md 참고)</b><br>
          1. <a href="https://script.google.com" target="_blank" rel="noopener" style="color:#00696B;font-weight:700;">script.google.com</a> → <b>새 프로젝트</b> → <code>google-drive-bridge/Code.gs</code> 전체 복사 붙여넣기 후 저장<br>
          2. 우측 상단 <b>배포 → 새 배포 → 웹 앱</b> 선택 (실행 주체: <b>나</b> / 액세스 권한: <b>모든 사용자</b>)<br>
          3. 발급된 <code>https://script.google.com/macros/s/.../exec</code> 주소를 위에 붙여넣고 <b>연결 테스트</b> 클릭<br>
          4. 직원 전원 자동 공유를 위해 <code>assets/firebase-config.js</code>의 <code>DRIVE_BRIDGE_URL</code>에도 넣고 GitHub에 업로드!
        </div>
      `;

      const statusEl = document.getElementById('ruah-drive-status-msg');
      document.getElementById('ruah-drive-save-btn').addEventListener('click', () => {
        const val = document.getElementById('ruah-drive-url-inp').value.trim().replace(/\/+$/, '');
        if (val) localStorage.setItem(DRIVE_URL_KEY, val);
        else localStorage.removeItem(DRIVE_URL_KEY);
        updateSidebarArchiveBadge();
        statusEl.style.color = '#1D5B45';
        statusEl.textContent = val ? '구글 드라이브 브릿지 주소를 저장했습니다!' : '주소를 초기화했습니다.';
      });

      document.getElementById('ruah-drive-ping-btn').addEventListener('click', async () => {
        const val = document.getElementById('ruah-drive-url-inp').value.trim().replace(/\/+$/, '');
        if (val) localStorage.setItem(DRIVE_URL_KEY, val);
        statusEl.style.color = '#00696B';
        statusEl.textContent = '구글 드라이브 연결 확인 중…';
        const res = await postToDriveBridge({ action: 'ping' });
        if (res.ok) {
          statusEl.style.color = '#1D5B45';
          statusEl.textContent = res.message || '연결 성공!';
          updateSidebarArchiveBadge();
          setTimeout(() => renderArchiveModalContent(), 400);
        } else {
          statusEl.style.color = '#BA1A1A';
          statusEl.textContent = `연결 실패: ${res.error}`;
        }
      });
      return;
    }

    // Tab 1: Permanent Firestore Archive DB
    const filtered = getFilteredRecords();
    const kinds = ['all', 'product_bundle', 'topic_bundle', 'detail', 'blog', 'shorts', 'task_done', 'settlement'];

    body.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">
        <input id="ruah-arc-search" type="search" value="${escapeHtml(activeSearchQuery)}" placeholder="상품명 · 주제 · 키워드 · 담당자 검색…" style="flex:1;min-width:200px;padding:8px 11px;border:1px solid #C2C8BF;border-radius:8px;font-size:12.5px;background:#FAFDF9;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" id="ruah-arc-save-now" style="border:0;background:#335337;color:#FFF;border-radius:8px;padding:7px 11px;font-size:12px;font-weight:700;cursor:pointer;">💾 현재 작업 DB 저장</button>
          <button type="button" id="ruah-arc-refresh" style="border:1px solid #C2C8BF;background:#FFF;color:#171D18;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;">↻ 새로고침</button>
          <button type="button" id="ruah-arc-csv" style="border:1px solid #00696B;background:#FFF;color:#00696B;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;">📥 엑셀(CSV)</button>
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:5px;">
        ${kinds.map(k => {
          const on = activeFilterKind === k;
          const lbl = k === 'all' ? `전체 (${archiveCache.length})` : `${KIND_META[k].emoji} ${KIND_META[k].label}`;
          return `<button type="button" data-arc-kind="${k}" style="padding:4px 10px;border-radius:999px;border:1px solid ${on ? '#335337' : '#D2DAD1'};background:${on ? '#335337' : '#FFFFFF'};color:${on ? '#FFFFFF' : '#424841'};font-size:11.5px;font-weight:700;cursor:pointer;">${lbl}</button>`;
        }).join('')}
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow-y:auto;padding-right:2px;">
        ${filtered.length ? filtered.map(r => {
          const km = KIND_META[r.kind] || KIND_META.detail;
          const hasRestore = Boolean(r.payload && r.payload.length > 10 && r.kind !== 'task_done' && r.kind !== 'settlement');
          return `
            <div style="padding:11px 13px;border-radius:10px;background:#FAFDF9;border:1px solid #DCE5DB;display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;flex:1;">
                  <span style="padding:2px 8px;border-radius:999px;background:${km.bg};color:${km.color};font-size:11px;font-weight:700;white-space:nowrap;">${km.emoji} ${km.label}</span>
                  <strong style="font-size:13.5px;color:#171D18;word-break:keep-all;">${escapeHtml(r.title)}</strong>
                  ${r.brand ? `<span style="font-size:11px;color:#5A625B;">(${escapeHtml(r.brand)})</span>` : ''}
                </div>
                <span style="font-size:11px;color:#6E766E;white-space:nowrap;">${escapeHtml(fmtKstDate(r.updatedAt || r.createdAt))} · ${escapeHtml(r.actor || '')}</span>
              </div>
              ${r.summary ? `<div style="font-size:12px;color:#39433A;line-height:1.45;word-break:keep-all;">${escapeHtml(r.summary)}</div>` : ''}
              ${(r.tags && r.tags.length) ? `<div style="display:flex;flex-wrap:wrap;gap:4px;">${r.tags.slice(0, 6).map(t => `<span style="padding:1px 6px;border-radius:4px;background:#EFF5ED;color:#335337;font-size:10.5px;">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding-top:4px;border-top:1px dashed #E1E8E0;">
                <div style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${r.driveFolderUrl ? `<a href="${escapeHtml(r.driveFolderUrl)}" target="_blank" rel="noopener" style="padding:4px 8px;border-radius:6px;background:#FFF;border:1px solid #9EC4A3;color:#1D5B45;font-size:11px;font-weight:700;text-decoration:none;">📁 드라이브 폴더 ↗</a>` : ''}
                  ${(r.driveFiles || []).map(f => `<a href="${escapeHtml(f.url)}" target="_blank" rel="noopener" style="padding:4px 8px;border-radius:6px;background:#FFF;border:1px solid #8CC6C7;color:#005254;font-size:11px;font-weight:700;text-decoration:none;">📄 ${escapeHtml(f.name.slice(0, 22))} ↗</a>`).join('')}
                </div>
                ${hasRestore ? `<button type="button" data-arc-restore="${escapeHtml(r.id)}" style="border:0;background:#335337;color:#FFF;border-radius:6px;padding:5px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">↩️ 스튜디오로 불러오기</button>` : ''}
              </div>
            </div>
          `;
        }).join('') : '<div style="padding:24px;text-align:center;font-size:12.5px;color:#6E766E;background:#F8FBF7;border:1px dashed #C2C8BF;border-radius:10px;">보관된 작업 기록이 없습니다.<br>상단의 <b>[💾 현재 작업 DB 저장]</b>을 누르거나 텔레그램 AI가 작업을 완료하면 이곳에 영구 누적됩니다.</div>'}
      </div>
    `;

    document.getElementById('ruah-arc-search').addEventListener('input', e => {
      activeSearchQuery = e.target.value;
      renderArchiveModalContent();
      const inp = document.getElementById('ruah-arc-search');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });

    body.querySelectorAll('[data-arc-kind]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeFilterKind = btn.dataset.arcKind;
        renderArchiveModalContent();
      });
    });

    document.getElementById('ruah-arc-save-now').addEventListener('click', async e => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '저장 중…';
      await archiveCurrentWork();
      await fetchArchiveRecords();
      renderArchiveModalContent();
    });

    document.getElementById('ruah-arc-refresh').addEventListener('click', async e => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '동기화 중…';
      await fetchArchiveRecords();
      renderArchiveModalContent();
    });

    document.getElementById('ruah-arc-csv').addEventListener('click', () => exportArchiveCsv(filtered));

    body.querySelectorAll('[data-arc-restore]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rec = archiveCache.find(r => r.id === btn.dataset.arcRestore);
        if (rec) restoreArchiveRecord(rec);
      });
    });
  }

  async function openArchiveModal(initialTab = 'archive') {
    activeModalTab = initialTab;
    let modal = document.getElementById('ruah-arc-modal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'ruah-arc-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.style.cssText = 'position:fixed;inset:0;z-index:2147482520;background:rgba(23,29,24,0.52);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Noto Sans KR",sans-serif;';

    modal.innerHTML = `
      <div style="width:100%;max-width:780px;max-height:90vh;overflow-y:auto;background:#FFFFFF;border:1px solid #C2C8BF;border-radius:16px;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,0.24);display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="material-symbols-outlined" style="font-size:26px;color:#335337;">inventory_2</span>
            <div>
              <h2 style="margin:0;font-size:17px;font-weight:700;color:#171D18;">루아 영구 작업 DB 보관함 · 구글 드라이브 백업</h2>
              <p style="margin:2px 0 0;font-size:12px;color:#5A625B;">완료된 상세페이지·블로그·숏츠·업무 기록을 영구 보관하고 언제든 다시 불러오거나 드라이브에 백업합니다.</p>
            </div>
          </div>
          <button type="button" id="ruah-arc-close" aria-label="닫기" style="border:0;background:none;font-size:22px;color:#5A625B;cursor:pointer;padding:4px;">×</button>
        </div>

        <div style="display:flex;gap:6px;border-bottom:1px solid #E4ECE3;padding-bottom:10px;">
          <button type="button" data-arc-tab="archive" style="border:0;border-radius:8px;padding:7px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">📚 영구 작업 DB 보관함</button>
          <button type="button" data-arc-tab="drive" style="border:0;border-radius:8px;padding:7px 14px;font-size:12.5px;font-weight:700;cursor:pointer;">☁️ 구글 드라이브 · 시트 연동</button>
        </div>

        <div id="ruah-arc-modal-body" style="display:flex;flex-direction:column;gap:12px;"></div>
      </div>
    `;

    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    document.getElementById('ruah-arc-close').addEventListener('click', () => modal.remove());
    modal.querySelectorAll('[data-arc-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeModalTab = btn.dataset.arcTab;
        renderArchiveModalContent();
      });
    });

    renderArchiveModalContent();
    await fetchArchiveRecords();
    if (document.getElementById('ruah-arc-modal')) {
      renderArchiveModalContent();
    }
  }

  function init() {
    injectSidebarArchiveButton();
    // Pre-fetch cloud archive count quietly in background
    fetchArchiveRecords().catch(() => {});
  }

  window.RuahArchiveHub = {
    openModal: openArchiveModal,
    saveArchiveRecord,
    fetchArchiveRecords,
    uploadFileToDrive,
    archiveCurrentWork,
    purgeCancelledWork,
    extractCancelTargetName,
    isDriveConfigured: () => Boolean(getDriveBridgeUrl())
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
