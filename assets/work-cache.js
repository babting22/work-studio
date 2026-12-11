/* ============================================================================
 * 루아 업무 스튜디오 — 대용량 작업 캐시 (IndexedDB)
 * 페이지 이동·새로고침 시에도 생성된 AI 이미지, AI 성우 음성, AI BGM,
 * 블로그/상세/숏츠 수정 내용을 원상복구 없이 100% 유지합니다.
 * DB 아카이브 완료(다운로드·네이버 자동입력) 전까지 절대 초기화되지 않습니다.
 * ============================================================================ */
(() => {
  const DB_NAME = 'ruah_studio_work_cache_v1';
  const DB_VERSION = 1;
  const DRAFT_STORE = 'drafts';
  const MEDIA_STORE = 'media';
  const COMPLETED_MEDIA_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 완료 처리된 이전 상품 미디어는 3일 후 자동 정리

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(DRAFT_STORE)) {
          db.createObjectStore(DRAFT_STORE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(MEDIA_STORE)) {
          db.createObjectStore(MEDIA_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('IndexedDB open failed'));
      };
    });
    return dbPromise;
  }

  async function runTx(storeName, mode, fn) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let result;
        try {
          result = fn(store, tx);
        } catch (err) {
          reject(err);
          return;
        }
        tx.oncomplete = () => resolve(result && 'result' in result ? result.result : result);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB tx error'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB tx aborted'));
      });
    } catch {
      return null;
    }
  }

  /* ── Draft Snapshots (Detail / Blog / Shorts / Shared Product & Topic) ── */
  async function saveDraft(key, data, meta = {}) {
    if (!key || !data) return false;
    const now = Date.now();
    const record = {
      key: String(key),
      data,
      productKey: String(meta.productKey || data.productName || data.linkedProductName || data.title || '').trim(),
      updatedAt: now,
      completedAt: null
    };
    const res = await runTx(DRAFT_STORE, 'readwrite', store => store.put(record));
    return res !== null;
  }

  async function loadDraft(key) {
    if (!key) return null;
    try {
      const db = await openDb();
      return await new Promise(resolve => {
        const tx = db.transaction(DRAFT_STORE, 'readonly');
        const req = tx.objectStore(DRAFT_STORE).get(String(key));
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function deleteDraft(key) {
    if (!key) return false;
    const res = await runTx(DRAFT_STORE, 'readwrite', store => store.delete(String(key)));
    return res !== null;
  }

  async function markCompleted(key, activeProductKey = '') {
    if (!key) return false;
    try {
      const existing = await loadDraft(key);
      const now = Date.now();
      if (existing) {
        existing.completedAt = now;
        await runTx(DRAFT_STORE, 'readwrite', store => store.put(existing));
      }
      // Clean up old completed media blobs from DIFFERENT products older than TTL so storage stays healthy
      await pruneCompletedMedia(activeProductKey || existing?.productKey || '');
      return true;
    } catch {
      return false;
    }
  }

  /* ── Binary Media Store (Shorts AI TTS Voices, AI BGM Blobs) ── */
  async function saveMedia(key, blob, meta = {}) {
    if (!key || !blob) return false;
    const record = {
      key: String(key),
      blob,
      meta: meta || {},
      productKey: String(meta.productKey || '').trim(),
      updatedAt: Date.now()
    };
    const res = await runTx(MEDIA_STORE, 'readwrite', store => store.put(record));
    return res !== null;
  }

  async function loadMedia(key) {
    if (!key) return null;
    try {
      const db = await openDb();
      return await new Promise(resolve => {
        const tx = db.transaction(MEDIA_STORE, 'readonly');
        const req = tx.objectStore(MEDIA_STORE).get(String(key));
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function loadMediaByPrefix(prefix) {
    try {
      const db = await openDb();
      return await new Promise(resolve => {
        const tx = db.transaction(MEDIA_STORE, 'readonly');
        const req = tx.objectStore(MEDIA_STORE).getAll();
        req.onsuccess = () => {
          const all = Array.isArray(req.result) ? req.result : [];
          resolve(prefix ? all.filter(item => String(item.key || '').startsWith(prefix)) : all);
        };
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  }

  async function pruneCompletedMedia(keepProductKey = '') {
    try {
      const all = await loadMediaByPrefix('');
      const cutoff = Date.now() - COMPLETED_MEDIA_TTL_MS;
      const toDelete = all.filter(item => {
        if (!item || !item.key) return false;
        if (keepProductKey && item.productKey === keepProductKey) return false;
        return (item.updatedAt || 0) < cutoff;
      });
      if (!toDelete.length) return 0;
      await runTx(MEDIA_STORE, 'readwrite', store => {
        toDelete.forEach(item => store.delete(item.key));
      });
      return toDelete.length;
    } catch {
      return 0;
    }
  }

  window.RuahWorkCache = {
    saveDraft,
    loadDraft,
    deleteDraft,
    markCompleted,
    saveMedia,
    loadMedia,
    loadMediaByPrefix,
    pruneCompletedMedia
  };
})();
