#!/usr/bin/env node
/* ============================================================================
 * 루아에프앤비(밥상충전소) PC 백그라운드 무인 자동제작 + 4채널 자동발행 워커
 * - 5초마다 Firebase Firestore 큐를 확인해:
 *   1) autoJobs (queued)    -> Playwright 헤드리스 크롬으로 상세 PNG·블로그 ZIP·숏츠 영상 무인 제작
 *   2) reviewQueue (approved) -> YouTube Shorts · Instagram Reels · TikTok · Facebook Reels 공식 API 동시 업로드
 * ============================================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnvFile, loadStudioCloudConfig, WORKER_DIR } from './lib/env.mjs';
import {
  readMeta, updateMeta, readStateDoc, uploadFileToDrive, notifyTelegram, kstLabel, kstDateStr,
  saveArchiveRecord, saveDailyHistoryArchive, upsertOfficeLiveTask, completeOfficeLiveTask
} from './lib/firebase-client.mjs';
import { runFullAutoProduction, rebuildEditedShortsVideo } from './lib/studio-runner.mjs';
import { isGeminiOmniDramaConfigured } from './lib/drama-shorts-engine.mjs';
import { isYouTubeConfigured, publishToYouTube } from './publishers/youtube.mjs';
import { isInstagramConfigured, publishToInstagram } from './publishers/instagram.mjs';
import { isFacebookConfigured, publishToFacebook } from './publishers/facebook.mjs';
import { isTikTokConfigured, publishToTikTok } from './publishers/tiktok.mjs';
import { isNaverBlogConnected, publishToNaverBlog } from './publishers/naver-blog.mjs';
import { isOpenRouterQaConfigured, isOpenAiQaConfigured, isQaReviewerConfigured, reviewProductionWithChatGPT } from './lib/qa-reviewer.mjs';
import { isBabiAutoFixEnabled, autoFixBabiIssue } from './lib/babi-auto-fixer.mjs';
import { getSourcingDirectStatus, runLiveSourcingResearch, runAutoVerifyVendors } from './lib/sourcing-collector.mjs';
import { processOfficeCommand } from './lib/office-command-runner.mjs';

loadEnvFile();

const POLL_MS = 5000;
const HEARTBEAT_MS = 45000;
const BABI_ISSUE_POLL_MS = 10000;
const BABI_INBOX_FILE = path.join(WORKER_DIR, 'babi-inbox.json');
let isBusy = false;
let isPolling = false;
let isFixingBabiIssue = false;
let lastHeartbeatAt = 0;
let lastBabiIssuePollAt = 0;

function getChannelConfigStatus() {
  const srcDirect = getSourcingDirectStatus();
  return {
    youtube: isYouTubeConfigured(),
    instagram: isInstagramConfigured(),
    tiktok: isTikTokConfigured(),
    facebook: isFacebookConfigured(),
    naver_blog: isNaverBlogConnected(),
    openai_qa: isQaReviewerConfigured(),
    sourcing_direct: srcDirect.connected,
    sourcing_sources: srcDirect.label
  };
}

function getPublicReviewUrl() {
  const pub = (process.env.STUDIO_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  return pub ? `${pub}/review.html` : '';
}

async function sendHeartbeat(force = false) {
  if (!force && Date.now() - lastHeartbeatAt < HEARTBEAT_MS) return;
  lastHeartbeatAt = Date.now();
  try {
    await updateMeta(meta => {
      meta.workerStatus = {
        online: true,
        busy: isBusy,
        heartbeatAt: new Date().toISOString(),
        heartbeatLabel: kstLabel(),
        channels: getChannelConfigStatus()
      };
      return meta;
    }, 'Ruah PC Auto-Worker (Heartbeat)');
  } catch (err) {
    console.warn('[Heartbeat warning]', err.message);
  }
}

function diagnoseErrorAction(rawMsg = '') {
  const s = String(rawMsg || '');
  if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(s)) {
    return 'Gemini AI API 일시 사용량 초과입니다. 1~2분 뒤 아래 [🔄 다시 시도] 버튼을 눌러주세요.';
  }
  if (/OAuthException|code.*190|impersonating|permission|권한|expired|invalid_grant/i.test(s)) {
    return 'SNS 로그인 토큰이 만료되었거나 권한이 부족합니다. PC에서 해당 채널 인증(.bat)을 1번 다시 실행해 주세요.';
  }
  if (/페이스북 로그인|페이스북 브라우저 로그인|페이스북_브라우저_로그인/i.test(s)) {
    return '페이스북 브라우저 로그인 세션이 필요하거나 만료되었습니다. PC에서 [auto-worker/페이스북_브라우저_로그인.bat]을 1회 실행해 로그인해 주세요.';
  }
  if (/네이버 로그인|네이버 블로그 로그인|네이버_최초로그인/i.test(s)) {
    return '네이버 블로그 로그인 세션이 필요하거나 만료되었습니다. PC에서 [auto-worker/네이버_최초로그인.bat]을 1회 실행해 로그인해 주세요.';
  }
  if (/잘못된 유튜브 채널|검증되지 않았습니다/i.test(s)) {
    return '유튜브 채널이 밥상충전소로 인증되지 않았습니다. PC에서 [유튜브_최초인증.bat]으로 밥상충전소 채널을 선택해 주세요.';
  }
  if (/Timeout|timeout|제한시간|waiting for|ERR_CONNECTION|fetch failed|ENOTFOUND|network/i.test(s)) {
    return '네트워크 지연 또는 AI 응답 지연으로 시간 초과가 발생했습니다. 인터넷 연결 확인 후 아래 [🔄 다시 시도]를 눌러주세요.';
  }
  if (/Drive|드라이브/i.test(s)) {
    return '구글 드라이브 브릿지 응답이 지연되었습니다. 잠시 후 [🔄 다시 시도]하거나 Apps Script 배포 상태를 확인해 주세요.';
  }
  return '일시적 오류일 수 있습니다. 아래 [🔄 다시 시도] 버튼으로 재실행하거나, 반복되면 이 메시지를 개발자에게 전달해 주세요.';
}

function isPermanentAuthError(rawMsg = '') {
  return /OAuthException|invalid_grant|잘못된 유튜브 채널|검증되지 않았습니다|먼저 설정해 주세요|페이스북 로그인|페이스북 브라우저 로그인|페이스북_브라우저_로그인|네이버 로그인|네이버 블로그 로그인|네이버_최초로그인|permission|권한|token.*invalid|access_token_invalid/i.test(String(rawMsg || ''));
}

async function uploadWithRetry(params, maxAttempts = 3) {
  let lastRes = { ok: false, error: '업로드 실패' };
  for (let i = 1; i <= maxAttempts; i++) {
    lastRes = await uploadFileToDrive(params);
    if (lastRes && lastRes.ok) return lastRes;
    if (i < maxAttempts) {
      console.warn(`   🔁 드라이브 업로드 재시도 (${i + 1}/${maxAttempts}): ${params.fileName}`);
      await new Promise(r => setTimeout(r, i * 3000));
    }
  }
  return lastRes;
}

function allocateSeqNo(meta) {
  const maxT = (meta.tasks || []).reduce((m, t) => Math.max(m, Number(t.no) || 0), 0);
  const maxL = (meta.agentLogs || []).reduce((m, l) => Math.max(m, Number(l.no) || 0), 0);
  const next = Math.max(Number(meta.lastSeqNo) || 0, maxT, maxL) + 1;
  meta.lastSeqNo = next;
  return next;
}

function upsertFullAutoHistory(meta, job, { status, summary, taskText, note = '', links = [] }) {
  const nowIso = new Date().toISOString();
  const nowLbl = kstLabel();
  const todayKst = kstDateStr();
  if (!Array.isArray(meta.tasks)) meta.tasks = [];
  if (!Array.isArray(meta.agentLogs)) meta.agentLogs = [];

  const targetJob = (meta.autoJobs || []).find(j => j.id === job.id);
  const taskId = job.taskId || targetJob?.taskId || `task_${job.id}`;
  let seqNo = Number(job.taskNo || targetJob?.taskNo || 0);

  let task = meta.tasks.find(t => t.id === taskId || (seqNo && Number(t.no) === seqNo));
  if (!seqNo) seqNo = task ? Number(task.no) : allocateSeqNo(meta);
  job.taskNo = seqNo;
  job.taskId = taskId;
  if (targetJob) {
    targetJob.taskNo = seqNo;
    targetJob.taskId = taskId;
  }

  const isClosed = status === 'done' || status === 'error' || status === 'cancelled';
  if (!task) {
    task = {
      id: taskId,
      no: seqNo,
      text: taskText || `[풀 자동화] ${job.productName}`,
      status: isClosed ? status : 'pending',
      isAgentJob: true,
      agentKind: 'full_auto',
      agentStatus: status,
      links,
      assignedBy: '대표님 → 풀 자동화',
      createdAt: job.createdAt || nowIso,
      createdLabel: job.createdLabel || nowLbl,
      updatedLabel: nowLbl,
      completedBy: isClosed ? '🤖 PC 무인 자동제작 워커' : '',
      completedAt: isClosed ? nowIso : '',
      completedDateKst: isClosed ? todayKst : '',
      completedLabel: isClosed ? nowLbl : '',
      completedNote: isClosed ? String(note || summary || '').slice(0, 140) : ''
    };
    meta.tasks = [task, ...meta.tasks].slice(0, 100);
  } else {
    task.text = taskText || task.text;
    task.agentStatus = status;
    task.status = isClosed ? status : 'pending';
    task.updatedLabel = nowLbl;
    if (links.length) task.links = links;
    if (isClosed) {
      task.completedBy = '🤖 PC 무인 자동제작 워커';
      task.completedAt = nowIso;
      task.completedDateKst = todayKst;
      task.completedLabel = nowLbl;
      task.completedNote = String(note || summary || '').slice(0, 140);
    }
  }

  let logItem = meta.agentLogs.find(l => l.id === taskId);
  if (!logItem) {
    meta.agentLogs = [
      {
        id: taskId,
        no: seqNo,
        kind: 'full_auto',
        status,
        summary: String(summary || taskText || '').slice(0, 160),
        links,
        at: nowLbl,
        iso: nowIso,
        reportedAt: nowIso,
        reportedDateKst: todayKst
      },
      ...meta.agentLogs
    ].slice(0, 80);
  } else {
    logItem.no = logItem.no || seqNo;
    logItem.status = status;
    logItem.summary = String(summary || logItem.summary).slice(0, 160);
    if (links.length) logItem.links = links;
    logItem.at = nowLbl;
    logItem.reportedAt = nowIso;
    logItem.reportedDateKst = todayKst;
  }
}

async function rolloverDailyHistoryInWorker(meta) {
  const todayKst = kstDateStr();
  const tasks = Array.isArray(meta.tasks) ? meta.tasks : [];
  const logs = Array.isArray(meta.agentLogs) ? meta.agentLogs : [];
  const autoJobs = Array.isArray(meta.autoJobs) ? meta.autoJobs : [];

  const parseMmDdToKstDate = lbl => {
    const m = String(lbl || '').match(/^(\d{1,2})\/(\d{1,2})\b/);
    if (!m) return '';
    const yr = todayKst.slice(0, 4);
    return `${yr}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`;
  };
  const isFinished = t => t && (t.status === 'done' || t.status === 'cancelled' || t.status === 'error');
  const taskDate = t => String(t?.completedDateKst || kstDateStr(t?.completedAt || t?.createdAt) || parseMmDdToKstDate(t?.completedLabel || t?.createdLabel) || '');
  const logDate = l => String(l?.reportedDateKst || (l?.reportedAt || l?.iso ? kstDateStr(l?.reportedAt || l?.iso) : '') || parseMmDdToKstDate(l?.at) || '');

  const oldTasks = tasks.filter(t => isFinished(t) && taskDate(t) && taskDate(t) < todayKst);
  const oldLogs = logs.filter(l => logDate(l) && logDate(l) < todayKst);
  const oldJobs = autoJobs.filter(j => (j.status === 'done' || j.status === 'error' || j.status === 'cancelled') && kstDateStr(j.updatedAt || j.createdAt) && kstDateStr(j.updatedAt || j.createdAt) < todayKst);

  if (!oldTasks.length && !oldLogs.length && !oldJobs.length) return false;

  const backupDate = taskDate(oldTasks[0]) || logDate(oldLogs[0]) || kstDateStr(oldJobs[0]?.updatedAt || oldJobs[0]?.createdAt) || todayKst;
  const doneCnt = oldTasks.filter(t => t.status === 'done').length;
  const errCnt = oldTasks.filter(t => t.status === 'error').length;
  const canCnt = oldTasks.filter(t => t.status === 'cancelled').length;
  const summary = `${backupDate} 마감 자동 백업 — 완료 ${doneCnt}건 · 실패 ${errCnt}건 · 취소 ${canCnt}건 · AI 이력 ${oldLogs.length}건`;

  await saveDailyHistoryArchive({
    backupDate,
    summary,
    payloadObj: { backupDate, tasks: oldTasks, agentLogs: oldLogs, autoJobs: oldJobs }
  });

  const oldTaskIds = new Set(oldTasks.map(t => t.id));
  const oldLogIds = new Set(oldLogs.map(l => l.id));
  const oldJobIds = new Set(oldJobs.map(j => j.id));
  await updateMeta(m => {
    const curMax = Math.max(
      Number(m.lastSeqNo) || 0,
      (m.tasks || []).reduce((mx, t) => Math.max(mx, Number(t.no) || 0), 0),
      (m.agentLogs || []).reduce((mx, l) => Math.max(mx, Number(l.no) || 0), 0)
    );
    m.lastSeqNo = curMax;
    m.tasks = (m.tasks || []).filter(t => !oldTaskIds.has(t.id));
    m.agentLogs = (m.agentLogs || []).filter(l => !oldLogIds.has(l.id));
    m.autoJobs = (m.autoJobs || []).filter(j => !oldJobIds.has(j.id));
    m.lastRolloverDate = todayKst;
    return m;
  }, `Ruah Daily Rollover (${todayKst})`);
  console.log(`📚 [일일 자동 백업·초기화 완료] ${summary}`);
  return true;
}

async function processAutoJob(job) {
  let jobNo = Number(job.taskNo) || 0;
  if (!jobNo) {
    await updateMeta(meta => {
      jobNo = allocateSeqNo(meta);
      const t = (meta.autoJobs || []).find(j => j.id === job.id);
      if (t) t.taskNo = jobNo;
      return meta;
    }, 'Ruah PC Worker (업무번호 부여)').catch(() => {});
    job.taskNo = jobNo;
  }
  const noTag = jobNo ? `#${jobNo} ` : '';
  console.log(`\n🚀 [${noTag}무인 3종 제작 시작] ${job.productName} (${job.id})`);
  let lastStage = '헤드리스 크롬 워커 시작';

  const updateJobProgress = async (status, progressText) => {
    lastStage = progressText;
    console.log(`   → ${progressText}`);
    await updateMeta(meta => {
      const target = (meta.autoJobs || []).find(j => j.id === job.id);
      if (target) {
        target.status = status;
        target.progressText = progressText;
        target.updatedAt = new Date().toISOString();
        target.updatedLabel = kstLabel();
      }
      return meta;
    }).catch(() => {});
  };

  const handleMilestone = async (stage, info = {}) => {
    const syncOrchAgent = async (patchAgents, progress) => {
      await updateMeta(meta => {
        if (meta.orchestration) {
          const nowLbl = kstLabel();
          meta.orchestration.status = 'running';
          if (typeof progress === 'number') meta.orchestration.progress = progress;
          meta.orchestration.updatedAt = nowLbl;
          meta.orchestration.updatedIso = new Date().toISOString();
          meta.orchestration.agents = { ...(meta.orchestration.agents || {}), ...patchAgents(nowLbl) };
        }
        return meta;
      }).catch(() => {});
    };

    if (stage === 'detail_writer_start') {
      await syncOrchAgent(t => ({
        researcher: { status: 'done', detail: '상품 이미지·키워드 분석 완료', updatedAt: t, href: 'detail-builder.html' },
        detail_writer: { status: 'running', detail: '8섹션 설득 카피·소구점·FAQ 작성 중…', updatedAt: t, href: 'detail-builder.html' }
      }), 22);
    } else if (stage === 'detail_writer_done') {
      await syncOrchAgent(t => ({
        detail_writer: { status: 'done', detail: '8섹션 설득 카피·FAQ 작성 완료', updatedAt: t, href: 'detail-builder.html' }
      }), 36);
    } else if (stage === 'detail_designer_start') {
      await syncOrchAgent(t => ({
        detail_designer: { status: 'running', detail: '860px 실사 화보·누끼 합성·PNG 렌더링 중…', updatedAt: t, href: 'detail-builder.html' }
      }), 44);
    } else if (stage === 'blog_start') {
      await syncOrchAgent(t => ({
        blog_writer: { status: 'running', detail: '네이버 SEO 장문·레시피·카드 ZIP 작성 중…', updatedAt: t, href: 'blog-generator.html' }
      }), 62);
    } else if (stage === 'step_retry') {
      await notifyTelegram({
        type: 'custom',
        title: `🔁 [${noTag}자동 복구 재시도 ${info.attempt}/${info.maxAttempts}] ${job.productName}`,
        detail: `• 멈춤 감지 단계: ${info.stepLabel}\n• 원인: ${info.reason}\n• 조치: 멈춘 상태로 두지 않고 에이전트가 자동으로 다시 시도 중입니다.`
      });
    } else if (stage === 'step1_done') {
      await syncOrchAgent(t => ({
        detail_writer: { status: 'done', detail: '8섹션 설득 카피·FAQ 작성 완료', updatedAt: t, href: 'detail-builder.html' },
        detail_designer: { status: 'done', detail: info.fileName || '상세 860px PNG 완성', updatedAt: t, href: 'review.html' }
      }), 55);
      await notifyTelegram({
        type: 'detail',
        title: `⏳ [${noTag}1/3 완료] 상세페이지 완성 (${job.productName})`,
        detail: `• 완성 파일: ${info.fileName || '상세페이지 PNG'}\n• 다음 작업: 2/3 네이버 SEO 블로그 원고·카드 ZIP 제작 중…`
      });
    } else if (stage === 'step2_done') {
      await syncOrchAgent(t => ({
        blog_writer: { status: 'done', detail: info.blogTitle || info.fileName || '블로그 ZIP 완료', updatedAt: t, href: 'review.html' },
        shorts_creator: { status: 'running', detail: '30초 4컷 대본·성우·MP4 렌더링 중…', updatedAt: t, href: 'shorts-generator.html' }
      }), 74);
      await notifyTelegram({
        type: 'blog',
        title: `⏳ [${noTag}2/3 완료] 네이버 블로그 완성 (${job.productName})`,
        detail: `• 블로그 제목: ${info.blogTitle || job.productName}\n• 완성 파일: ${info.fileName || '블로그 ZIP'}\n• 다음 작업: 3/3 9:16 숏츠 AI 성우·BGM·MP4 영상 렌더링 중 (약 1분)…`
      });
    } else if (stage === 'step3_done') {
      await syncOrchAgent(t => ({
        shorts_creator: { status: 'done', detail: info.fileName || '숏츠 MP4 완성', updatedAt: t, href: 'review.html' }
      }), 84);
      await notifyTelegram({
        type: 'shorts',
        title: `⏳ [${noTag}3/3 완료] 숏츠 영상 완성 (${job.productName})`,
        detail: `• 완성 파일: ${info.fileName || '숏츠 MP4'}\n• 마지막 단계: 회사 구글 드라이브 백업 및 검수 대기실 등록 중…`
      });
    }
  };

  const jobStartedMs = Date.now();
  const isStoppedByUser = async () => {
    try {
      const m = await readMeta();
      const stopMs = Date.parse(m.stopRequestedAt || '') || 0;
      if (stopMs >= jobStartedMs - 2000) return true;
      const cur = (m.autoJobs || []).find(j => j.id === job.id);
      if (cur && cur.status === 'cancelled') return true;
    } catch { /* ignore */ }
    return false;
  };

  try {
    if (await isStoppedByUser()) {
      console.log(`🛑 [진행 중지됨] ${job.productName}`);
      return;
    }
    await updateJobProgress('running', '0/3 단계: 실제 상품 이미지 웹서치 사전 검증 중…');
    const tgWorkerUrl = (process.env.TELEGRAM_WORKER_URL || loadStudioCloudConfig().TELEGRAM_WORKER_URL || '').trim().replace(/\/+$/, '');
    const studioSecret = (process.env.STUDIO_SECRET || loadStudioCloudConfig().ACCESS_PIN || 'ruah2026').trim();
    if (tgWorkerUrl) {
      const q = [job.productBrand, job.productName].filter(Boolean).join(' ').trim();
      const chkRes = await fetch(`${tgWorkerUrl}/api/auto-product-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Studio-Secret': studioSecret },
        body: JSON.stringify({ secret: studioSecret, query: q })
      }).catch(() => null);
      const chkData = chkRes ? await chkRes.json().catch(() => ({})) : null;
      if (chkRes && chkData && (!chkData.ok || !chkData.best?.dataUrl)) {
        const reason = chkData.error || `"${q}"와 일치하는 실제 상품 이미지를 찾지 못했습니다.`;
        console.warn(`📸 [상품 이미지 미발견 · 자동 중단] ${job.productName}: ${reason}`);
        await updateJobProgress('error', `상품 이미지 미발견 — 토큰 절약 자동 중단 (${reason.slice(0, 60)})`);
        await updateMeta(meta => {
          upsertFullAutoHistory(meta, job, {
            status: 'error',
            taskText: `[풀 자동화 중단] ${job.productName} — 실제 상품 이미지 미발견`,
            summary: `[풀 자동화 중단] ${job.productName} — ${reason.slice(0, 100)}`,
            note: reason,
            links: [{ label: '상세페이지', href: 'detail-builder.html' }]
          });
          if (meta.orchestration && meta.orchestration.mode === 'full_auto') {
            meta.orchestration.status = 'error';
            meta.orchestration.updatedAt = kstLabel();
            if (meta.orchestration.agents) {
              meta.orchestration.agents.researcher = { status: 'error', detail: '실제 상품 이미지 미발견 — 중단', updatedAt: kstLabel(), href: 'detail-builder.html' };
            }
          }
          return meta;
        }).catch(() => {});
        await notifyTelegram({
          type: 'detail',
          title: `📸 [${noTag}상품 이미지 미발견 · 무인 제작 자동 중단] ${job.productName}`,
          detail: [
            `• 사유: ${reason}`,
            '• 조치: 가짜 패키지 생성 및 AI 토큰 낭비를 막기 위해 상세·블로그·숏츠 제작을 시작 전에 자동 중단했습니다.',
            '• 해결 방법: 이 텔레그램 채팅방에 실제 상품 사진을 직접 전송하시거나, 제조사·브랜드 포함 정확한 상품명으로 다시 지시해 주세요!'
          ].join('\n'),
          pageUrl: getPublicReviewUrl()
        });
        return;
      }
    }

    await updateJobProgress('running', '헤드리스 크롬 워커 시작…');
    await notifyTelegram({
      type: 'custom',
      title: `🚀 [${noTag}제작 시작] ${job.productName}`,
      detail: `• 업무 번호: #${jobNo}\n• PC 백그라운드 워커가 작업을 수신했습니다!\n멈춤 시 단계별 최대 3회 자동 재시도하며, 진행·완료·조치 필요 시 즉시 텔레그램으로 알려드립니다.`
    });

    const JOB_TIMEOUT_MS = 18 * 60 * 1000;
    const MAX_QA_ROUNDS = isQaReviewerConfigured() ? 3 : 1; // initial + up to 2 AI QA auto-revisions
    let workingJob = { ...job };
    let out = null;
    let qaReport = null;

    for (let qaRound = 1; qaRound <= MAX_QA_ROUNDS; qaRound++) {
      if (await isStoppedByUser()) throw new Error('ABORTED_BY_USER');

      const curMetaForRouting = await readMeta().catch(() => ({}));
      const modelRouting = curMetaForRouting?.agentModelRouting || null;
      out = await Promise.race([
        runFullAutoProduction(workingJob, async msg => {
          if (await isStoppedByUser()) throw new Error('ABORTED_BY_USER');
          const prefix = qaRound > 1 ? `[교차검수 반려 자동수정 ${qaRound - 1}/2] ` : '';
          await updateJobProgress('running', `${prefix}${msg}`);
        }, handleMilestone, modelRouting),
        new Promise((_, reject) => setTimeout(() => reject(new Error('전체 제작 제한시간(18분) 초과')), JOB_TIMEOUT_MS))
      ]);

      if (await isStoppedByUser()) throw new Error('ABORTED_BY_USER');

      if (!isQaReviewerConfigured()) {
        qaReport = await reviewProductionWithChatGPT({ job: workingJob, out, attempt: 1 });
        break;
      }

      // Cross-model QA inspection by ChatGPT Agent
      await updateJobProgress('running', `🛡️ ChatGPT 검수 에이전트 교차 검수 중 (${qaRound}/${MAX_QA_ROUNDS}회차)…`);
      await updateMeta(meta => {
        if (meta.orchestration) {
          const nowLbl = kstLabel();
          meta.orchestration.progress = Math.min(92, 82 + qaRound * 3);
          meta.orchestration.updatedAt = nowLbl;
          meta.orchestration.updatedIso = new Date().toISOString();
          meta.orchestration.agents = meta.orchestration.agents || {};
          meta.orchestration.agents.qa = {
            status: 'running',
            detail: `🛡️ ChatGPT 교차 검수 중 (${qaRound}회차 · 이미지·문구·근거 점검)`,
            updatedAt: nowLbl,
            href: 'review.html'
          };
        }
        return meta;
      }, 'Ruah PC Worker (ChatGPT 검수 시작)').catch(() => {});

      qaReport = await reviewProductionWithChatGPT({ job: workingJob, out, attempt: qaRound });
      console.log(`   🛡️ [ChatGPT 검수 ${qaRound}회차] 판정=${qaReport.verdict} (${qaReport.score}점) — ${qaReport.summary}`);

      if (qaReport.verdict === 'PASS' || qaReport.skipped || qaReport.verdict === 'ERROR') {
        break;
      }

      // Verdict === 'REJECT' -> bounce back to Orchestrator for auto-revision (up to 2 rounds)
      if (qaRound < MAX_QA_ROUNDS) {
        const issuesText = (qaReport.issues || []).map(x => `• ${x}`).join('\n') || '• 품질 보완 필요';
        const fixGuide = qaReport.fixInstructions || (qaReport.issues || []).join(' / ');
        console.warn(`   🔁 [${noTag}ChatGPT 검수 반려 → 자동 재수정 ${qaRound}/2] ${fixGuide}`);

        await updateMeta(meta => {
          const nowLbl = kstLabel();
          const nowIso = new Date().toISOString();
          if (meta.orchestration) {
            meta.orchestration.updatedAt = nowLbl;
            meta.orchestration.updatedIso = nowIso;
            meta.orchestration.agents = meta.orchestration.agents || {};
            meta.orchestration.agents.qa = {
              status: 'error',
              detail: `반려(${qaReport.score}점) → 오케스트레이터 재수정 요청 (${qaRound}/2)`,
              updatedAt: nowLbl,
              href: 'review.html'
            };
            meta.orchestration.agents.orchestrator = {
              status: 'running',
              detail: `ChatGPT 반려 사유 반영 재제작 중 (${qaRound}/2)`,
              updatedAt: nowLbl,
              href: 'review.html'
            };
            const prevHist = Array.isArray(meta.orchestration.history) ? meta.orchestration.history : [];
            meta.orchestration.history = [
              { status: 'error', targetName: job.productName, summary: `[${noTag}ChatGPT 검수 반려 ${qaRound}회차] ${qaReport.summary}`, at: nowLbl },
              ...prevHist
            ].slice(0, 20);
          }
          meta.agentLogs = [
            {
              id: `qa_rej_${job.id}_${qaRound}`,
              no: jobNo,
              kind: 'qa',
              status: 'running',
              summary: `[${noTag}ChatGPT 검수 반려 → 자동 재수정 ${qaRound}/2] ${qaReport.summary}`,
              links: [{ label: '검수·발행실', href: 'review.html' }],
              at: nowLbl,
              iso: nowIso,
              reportedAt: nowIso,
              reportedDateKst: kstDateStr()
            },
            ...(meta.agentLogs || [])
          ].slice(0, 80);
          return meta;
        }, 'Ruah QA Agent (반려 · 자동 재수정)').catch(() => {});

        await notifyTelegram({
          type: 'custom',
          title: `🔁 [${noTag}ChatGPT 검수 반려 → 자동 재수정 (${qaRound}/2)] ${job.productName}`,
          detail: [
            `• 검수 점수: ${qaReport.score}점 (${qaReport.model})`,
            `• 발견된 이상 항목:\n${issuesText}`,
            `• 수정 지시: ${fixGuide.slice(0, 260)}`,
            '',
            '총괄 오케스트레이터가 위 수정사항을 반영해 자동으로 다시 제작한 뒤 ChatGPT에게 재검수를 요청합니다.'
          ].join('\n')
        });

        workingJob = {
          ...workingJob,
          notes: `${String(job.notes || '').trim()} | [ChatGPT 검수 수정지시(${qaRound}회차): ${fixGuide.slice(0, 280)}]`.replace(/^\s*\|\s*/, '')
        };
      }
    }

    if (await isStoppedByUser()) {
      throw new Error('ABORTED_BY_USER');
    }

    await updateJobProgress('running', '완성 파일 3종을 회사 구글 드라이브에 업로드 중…');
    let driveFolderUrl = '';
    let detailPngDriveUrl = '';
    let blogZipDriveUrl = '';
    let shortsDriveUrl = '';
    const driveWarnings = [];

    if (out.detailPngPath) {
      const up1 = await uploadWithRetry({
        filePath: out.detailPngPath,
        fileName: out.detailPngName,
        mimeType: 'image/png',
        folderName: job.productName,
        kind: 'detail',
        kindLabel: '상세페이지 PNG',
        title: job.productName,
        brand: job.productBrand || '',
        summary: 'PC 무인 워커 자동 생성 상세페이지 860px PNG'
      });
      if (up1?.ok) {
        driveFolderUrl = up1.folderUrl || driveFolderUrl;
        detailPngDriveUrl = up1.fileUrl || '';
      } else {
        driveWarnings.push(`상세 PNG 드라이브 업로드 실패(${up1?.error || '오류'})`);
      }
    }

    if (out.blogZipPath) {
      const up2 = await uploadWithRetry({
        filePath: out.blogZipPath,
        fileName: out.blogZipName,
        mimeType: 'application/zip',
        folderName: job.productName,
        kind: 'blog',
        kindLabel: '블로그 ZIP',
        title: job.productName,
        brand: job.productBrand || '',
        summary: `PC 무인 워커 자동 생성 네이버 SEO 블로그 (${out.blogTitle || job.productName})`
      });
      if (up2?.ok) {
        driveFolderUrl = up2.folderUrl || driveFolderUrl;
        blogZipDriveUrl = up2.fileUrl || '';
      } else {
        driveWarnings.push(`블로그 ZIP 드라이브 업로드 실패(${up2?.error || '오류'})`);
      }
    }

    if (out.shortsVideoPath) {
      const isMp4 = out.shortsVideoPath.toLowerCase().endsWith('.mp4');
      const up3 = await uploadWithRetry({
        filePath: out.shortsVideoPath,
        fileName: out.shortsVideoName,
        mimeType: isMp4 ? 'video/mp4' : 'video/webm',
        folderName: job.productName,
        kind: 'shorts',
        kindLabel: '숏츠 영상',
        title: job.productName,
        brand: job.productBrand || '',
        summary: 'PC 무인 워커 자동 렌더링 9:16 숏츠 영상 (AI 성우+BGM)'
      });
      if (up3?.ok) {
        driveFolderUrl = up3.folderUrl || driveFolderUrl;
        shortsDriveUrl = up3.fileUrl || '';
      } else {
        driveWarnings.push(`숏츠 영상 드라이브 업로드 실패(${up3?.error || '오류'})`);
      }
    }

    if (driveWarnings.length) {
      console.warn('   ⚠️ 드라이브 백업 경고:', driveWarnings.join(' | '));
    } else if (driveFolderUrl) {
      console.log('   ☁️ 회사 구글 드라이브 백업 완료:', driveFolderUrl);
    }

    // Persist permanent Archive DB record (Firestore /archive/*) so Full-Auto ALWAYS appears in Studio Archive DB!
    const archiveFiles = [];
    if (out.detailPngName) archiveFiles.push({ name: out.detailPngName, url: detailPngDriveUrl || driveFolderUrl, kind: 'detail' });
    if (out.blogZipName) archiveFiles.push({ name: out.blogZipName, url: blogZipDriveUrl || driveFolderUrl, kind: 'blog' });
    if (out.shortsVideoName) archiveFiles.push({ name: out.shortsVideoName, url: shortsDriveUrl || driveFolderUrl, kind: 'shorts' });

    const arcRes = await saveArchiveRecord({
      kind: 'product_bundle',
      title: job.productName,
      brand: job.productBrand || '',
      category: out.category || '풀 자동화 3종',
      source: 'pc_auto_worker',
      actor: '🤖 PC 무인 자동제작 워커',
      summary: `풀 자동화 3종 완성 — 상세 PNG(${out.detailPngName || '완료'}) · 블로그 ZIP(${out.blogTitle || out.blogZipName || '완료'}) · 숏츠(${out.shortsVideoName || '완료'})`,
      tags: ['풀자동화', ...(out.keywords || [])],
      payloadObj: out.draftsSnapshot || {},
      driveFolderUrl,
      driveFiles: archiveFiles
    });
    if (arcRes?.ok) {
      console.log(`   📚 영구 작업 DB 보관함 저장 완료: ${arcRes.id}`);
    }

    const reviewItem = {
      id: `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      jobId: job.id,
      taskNo: jobNo,
      archiveId: arcRes?.id || '',
      productName: job.productName,
      productBrand: job.productBrand || '',
      blogTitle: out.blogTitle || job.productName,
      summary: `상세 PNG · 블로그 ZIP · 9:16 숏츠 영상 자동 제작 완료`,
      status: 'pending_review',
      createdAt: new Date().toISOString(),
      createdLabel: kstLabel(),
      driveFolderUrl,
      localDir: out.outDir,
      files: {
        detailPngName: out.detailPngName,
        detailPngPath: out.detailPngPath,
        detailPngDriveUrl,
        blogZipName: out.blogZipName,
        blogZipPath: out.blogZipPath,
        blogZipDriveUrl,
        shortsVideoName: out.shortsVideoName,
        shortsVideoPath: out.shortsVideoPath,
        shortsDriveUrl
      },
      publishTitle: out.shortsTitle || `${job.productName}`,
      publishDesc: out.shortsDesc || `${job.productName}\n구매 바로가기: https://ruahfnb848.flexg.shop/`,
      publishTags: out.shortsTags || '#밥상충전소',
      privacy: 'public',
      naverBlogMode: 'publish',
      selectedChannels: ['youtube', 'instagram', 'tiktok', 'facebook', 'naver_blog'],
      qaReport: qaReport || null,
      publishResults: {}
    };

    await updateMeta(meta => {
      const target = (meta.autoJobs || []).find(j => j.id === job.id);
      if (target) {
        target.status = 'done';
        target.progressText = '검수 대기실 등록 완료!';
        target.updatedAt = new Date().toISOString();
        target.updatedLabel = kstLabel();
      }
      upsertFullAutoHistory(meta, job, {
        status: 'done',
        taskText: `[풀 자동화 완료] ${job.productName} — 상세 PNG · 블로그 ZIP · 숏츠 MP4`,
        summary: `[풀 자동화 완료] ${job.productName} — 상세 PNG · 블로그 ZIP · 숏츠 MP4 + 회사 드라이브 백업`,
        note: driveFolderUrl ? '3종 완성 + 회사 구글 드라이브 백업 완료' : '3종 완성 (검수 대기실 등록)',
        links: [
          { label: '검수·발행실', href: 'review.html' },
          ...(driveFolderUrl ? [{ label: '드라이브', href: driveFolderUrl }] : [])
        ]
      });
      if (meta.orchestration && meta.orchestration.mode === 'full_auto') {
        const nowLbl = kstLabel();
        meta.orchestration.status = 'done';
        meta.orchestration.progress = 100;
        meta.orchestration.updatedAt = nowLbl;
        meta.orchestration.updatedIso = new Date().toISOString();
        if (meta.orchestration.agents) {
          meta.orchestration.agents.researcher = { status: 'done', detail: '이미지·키워드 분석 완료', updatedAt: nowLbl, href: 'detail-builder.html' };
          meta.orchestration.agents.detail_writer = { status: 'done', detail: '8섹션 설득 카피·FAQ 작성 완료', updatedAt: nowLbl, href: 'detail-builder.html' };
          meta.orchestration.agents.detail_designer = { status: 'done', detail: out.detailPngName || '상세 860px PNG 완료', updatedAt: nowLbl, href: 'review.html' };
          meta.orchestration.agents.blog_writer = { status: 'done', detail: out.blogTitle || out.blogZipName || '블로그 ZIP 완료', updatedAt: nowLbl, href: 'review.html' };
          meta.orchestration.agents.shorts_creator = { status: 'done', detail: out.shortsVideoName || '숏츠 MP4 완료', updatedAt: nowLbl, href: 'review.html' };
          // Keep legacy aliases synced for backward compatibility
          meta.orchestration.agents.detail = meta.orchestration.agents.detail_designer;
          meta.orchestration.agents.blog = meta.orchestration.agents.blog_writer;
          meta.orchestration.agents.shorts = meta.orchestration.agents.shorts_creator;
          if (qaReport && !qaReport.skipped) {
            meta.orchestration.agents.qa = {
              status: qaReport.verdict === 'PASS' ? 'done' : 'error',
              detail: qaReport.verdict === 'PASS'
                ? `✅ ChatGPT 검수 통과 (${qaReport.score}점 · ${qaReport.attempts}회차) — 발행 추천`
                : `⚠️ ChatGPT 검수 주의 (${qaReport.score}점) — 대표님 확인 필요`,
              updatedAt: nowLbl,
              href: 'review.html'
            };
          } else {
            meta.orchestration.agents.qa = {
              status: 'idle',
              detail: 'OpenAI 키 미등록 (등록 시 자동 교차 검수)',
              updatedAt: nowLbl,
              href: 'review.html'
            };
          }
        }
        const prevHist = Array.isArray(meta.orchestration.history) ? meta.orchestration.history : [];
        meta.orchestration.history = [
          { status: 'done', targetName: job.productName, summary: `[풀 자동화 완료] ${job.productName} — 3종 제작·검수 등록`, at: nowLbl },
          ...prevHist
        ].slice(0, 20);
      }
      meta.reviewQueue = [reviewItem, ...(meta.reviewQueue || [])].slice(0, 40);
      return meta;
    }, 'Ruah PC Auto-Worker (검수 등록)');

    const qaLine = qaReport && !qaReport.skipped
      ? (qaReport.verdict === 'PASS'
          ? `• 🛡️ ChatGPT 교차 검수: ✅ 통과 (${qaReport.score}점 · ${qaReport.attempts}회차) — ${qaReport.summary}`
          : `• 🛡️ ChatGPT 교차 검수: ⚠️ 주의 (${qaReport.score}점) — ${(qaReport.issues || []).slice(0, 2).join(' / ') || qaReport.summary}`)
      : '• 🛡️ ChatGPT 교차 검수: ⚪ OpenAI 키 미등록 (OpenAI_검수키_설정.bat 실행 시 자동 활성화)';

    await notifyTelegram({
      type: 'shorts',
      title: `✅ [${noTag}풀 자동화 성공 · ${qaReport?.verdict === 'PASS' ? 'ChatGPT 검수 통과' : '검수 대기'}] ${job.productName}`,
      detail: [
        `• 업무 번호: #${jobNo}`,
        qaLine,
        `• 상세 PNG: ${out.detailPngName || '완료'}`,
        `• 블로그 ZIP: ${out.blogZipName || '완료'}`,
        `• 숏츠 영상: ${out.shortsVideoName || '완료'}`,
        ...(driveFolderUrl ? [`• 회사 구글 드라이브: ${driveFolderUrl}`] : []),
        ...(driveWarnings.length ? [`⚠️ 참고: ${driveWarnings.join(' / ')}`] : []),
        '',
        '아래 링크에서 ChatGPT 검수 리포트와 결과물 확인 후 [최종 승인 · 선택 채널 자동 발행]을 누르시면 5채널(유튜브·인스타·틱톡·페이스북·네이버 블로그)에 자동 업로드됩니다.'
      ].join('\n'),
      pageUrl: getPublicReviewUrl() || driveFolderUrl
    });

    console.log(`✅ [무인 3종 제작 완료] ${job.productName} → 검수 대기실 등록 완료!\n`);
  } catch (err) {
    const cleanErr = String(err?.message || err).replace(/\x1b\[[0-9;]*m/g, '');
    if (cleanErr.includes('ABORTED_BY_USER')) {
      console.log(`🛑 [${noTag}진행 중지 완료] ${job.productName} (대표님 중지 요청)`);
      await notifyTelegram({
        type: 'custom',
        title: `🛑 [${noTag}진행 중지 완료] ${job.productName}`,
        detail: '대표님의 진행 중지 요청에 따라 무인 자동 제작 작업을 즉시 중단했습니다.'
      });
      return;
    }
    console.error(`❌ [무인 3종 제작 오류] ${job.productName}:`, cleanErr);
    await updateJobProgress('error', `실패 (${lastStage}): ${cleanErr.slice(0, 90)}`);
    await updateMeta(meta => {
      upsertFullAutoHistory(meta, job, {
        status: 'error',
        taskText: `[풀 자동화 실패] ${job.productName} (${err?.stepLabel || lastStage})`,
        summary: `[풀 자동화 실패] ${job.productName} — ${err?.stepLabel || lastStage}: ${cleanErr.slice(0, 90)}`,
        note: `${err?.stepLabel || lastStage}: ${cleanErr.slice(0, 100)}`,
        links: [{ label: '검수·발행실', href: 'review.html' }]
      });
      if (meta.orchestration && meta.orchestration.mode === 'full_auto') {
        meta.orchestration.status = 'error';
        meta.orchestration.updatedAt = kstLabel();
      }
      return meta;
    }).catch(() => {});
    await notifyTelegram({
      type: 'custom',
      title: `🚨 [${noTag}에이전트 멈춤 · 조치 필요] ${job.productName}`,
      detail: [
        `• 업무 번호: #${jobNo}`,
        `• 멈춘 단계: ${err?.stepLabel || lastStage}`,
        `• 자동 재시도: 최대 3회 반복 시도 후 최종 실패`,
        `• 멈춤 원인: ${cleanErr.slice(0, 360)}`,
        `• 권장 조치: ${diagnoseErrorAction(cleanErr)}`,
        '',
        '아래 버튼으로 바로 재시도하거나 취소·삭제를 지시해 주세요.'
      ].join('\n'),
      pageUrl: getPublicReviewUrl(),
      replyMarkup: {
        inline_keyboard: [
          [
            { text: `🔄 #${jobNo} 다시 시도`, callback_data: `retry_autojob:${job.id}` },
            { text: `🗑️ #${jobNo} 취소·삭제`, callback_data: `cancel_autojob:${job.id}` }
          ]
        ]
      }
    });
  }
}

async function processShortsRebuild(item) {
  console.log(`\n🔄 [숏츠 수정본 재렌더링 시작] ${item.productName} (${item.id})`);
  try {
    const [sp, sd] = await Promise.all([
      readStateDoc('shared_product').catch(() => null),
      readStateDoc('shorts_draft').catch(() => null)
    ]);
    const editedDraft = item.editedShortsDraft || sd || {};
    const metaForRouting = await readMeta().catch(() => ({}));
    const out = await rebuildEditedShortsVideo(item, sp, editedDraft, msg => {
      console.log(`   → ${msg}`);
    }, metaForRouting?.agentModelRouting || null);

    const isMp4 = out.shortsVideoPath.toLowerCase().endsWith('.mp4');
    const up = await uploadWithRetry({
      filePath: out.shortsVideoPath,
      fileName: out.shortsVideoName,
      mimeType: isMp4 ? 'video/mp4' : 'video/webm',
      folderName: item.productName,
      kind: 'shorts',
      kindLabel: '숏츠 영상(수정본)',
      title: item.productName,
      brand: item.productBrand || '',
      summary: '스튜디오 수정사항 반영 재렌더링 9:16 숏츠 MP4'
    });

    const newDriveUrl = up?.ok ? (up.fileUrl || '') : (item.files?.shortsDriveUrl || '');
    const newFolderUrl = up?.ok ? (up.folderUrl || item.driveFolderUrl || '') : (item.driveFolderUrl || '');
    const nextStatus = item.autoPublishAfterRebuild ? 'approved' : 'pending_review';

    await updateMeta(meta => {
      const target = (meta.reviewQueue || []).find(r => r.id === item.id);
      if (target) {
        target.status = nextStatus;
        target.autoPublishAfterRebuild = false;
        target.driveFolderUrl = newFolderUrl;
        target.files = {
          ...(target.files || {}),
          shortsVideoPath: out.shortsVideoPath,
          shortsVideoName: out.shortsVideoName,
          shortsDriveUrl: newDriveUrl
        };
        target.shortsUpdatedLabel = kstLabel();
        target.summary = `수정사항 반영 완료 (${kstLabel()}) · 4채널 발행 준비됨`;
        target.publishResults = {};
      }
      const no = allocateSeqNo(meta);
      const nowIso = new Date().toISOString();
      meta.agentLogs = [
        {
          id: `rebuild_${item.id}_${Date.now().toString(36)}`,
          no,
          kind: 'shorts',
          status: 'done',
          summary: `[숏츠 수정 반영 완료] ${item.productName} → 새 MP4 렌더링·드라이브 백업 완료${nextStatus === 'approved' ? ' (일괄 발행 시작!)' : ''}`,
          links: [{ label: '검수·발행실', href: 'review.html' }],
          at: kstLabel(),
          iso: nowIso,
          reportedAt: nowIso,
          reportedDateKst: kstDateStr()
        },
        ...(meta.agentLogs || [])
      ].slice(0, 80);
      return meta;
    }, 'Ruah PC Worker (숏츠 수정 반영)');

    await saveArchiveRecord({
      kind: 'shorts',
      title: `${item.productName} (숏츠 수정본)`,
      brand: item.productBrand || '',
      category: '숏츠 수정 반영',
      source: 'pc_auto_worker',
      actor: '🤖 PC 무인 자동제작 워커',
      summary: `스튜디오 수정사항 반영 재렌더링 숏츠 MP4 (${out.shortsVideoName})`,
      tags: ['숏츠수정본', '풀자동화'],
      payloadObj: { shorts_draft: editedDraft, shared_product: sp || {} },
      driveFolderUrl: newFolderUrl,
      driveFiles: [{ name: out.shortsVideoName, url: newDriveUrl || newFolderUrl, kind: 'shorts' }]
    });

    await notifyTelegram({
      type: 'shorts',
      title: `✅ [숏츠 수정사항 반영 완료] ${item.productName}`,
      detail: `수정하신 대사·음성·BGM으로 새 MP4(${out.shortsVideoName})를 렌더링해 검수실과 회사 드라이브에 반영했습니다.${nextStatus === 'approved' ? '\n🚀 요청하신 대로 4채널 일괄 발행을 바로 시작합니다!' : '\n검수실에서 [최종 승인 · 자동 발행]을 눌러 4채널에 발행하세요.'}`,
      pageUrl: getPublicReviewUrl()
    });
    console.log(`✅ [숏츠 수정본 반영 완료] ${item.productName}`);
  } catch (err) {
    const cleanErr = String(err?.message || err).replace(/\x1b\[[0-9;]*m/g, '');
    console.error(`❌ [숏츠 수정본 재렌더링 오류] ${item.productName}:`, cleanErr);
    await updateMeta(meta => {
      const target = (meta.reviewQueue || []).find(r => r.id === item.id);
      if (target) {
        target.status = 'pending_review';
        target.autoPublishAfterRebuild = false;
      }
      return meta;
    }).catch(() => {});
    await notifyTelegram({
      type: 'custom',
      title: `❌ [숏츠 수정 반영 실패] ${item.productName}`,
      detail: `수정된 숏츠 재렌더링 중 오류가 발생했습니다: ${cleanErr.slice(0, 300)}`
    });
  }
}

function toDirectVideoDownloadUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  const m = s.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/)
    || s.match(/drive\.google\.com\/open\?[^#]*id=([a-zA-Z0-9_-]{10,})/)
    || s.match(/drive\.google\.com\/uc\?[^#]*id=([a-zA-Z0-9_-]{10,})/);
  if (m && m[1]) {
    return `https://drive.google.com/uc?export=download&id=${m[1]}&confirm=t`;
  }
  return s;
}

async function resolveOrDownloadLocalVideoPath(item) {
  const candidates = [item.files?.shortsVideoPath, item.externalVideoPath].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p) && fs.statSync(p).size > 10000) {
      return p;
    }
  }

  const rawUrl = String(item.files?.shortsDriveUrl || item.externalVideoUrl || '').trim();
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    return '';
  }

  const dlUrl = toDirectVideoDownloadUrl(rawUrl);
  const rawName = String(
    item.files?.shortsVideoName ||
    item.externalVideoName ||
    rawUrl.split('?')[0].split('/').pop() ||
    `${item.id || 'external'}.mp4`
  ).replace(/[\\/:*?"<>|]+/g, '_').trim();
  const safeName = /\.(mp4|webm|mov)$/i.test(rawName) ? rawName : `${rawName}.mp4`;
  const idPrefix = String(item.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '').slice(-10);
  const outDir = path.join(WORKER_DIR, 'output', 'external_uploads');
  fs.mkdirSync(outDir, { recursive: true });
  const localPath = path.join(outDir, `${idPrefix}_${safeName}`);

  if (fs.existsSync(localPath) && fs.statSync(localPath).size > 20000) {
    console.log(`   📦 기존 다운로드 외부 영상 재사용: ${path.basename(localPath)}`);
    return localPath;
  }

  console.log(`   📥 외부 완성 영상 로컬 다운로드 중… (${rawUrl.slice(0, 90)})`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const res = await fetch(dlUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      },
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`외부 영상 다운로드 실패 (HTTP ${res.status})`);
    }
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) {
      throw new Error('외부 영상 URL이 동영상 파일이 아닌 웹페이지(HTML)를 반환했습니다. 직접 다운로드 가능한 MP4 주소를 확인해 주세요.');
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 10000) {
      throw new Error(`다운로드된 영상 파일 크기가 너무 작습니다 (${buf.byteLength} bytes).`);
    }
    fs.writeFileSync(localPath, buf);
    const mb = (buf.byteLength / (1024 * 1024)).toFixed(2);
    console.log(`   ✅ 외부 영상 다운로드 완료: ${path.basename(localPath)} (${mb} MB)`);
    return localPath;
  } finally {
    clearTimeout(timer);
  }
}

async function processApprovedPublish(item) {
  const channels = Array.isArray(item.selectedChannels) ? item.selectedChannels : [];
  const itemNoTag = item.taskNo ? `#${item.taskNo} ` : '';
  const isNaverBlogOnly = channels.length === 1 && channels[0] === 'naver_blog';
  const pubTaskId = `pub_${item.id || Date.now().toString(36)}`;
  const pubAgentId = isNaverBlogOnly ? 'blog' : 'anti';
  const pubLabel = isNaverBlogOnly ? '네이버 블로그 자동 발행' : `${channels.join('·')} 자동 발행`;
  console.log(`\n📤 [${itemNoTag}5채널 자동 발행 시작] ${item.productName} → [${channels.join(', ')}]`);

  const pubTaskTitle = `${item.productName || item.blogTitle || '콘텐츠'} — ${pubLabel}`;
  await upsertOfficeLiveTask({
    id: pubTaskId,
    agentId: pubAgentId,
    stage: 'working',
    title: pubTaskTitle,
    detail: `${pubLabel} 진행 중 (${channels.join(', ')})`,
    source: 'pc_worker',
    moduleUrl: './review.html',
    progress: 15,
    stepLabel: `발행 준비 (0/${channels.length} 채널)`,
    expectedSec: Math.max(30, channels.length * 35),
    ttlMinutes: 20
  });
  let pubOutcome = 'blocked';
  let pubDetail = '';
  try {

  const setChannelState = async (ch, payload) => {
    await updateMeta(meta => {
      const target = (meta.reviewQueue || []).find(r => r.id === item.id);
      if (target) {
        target.status = 'publishing';
        target.publishResults = target.publishResults || {};
        target.publishResults[ch] = { ...payload, updatedLabel: kstLabel() };
      }
      return meta;
    }, `Ruah Auto-Publish (${ch})`);
  };

  let videoPath = item.files?.shortsVideoPath || item.externalVideoPath || '';
  let publicVideoUrl = item.files?.shortsDriveUrl || item.externalVideoUrl || '';
  const needsVideoFile = channels.some(ch => ['youtube', 'instagram', 'tiktok', 'facebook'].includes(ch));
  if (needsVideoFile && (!videoPath || !fs.existsSync(videoPath)) && publicVideoUrl) {
    try {
      const downloaded = await resolveOrDownloadLocalVideoPath(item);
      if (downloaded) {
        videoPath = downloaded;
        await updateMeta(meta => {
          const target = (meta.reviewQueue || []).find(r => r.id === item.id);
          if (target) {
            target.files = target.files || {};
            target.files.shortsVideoPath = downloaded;
          }
          return meta;
        }, 'Ruah Auto-Worker (외부 영상 캐시)');
      }
    } catch (dlErr) {
      console.error(`   ❌ 외부 영상 로컬 다운로드 오류:`, dlErr.message);
    }
  }
  // Ensure Instagram Graph API gets a publicly accessible HTTPS MP4 URL even if source was local/127.0.0.1
  if (channels.includes('instagram') && videoPath && fs.existsSync(videoPath) && (!publicVideoUrl || /127\.0\.0\.1|localhost/i.test(publicVideoUrl))) {
    try {
      const igUp = await uploadWithRetry({
        filePath: videoPath,
        fileName: path.basename(videoPath),
        mimeType: 'video/mp4',
        folderName: item.productName || 'RuahPick_Shorts',
        kind: 'shorts',
        kindLabel: item.source === 'ruahpick_autocommerce' ? '루아픽 숏폼 영상' : '숏츠 영상',
        title: item.productName || '숏폼 영상',
        brand: item.productBrand || '루아픽',
        summary: 'Instagram Reels 공개 URL 확보용 드라이브 백업'
      });
      if (igUp?.ok && igUp.fileUrl) {
        publicVideoUrl = igUp.fileUrl;
      }
    } catch (igUpErr) {
      console.warn(`   ⚠️ Instagram용 공개 URL 백업 스킵:`, igUpErr?.message || igUpErr);
    }
  }
  const stripShortsTag = s => String(s || '').replace(/\s*#(shorts|쇼츠|숏츠)\b/gi, '').replace(/[ \t]{2,}/g, ' ').trim();
  const cleanPubTitle = stripShortsTag(item.publishTitle || item.productName);
  const cleanPubTagsStr = String(item.publishTags || '')
    .split(/\s+/)
    .filter(t => t && !/^#(shorts|쇼츠|숏츠)$/i.test(t))
    .join(' ');
  const tags = cleanPubTagsStr.split(/\s+/).filter(Boolean);
  const fullCaption = `${cleanPubTitle}\n\n${item.publishDesc || ''}\n${cleanPubTagsStr}`.trim();

  const summaryLines = [];
  let successCount = 0;

  const pubStartedMs = Date.now();
  for (const ch of channels) {
    try {
      const mCheck = await readMeta();
      const stopMs = Date.parse(mCheck.stopRequestedAt || '') || 0;
      const curItem = (mCheck.reviewQueue || []).find(r => r.id === item.id);
      if (stopMs >= pubStartedMs - 2000 || (curItem && curItem.status === 'pending_review')) {
        console.log(`🛑 [발행 중지됨] ${item.productName} (${ch} 직전 중단)`);
        summaryLines.push(`🛑 ${ch.toUpperCase()}: 대표님 중지 요청으로 취소됨`);
        break;
      }
    } catch { /* ignore */ }
    await setChannelState(ch, { status: 'uploading' });
    let lastErr = null;
    let res = null;
    const maxChAttempts = 3;

    for (let attempt = 1; attempt <= maxChAttempts; attempt++) {
      try {
        if (attempt > 1) {
          console.log(`   🔁 ${ch} 업로드 자동 재시도 (${attempt}/${maxChAttempts})…`);
          await setChannelState(ch, { status: 'uploading', error: `재시도 중 (${attempt}/${maxChAttempts})` });
          await new Promise(r => setTimeout(r, attempt * 3500));
        }
        if (ch === 'youtube') {
          res = await publishToYouTube({
            videoPath,
            title: cleanPubTitle,
            description: `${item.publishDesc || ''}\n\n${cleanPubTagsStr}`.trim(),
            tags,
            privacy: item.privacy || 'public'
          });
        } else if (ch === 'instagram') {
          res = await publishToInstagram({
            videoPath,
            publicVideoUrl,
            caption: fullCaption
          });
        } else if (ch === 'facebook') {
          res = await publishToFacebook({
            videoPath,
            description: fullCaption,
            privacy: item.privacy || 'public',
            onProgress: m => console.log(`   • [Facebook] ${m}`)
          });
        } else if (ch === 'tiktok') {
          res = await publishToTikTok({
            videoPath,
            title: fullCaption,
            privacy: item.privacy || 'public',
            onProgress: m => console.log(`   • [TikTok] ${m}`)
          });
        } else if (ch === 'naver_blog') {
          const [bdCloud, tdCloud, spCloud] = await Promise.all([
            item.editedBlogDraft ? Promise.resolve({ post: item.editedBlogDraft }) : readStateDoc('blog_draft').catch(() => null),
            readStateDoc('topic_blog_draft').catch(() => null),
            readStateDoc('shared_product').catch(() => null)
          ]);
          const spMatchesItem = spCloud && (
            !spCloud.productName ||
            normalizeNameKey(spCloud.productName).includes(normalizeNameKey(item.productName).slice(0, 6)) ||
            normalizeNameKey(item.productName).includes(normalizeNameKey(spCloud.productName).slice(0, 6))
          );
          const resolvedBlogPost = item.editedBlogDraft || bdCloud?.post || tdCloud?.post || null;
          const resolvedNaverCategory = String(
            item.naverCategory ||
            item.editedBlogDraft?.naverCategory ||
            resolvedBlogPost?.naverCategory ||
            '유용한 정보'
          ).trim();
          const isTopicPublish = Boolean(
            item.sourceMode === 'topic' ||
            item.productBrand === '독립 주제' ||
            resolvedBlogPost?.sourceMode === 'topic' ||
            (resolvedNaverCategory && resolvedNaverCategory !== '유용한 정보')
          );
          const topicImagesFromCloud = Array.isArray(tdCloud?.topic?.images) && tdCloud.topic.images.length
            ? tdCloud.topic.images
            : (Array.isArray(item.editedBlogImageRefs) ? item.editedBlogImageRefs : []);
          const resolvedLiveImages = isTopicPublish
            ? (Array.isArray(item.editedBlogImages) && item.editedBlogImages.length ? item.editedBlogImages : topicImagesFromCloud)
            : (Array.isArray(item.editedBlogImages) && item.editedBlogImages.length
                ? item.editedBlogImages
                : (spMatchesItem && Array.isArray(spCloud?.images) ? spCloud.images : []));
          res = await publishToNaverBlog({
            title: item.blogTitle || item.productName,
            post: resolvedBlogPost,
            blogZipPath: isTopicPublish ? '' : (item.files?.blogZipPath || ''),
            liveImages: resolvedLiveImages,
            preferLivePhotos: Boolean(isTopicPublish || resolvedLiveImages.length || item.blogUpdatedLabel || item.editedBlogDraft || (spMatchesItem && (spCloud?.images || []).some(im => im && !im.isDefaultSample && !/^(자동선별_|AI실사_|AI_씬)/.test(String(im.name || ''))))),
            storeUrl: 'https://ruahfnb848.flexg.shop/',
            naverCategory: resolvedNaverCategory,
            mode: item.naverBlogMode || process.env.NAVER_BLOG_MODE || 'publish',
            privacy: item.privacy || 'public',
            onProgress: m => console.log(`   • [네이버 블로그] ${m}`)
          });
        } else {
          throw new Error(`알 수 없는 채널: ${ch}`);
        }
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (isPermanentAuthError(err?.message)) break;
      }
    }

    if (!lastErr && res) {
      successCount++;
      await setChannelState(ch, { status: 'done', id: res.id || '', url: res.url || '' });
      summaryLines.push(`✅ ${ch.toUpperCase()}: ${res.url || '업로드 완료'}`);
      console.log(`   ✅ ${ch} 업로드 성공:`, res.url || res.id);
    } else {
      const msg = String(lastErr?.message || '업로드 실패');
      await setChannelState(ch, { status: 'error', error: msg });
      summaryLines.push(`❌ ${ch.toUpperCase()}: ${msg}\n   ↳ 조치: ${diagnoseErrorAction(msg)}`);
      console.error(`   ❌ ${ch} 업로드 실패:`, msg);
    }
  }

  await updateMeta(meta => {
    const target = (meta.reviewQueue || []).find(r => r.id === item.id);
    if (target) {
      target.status = successCount > 0 ? 'published' : 'pending_review';
      target.publishedAt = new Date().toISOString();
      target.publishedLabel = kstLabel();
    }
    const pubNo = allocateSeqNo(meta);
    const nowIso = new Date().toISOString();
    const nowLbl = kstLabel();
    const todayKst = kstDateStr();
    const allOk = successCount === channels.length && channels.length > 0;
    const isNaverOnly = channels.length === 1 && channels[0] === 'naver_blog';
    const reportSubject = isNaverOnly
      ? String(item.blogTitle || item.editedBlogDraft?.title || item.productName || '네이버 블로그').trim()
      : String(item.productName || item.blogTitle || '자동 발행').trim();
    const reportTag = isNaverOnly
      ? `네이버 블로그 발행${item.naverCategory ? ` · ${item.naverCategory}` : ''}`
      : '5채널 발행';
    meta.agentLogs = [
      {
        id: `pub_${item.id}_${Date.now().toString(36)}`,
        no: pubNo,
        kind: 'publish',
        status: allOk ? 'done' : 'error',
        summary: `[${itemNoTag}${reportTag} ${allOk ? '성공' : '일부 실패'}] ${reportSubject} (${successCount}/${channels.length} 성공)`,
        links: [{ label: '검수·발행실', href: 'review.html' }],
        at: nowLbl,
        iso: nowIso,
        reportedAt: nowIso,
        reportedDateKst: todayKst
      },
      ...(meta.agentLogs || [])
    ].slice(0, 80);
    if (meta.orchestration && typeof meta.orchestration === 'object') {
      const prevHist = Array.isArray(meta.orchestration.history) ? meta.orchestration.history : [];
      meta.orchestration.status = allOk ? 'done' : 'error';
      meta.orchestration.progress = 100;
      meta.orchestration.updatedAt = nowLbl;
      meta.orchestration.updatedIso = nowIso;
      meta.orchestration.history = [
        { status: allOk ? 'done' : 'error', targetName: reportSubject, summary: `[${reportTag} ${allOk ? '완료' : '일부 실패'}] ${reportSubject} (${successCount}/${channels.length})`, at: nowLbl },
        ...prevHist
      ].slice(0, 20);
    }
    return meta;
  }, 'Ruah Auto-Publish (완료)');

  const isNaverOnlyNotify = channels.length === 1 && channels[0] === 'naver_blog';
  const notifySubject = isNaverOnlyNotify
    ? String(item.blogTitle || item.editedBlogDraft?.title || item.productName || '네이버 블로그').trim()
    : String(item.productName || item.blogTitle || '자동 발행').trim();
  const isRuahPickItem = item.source === 'ruahpick_autocommerce' || /루아픽|ruah\s*pick/i.test(String(item.productBrand || ''));
  const notifyPrefix = isNaverOnlyNotify
    ? `네이버 블로그 발행 보고${item.naverCategory ? ` · ${item.naverCategory}` : ''}`
    : (isRuahPickItem ? '루아픽 오토커머스 4채널 SNS 발행 보고' : '5채널 자동 발행 보고');

  pubOutcome = (channels.length > 0 && successCount === channels.length) ? 'done' : 'blocked';
  pubDetail = `${notifySubject} (${successCount}/${channels.length} 성공)${summaryLines.length ? ' · ' + summaryLines.slice(0, 2).join(' / ') : ''}`;
  await notifyTelegram({
    type: 'task_done',
    title: `🚀 [${itemNoTag}${notifyPrefix}] ${notifySubject} (${successCount}/${channels.length} 성공)`,
    detail: summaryLines.join('\n'),
    pageUrl: getPublicReviewUrl()
  });
  } finally {
    await completeOfficeLiveTask(pubTaskId, {
      outcome: pubOutcome,
      agentId: pubAgentId,
      title: pubTaskTitle,
      detail: pubDetail || `${pubLabel} 종료`,
      source: 'pc_worker',
      jobType: 'publish',
      jobId: item.id || ''
    });
  }
}

function normalizeNameKey(str) {
  return String(str || '').toLowerCase().replace(/[\s_\-\/\\()[\]{}:*?"<>|#%·,.]+/g, '').trim();
}

async function processCleanupQueue(meta) {
  const queue = Array.isArray(meta.cleanupQueue) ? meta.cleanupQueue : [];
  if (!queue.length) return;
  const outRoot = path.join(WORKER_DIR, 'output');
  const processedIds = new Set();

  for (const item of queue) {
    const targetNorm = normalizeNameKey(item?.targetName || '');
    if (targetNorm && targetNorm.length >= 2 && fs.existsSync(outRoot)) {
      try {
        const entries = fs.readdirSync(outRoot, { withFileTypes: true });
        for (const ent of entries) {
          if (!ent.isDirectory()) continue;
          const dirNorm = normalizeNameKey(ent.name.replace(/^\d{4}-\d{2}-\d{2}_?/, ''));
          const matched = dirNorm === targetNorm ||
            (targetNorm.length >= 4 && dirNorm.includes(targetNorm)) ||
            (dirNorm.length >= 4 && targetNorm.includes(dirNorm));
          if (matched) {
            const fullPath = path.join(outRoot, ent.name);
            fs.rmSync(fullPath, { recursive: true, force: true });
            console.log(`🧹 [취소 폴더 삭제] ${ent.name}`);
          }
        }
      } catch (err) {
        console.warn('[Cleanup warning]', err.message);
      }
    }
    if (item?.id) processedIds.add(item.id);
  }

  if (processedIds.size) {
    await updateMeta(m => {
      m.cleanupQueue = (m.cleanupQueue || []).filter(c => !processedIds.has(c.id));
      return m;
    }, 'Ruah PC Worker (취소 폴더 정리)').catch(() => {});
  }
}

async function processSourcingJob(job) {
  const isVerifyOnly = job.kind === 'verify_vendors';
  const srcLiveId = `src_${job.id || Date.now().toString(36)}`;
  console.log(
    isVerifyOnly
      ? `\n🔍 [안티 자동 재검증·추가확인 시작] 대상 업체 ${(job.vendors || []).length}곳`
      : `\n🔎 [소싱 실시간 API 수집 시작] 키워드="${job.keyword || '제철 상위 5개'}" (최근 ${job.periodDays || 15}일)`
  );
  const srcTaskTitle = isVerifyOnly
    ? `입점 후보 ${(job.vendors || []).length}곳 공식 API 자동 검증`
    : `${job.keyword || '제철 인기 상품'} 실시간 소싱 API 수집`;
  await upsertOfficeLiveTask({
    id: srcLiveId,
    agentId: 'sourcing',
    stage: 'working',
    title: srcTaskTitle,
    detail: isVerifyOnly ? '식품안전나라·공공데이터·네이버 교차 검증 진행 중' : 'NAVER API HUB·YouTube 실시간 데이터 수집 중',
    source: 'pc_worker',
    moduleUrl: './sourcing.html',
    progress: 15,
    stepLabel: '1/3 · 공식 API 수집 시작',
    expectedSec: 75,
    ttlMinutes: 20
  });
  let srcOutcome = 'done';
  let srcDetail = '';
  const updateJob = async (patch) => {
    await updateMeta(m => {
      if (!Array.isArray(m.sourcingJobs)) m.sourcingJobs = [];
      const t = m.sourcingJobs.find(x => x.id === job.id);
      if (t) {
        Object.assign(t, patch, { updatedAt: new Date().toISOString(), updatedLabel: kstLabel() });
      }
      return m;
    }, isVerifyOnly ? 'Ruah PC Worker (업체 자동 검증)' : 'Ruah PC Worker (소싱 실시간 수집)').catch(() => {});
  };

  try {
    if (isVerifyOnly) {
      await updateJob({ status: 'running', progressText: `안티가 미확인 업체 ${(job.vendors || []).length}곳의 공식 출처·연락처·역할을 자동 검증 중…` });
      const vRes = await runAutoVerifyVendors({
        vendors: Array.isArray(job.vendors) ? job.vendors : [],
        onProgress: async msg => {
          console.log(`   • [자동 검증] ${msg}`);
          await updateJob({ progressText: msg });
          await upsertOfficeLiveTask({ id: srcLiveId, agentId: 'sourcing', stage: 'working', title: srcTaskTitle, detail: msg, source: 'pc_worker', moduleUrl: './sourcing.html', progress: 55, stepLabel: '2/3 · 공식 API 교차 검증' }).catch(() => {});
        }
      });
      await updateJob({
        status: 'done',
        progressText: `자동 검증 완료 — 확인 완료 ${vRes.confirmedCount}곳 · 미달/보류 ${vRes.remainingCount}곳`,
        result: vRes
      });
      srcOutcome = 'done';
      srcDetail = `자동 검증 완료 — 확인 완료 ${vRes.confirmedCount}곳 · 미달/보류 ${vRes.remainingCount}곳`;
      console.log(`✅ [안티 자동 검증 완료] 총 ${vRes.totalChecked}곳 중 확인 완료 ${vRes.confirmedCount}곳`);
      return;
    }

    await updateJob({ status: 'running', progressText: 'NAVER API HUB · YouTube 실시간 지표 수집 시작…' });
    const res = await runLiveSourcingResearch({
      keyword: job.keyword || '',
      periodDays: Number(job.periodDays) || 15,
      channels: Array.isArray(job.channels) ? job.channels : [],
      onProgress: async msg => {
        console.log(`   • [소싱 수집] ${msg}`);
        await updateJob({ progressText: msg });
        await upsertOfficeLiveTask({ id: srcLiveId, agentId: 'sourcing', stage: 'working', title: srcTaskTitle, detail: msg, source: 'pc_worker', moduleUrl: './sourcing.html', progress: 55, stepLabel: '2/3 · 실시간 소싱 수집·분석' }).catch(() => {});
      }
    });

    srcOutcome = 'done';
    srcDetail = `수집·검증 완료 (${res.usedChannels.join(', ')}) — 상품 ${res.products.length}건 · 업체 ${res.suppliers.length}곳 · SNS ${res.snsRecords.length}건`;
    await updateJob({
      status: 'done',
      progressText: srcDetail,
      result: res
    });
    console.log(`✅ [소싱 실시간 수집 완료] 상품 ${res.products.length}건, 업체 ${res.suppliers.length}곳, SNS ${res.snsRecords.length}건`);
  } catch (err) {
    const errMsg = String(err?.message || err).slice(0, 240);
    srcOutcome = 'blocked';
    srcDetail = `소싱 작업 막힘: ${errMsg}`;
    console.error(`❌ [소싱 작업 실패]: ${errMsg}`);
    await updateJob({
      status: 'error',
      progressText: `작업 오류: ${errMsg}`,
      error: errMsg
    });
  } finally {
    await completeOfficeLiveTask(srcLiveId, {
      outcome: srcOutcome,
      agentId: 'sourcing',
      title: srcTaskTitle,
      detail: srcDetail || srcTaskTitle,
      source: 'pc_worker',
      jobType: 'sourcing',
      jobId: job.id || ''
    });
  }
}

async function pollOnce() {
  if (isBusy || isPolling) return;
  isPolling = true;
  try {
    const meta = await readMeta();
    const hasPendingAction =
      (meta.officeCommands || []).some(c => c.status === 'queued') ||
      (meta.reviewQueue || []).some(r => r.status === 'approved' || r.status === 'rebuilding_shorts') ||
      (meta.sourcingJobs || []).some(j => j.status === 'queued') ||
      (meta.autoJobs || []).some(j => j.status === 'queued');
    if (!hasPendingAction) {
      await sendHeartbeat(false);
    }

  // Priority 0-A: Automatic Daily Rollover (backup previous-day finished history to DB & reset Studio board on new KST date)
  if (await rolloverDailyHistoryInWorker(meta)) {
    return;
  }

  // Priority 0: Clean up local output folders for cancelled tasks
  if (Array.isArray(meta.cleanupQueue) && meta.cleanupQueue.length) {
    await processCleanupQueue(meta);
  }

  // Priority 0-B: Self-healing Stall Watchdog — recover any job stuck in 'running' for >14 min (e.g., after PC reboot/crash)
  // Also auto-finalize stuck 'auto_dev' (GitHub Actions) or orphaned 'running' orchestration bars (>3 min with no active jobs)
  const orch = meta.orchestration;
  if (orch && orch.status === 'running') {
    const hasRunningJob = (meta.autoJobs || []).some(j => j.status === 'running') ||
      (meta.reviewQueue || []).some(r => r.status === 'rebuilding_shorts' || r.status === 'publishing');
    if (!hasRunningJob) {
      const parseKstLabelMs = lbl => {
        const m = String(lbl || '').match(/^(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})$/);
        if (!m) return 0;
        const yr = new Date().getFullYear();
        return Date.parse(`${yr}-${m[1]}-${m[2]}T${m[3]}:${m[4]}:00+09:00`) || 0;
      };
      const orchMs = Date.parse(orch.updatedIso || '') || parseKstLabelMs(orch.updatedAt || orch.startedAt);
      const staleLimitMs = orch.mode === 'auto_dev' ? 3 * 60 * 1000 : 10 * 60 * 1000;
      if (orchMs > 0 && (Date.now() - orchMs) > staleLimitMs) {
        const nowLbl = kstLabel();
        await updateMeta(m => {
          if (!m.orchestration || m.orchestration.status !== 'running') return m;
          m.orchestration.status = 'done';
          m.orchestration.progress = 100;
          m.orchestration.updatedAt = nowLbl;
          m.orchestration.updatedIso = new Date().toISOString();
          if (m.orchestration.agents?.orchestrator && m.orchestration.mode === 'auto_dev') {
            m.orchestration.agents.orchestrator.status = 'done';
            m.orchestration.agents.orchestrator.detail = `✅ ${m.orchestration.targetName || '개발 자동 수정'} 클라우드 완료`;
            m.orchestration.agents.orchestrator.updatedAt = nowLbl;
          }
          const prevHist = Array.isArray(m.orchestration.history) ? m.orchestration.history : [];
          m.orchestration.history = [
            { status: 'done', targetName: m.orchestration.targetName || '', summary: `${m.orchestration.command || m.orchestration.targetName || '오케스트레이션 작업'} 완료`, at: nowLbl },
            ...prevHist
          ].slice(0, 20);
          return m;
        }, 'Ruah PC Worker (오케스트레이션 자동 마감)').catch(() => {});
      }
    }
  }
  const STALL_MS = 14 * 60 * 1000;
  const stalledJob = (meta.autoJobs || []).find(j => {
    if (j.status !== 'running') return false;
    const refMs = Date.parse(j.updatedAt || j.createdAt || '') || 0;
    return refMs > 0 && (Date.now() - refMs) > STALL_MS;
  });
  if (stalledJob) {
    const prevRetries = Number(stalledJob.stallRetries || 0);
    if (prevRetries < 2) {
      console.warn(`🔁 [멈춤 감지 자동 복구] ${stalledJob.productName} (${prevRetries + 1}/2회차 재투입)`);
      await updateMeta(m => {
        const t = (m.autoJobs || []).find(j => j.id === stalledJob.id);
        if (t) {
          t.status = 'queued';
          t.stallRetries = prevRetries + 1;
          t.progressText = `멈춤 감지 → 자동 재시작 (${prevRetries + 1}/2회차)`;
          t.updatedAt = new Date().toISOString();
          t.updatedLabel = kstLabel();
        }
        return m;
      }, 'Ruah Watchdog (자동 복구)');
      await notifyTelegram({
        type: 'custom',
        title: `🔁 [멈춤 감지 · 자동 재시작] ${stalledJob.productName}`,
        detail: `이전 진행 중(${stalledJob.progressText || '진행 중'}) 14분 이상 응답이 멈춰 자동으로 다시 처음부터 재시도합니다 (${prevRetries + 1}/2회차).`
      });
      return;
    }
    await updateMeta(m => {
      const t = (m.autoJobs || []).find(j => j.id === stalledJob.id);
      if (t) {
        t.status = 'error';
        t.progressText = '반복 멈춤 감지 — 대표님 조치 대기';
        t.updatedAt = new Date().toISOString();
        t.updatedLabel = kstLabel();
      }
      return m;
    }, 'Ruah Watchdog (조치 요청)');
    await notifyTelegram({
      type: 'custom',
      title: `🚨 [에이전트 반복 멈춤 · 조치 필요] ${stalledJob.productName}`,
      detail: `• 멈춘 단계: ${stalledJob.progressText || '제작 중'}\n• 상태: 자동 복구 2회 재시도 후에도 응답이 멈췄습니다.\n• 권장 조치: PC 인터넷/크롬 상태 확인 후 아래 버튼으로 재시도하거나 취소해 주세요.`,
      pageUrl: getPublicReviewUrl(),
      replyMarkup: {
        inline_keyboard: [
          [
            { text: '🔄 지금 다시 시도', callback_data: `retry_autojob:${stalledJob.id}` },
            { text: '🗑️ 작업 취소·삭제', callback_data: `cancel_autojob:${stalledJob.id}` }
          ]
        ]
      }
    });
    return;
  }

  // Priority 0-C: Shorts edited in Studio and queued for MP4 rebuild before publishing
  const rebuildItem = (meta.reviewQueue || []).find(r => r.status === 'rebuilding_shorts');
  if (rebuildItem) {
    isBusy = true;
    try {
      await sendHeartbeat(true);
      await processShortsRebuild(rebuildItem);
    } finally {
      isBusy = false;
      await sendHeartbeat(true);
    }
    return;
  }

  // Priority 0-D: AI Office natural-language commands (실제 AI 실행 + 결과물 보고서 생성 + 텔레그램 보고)
  // 수정 지시(자막·스크립트 구간 패치 등)도 이 경로로 라우팅되어 office-command-runner.mjs가 실제 작업 파일을 패치하고
  // 결과를 officeCommands[].result / officeCommands[].status='done' 으로 기록해 채팅창에 반영됩니다.
  const officeCmd = (meta.officeCommands || []).find(c => c.status === 'queued');
  if (officeCmd) {
    isBusy = true;
    try {
      await sendHeartbeat(true);
      console.log(`\n📝 [사무실 채팅 수정 지시 수신] id=${officeCmd.id} | 담당=${officeCmd.assignedTo || '안티'} | 내용=${String(officeCmd.text || officeCmd.command || '').slice(0, 120)}`);
      // 상태를 즉시 'running'으로 갱신해 채팅창에 처리 중임을 표시
      await updateMeta(m => {
        const cmd = (m.officeCommands || []).find(c => c.id === officeCmd.id);
        if (cmd) {
          cmd.status = 'running';
          cmd.startedAt = new Date().toISOString();
          cmd.startedLabel = kstLabel();
        }
        return m;
      }, 'Ruah PC Worker (사무실 채팅 수정 지시 처리 시작)').catch(() => {});
      const cmdResult = await processOfficeCommand(officeCmd);
      // processOfficeCommand가 반환한 결과를 officeCommands 레코드에 기록해 채팅창에 반영
      await updateMeta(m => {
        const cmd = (m.officeCommands || []).find(c => c.id === officeCmd.id);
        if (cmd) {
          cmd.status = (cmdResult && cmdResult.ok === false) ? 'error' : 'done';
          cmd.result = cmdResult || null;
          cmd.completedAt = new Date().toISOString();
          cmd.completedLabel = kstLabel();
          if (cmdResult && cmdResult.summary) {
            cmd.resultSummary = String(cmdResult.summary).slice(0, 300);
          }
        }
        // agentLogs에도 수정 지시 완료 이력 추가
        const no = allocateSeqNo(m);
        const nowIso = new Date().toISOString();
        m.agentLogs = [
          {
            id: `office_cmd_${officeCmd.id}_${Date.now().toString(36)}`,
            no,
            kind: 'office_command',
            status: (cmdResult && cmdResult.ok === false) ? 'error' : 'done',
            summary: `[사무실 채팅 수정 지시 완료] ${String(officeCmd.text || officeCmd.command || '').slice(0, 100)}${cmdResult && cmdResult.summary ? ' → ' + String(cmdResult.summary).slice(0, 100) : ''}`,
            links: [{ label: '사무실', href: 'ai-office.html' }],
            at: kstLabel(),
            iso: nowIso,
            reportedAt: nowIso,
            reportedDateKst: kstDateStr()
          },
          ...(m.agentLogs || [])
        ].slice(0, 80);
        return m;
      }, 'Ruah PC Worker (사무실 채팅 수정 지시 완료)').catch(() => {});
      console.log(`✅ [사무실 채팅 수정 지시 완료] id=${officeCmd.id}`);
    } catch (cmdErr) {
      const cleanCmdErr = String(cmdErr?.message || cmdErr).replace(/\x1b\[[0-9;]*m/g, '');
      console.error(`❌ [사무실 채팅 수정 지시 오류] id=${officeCmd.id}:`, cleanCmdErr);
      await updateMeta(m => {
        const cmd = (m.officeCommands || []).find(c => c.id === officeCmd.id);
        if (cmd) {
          cmd.status = 'error';
          cmd.error = cleanCmdErr.slice(0, 200);
          cmd.completedAt = new Date().toISOString();
          cmd.completedLabel = kstLabel();
        }
        return m;
      }, 'Ruah PC Worker (사무실 채팅 수정 지시 오류)').catch(() => {});
    } finally {
      isBusy = false;
      await sendHeartbeat(true);
    }
    return;
  }

  // Priority 1: Approved items waiting to publish to YouTube / Instagram / TikTok / Facebook
  const approvedItem = (meta.reviewQueue || []).find(r => r.status === 'approved');
  if (approvedItem) {
    isBusy = true;
    try {
      await sendHeartbeat(true);
      await processApprovedPublish(approvedItem);
    } finally {
      isBusy = false;
      await sendHeartbeat(true);
    }
    return;
  }

  // Priority 1.5: Live sourcing research jobs from sourcing.html (NAVER API HUB + YouTube)
  const sourcingJob = (meta.sourcingJobs || []).find(j => j.status === 'queued');
  if (sourcingJob) {
    isBusy = true;
    try {
      await sendHeartbeat(true);
      await processSourcingJob(sourcingJob);
    } finally {
      isBusy = false;
      await sendHeartbeat(true);
    }
    return;
  }

  // Priority 2: Queued full-auto production jobs
  const queuedJob = (meta.autoJobs || []).find(j => j.status === 'queued');
  if (queuedJob) {
    isBusy = true;
    try {
      await sendHeartbeat(true);
      await processAutoJob(queuedJob);
    } finally {
      isBusy = false;
      await sendHeartbeat(true);
    }
  }
  } finally {
    isPolling = false;
  }
}

async function pollBabiGitHubIssues() {
  const ghToken = String(process.env.GITHUB_TOKEN || '').trim();
  if (!ghToken) return;
  if (isFixingBabiIssue) return;
  if (Date.now() - lastBabiIssuePollAt < BABI_ISSUE_POLL_MS) return;
  lastBabiIssuePollAt = Date.now();

  let state = { notifiedNumbers: [], attemptedNumbers: {}, openIssues: [], checkedAt: '' };
  try {
    if (fs.existsSync(BABI_INBOX_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BABI_INBOX_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        state = {
          notifiedNumbers: Array.isArray(parsed.notifiedNumbers) ? parsed.notifiedNumbers : [],
          attemptedNumbers: (parsed.attemptedNumbers && typeof parsed.attemptedNumbers === 'object') ? parsed.attemptedNumbers : {},
          openIssues: Array.isArray(parsed.openIssues) ? parsed.openIssues : [],
          checkedAt: parsed.checkedAt || ''
        };
      }
    }
  } catch { /* fresh inbox */ }

  try {
    const res = await fetch('https://api.github.com/repos/babting22/work-studio/issues?state=open&per_page=20&sort=created&direction=asc', {
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'ruah-babi-issue-watcher'
      }
    });
    if (!res.ok) return;
    const all = await res.json();
    const pending = (Array.isArray(all) ? all : [])
      .filter(it => !it.pull_request)
      .filter(it => {
        const labels = (it.labels || []).map(l => String(l.name || '').toLowerCase());
        if (labels.includes('muse-done')) return false;
        const title = String(it.title || '').trim();
        return labels.includes('muse-handoff') || /^\[(바비요청|바비|뮤즈요청|뮤즈|muse|handoff)\]/i.test(title);
      })
      .map(it => ({
        number: it.number,
        title: it.title,
        body: String(it.body || '').slice(0, 4000),
        labels: (it.labels || []).map(l => String(l.name || '').toLowerCase()),
        url: it.html_url,
        created_at: it.created_at
      }));

    const notifiedSet = new Set(state.notifiedNumbers.map(Number));
    const autoFixOn = isBabiAutoFixEnabled();

    if (autoFixOn) {
      // Find first open Babi issue not yet attempted and not labeled auto-fix-deferred
      const nextAutoIssue = pending.find(it => {
        const key = String(it.number);
        if (it.labels.includes('auto-fix-deferred')) return false;
        if (state.attemptedNumbers[key]) return false;
        return true;
      });

      if (nextAutoIssue && !isBusy) {
        isFixingBabiIssue = true;
        isBusy = true;
        notifiedSet.add(Number(nextAutoIssue.number));
        state.attemptedNumbers[String(nextAutoIssue.number)] = {
          status: 'running',
          at: new Date().toISOString()
        };
        state.notifiedNumbers = Array.from(notifiedSet).slice(-100);
        state.openIssues = pending;
        state.checkedAt = new Date().toISOString();
        fs.writeFileSync(BABI_INBOX_FILE, JSON.stringify(state, null, 2), 'utf8');

        try {
          const fixRes = await autoFixBabiIssue(nextAutoIssue);
          state.attemptedNumbers[String(nextAutoIssue.number)] = {
            status: fixRes.status || (fixRes.ok ? 'done' : 'error'),
            at: new Date().toISOString(),
            note: fixRes.plan || fixRes.reason || ''
          };
          if (fixRes.ok) {
            state.openIssues = pending.filter(it => Number(it.number) !== Number(nextAutoIssue.number));
          }
          state.checkedAt = new Date().toISOString();
          fs.writeFileSync(BABI_INBOX_FILE, JSON.stringify(state, null, 2), 'utf8');
        } finally {
          isBusy = false;
          isFixingBabiIssue = false;
        }
        return;
      }
    } else {
      const newlyArrived = pending.filter(it => !notifiedSet.has(Number(it.number)));
      for (const issue of newlyArrived) {
        notifiedSet.add(Number(issue.number));
        const preview = issue.body.replace(/[#*`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 260);
        console.log(`📬 [바비 새 수정 요청 감지] #${issue.number} ${issue.title}`);
        await notifyTelegram({
          type: 'custom',
          title: `📬 [바비 새 수정 요청 #${issue.number}] ${issue.title}`,
          detail: [
            preview || '상세 내용은 GitHub 이슈를 확인해 주세요.',
            '',
            '👉 Antigravity 채팅창에 "바비 요청 처리해"라고 말씀해 주시면 즉시 수정·배포 후 이슈 완료 보고합니다!'
          ].join('\n'),
          pageUrl: issue.url
        }).catch(() => {});
      }
    }

    state.notifiedNumbers = Array.from(notifiedSet).slice(-100);
    state.openIssues = pending;
    state.checkedAt = new Date().toISOString();
    fs.writeFileSync(BABI_INBOX_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Babi issue watcher warning]', err.message);
  }
}

async function boot() {
  const ch = getChannelConfigStatus();
  console.log('==================================================================');
  console.log(' 🤖 루아에프앤비(밥상충전소) PC 백그라운드 무인 제작·5채널 발행 워커');
  console.log('==================================================================');
  console.log(' • OpenRouter 통합:', process.env.OPENROUTER_API_KEY ? '✅ 설정됨 (Claude·ChatGPT·Gemini·Nano Banana)' : '⚪ 미설정 (auto-worker/.env)');
  console.log(' • Gemini API 키 :', process.env.GEMINI_API_KEY ? '✅ 설정됨' : '⚠️ 미설정 (auto-worker/.env 확인)');
  const videoModeLabel = String(process.env.SHORTS_VIDEO_MODE || 'auto').toLowerCase();
  console.log(' • 드라마 실사숏츠:', isGeminiOmniDramaConfigured() ? `✅ Gemini Omni 1.2 Flash 준비됨 (모드: ${videoModeLabel} · 미결제 시 슬라이드 자동폴백)` : `⚪ 비활성 (모드: ${videoModeLabel})`);
  console.log(' • YouTube Shorts:', ch.youtube ? '✅ 연결됨' : '⚪ 키 미등록');
  console.log(' • Instagram Reels:', ch.instagram ? '✅ 연결됨' : '⚪ 키 미등록');
  console.log(' • TikTok        :', ch.tiktok ? '✅ 연결됨' : '⚪ 키 미등록');
  console.log(' • Facebook Reels:', ch.facebook ? '✅ 연결됨' : '⚪ 키 미등록');
  console.log(' • Naver Blog    :', ch.naver_blog ? `✅ 연결됨 (${process.env.NAVER_BLOG_ID})` : '⚪ 최초 로그인 필요 (네이버_최초로그인.bat)');
  console.log(' • 바비(뮤즈)자동:', isBabiAutoFixEnabled() ? `✅ 무인 안티 자동수정 활성 (10초 감시 → ${process.env.OPENROUTER_AUTOFIX_MODEL || 'anthropic/claude-sonnet-4.6'} 패치·검증·배포·muse-done)` : (process.env.GITHUB_TOKEN ? '🟡 알림 전용 (BABI_AUTO_FIX=false)' : '⚪ GITHUB_TOKEN 미설정'));
  const srcDirectBoot = getSourcingDirectStatus();
  console.log(' • 소싱 직접연동 :', srcDirectBoot.connected ? `✅ 활성 (${srcDirectBoot.label})` : '⚪ 미설정 (NAVER_HUB_CLIENT_ID/SECRET 입력 시 활성)');
  console.log(' • AI 교차 검수  :', isOpenRouterQaConfigured() ? `✅ OpenRouter(${process.env.OPENROUTER_QA_MODEL || 'openai/gpt-4o'}) 우선 활성화` : (isOpenAiQaConfigured() ? `✅ ChatGPT(${process.env.OPENAI_QA_MODEL || 'gpt-4o'}) + Gemini 무료 자동전환` : (isQaReviewerConfigured() ? '✅ Gemini 무료 교차검수 활성화' : '⚪ 키 미등록')));
  console.log(' • 대기 중… (5초마다 Firebase 작업 큐 확인 · 종료하려면 Ctrl+C)');
  console.log('==================================================================\n');

  await sendHeartbeat(true);
  pollBabiGitHubIssues().catch(() => {});
  setInterval(() => {
    pollOnce().catch(err => console.error('[Poll error]', err.message));
    pollBabiGitHubIssues().catch(() => {});
  }, POLL_MS);
}

boot().catch(err => {
  console.error('워커 시작 오류:', err);
  process.exit(1);
});
