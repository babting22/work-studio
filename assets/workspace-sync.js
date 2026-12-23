/* ============================================================================
 * 루아에프앤비(밥상충전소) 사내 비밀번호 잠금화면 + Firebase Firestore 실시간 팀 동기화
 * ============================================================================ */
(() => {
  const LOCK_SESSION_KEY = 'ruah_lock_session_v1';
  const LOCK_PERSIST_KEY = 'ruah_lock_persist_v1';
  const CUSTOM_PIN_KEY = 'ruah_custom_pin_hash_v1';
  const FB_LOCAL_CONFIG_KEY = 'ruah_firebase_local_config_v1';
  const WORKSPACE_ID_KEY = 'ruah_workspace_id_v1';
  const EDITOR_NAME_KEY = 'ruah_editor_name_v1';
  const LOCAL_STAMPS_KEY = 'ruah_local_stamps_v1';
  const nativeSetItem = Storage.prototype.setItem;

  const SYNC_KEY_MAP = {
    ruah_settlement_rows_v1: 'settlement_rows',
    ruah_settlement_holidays_v1: 'settlement_holidays',
    ruah_detail_draft_v3: 'detail_draft',
    ruah_shared_product_v1: 'shared_product',
    ruah_blog_draft_v2: 'blog_draft',
    ruah_topic_blog_draft_v1: 'topic_blog_draft',
    ruah_shared_topic_v1: 'shared_topic',
    ruah_shorts_draft_v1: 'shorts_draft',
    ruah_topic_shorts_draft_v1: 'topic_shorts_draft',
    ruah_workspace_meta_v1: 'meta'
  };

  const DOC_TO_STORAGE_KEY = Object.fromEntries(
    Object.entries(SYNC_KEY_MAP).map(([k, v]) => [v, k])
  );

  const DOC_TO_CACHE_KEY = {
    detail_draft: 'detail',
    shared_product: 'shared_product',
    blog_draft: 'blog_product',
    topic_blog_draft: 'blog_topic',
    shared_topic: 'shared_topic',
    shorts_draft: 'shorts_product',
    topic_shorts_draft: 'shorts_topic'
  };

  function getCurrentPageDocKeys() {
    const path = (window.location.pathname || '').toLowerCase();
    if (path.includes('detail-builder')) return ['detail_draft', 'shared_product'];
    if (path.includes('blog-generator')) return ['blog_draft', 'topic_blog_draft', 'shared_product', 'shared_topic'];
    if (path.includes('shorts-generator')) return ['shorts_draft', 'topic_shorts_draft', 'shared_product', 'shared_topic'];
    return ['settlement_rows', 'settlement_holidays'];
  }

  function injectSavedAtMs(rawJson, stampMs) {
    try {
      const obj = JSON.parse(rawJson);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        obj.savedAtMs = stampMs;
        return { str: JSON.stringify(obj), obj };
      }
    } catch {
      // ignore non-object payloads (e.g. arrays like settlement_rows)
    }
    return { str: rawJson, obj: null };
  }

  function syncRemoteObjToWorkCache(docKey, parsedObj) {
    const cacheKey = DOC_TO_CACHE_KEY[docKey];
    if (!cacheKey || !parsedObj || !window.RuahWorkCache) return Promise.resolve(false);
    const productKey = String(parsedObj.productName || parsedObj.linkedProductName || parsedObj.title || parsedObj.topic?.title || '').trim();
    return window.RuahWorkCache.saveDraft(cacheKey, parsedObj, { productKey }).catch(() => false);
  }

  const DOC_FRIENDLY_NAMES = {
    settlement_rows: '정산 주문 내역',
    settlement_holidays: '공휴일 달력',
    detail_draft: '상세페이지 초안',
    shared_product: '연동 상품 정보',
    blog_draft: '상품 블로그 초안',
    topic_blog_draft: '독립 주제 블로그',
    shared_topic: '독립 주제 연동 정보',
    shorts_draft: '상품 숏츠 초안',
    topic_shorts_draft: '독립 주제 숏츠',
    meta: '텔레그램 업무 지시'
  };

  const MAX_CLOUD_BYTES = 910000; // Safe margin below Firestore 1 MiB limit
  const FIREBASE_CDN_VER = '11.6.0';
  const clientSessionId = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  let fbApp = null;
  let fbDb = null;
  let fbAuth = null;
  let bootPromise = null;
  let unsubscribeSnapshot = null;
  let isApplyingRemote = false;
  let syncState = 'local'; // 'local' | 'connecting' | 'synced' | 'error'
  let syncMessage = '로컬 저장 모드';
  let lastSyncTime = '';
  let failAttempts = 0;
  let lockedUntil = 0;
  const pushTimers = new Map();
  const inFlightPushes = new Set();
  const remoteStampMap = new Map();

  /* ── Config Helpers ──────────────────────────────────────── */
  function getStaticConfig() {
    return window.RUAH_CLOUD_CONFIG || {};
  }

  function getActiveFirebaseConfig() {
    // 1. Browser override saved via modal
    try {
      const local = JSON.parse(localStorage.getItem(FB_LOCAL_CONFIG_KEY));
      if (local && local.apiKey && local.projectId) return local;
    } catch {
      // ignore
    }
    // 2. Shared config committed in assets/firebase-config.js
    const staticCfg = getStaticConfig().FIREBASE_CONFIG;
    if (staticCfg && staticCfg.apiKey && staticCfg.projectId) return staticCfg;
    return null;
  }

  function getWorkspaceId() {
    const saved = (localStorage.getItem(WORKSPACE_ID_KEY) || '').trim();
    const fallback = (getStaticConfig().WORKSPACE_ID || 'ruah-main').trim();
    const cleaned = (saved || fallback || 'ruah-main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36);
    return cleaned.length >= 3 ? cleaned : 'ruah-main';
  }

  function getEditorName() {
    return (localStorage.getItem(EDITOR_NAME_KEY) || '사내 직원').trim().slice(0, 40) || '사내 직원';
  }

  /* ── Lightweight Hash (Works on both HTTPS and file://) ──── */
  function fallbackHash(str) {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return `fh_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
  }

  async function hashPin(pin) {
    const text = `ruah_salt_v1::${String(pin || '').trim()}`;
    try {
      if (window.crypto && window.crypto.subtle) {
        const buf = new TextEncoder().encode(text);
        const digest = await window.crypto.subtle.digest('SHA-256', buf);
        return 'sha_' + Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch {
      // fall through on non-secure origin
    }
    return fallbackHash(text);
  }

  async function verifyPin(inputPin) {
    const clean = String(inputPin || '').trim();
    if (!clean) return false;
    const customHash = (localStorage.getItem(CUSTOM_PIN_KEY) || '').trim();
    if (customHash) {
      const hashed = await hashPin(clean);
      if (hashed === customHash) return true;
      // Handle case where hash was saved on https vs file:// fallback
      if (fallbackHash(`ruah_salt_v1::${clean}`) === customHash) return true;
      return false;
    }
    const configured = String(getStaticConfig().ACCESS_PIN || 'ruah2026').trim();
    return clean === configured;
  }

  function isUnlocked() {
    if (sessionStorage.getItem(LOCK_SESSION_KEY) === 'ok') return true;
    try {
      const persisted = JSON.parse(localStorage.getItem(LOCK_PERSIST_KEY));
      if (persisted && persisted.expiresAt && Date.now() < persisted.expiresAt) {
        sessionStorage.setItem(LOCK_SESSION_KEY, 'ok');
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  }

  function markUnlocked(rememberDays = 7) {
    sessionStorage.setItem(LOCK_SESSION_KEY, 'ok');
    if (rememberDays > 0) {
      localStorage.setItem(LOCK_PERSIST_KEY, JSON.stringify({
        expiresAt: Date.now() + rememberDays * 24 * 60 * 60 * 1000
      }));
    } else {
      localStorage.removeItem(LOCK_PERSIST_KEY);
    }
  }

  function lockNow() {
    sessionStorage.removeItem(LOCK_SESSION_KEY);
    localStorage.removeItem(LOCK_PERSIST_KEY);
    showLockScreen();
  }

  /* ── Lock Screen UI ──────────────────────────────────────── */
  function showLockScreen() {
    if (document.getElementById('ruah-lock-overlay')) {
      document.getElementById('ruah-lock-overlay').style.display = 'flex';
      const inp = document.getElementById('ruah-lock-pin');
      if (inp) { inp.value = ''; inp.focus(); }
      return;
    }

    const cfg = getStaticConfig();
    const companyName = cfg.COMPANY_NAME || '(주)루아에프앤비 · 밥상충전소';
    const subtitle = cfg.LOCK_SUBTITLE || '사내 임직원 전용 업무 자동화 워크스페이스입니다.';

    const overlay = document.createElement('div');
    overlay.id = 'ruah-lock-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'ruah-lock-heading');
    overlay.style.cssText = [
      'position:fixed;inset:0;z-index:2147483000;',
      'background:linear-gradient(155deg,#F5FBF2 0%,#E8F1E5 100%);',
      'display:flex;align-items:center;justify-content:center;padding:24px;',
      'font-family:"Noto Sans KR","Malgun Gothic",sans-serif;'
    ].join('');

    overlay.innerHTML = `
      <div style="width:100%;max-width:410px;background:#FFFFFF;border:1px solid #C2C8BF;border-radius:16px;padding:32px 28px;box-shadow:0 20px 50px rgba(23,29,24,0.12);display:flex;flex-direction:column;gap:20px;">
        <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;">
          <div style="width:52px;height:52px;border-radius:14px;background:#335337;color:#FFFFFF;display:flex;align-items:center;justify-content:center;">
            <span class="material-symbols-outlined" style="font-size:28px;" aria-hidden="true">lock</span>
          </div>
          <div>
            <div style="font-size:12px;font-weight:700;color:#00696B;letter-spacing:0.3px;">${escapeHtml(companyName)}</div>
            <h1 id="ruah-lock-heading" style="margin:4px 0 0;font-size:22px;font-weight:700;color:#171D18;letter-spacing:-0.4px;">사내 업무 스튜디오 잠금</h1>
            <p style="margin:6px 0 0;font-size:13px;color:#5A625B;line-height:1.55;">${escapeHtml(subtitle)}</p>
          </div>
        </div>

        <form id="ruah-lock-form" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <label for="ruah-lock-pin" style="font-size:12px;font-weight:700;color:#424841;">사내 공용 비밀번호</label>
            <div style="position:relative;display:flex;align-items:center;">
              <input id="ruah-lock-pin" type="password" autocomplete="current-password" placeholder="비밀번호를 입력하세요" required
                style="width:100%;padding:12px 42px 12px 14px;border:1px solid #C2C8BF;border-radius:10px;background:#F8FBF7;font-size:15px;color:#171D18;outline:none;">
              <button type="button" id="ruah-lock-eye" aria-label="비밀번호 표시 전환"
                style="position:absolute;right:10px;border:0;background:none;color:#5A625B;cursor:pointer;padding:4px;">
                <span id="ruah-lock-eye-icon" class="material-symbols-outlined" style="font-size:20px;">visibility</span>
              </button>
            </div>
          </div>

          <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#424841;cursor:pointer;user-select:none;">
            <input id="ruah-lock-remember" type="checkbox" checked style="width:16px;height:16px;accent-color:#335337;">
            이 브라우저에서 7일간 잠금 해제 유지
          </label>

          <div id="ruah-lock-err" style="min-height:18px;font-size:12px;font-weight:600;color:#BA1A1A;"></div>

          <button type="submit" id="ruah-lock-submit"
            style="width:100%;padding:12px 16px;border:0;border-radius:10px;background:#335337;color:#FFFFFF;font-size:15px;font-weight:700;cursor:pointer;">
            스튜디오 입장하기
          </button>
        </form>

        <div style="padding-top:12px;border-top:1px solid #E8EEE6;font-size:11.5px;color:#6E766E;text-align:center;line-height:1.55;">
          사내 공용 비밀번호 문의는 관리자에게 요청해 주세요.<br>
          비밀번호 변경: <code>assets/firebase-config.js</code> 또는 좌측 설정 메뉴
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const pinInput = document.getElementById('ruah-lock-pin');
    const eyeBtn = document.getElementById('ruah-lock-eye');
    const eyeIcon = document.getElementById('ruah-lock-eye-icon');
    const errEl = document.getElementById('ruah-lock-err');

    eyeBtn.addEventListener('click', () => {
      const isPwd = pinInput.type === 'password';
      pinInput.type = isPwd ? 'text' : 'password';
      eyeIcon.textContent = isPwd ? 'visibility_off' : 'visibility';
    });

    document.getElementById('ruah-lock-form').addEventListener('submit', async e => {
      e.preventDefault();
      if (Date.now() < lockedUntil) {
        const left = Math.ceil((lockedUntil - Date.now()) / 1000);
        errEl.textContent = `비밀번호를 여러 번 잘못 입력했습니다. ${left}초 후 다시 시도해 주세요.`;
        return;
      }

      const ok = await verifyPin(pinInput.value);
      if (ok) {
        failAttempts = 0;
        errEl.textContent = '';
        const remember = document.getElementById('ruah-lock-remember').checked;
        markUnlocked(remember ? 7 : 0);
        overlay.remove();
        bootCloudSync();
      } else {
        failAttempts++;
        if (failAttempts >= 5) {
          lockedUntil = Date.now() + 10000;
          failAttempts = 0;
          errEl.textContent = '비밀번호를 5회 잘못 입력해 10초간 입력이 제한됩니다.';
        } else {
          errEl.textContent = `비밀번호가 일치하지 않습니다. (${failAttempts}/5)`;
        }
        pinInput.select();
      }
    });

    setTimeout(() => pinInput.focus(), 60);
  }

  /* ── Utilities ───────────────────────────────────────────── */
  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
  }

  function utf8ByteLength(str) {
    return new TextEncoder().encode(String(str || '')).length;
  }

  function parseFirebaseConfigInput(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return null;

    // 1. Try strict JSON first
    try {
      const obj = JSON.parse(text);
      if (obj && obj.apiKey && obj.projectId) return obj;
    } catch {
      // continue to JS object extraction
    }

    // 2. Extract from Firebase Console JS snippet: const firebaseConfig = { apiKey: "...", ... };
    const fields = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId', 'measurementId'];
    const extracted = {};
    for (const key of fields) {
      const regex = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`);
      const m = text.match(regex);
      if (m && m[1]) extracted[key] = m[1].trim();
    }
    if (extracted.apiKey && extracted.projectId) return extracted;
    return null;
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`스크립트 로드 실패: ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensureFirebaseSdkLoaded() {
    if (window.firebase && window.firebase.firestore && window.firebase.auth) return;
    await loadScriptOnce(`https://www.gstatic.com/firebasejs/${FIREBASE_CDN_VER}/firebase-app-compat.js`);
    await loadScriptOnce(`https://www.gstatic.com/firebasejs/${FIREBASE_CDN_VER}/firebase-auth-compat.js`);
    await loadScriptOnce(`https://www.gstatic.com/firebasejs/${FIREBASE_CDN_VER}/firebase-firestore-compat.js`);
  }

  /* ── Cloud Payload Size Guard (< 910 KB for Firestore 1 MiB limit) ── */
  function trimPayloadForFirestore(storageKey, rawJson) {
    if (utf8ByteLength(rawJson) <= MAX_CLOUD_BYTES) return { payload: rawJson, strippedMedia: false };
    try {
      const parsed = JSON.parse(rawJson);

      // Step 1: Strip backup originalSrc fields & heavy base64 images inside reviewQueue so workspace_meta NEVER exceeds 1 MiB
      if (Array.isArray(parsed.reviewQueue)) {
        parsed.reviewQueue = parsed.reviewQueue.map(item => {
          if (!item || typeof item !== 'object') return item;
          const copy = { ...item };
          if (copy.editedBlogImages) delete copy.editedBlogImages;
          return copy;
        });
      }
      const stripOriginalSrc = arr => arr.map(img => {
        if (!img || typeof img !== 'object') return img;
        const copy = { ...img };
        delete copy.originalSrc;
        return copy;
      });
      if (Array.isArray(parsed.images)) parsed.images = stripOriginalSrc(parsed.images);
      if (parsed.topic && Array.isArray(parsed.topic.images)) parsed.topic.images = stripOriginalSrc(parsed.topic.images);
      if (parsed.product && Array.isArray(parsed.product.images)) parsed.product.images = stripOriginalSrc(parsed.product.images);
      let next = JSON.stringify(parsed);
      if (utf8ByteLength(next) <= MAX_CLOUD_BYTES) return { payload: next, strippedMedia: false };

      // Step 2: Strip generated images from detail_draft sections & labelPhoto if still too large
      if (parsed.labelPhoto && /^data:image\//i.test(parsed.labelPhoto)) {
        parsed.labelPhoto = '';
        next = JSON.stringify(parsed);
        if (utf8ByteLength(next) <= MAX_CLOUD_BYTES) return { payload: next, strippedMedia: true };
      }
      if (parsed.sections && typeof parsed.sections === 'object') {
        for (const secKey of Object.keys(parsed.sections)) {
          if (parsed.sections[secKey]?.generatedImage) {
            parsed.sections[secKey] = { ...parsed.sections[secKey], generatedImage: '' };
          }
        }
        next = JSON.stringify(parsed);
        if (utf8ByteLength(next) <= MAX_CLOUD_BYTES) return { payload: next, strippedMedia: true };
      }

      // Step 2.5: Replace heavy base64 src with HTTP origUrl wherever available (preserves full remote images!)
      const preferOrigUrl = arr => arr.map(img => {
        if (!img || typeof img !== 'object') return img;
        const copy = { ...img };
        if (copy.origUrl && /^https?:\/\//i.test(copy.origUrl)) {
          copy.src = copy.origUrl;
        }
        return copy;
      });
      if (parsed.topic && Array.isArray(parsed.topic.images)) parsed.topic.images = preferOrigUrl(parsed.topic.images);
      if (parsed.product && Array.isArray(parsed.product.images)) parsed.product.images = preferOrigUrl(parsed.product.images);
      if (Array.isArray(parsed.images)) parsed.images = preferOrigUrl(parsed.images);
      next = JSON.stringify(parsed);
      if (utf8ByteLength(next) <= MAX_CLOUD_BYTES) return { payload: next, strippedMedia: false };

      // Step 2.6: Progressively clear heaviest base64 `src` fields from the tail while preserving all image metadata & text!
      const stripDataUrlsTailFirst = arr => {
        if (!Array.isArray(arr)) return false;
        for (let i = arr.length - 1; i >= 0; i--) {
          const im = arr[i];
          if (im && typeof im === 'object' && typeof im.src === 'string' && /^data:image\//i.test(im.src)) {
            arr[i] = { ...im, src: '', _cloudStripped: true };
            next = JSON.stringify(parsed);
            if (utf8ByteLength(next) <= MAX_CLOUD_BYTES) return true;
          }
        }
        return false;
      };
      if (parsed.topic && stripDataUrlsTailFirst(parsed.topic.images)) return { payload: next, strippedMedia: true };
      if (parsed.product && stripDataUrlsTailFirst(parsed.product.images)) return { payload: next, strippedMedia: true };
      if (stripDataUrlsTailFirst(parsed.images)) return { payload: next, strippedMedia: true };

      // Step 3: Final safety fallback — clear remaining image arrays if still over 910 KB
      if (parsed.topic && Array.isArray(parsed.topic.images)) {
        parsed.topic.images = [];
        next = JSON.stringify(parsed);
        if (utf8ByteLength(next) <= MAX_CLOUD_BYTES) return { payload: next, strippedMedia: true };
      }
      if (parsed.product && Array.isArray(parsed.product.images)) {
        parsed.product.images = [];
        next = JSON.stringify(parsed);
        if (utf8ByteLength(next) <= MAX_CLOUD_BYTES) return { payload: next, strippedMedia: true };
      }
      if (Array.isArray(parsed.images)) {
        parsed.images = [];
        next = JSON.stringify(parsed);
        if (utf8ByteLength(next) <= MAX_CLOUD_BYTES) return { payload: next, strippedMedia: true };
      }
      return null;
    } catch {
      return null;
    }
  }

  function readLocalStamps() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_STAMPS_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function writeLocalStamp(docKey, isoStamp) {
    try {
      const map = readLocalStamps();
      map[docKey] = isoStamp || new Date().toISOString();
      nativeSetItem.call(window.localStorage, LOCAL_STAMPS_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }

  function mergeRemotePreservingLocalMedia(storageKey, localRaw, remoteRaw) {
    if (!localRaw || !remoteRaw) return remoteRaw;
    try {
      const localObj = JSON.parse(localRaw);
      const remoteObj = JSON.parse(remoteRaw);
      if (!localObj || !remoteObj || typeof localObj !== 'object' || typeof remoteObj !== 'object') {
        return remoteRaw;
      }
      const localProd = String(localObj.productName || localObj.linkedProductName || '').trim();
      const remoteProd = String(remoteObj.productName || remoteObj.linkedProductName || '').trim();
      const sameProduct = !localProd || !remoteProd || localProd === remoteProd;
      if (!sameProduct) return remoteRaw;

      let preserved = false;
      if (localObj.sections && remoteObj.sections && typeof remoteObj.sections === 'object') {
        for (const secKey of Object.keys(remoteObj.sections)) {
          const rSec = remoteObj.sections[secKey];
          const lSec = localObj.sections[secKey];
          if (rSec && lSec && !rSec.generatedImage && lSec.generatedImage) {
            rSec.generatedImage = lSec.generatedImage;
            preserved = true;
          }
        }
      }
      const mergeImgArray = (localArr, remoteArr) => {
        if (!Array.isArray(localArr) || !localArr.length) return remoteArr;
        if (!Array.isArray(remoteArr) || remoteArr.length < localArr.length) {
          preserved = true;
          return localArr;
        }
        return remoteArr.map((rIm, idx) => {
          if (rIm && !rIm.src && localArr[idx]?.src) {
            preserved = true;
            return { ...rIm, src: localArr[idx].src, _cloudStripped: false };
          }
          return rIm;
        });
      };
      if (Array.isArray(localObj.images) && localObj.images.length > 0) {
        remoteObj.images = mergeImgArray(localObj.images, remoteObj.images);
      }
      if (localObj.topic && remoteObj.topic && Array.isArray(localObj.topic.images) && localObj.topic.images.length > 0) {
        remoteObj.topic.images = mergeImgArray(localObj.topic.images, remoteObj.topic.images);
      }
      if (localObj.product && remoteObj.product && Array.isArray(localObj.product.images) && localObj.product.images.length > 0) {
        remoteObj.product.images = mergeImgArray(localObj.product.images, remoteObj.product.images);
      }
      return preserved ? JSON.stringify(remoteObj) : remoteRaw;
    } catch {
      return remoteRaw;
    }
  }

  /* ── Firestore Real-Time Sync Engine ─────────────────────── */
  function stateCollectionRef() {
    if (!fbDb) return null;
    return fbDb.collection('ruah_workspaces').doc(getWorkspaceId()).collection('state');
  }

  async function pushStorageKeyToCloud(storageKey, rawValue) {
    if (!fbDb || !SYNC_KEY_MAP[storageKey]) return false;
    const docKey = SYNC_KEY_MAP[storageKey];
    const trimmed = trimPayloadForFirestore(storageKey, rawValue);
    if (!trimmed || !trimmed.payload) {
      updateSyncUI('error', `${DOC_FRIENDLY_NAMES[docKey] || docKey} 텍스트 용량이 1MB를 초과해 클라우드 저장을 건너뛰었습니다 (현재 브라우저에는 안전하게 보관됨).`);
      return false;
    }

    try {
      const stamp = new Date().toISOString();
      remoteStampMap.set(docKey, stamp);
      writeLocalStamp(docKey, stamp);
      await stateCollectionRef().doc(docKey).set({
        key: docKey,
        payload: trimmed.payload,
        updatedAt: stamp,
        updatedBy: `${getEditorName()} (${clientSessionId.slice(-4)})`
      });
      lastSyncTime = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      const suffix = trimmed.strippedMedia ? ' (대용량 원본 사진 일부는 이 브라우저 캐시 보관)' : '';
      updateSyncUI('synced', `클라우드 동기화됨 · ${lastSyncTime}${suffix}`);
      return true;
    } catch (err) {
      const code = err?.code || '';
      const msg = code === 'permission-denied'
        ? 'Firestore 보안 규칙 또는 익명 로그인(Anonymous Auth)을 확인해 주세요.'
        : (err?.message || '클라우드 저장 실패');
      updateSyncUI('error', msg);
      return false;
    }
  }

  function scheduleCloudPush(storageKey, rawValue) {
    if (!SYNC_KEY_MAP[storageKey]) return;
    writeLocalStamp(SYNC_KEY_MAP[storageKey], new Date().toISOString());
    if (!fbDb || isApplyingRemote) return;
    if (pushTimers.has(storageKey)) clearTimeout(pushTimers.get(storageKey));
    const delayMs = storageKey === 'ruah_workspace_meta_v1' ? 200 : 900;
    pushTimers.set(storageKey, setTimeout(() => {
      pushTimers.delete(storageKey);
      inFlightPushes.add(storageKey);
      Promise.resolve(pushStorageKeyToCloud(storageKey, rawValue)).finally(() => {
        inFlightPushes.delete(storageKey);
      });
    }, delayMs));
  }

  async function pushKeyNow(storageKey) {
    if (!SYNC_KEY_MAP[storageKey]) return { ok: false, error: '동기화 대상 키가 아닙니다.' };
    if (!fbDb && bootPromise) {
      try {
        await Promise.race([bootPromise, new Promise(r => setTimeout(r, 6000))]);
      } catch { /* ignore */ }
    }
    if (!fbDb) return { ok: false, error: 'Firebase 클라우드 연결이 아직 완료되지 않았습니다. 잠시 후 다시 눌러주세요.' };
    if (pushTimers.has(storageKey)) {
      clearTimeout(pushTimers.get(storageKey));
      pushTimers.delete(storageKey);
    }
    const rawValue = localStorage.getItem(storageKey);
    if (!rawValue) return { ok: false, error: '저장할 로컬 데이터가 없습니다.' };
    inFlightPushes.add(storageKey);
    try {
      const ok = await pushStorageKeyToCloud(storageKey, rawValue);
      return ok ? { ok: true } : { ok: false, error: syncMessage || '클라우드 저장 실패' };
    } finally {
      inFlightPushes.delete(storageKey);
    }
  }

  function flushPendingCloudPushes() {
    if (!fbDb || !pushTimers.size) return;
    for (const [storageKey, timerId] of Array.from(pushTimers.entries())) {
      clearTimeout(timerId);
      pushTimers.delete(storageKey);
      const val = localStorage.getItem(storageKey);
      if (val) pushStorageKeyToCloud(storageKey, val);
    }
  }

  window.addEventListener('pagehide', flushPendingCloudPushes);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingCloudPushes();
  });

  async function pushAllLocalToCloud() {
    if (!fbDb) return 0;
    let pushed = 0;
    for (const storageKey of Object.keys(SYNC_KEY_MAP)) {
      const val = localStorage.getItem(storageKey);
      if (val) {
        const ok = await pushStorageKeyToCloud(storageKey, val);
        if (ok) pushed++;
      }
    }
    return pushed;
  }

  async function pullAllFromCloud(reloadIfChanged = false, forceRemote = false) {
    if (!fbDb) return 0;
    const snap = await stateCollectionRef().get();
    const localStamps = readLocalStamps();
    const pageKeys = getCurrentPageDocKeys();
    let applied = 0;
    let appliedForCurrentPage = false;
    let latestRemoteStampForPage = '';
    let latestRemoteActorForPage = '';
    let metaChanged = false;
    const keysToPushUp = [];
    const cacheSyncTasks = [];
    isApplyingRemote = true;
    try {
      snap.forEach(doc => {
        const data = doc.data();
        const storageKey = DOC_TO_STORAGE_KEY[doc.id];
        if (!storageKey || !data || typeof data.payload !== 'string') return;
        const current = localStorage.getItem(storageKey);
        const remoteMs = Date.parse(data.updatedAt || '') || Date.now();
        const localMs = Date.parse(localStamps[doc.id] || '') || 0;
        const isAiRemote = /Ruah AI|Telegram/i.test(String(data.updatedBy || ''));

        // If local draft is newer or equal (and not forced manual pull), never clobber local work!
        if (!forceRemote && doc.id !== 'meta' && current && localMs > 0 && localMs >= remoteMs - 1500) {
          if (localMs > remoteMs + 2000) {
            keysToPushUp.push({ storageKey, value: current });
          }
          if (data.updatedAt) remoteStampMap.set(doc.id, String(data.updatedAt));
          return;
        }

        // If remote payload is identical to our own 1MB-trimmed local payload, keep rich local copy untouched
        if (!forceRemote && current) {
          if (current === data.payload) {
            if (data.updatedAt) remoteStampMap.set(doc.id, String(data.updatedAt));
            return;
          }
          const trimmedCurrent = trimPayloadForFirestore(storageKey, current)?.payload || null;
          if (trimmedCurrent && trimmedCurrent === data.payload) {
            if (data.updatedAt) remoteStampMap.set(doc.id, String(data.updatedAt));
            return;
          }
        }

        const mergedRaw = forceRemote ? data.payload : mergeRemotePreservingLocalMedia(storageKey, current, data.payload);
        const { str: stampedPayload, obj: stampedObj } = injectSavedAtMs(mergedRaw, remoteMs);
        if (current !== stampedPayload) {
          try {
            localStorage.setItem(storageKey, stampedPayload);
          } catch {
            try { localStorage.setItem(storageKey, data.payload); } catch { /* ignore */ }
          }
          writeLocalStamp(doc.id, data.updatedAt || new Date(remoteMs).toISOString());
          if (stampedObj) {
            cacheSyncTasks.push(syncRemoteObjToWorkCache(doc.id, stampedObj));
          }
          if (doc.id === 'meta') {
            metaChanged = true;
          } else {
            applied++;
            if (pageKeys.includes(doc.id)) {
              appliedForCurrentPage = true;
              if (!latestRemoteStampForPage || String(data.updatedAt || '') > latestRemoteStampForPage) {
                latestRemoteStampForPage = String(data.updatedAt || remoteMs);
                latestRemoteActorForPage = isAiRemote ? 'ai' : 'team';
              }
            }
          }
        }
        if (data.updatedAt) remoteStampMap.set(doc.id, String(data.updatedAt));
      });
    } finally {
      isApplyingRemote = false;
    }

    if (cacheSyncTasks.length) {
      await Promise.all(cacheSyncTasks);
    }

    // Sync any newer local edits back up to Firestore without overwriting them
    keysToPushUp.forEach(item => scheduleCloudPush(item.storageKey, item.value));
    if (metaChanged) {
      window.dispatchEvent(new CustomEvent('ruah:meta-updated', { detail: { fromRemote: true } }));
    }
    lastSyncTime = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    updateSyncUI('synced', `클라우드 동기화됨 · ${lastSyncTime}`);

    if (applied > 0 && reloadIfChanged) {
      window.location.reload();
      return applied;
    }

    // Automatically reload ONCE when newer remote content for THIS page arrived (e.g. from Telegram AI Agent!)
    if (appliedForCurrentPage && latestRemoteStampForPage) {
      const reloadKey = `ruah_auto_reloaded_${window.location.pathname}`;
      const lastReloaded = sessionStorage.getItem(reloadKey) || '';
      if (lastReloaded !== latestRemoteStampForPage) {
        sessionStorage.setItem(reloadKey, latestRemoteStampForPage);
        updateSyncUI('synced', latestRemoteActorForPage === 'ai' ? 'AI 에이전트 최신 초안 반영 중…' : '최신 클라우드 데이터 반영 중…');
        setTimeout(() => window.location.reload(), 180);
        return applied;
      }
    }
    return applied;
  }

  function showRemoteUpdateBanner(changedNames) {
    let banner = document.getElementById('ruah-remote-sync-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'ruah-remote-sync-banner';
      banner.style.cssText = [
        'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147482000;',
        'background:#171D18;color:#ECF3EA;padding:10px 14px;border-radius:12px;',
        'box-shadow:0 12px 28px rgba(0,0,0,0.22);display:flex;align-items:center;gap:12px;',
        'font-family:"Noto Sans KR",sans-serif;font-size:13px;max-width:92vw;'
      ].join('');
      document.body.appendChild(banner);
    }
    banner.innerHTML = `
      <span>팀원이 <strong>${escapeHtml(changedNames.slice(0, 2).join(', '))}</strong> 데이터를 업데이트했습니다.</span>
      <button type="button" id="ruah-apply-remote-btn" style="border:0;background:#ABD0AC;color:#171D18;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">화면 새로고침</button>
      <button type="button" id="ruah-dismiss-remote-btn" style="border:0;background:transparent;color:#C2C8BF;font-size:16px;cursor:pointer;padding:0 4px;">×</button>
    `;
    document.getElementById('ruah-apply-remote-btn').addEventListener('click', () => window.location.reload());
    document.getElementById('ruah-dismiss-remote-btn').addEventListener('click', () => banner.remove());
  }

  async function bootCloudSync() {
    const config = getActiveFirebaseConfig();
    if (!config) {
      updateSyncUI('local', '로컬 저장');
      return;
    }

    updateSyncUI('connecting', 'Firebase 연결 중…');
    try {
      await ensureFirebaseSdkLoaded();
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      const appName = `ruah_${config.projectId}`;
      const existing = (window.firebase.apps || []).find(a => a.name === appName);
      fbApp = existing || window.firebase.initializeApp(config, appName);
      fbAuth = fbApp.auth();
      fbDb = fbApp.firestore();

      // Sign in anonymously for Firestore Security Rules (`request.auth != null`)
      try {
        if (!fbAuth.currentUser) {
          await fbAuth.signInAnonymously();
        }
      } catch (authErr) {
        // Keep going in case user configured custom rules; error will surface clearly if Firestore rejects
        console.warn('[Ruah Firebase Auth]', authErr?.code || authErr?.message);
      }

      // Initial pull before subscribing
      const initialApplied = await pullAllFromCloud(false);
      if (initialApplied > 0) {
        showRemoteUpdateBanner(['최신 클라우드 데이터']);
      }

      // Real-time listener for team & Telegram AI Agent edits
      let firstSnap = true;
      let aiReloadTimer = null;
      unsubscribeSnapshot = stateCollectionRef().onSnapshot(
        async snapshot => {
          if (firstSnap) {
            firstSnap = false;
            return;
          }
          const pageKeys = getCurrentPageDocKeys();
          const changedLabels = [];
          const cacheSyncTasks = [];
          let metaUpdated = false;
          let aiUpdatedCurrentPage = false;
          isApplyingRemote = true;
          try {
            snapshot.docChanges().forEach(change => {
              if (change.type !== 'added' && change.type !== 'modified') return;
              const doc = change.doc;
              const data = doc.data();
              const storageKey = DOC_TO_STORAGE_KEY[doc.id];
              if (!storageKey || !data || typeof data.payload !== 'string') return;
              if (pushTimers.has(storageKey) || inFlightPushes.has(storageKey)) return;
              if (String(data.updatedBy || '').includes(clientSessionId.slice(-4))) return;

              const current = localStorage.getItem(storageKey);
              const trimmedCurrent = current ? (trimPayloadForFirestore(storageKey, current)?.payload || null) : null;
              if (current !== data.payload && (!trimmedCurrent || trimmedCurrent !== data.payload)) {
                const remoteMs = Date.parse(data.updatedAt || '') || Date.now();
                const mergedRaw = mergeRemotePreservingLocalMedia(storageKey, current, data.payload);
                const { str: stampedPayload, obj: stampedObj } = injectSavedAtMs(mergedRaw, remoteMs);
                try {
                  localStorage.setItem(storageKey, stampedPayload);
                } catch {
                  try { localStorage.setItem(storageKey, data.payload); } catch { /* ignore */ }
                }
                writeLocalStamp(doc.id, data.updatedAt || new Date(remoteMs).toISOString());
                if (stampedObj) {
                  cacheSyncTasks.push(syncRemoteObjToWorkCache(doc.id, stampedObj));
                }
                if (doc.id === 'meta') {
                  metaUpdated = true;
                } else {
                  changedLabels.push(DOC_FRIENDLY_NAMES[doc.id] || doc.id);
                  if (pageKeys.includes(doc.id) && /Ruah AI|Telegram/i.test(String(data.updatedBy || ''))) {
                    aiUpdatedCurrentPage = true;
                  }
                }
              }
            });
          } finally {
            isApplyingRemote = false;
          }
          if (cacheSyncTasks.length) {
            await Promise.all(cacheSyncTasks);
          }
          if (metaUpdated) {
            window.dispatchEvent(new CustomEvent('ruah:meta-updated', { detail: { fromRemote: true } }));
          }
          if (changedLabels.length) {
            lastSyncTime = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
            updateSyncUI('synced', `클라우드 동기화됨 · ${lastSyncTime}`);
            if (aiUpdatedCurrentPage) {
              showRemoteUpdateBanner([`🤖 텔레그램 AI 에이전트 (${changedLabels[0]})`]);
              clearTimeout(aiReloadTimer);
              aiReloadTimer = setTimeout(() => window.location.reload(), 1200);
            } else {
              showRemoteUpdateBanner(changedLabels);
            }
          }
        },
        err => {
          const code = err?.code || '';
          const msg = code === 'permission-denied'
            ? '권한 거부: Firestore 규칙 및 익명 로그인 설정 확인 필요'
            : (err?.message || '실시간 동기화 오류');
          updateSyncUI('error', msg);
        }
      );

      lastSyncTime = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      updateSyncUI('synced', `클라우드 동기화됨 · ${lastSyncTime}`);
    } catch (err) {
      updateSyncUI('error', err?.message || 'Firebase 연결 실패');
    }
  }

  /* ── Transparent localStorage Write Hook ─────────────────── */
  Storage.prototype.setItem = function patchedSetItem(key, value) {
    nativeSetItem.call(this, key, value);
    if (this === window.localStorage && !isApplyingRemote && SYNC_KEY_MAP[key]) {
      scheduleCloudPush(key, String(value));
    }
  };

  /* ── Sidebar Button & Settings Modal ─────────────────────── */
  function updateSyncUI(stateName, message) {
    syncState = stateName;
    syncMessage = message;

    const pill = document.getElementById('sidebar-cloud-status');
    if (pill) {
      if (stateName === 'synced') {
        pill.textContent = '클라우드';
        pill.className = 'px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm shrink-0';
      } else if (stateName === 'connecting') {
        pill.textContent = '연결 중';
        pill.className = 'px-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm shrink-0';
      } else if (stateName === 'error') {
        pill.textContent = '오류';
        pill.className = 'px-sm py-0.5 rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-sm shrink-0';
      } else {
        pill.textContent = '로컬';
        pill.className = 'px-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm shrink-0';
      }
    }

    // Also update the sidebar's static "로컬 저장" status badge if present
    const sidebar = document.getElementById('app-sidebar');
    if (sidebar) {
      sidebar.querySelectorAll('span').forEach(sp => {
        if (sp.dataset.ruahStorageBadge === '1' || sp.textContent.trim() === '로컬 저장') {
          sp.dataset.ruahStorageBadge = '1';
          sp.textContent = stateName === 'synced' ? '클라우드 공유' : '로컬 저장';
        }
      });
    }

    const modalStatus = document.getElementById('fb-modal-status');
    if (modalStatus) {
      modalStatus.textContent = message;
      modalStatus.className = 'font-label text-label-sm min-h-[18px] ' + (
        stateName === 'synced' ? 'text-light-success'
          : stateName === 'error' ? 'text-light-error'
            : 'text-light-on-surface-variant'
      );
    }
  }

  function injectSidebarCloudButton() {
    const sidebar = document.getElementById('app-sidebar');
    if (!sidebar || document.getElementById('sidebar-cloud-btn')) return;

    const footer = sidebar.lastElementChild;
    if (!footer) return;

    const btn = document.createElement('button');
    btn.id = 'sidebar-cloud-btn';
    btn.type = 'button';
    btn.className = 'w-full flex items-center justify-between gap-sm px-md py-sm rounded bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant transition-colors duration-state-change text-left';
    btn.innerHTML = `
      <span class="flex items-center gap-sm min-w-0">
        <span class="material-symbols-outlined text-light-primary text-title-md shrink-0" aria-hidden="true">cloud_sync</span>
        <span class="font-label text-label-md text-light-on-surface truncate">Firebase · 잠금 설정</span>
      </span>
      <span id="sidebar-cloud-status" class="px-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm shrink-0">로컬</span>
    `;
    btn.addEventListener('click', openCloudModal);
    footer.insertBefore(btn, footer.firstElementChild);
    updateSyncUI(syncState, syncMessage);
  }

  function injectCloudModal() {
    if (document.getElementById('ruah-cloud-modal')) return;

    const overlay = document.createElement('div');
    overlay.id = 'ruah-cloud-modal';
    overlay.className = 'hidden fixed inset-0 z-50 bg-light-inverse-surface/50 backdrop-blur-[2px] flex items-center justify-center p-lg';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'ruah-cloud-modal-title');

    overlay.innerHTML = `
      <div class="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-xl shadow-xl flex flex-col gap-lg">
        <header class="flex items-start justify-between gap-md">
          <div class="flex items-center gap-sm">
            <div class="w-9 h-9 rounded-md bg-light-surface-container text-light-primary flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-title-lg" aria-hidden="true">cloud_sync</span>
            </div>
            <div class="flex flex-col">
              <h2 id="ruah-cloud-modal-title" class="font-title text-title-md text-light-on-surface">Firebase 팀 공유 · 사내 잠금 설정</h2>
              <span class="font-label text-label-sm text-light-on-surface-variant">정산·상세페이지·블로그·숏츠를 직원들과 실시간 공유합니다</span>
            </div>
          </div>
          <button type="button" id="ruah-cloud-close" aria-label="닫기" class="w-8 h-8 inline-flex items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low">
            <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </header>

        <!-- Section 1: Firebase Firestore Config -->
        <section class="p-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-md">
          <div class="flex items-center justify-between gap-sm">
            <span class="font-label text-label-lg text-light-primary">1. Firebase Firestore 실시간 동기화</span>
            <a href="https://console.firebase.google.com" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-0.5 font-label text-label-sm text-light-secondary hover:underline">
              Firebase 콘솔 열기
              <span class="material-symbols-outlined text-label-md" aria-hidden="true">open_in_new</span>
            </a>
          </div>

          <ol class="font-body text-label-md text-light-on-surface-variant list-decimal pl-lg flex flex-col gap-0.5 leading-relaxed">
            <li>Firebase 콘솔에서 프로젝트 생성 후 <strong>Firestore Database</strong>와 <strong>Authentication → 익명(Anonymous)</strong> 로그인을 켜주세요.</li>
            <li>프로젝트 설정 → 내 앱(웹 <code>&lt;/&gt;</code>)에서 나오는 <code>firebaseConfig</code> 코드를 아래에 통째로 붙여넣고 저장하세요.</li>
            <li>전 직원 자동 적용은 <code>assets/firebase-config.js</code>에 값을 넣고 GitHub에 올리면 됩니다.</li>
          </ol>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-sm">
            <div class="flex flex-col gap-xs">
              <label for="fb-workspace-id" class="font-label text-label-sm text-light-on-surface-variant">팀 워크스페이스 ID</label>
              <input id="fb-workspace-id" type="text" placeholder="ruah-main" class="w-full px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-label-md focus:outline-none focus:border-light-primary">
            </div>
            <div class="flex flex-col gap-xs">
              <label for="fb-editor-name" class="font-label text-label-sm text-light-on-surface-variant">내 표시 이름 (직원명)</label>
              <input id="fb-editor-name" type="text" placeholder="예: 김담당 / 마케팅팀" class="w-full px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-label-md focus:outline-none focus:border-light-primary">
            </div>
          </div>

          <div class="flex flex-col gap-xs">
            <label for="fb-config-input" class="font-label text-label-sm text-light-on-surface-variant">firebaseConfig 붙여넣기 (JS 코드 또는 JSON 그대로)</label>
            <textarea id="fb-config-input" rows="5" placeholder='const firebaseConfig = {\n  apiKey: "AIza...",\n  authDomain: "xxx.firebaseapp.com",\n  projectId: "xxx",\n  appId: "1:..."\n};' class="w-full p-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-label-sm focus:outline-none focus:border-light-primary"></textarea>
          </div>

          <p id="fb-modal-status" class="font-label text-label-sm min-h-[18px] text-light-on-surface-variant"></p>

          <div class="flex flex-wrap items-center gap-xs">
            <button type="button" id="fb-save-connect-btn" class="px-md py-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md">저장 &amp; 클라우드 연결</button>
            <button type="button" id="fb-push-now-btn" class="px-md py-sm rounded bg-light-surface-container-lowest text-light-secondary border border-light-outline-variant hover:border-light-secondary font-label text-label-md">내 자료 올리기</button>
            <button type="button" id="fb-pull-now-btn" class="px-md py-sm rounded bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:border-light-primary font-label text-label-md">팀 자료 불러오기</button>
            <button type="button" id="fb-disconnect-btn" class="px-sm py-sm rounded bg-light-surface-container-lowest text-light-tertiary border border-light-outline-variant hover:bg-light-warning-container font-label text-label-sm">연동 해제</button>
          </div>
        </section>

        <!-- Section 2: Company PIN Lock Settings -->
        <section class="p-md rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-sm">
          <div class="flex items-center justify-between gap-sm">
            <span class="font-label text-label-lg text-light-on-surface">2. 사내 비밀번호 잠금화면</span>
            <button type="button" id="ruah-lock-now-btn" class="inline-flex items-center gap-xs px-sm py-1 rounded bg-light-tertiary text-white font-label text-label-sm hover:opacity-90">
              <span class="material-symbols-outlined text-label-lg" aria-hidden="true">lock</span>
              지금 화면 잠그기
            </button>
          </div>

          <div class="flex gap-xs">
            <input id="ruah-new-pin-input" type="password" placeholder="이 브라우저 전용 새 비밀번호 입력 (4자 이상)" class="flex-1 min-w-0 px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-label-md focus:outline-none focus:border-light-primary">
            <button type="button" id="ruah-save-pin-btn" class="px-md py-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm shrink-0">변경</button>
            <button type="button" id="ruah-reset-pin-btn" class="px-sm py-xs rounded bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant font-label text-label-sm shrink-0">기본값 복원</button>
          </div>
          <p id="ruah-pin-feedback" class="font-label text-label-sm text-light-on-surface-variant m-0">
            전 직원 공용 비밀번호는 <code>assets/firebase-config.js</code>의 <code>ACCESS_PIN</code> 값으로 일괄 관리됩니다.
          </p>
        </section>
      </div>
    `;

    document.body.appendChild(overlay);

    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeCloudModal();
    });
    document.getElementById('ruah-cloud-close').addEventListener('click', closeCloudModal);

    document.getElementById('fb-save-connect-btn').addEventListener('click', async () => {
      const wsId = document.getElementById('fb-workspace-id').value.trim() || 'ruah-main';
      const editorName = document.getElementById('fb-editor-name').value.trim() || '사내 직원';
      const rawCfg = document.getElementById('fb-config-input').value.trim();

      localStorage.setItem(WORKSPACE_ID_KEY, wsId);
      localStorage.setItem(EDITOR_NAME_KEY, editorName);

      if (!rawCfg) {
        updateSyncUI('error', 'firebaseConfig 값을 붙여넣어 주세요.');
        return;
      }

      const parsed = parseFirebaseConfigInput(rawCfg);
      if (!parsed) {
        updateSyncUI('error', 'apiKey와 projectId를 찾지 못했습니다. Firebase 콘솔의 firebaseConfig 전체를 붙여넣어 주세요.');
        return;
      }

      localStorage.setItem(FB_LOCAL_CONFIG_KEY, JSON.stringify(parsed));
      await bootCloudSync();
    });

    document.getElementById('fb-push-now-btn').addEventListener('click', async () => {
      if (!fbDb) {
        updateSyncUI('error', '먼저 Firebase를 연결해 주세요.');
        return;
      }
      updateSyncUI('connecting', '현재 PC의 데이터를 클라우드로 올리는 중…');
      const count = await pushAllLocalToCloud();
      updateSyncUI('synced', `현재 PC의 데이터 ${count}건을 클라우드에 업로드했습니다!`);
    });

    document.getElementById('fb-pull-now-btn').addEventListener('click', async () => {
      if (!fbDb) {
        updateSyncUI('error', '먼저 Firebase를 연결해 주세요.');
        return;
      }
      updateSyncUI('connecting', '팀 클라우드 데이터를 불러오는 중…');
      const count = await pullAllFromCloud(false, true);
      if (count > 0) {
        updateSyncUI('synced', `팀 최신 데이터 ${count}건을 반영했습니다. 새로고침합니다…`);
        setTimeout(() => window.location.reload(), 650);
      } else {
        updateSyncUI('synced', '이미 최신 팀 데이터와 동일합니다.');
      }
    });

    document.getElementById('fb-disconnect-btn').addEventListener('click', () => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      fbDb = null;
      fbAuth = null;
      localStorage.removeItem(FB_LOCAL_CONFIG_KEY);
      document.getElementById('fb-config-input').value = '';
      updateSyncUI('local', '브라우저 Firebase 연동을 해제했습니다. (로컬 저장 모드)');
    });

    document.getElementById('ruah-lock-now-btn').addEventListener('click', () => {
      closeCloudModal();
      lockNow();
    });

    document.getElementById('ruah-save-pin-btn').addEventListener('click', async () => {
      const val = document.getElementById('ruah-new-pin-input').value.trim();
      const fb = document.getElementById('ruah-pin-feedback');
      if (val.length < 4) {
        fb.textContent = '비밀번호는 최소 4자 이상 입력해 주세요.';
        return;
      }
      const hashed = await hashPin(val);
      localStorage.setItem(CUSTOM_PIN_KEY, hashed);
      document.getElementById('ruah-new-pin-input').value = '';
      fb.textContent = '이 브라우저의 잠금 비밀번호를 변경했습니다.';
    });

    document.getElementById('ruah-reset-pin-btn').addEventListener('click', () => {
      localStorage.removeItem(CUSTOM_PIN_KEY);
      const fb = document.getElementById('ruah-pin-feedback');
      fb.textContent = '공용 기본 비밀번호(assets/firebase-config.js)로 복원했습니다.';
    });

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !overlay.classList.contains('hidden')) closeCloudModal();
    });
  }

  function openCloudModal() {
    injectCloudModal();
    const overlay = document.getElementById('ruah-cloud-modal');
    document.getElementById('fb-workspace-id').value = getWorkspaceId();
    document.getElementById('fb-editor-name').value = getEditorName();
    const activeCfg = getActiveFirebaseConfig();
    document.getElementById('fb-config-input').value = activeCfg ? JSON.stringify(activeCfg, null, 2) : '';
    updateSyncUI(syncState, syncMessage);
    overlay.classList.remove('hidden');
  }

  function closeCloudModal() {
    const overlay = document.getElementById('ruah-cloud-modal');
    if (overlay) overlay.classList.add('hidden');
  }

  /* ── Mobile Drawer (works at any scroll depth) & Toast Auto-Hide UX ── */
  function initMobileDrawerAndToastUX() {
    const sidebar = document.getElementById('app-sidebar');
    const mobileBtn = document.getElementById('mobile-menu-btn');

    if (sidebar && mobileBtn) {
      let backdrop = document.getElementById('ruah-mobile-nav-backdrop');
      if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'ruah-mobile-nav-backdrop';
        backdrop.style.cssText = 'display:none;position:fixed;inset:0;top:64px;z-index:50;background:rgba(23,29,24,0.42);backdrop-filter:blur(2px);';
        document.body.appendChild(backdrop);
      }

      const closeDrawer = () => {
        if (window.innerWidth >= 1024) return;
        sidebar.classList.add('hidden');
        sidebar.classList.remove('flex');
        mobileBtn.setAttribute('aria-expanded', 'false');
      };

      const syncDrawerState = () => {
        const isMobile = window.innerWidth < 1024;
        const isOpen = isMobile && !sidebar.classList.contains('hidden');
        backdrop.style.display = isOpen ? 'block' : 'none';
        document.body.style.overflow = isOpen ? 'hidden' : '';
        const icon = mobileBtn.querySelector('.material-symbols-outlined');
        if (icon) icon.textContent = isOpen ? 'close' : 'menu';
        mobileBtn.setAttribute('aria-label', isOpen ? '메뉴 닫기' : '메뉴 열기');
        if (isOpen) {
          const header = mobileBtn.closest('header');
          const topPx = header ? Math.round(header.getBoundingClientRect().bottom) : 64;
          sidebar.style.top = `${topPx}px`;
          sidebar.style.height = `calc(100dvh - ${topPx}px)`;
          backdrop.style.top = `${topPx}px`;
        } else {
          sidebar.style.top = '';
          sidebar.style.height = '';
        }
      };

      backdrop.addEventListener('click', closeDrawer);
      sidebar.querySelectorAll('a').forEach(a => a.addEventListener('click', closeDrawer));
      window.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
      window.addEventListener('resize', syncDrawerState);

      const obs = new MutationObserver(syncDrawerState);
      obs.observe(sidebar, { attributes: true, attributeFilter: ['class'] });
      syncDrawerState();
    }

    const toast = document.getElementById('toast');
    if (toast) {
      toast.title = '눌러서 닫기';
      toast.addEventListener('click', () => toast.classList.add('hidden-toast'));
      let autoHideGuard = null;
      const toastObs = new MutationObserver(() => {
        clearTimeout(autoHideGuard);
        if (!toast.classList.contains('hidden-toast')) {
          autoHideGuard = setTimeout(() => toast.classList.add('hidden-toast'), 3500);
        }
      });
      toastObs.observe(toast, { attributes: true, attributeFilter: ['class'] });
    }
  }

  /* ── Boot Sequence ───────────────────────────────────────── */
  injectSidebarCloudButton();
  initMobileDrawerAndToastUX();

  if (!isUnlocked()) {
    showLockScreen();
  } else {
    bootPromise = bootCloudSync();
  }

  window.RuahWorkspaceSync = {
    lockNow,
    openCloudModal,
    pushKeyNow,
    pushAllLocalToCloud,
    pullAllFromCloud
  };
})();
