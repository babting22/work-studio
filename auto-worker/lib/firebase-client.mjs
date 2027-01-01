/* Firebase Anonymous Auth + Firestore REST + Google Drive Bridge + Telegram Notify */
import fs from 'node:fs';
import { loadStudioCloudConfig } from './env.mjs';

const studioCfg = loadStudioCloudConfig();
const FB_CFG = studioCfg.FIREBASE_CONFIG || {};
const FB_API_KEY = process.env.FIREBASE_API_KEY || FB_CFG.apiKey || '';
const FB_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || FB_CFG.projectId || 'ruah-fnb-studio';
const WORKSPACE_ID = process.env.WORKSPACE_ID || studioCfg.WORKSPACE_ID || 'ruah-main';
const STUDIO_SECRET = process.env.STUDIO_PIN || studioCfg.ACCESS_PIN || 'ruah2026';
const TELEGRAM_WORKER_URL = (process.env.TELEGRAM_WORKER_URL || studioCfg.TELEGRAM_WORKER_URL || '').replace(/\/+$/, '');
const DRIVE_BRIDGE_URL = (process.env.DRIVE_BRIDGE_URL || studioCfg.DRIVE_BRIDGE_URL || '').trim();

let cachedToken = null;
let cachedTokenExp = 0;

export function kstLabel(dateInput = null) {
  const baseMs = dateInput ? new Date(dateInput).getTime() : Date.now();
  const safeMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  const now = new Date(safeMs + 9 * 3600 * 1000);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mi = String(now.getUTCMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

export function kstDateStr(dateInput = null) {
  const baseMs = dateInput ? new Date(dateInput).getTime() : Date.now();
  if (Number.isNaN(baseMs)) return '';
  const d = new Date(baseMs + 9 * 3600 * 1000);
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export async function getFirebaseToken() {
  if (cachedToken && Date.now() < cachedTokenExp - 60000) return cachedToken;
  if (!FB_API_KEY) throw new Error('Firebase API Key를 찾지 못했습니다.');
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(FB_API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.idToken) {
    throw new Error(`Firebase 익명 로그인 실패: ${data?.error?.message || res.status}`);
  }
  cachedToken = data.idToken;
  cachedTokenExp = Date.now() + (Number(data.expiresIn) || 3500) * 1000;
  return cachedToken;
}

function docUrl(docKey) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FB_PROJECT_ID)}/databases/(default)/documents/ruah_workspaces/${encodeURIComponent(WORKSPACE_ID)}/state/${encodeURIComponent(docKey)}`;
}

export async function readStateDoc(docKey) {
  const token = await getFirebaseToken();
  const res = await fetch(docUrl(docKey), {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore 읽기 실패 (${docKey}: ${res.status})`);
  const data = await res.json();
  const raw = data?.fields?.payload?.stringValue;
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function writeStateDoc(docKey, obj, updatedBy = 'Ruah PC Auto-Worker') {
  const token = await getFirebaseToken();
  const payload = JSON.stringify(obj);
  const res = await fetch(docUrl(docKey), {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      fields: {
        key: { stringValue: docKey },
        payload: { stringValue: payload },
        updatedAt: { stringValue: new Date().toISOString() },
        updatedBy: { stringValue: String(updatedBy).slice(0, 78) }
      }
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Firestore 저장 실패 (${docKey}: ${res.status} ${body.slice(0, 120)})`);
  }
}

export async function readMeta() {
  const m = (await readStateDoc('meta')) || {};
  return {
    ...m,
    tasks: Array.isArray(m.tasks) ? m.tasks : [],
    autoJobs: Array.isArray(m.autoJobs) ? m.autoJobs : [],
    reviewQueue: Array.isArray(m.reviewQueue) ? m.reviewQueue : []
  };
}

export async function updateMeta(mutator, actor = 'Ruah PC Auto-Worker') {
  const meta = await readMeta();
  const next = (await mutator(meta)) || meta;
  await writeStateDoc('meta', next, actor);
  return next;
}

/* ── AI 에이전트 사무실 실시간 업무 상태 연동 (바비 · PC 워커 공용) ── */
function pruneExpiredOfficeTasks(list) {
  const now = Date.now();
  return (Array.isArray(list) ? list : []).filter(t => {
    if (!t || !t.id || t.stage === 'done') return false;
    const ttlMs = Math.max(2, Number(t.ttlMinutes) || 25) * 60 * 1000;
    const ts = Date.parse(t.updatedAt || t.startedAt || '');
    return Number.isFinite(ts) ? (now - ts < ttlMs) : true;
  });
}

export async function upsertOfficeLiveTask({
  id,
  agentId = 'babi',
  stage = 'working',
  title = '',
  detail = '',
  assignedBy = 'babi',
  source = 'pc_worker',
  moduleUrl = '',
  ttlMinutes = 25,
  progress = null,
  stepLabel = '',
  expectedSec = 0
} = {}) {
  const taskId = String(id || `live_${Date.now().toString(36)}`).trim();
  const nowIso = new Date().toISOString();
  await updateMeta(meta => {
    const clean = pruneExpiredOfficeTasks(meta.officeLiveTasks);
    const idx = clean.findIndex(t => t.id === taskId);
    const prev = idx >= 0 ? clean[idx] : {};
    const parsedProg = (progress !== null && progress !== undefined && Number.isFinite(Number(progress)))
      ? Math.max(0, Math.min(100, Math.round(Number(progress))))
      : (Number.isFinite(Number(prev.progress)) ? Number(prev.progress) : null);
    const nextItem = {
      ...prev,
      id: taskId,
      agentId: String(agentId || prev.agentId || 'babi').trim(),
      stage: String(stage || prev.stage || 'working').trim(),
      title: String(title || prev.title || '').trim(),
      detail: String(detail || prev.detail || title || '').trim(),
      assignedBy: String(assignedBy || prev.assignedBy || 'babi').trim(),
      source: String(source || prev.source || 'pc_worker').trim(),
      moduleUrl: String(moduleUrl || prev.moduleUrl || '').trim(),
      ttlMinutes: Number(ttlMinutes) || 25,
      ...(parsedProg !== null ? { progress: parsedProg } : {}),
      ...(stepLabel || prev.stepLabel ? { stepLabel: String(stepLabel || prev.stepLabel).trim() } : {}),
      ...(Number(expectedSec || prev.expectedSec) > 0 ? { expectedSec: Number(expectedSec || prev.expectedSec) } : {}),
      startedAt: prev.startedAt || nowIso,
      updatedAt: nowIso,
      updatedLabel: kstLabel()
    };
    if (idx >= 0) clean[idx] = nextItem;
    else clean.unshift(nextItem);
    meta.officeLiveTasks = clean.slice(0, 20);
    meta.babiLiveState = {
      stage: nextItem.stage,
      task: nextItem.title,
      assignee: nextItem.agentId,
      detail: nextItem.detail,
      updatedAt: nowIso
    };
    return meta;
  }, `Office Live (${agentId})`).catch(() => {});
  return taskId;
}

const OFFICE_AGENT_NAMES = {
  babi: '총괄 바비',
  anti: '개발 안티',
  research: '리서치 대리',
  sourcing: '소싱 과장',
  detail: '상세 과장',
  design: '디자인 과장',
  blog: '블로그 과장',
  video_script: '영상 과장',
  video_dir: '영상 부장',
  qa: '검수 부장'
};

function formatDurationKorean(startIso, endIso) {
  const s = Date.parse(startIso || '');
  const e = Date.parse(endIso || '');
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return '';
  const sec = Math.max(1, Math.round((e - s) / 1000));
  if (sec < 60) return `${sec}초`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem ? `${min}분 ${rem}초` : `${min}분`;
}

export async function recordOfficeWorkHistory({
  id = '',
  agentId = 'babi',
  title = '',
  detail = '',
  startedAt = '',
  endedAt = '',
  outcome = 'done',
  source = 'pc_worker',
  moduleUrl = '',
  moduleLabel = ''
} = {}) {
  const endIso = endedAt || new Date().toISOString();
  const startIso = startedAt || endIso;
  const aid = String(agentId || 'babi').trim();
  const isBlocked = outcome === 'blocked' || outcome === 'error';
  const entry = {
    id: String(id || `wh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`),
    agentId: aid,
    agentName: OFFICE_AGENT_NAMES[aid] || aid,
    title: String(title || detail || '업무 처리').trim(),
    detail: String(detail || title || '').trim(),
    startedAt: startIso,
    startedLabel: kstLabel(new Date(startIso)),
    endedAt: endIso,
    endedLabel: kstLabel(new Date(endIso)),
    durationText: formatDurationKorean(startIso, endIso),
    outcome: isBlocked ? 'blocked' : 'done',
    outcomeLabel: isBlocked ? '막힘' : '완료',
    source: String(source || 'pc_worker'),
    moduleUrl: String(moduleUrl || ''),
    moduleLabel: String(moduleLabel || '')
  };
  await updateMeta(meta => {
    if (!Array.isArray(meta.officeWorkHistory)) meta.officeWorkHistory = [];
    meta.officeWorkHistory = [entry, ...meta.officeWorkHistory.filter(x => x && x.id !== entry.id)].slice(0, 150);
    return meta;
  }, `Work History (${aid})`).catch(() => {});
  return entry;
}

export async function completeOfficeLiveTask(id, {
  reportSummary = '',
  who = '총괄 바비 → 대표님',
  source = 'pc_worker',
  outcome = 'done',
  agentId = '',
  title = '',
  detail = '',
  jobType = '',
  jobId = '',
  checkpoint = null,
  cmd = '',
  bizScope = ''
} = {}) {
  if (!id) return;
  const nowIso = new Date().toISOString();
  const isBlocked = outcome === 'blocked' || outcome === 'error';
  await updateMeta(meta => {
    const prevList = pruneExpiredOfficeTasks(meta.officeLiveTasks);
    const finished = prevList.find(t => t.id === id) || null;
    const clean = prevList.filter(t => t.id !== id);
    meta.officeLiveTasks = clean;
    if (!clean.length) {
      meta.babiLiveState = { stage: 'idle', task: '', assignee: '', detail: '', updatedAt: nowIso };
    }

    // Automatically log per-staff work history with exact start/end timestamps, outcome (완료/막힘) & resume checkpoint!
    const histAgentId = String(agentId || finished?.agentId || 'babi').trim();
    const histTitle = String(title || finished?.title || reportSummary || '').trim();
    const histDetail = String(detail || reportSummary || finished?.detail || histTitle).trim();
    if (histTitle) {
      const startIso = finished?.startedAt || nowIso;
      if (!Array.isArray(meta.officeWorkHistory)) meta.officeWorkHistory = [];
      const histItem = {
        id: `wh_${id}`,
        agentId: histAgentId,
        agentName: OFFICE_AGENT_NAMES[histAgentId] || histAgentId,
        title: histTitle,
        detail: histDetail,
        startedAt: startIso,
        startedLabel: kstLabel(new Date(startIso)),
        endedAt: nowIso,
        endedLabel: kstLabel(new Date(nowIso)),
        durationText: formatDurationKorean(startIso, nowIso),
        outcome: isBlocked ? 'blocked' : 'done',
        outcomeLabel: isBlocked ? '막힘' : '완료',
        source: String(finished?.source || source || 'pc_worker'),
        moduleUrl: String(finished?.moduleUrl || ''),
        ...(jobType ? { jobType: String(jobType) } : {}),
        ...(jobId ? { jobId: String(jobId) } : {}),
        ...(cmd ? { cmd: String(cmd) } : {}),
        ...(bizScope ? { bizScope: String(bizScope) } : {}),
        ...(checkpoint && typeof checkpoint === 'object' ? { checkpoint } : {})
      };
      meta.officeWorkHistory = [histItem, ...meta.officeWorkHistory.filter(x => x && x.id !== histItem.id)].slice(0, 150);
    }

    if (reportSummary) {
      if (!Array.isArray(meta.agentLogs)) meta.agentLogs = [];
      meta.agentLogs.unshift({
        id: `live_done_${Date.now().toString(36)}`,
        kind: source,
        status: isBlocked ? 'error' : 'done',
        who,
        summary: reportSummary,
        at: kstLabel(),
        iso: nowIso,
        reportedAt: nowIso,
        reportedDateKst: kstDateStr(nowIso)
      });
      meta.agentLogs = meta.agentLogs.slice(0, 120);
    }
    return meta;
  }, isBlocked ? 'Office Live (막힘)' : 'Office Live (완료)').catch(() => {});
}

export async function uploadFileToDrive({ filePath, fileName, mimeType, folderName, kind, kindLabel, title, brand = '', summary = '' }) {
  if (!DRIVE_BRIDGE_URL) return { ok: false, error: 'DRIVE_BRIDGE_URL 미설정' };
  const buf = fs.readFileSync(filePath);
  const base64 = buf.toString('base64');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90000);
  try {
    const res = await fetch(DRIVE_BRIDGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      signal: ctrl.signal,
      body: JSON.stringify({
        secret: STUDIO_SECRET,
        action: 'upload',
        folderName: folderName || title || '자동제작',
        fileName,
        mimeType,
        base64,
        kind,
        kindLabel,
        title,
        brand,
        actor: 'Ruah PC Auto-Worker',
        summary
      })
    });
    clearTimeout(timer);
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return { ok: false, error: `Drive 응답 오류: ${text.slice(0, 120)}` };
    }
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, error: `Drive 업로드 실패: ${err?.message || err}` };
  }
}

function stripAnsi(str) {
  return String(str || '').replace(/\x1b\[[0-9;]*m/g, '');
}

function toFsVal(val) {
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsVal) } };
  if (val && typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) fields[k] = toFsVal(v);
    return { mapValue: { fields } };
  }
  return { stringValue: String(val ?? '') };
}

function stripHeavyBase64(obj) {
  try {
    return JSON.parse(JSON.stringify(obj || {}, (k, v) => {
      if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 2000) return '';
      return v;
    }));
  } catch {
    return {};
  }
}

export async function saveArchiveRecord({
  recordId = '',
  kind = 'product_bundle',
  title = '자동 제작 작업',
  brand = '',
  category = '',
  source = 'pc_auto_worker',
  actor = '🤖 PC 무인 자동제작 워커',
  summary = '',
  tags = [],
  payloadObj = {},
  driveFolderUrl = '',
  driveFiles = []
}) {
  try {
    const token = await getFirebaseToken();
    const nowIso = new Date().toISOString();
    const validKinds = ['product_bundle', 'topic_bundle', 'detail', 'blog', 'shorts', 'task_done', 'settlement'];
    const safeKind = validKinds.includes(kind) ? kind : 'product_bundle';
    const cleanId = (String(recordId || '').replace(/[^a-zA-Z0-9_-]/g, '') || `arc_auto_${nowIso.slice(0, 10).replace(/-/g, '')}_${Math.random().toString(36).slice(2, 8)}`).slice(0, 75);
    const cleanFolderUrl = /^https?:\/\//i.test(String(driveFolderUrl || '').trim()) ? String(driveFolderUrl).trim().slice(0, 490) : '';
    const safeFiles = (Array.isArray(driveFiles) ? driveFiles : [])
      .filter(f => f && f.name)
      .slice(0, 20)
      .map(f => ({
        name: String(f.name || '').slice(0, 140),
        url: String(f.url || '').slice(0, 480),
        kind: String(f.kind || safeKind).slice(0, 32)
      }));
    const safeTags = (Array.isArray(tags) ? tags : [])
      .map(t => String(t || '').replace(/^#/, '').trim().slice(0, 32))
      .filter(Boolean)
      .slice(0, 20);
    let payloadStr = JSON.stringify(stripHeavyBase64(payloadObj || {}));
    if (payloadStr.length > 850000) payloadStr = payloadStr.slice(0, 850000);

    const fields = {
      id: toFsVal(cleanId),
      kind: toFsVal(safeKind),
      title: toFsVal(String(title || '자동 제작 작업').slice(0, 155)),
      brand: toFsVal(String(brand || '').slice(0, 75)),
      category: toFsVal(String(category || '').slice(0, 75)),
      source: toFsVal(String(source || 'pc_auto_worker').slice(0, 38)),
      actor: toFsVal(String(actor || '🤖 PC 무인 자동제작 워커').slice(0, 75)),
      summary: toFsVal(String(summary || '').slice(0, 390)),
      tags: toFsVal(safeTags),
      payload: toFsVal(payloadStr),
      driveFolderUrl: toFsVal(cleanFolderUrl),
      driveFiles: toFsVal(safeFiles),
      createdAt: toFsVal(nowIso),
      updatedAt: toFsVal(nowIso)
    };

    const archiveUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FB_PROJECT_ID)}/databases/(default)/documents/ruah_workspaces/${encodeURIComponent(WORKSPACE_ID)}/archive/${encodeURIComponent(cleanId)}`;
    const res = await fetch(archiveUrl, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields })
    });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      console.warn(`[Archive DB save HTTP ${res.status}]:`, errTxt.slice(0, 160));
      return { ok: false, error: `HTTP ${res.status}` };
    }
    return { ok: true, id: cleanId };
  } catch (err) {
    console.warn('[Archive DB save error]:', err?.message || err);
    return { ok: false, error: err?.message || 'error' };
  }
}

export async function saveDailyHistoryArchive({ backupDate, summary, payloadObj }) {
  try {
    const token = await getFirebaseToken();
    const nowIso = new Date().toISOString();
    const cleanDate = String(backupDate || kstDateStr()).replace(/[^0-9]/g, '');
    const recordId = `arc_daily_${cleanDate}_${Date.now().toString(36).slice(-4)}`;
    let driveFolderUrl = '';
    if (DRIVE_BRIDGE_URL) {
      try {
        const dRes = await fetch(DRIVE_BRIDGE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          redirect: 'follow',
          body: JSON.stringify({
            secret: STUDIO_SECRET,
            action: 'log_only',
            folderName: `일일백업_${backupDate}`,
            kind: 'task_done',
            kindLabel: '일일 이력 자동 백업',
            title: `[일일 업무·AI 처리 이력 백업] ${backupDate}`,
            brand: '일일 자동 백업',
            category: '업무·AI 이력',
            actor: 'Ruah PC Auto-Worker',
            summary
          })
        });
        const dData = await dRes.json().catch(() => ({}));
        if (dData?.ok && dData.folderUrl) driveFolderUrl = String(dData.folderUrl);
      } catch { /* non-fatal */ }
    }
    const payloadStr = JSON.stringify(payloadObj || {}).slice(0, 850000);
    const archiveUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FB_PROJECT_ID)}/databases/(default)/documents/ruah_workspaces/${encodeURIComponent(WORKSPACE_ID)}/archive/${encodeURIComponent(recordId)}`;
    const res = await fetch(archiveUrl, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: recordId },
          kind: { stringValue: 'task_done' },
          title: { stringValue: `[일일 업무·AI 처리 이력 백업] ${backupDate}`.slice(0, 155) },
          brand: { stringValue: '일일 자동 백업' },
          category: { stringValue: '업무·AI 이력' },
          source: { stringValue: 'pc_worker_rollover' },
          actor: { stringValue: 'Ruah PC Auto-Worker' },
          summary: { stringValue: String(summary || '').slice(0, 390) },
          tags: { arrayValue: { values: [{ stringValue: '일일백업' }, { stringValue: String(backupDate) }] } },
          payload: { stringValue: payloadStr },
          driveFolderUrl: { stringValue: driveFolderUrl.slice(0, 490) },
          driveFiles: { arrayValue: { values: [] } },
          createdAt: { stringValue: nowIso },
          updatedAt: { stringValue: nowIso }
        }
      })
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function notifyTelegram({ type = 'custom', title, detail, pageUrl = '', replyMarkup = null }) {
  if (!TELEGRAM_WORKER_URL) return false;
  const bodyObj = {
    secret: STUDIO_SECRET,
    type,
    actor: '🤖 PC 무인 자동제작 워커',
    title: stripAnsi(title),
    detail: stripAnsi(detail),
    pageUrl
  };
  if (replyMarkup) bodyObj.replyMarkup = replyMarkup;
  const payload = JSON.stringify(bodyObj);

  for (let attempt = 1; attempt <= 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(`${TELEGRAM_WORKER_URL}/api/notify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Studio-Secret': STUDIO_SECRET
        },
        signal: ctrl.signal,
        body: payload
      });
      clearTimeout(timer);
      if (res.ok) return true;
      console.warn(`[Telegram notify attempt ${attempt} HTTP ${res.status}]`);
    } catch (err) {
      clearTimeout(timer);
      console.warn(`[Telegram notify attempt ${attempt} error]`, err?.message || err);
    }
    if (attempt < 2) await new Promise(r => setTimeout(r, 2000));
  }
  return false;
}
