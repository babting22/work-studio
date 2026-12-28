/* ============================================================================
 * 밥상충전소 AI 에이전트 사무실 v2 (우주선 조종석 2D 아이소메트릭 장면 + 마우스 우주 시차)
 * - 총괄: 바비 (중앙 콘솔) | 자동화 순서: Gemini | 개발·PC워커: 안티
 * - 8인 직원: 리서치 대리, 소싱 과장, 상세 과장, 디자인 과장, 블로그 과장,
 *            영상 과장(숏츠·롱폼 대본), 영상 부장(실사 영상), 검수 부장
 * - 실제 Firebase/워크스튜디오 큐(autoJobs, sourcingJobs, reviewQueue, orchestration) 연동
 * ============================================================================ */
(() => {
  'use strict';

  const META_KEY = 'ruah_workspace_meta_v1';
  const $ = sel => document.querySelector(sel);

  /* ── Staff Roster (Issue #5 & #6 Confirmed Ranks & Engine Routing) ── */
  const BABI_HUB = {
    id: 'babi',
    name: '총괄 바비',
    short: '바비',
    rank: '총괄',
    tierLabel: '총괄 오케스트레이터',
    engine: '지시 접수 · 담당 배정 · 진행·막힘 보고',
    color: '#34d399',
    hair: '#1e293b',
    outfit: '#0f766e',
    moduleUrl: './review.html',
    moduleLabel: '관제·검수실',
    // Normalized coords inside deck (-1..1)
    nx: 0,
    ny: 0.02
  };

  const STAFF_DEFS = [
    {
      id: 'research',
      name: '리서치 대리',
      short: '리서치',
      rank: '대리',
      tierLabel: '대리 · 경량 엔진',
      engine: 'Gemini Flash (이미지·키워드·OCR·단순 분류)',
      color: '#38bdf8',
      hair: '#334155',
      outfit: '#0284c7',
      angleDeg: -148,
      moduleUrl: './detail-builder.html',
      moduleLabel: '상세페이지 리서치',
      keywords: /리서치|키워드|분석|ocr|분류|이미지\s*분석/i
    },
    {
      id: 'sourcing',
      name: '소싱 과장',
      short: '소싱',
      rank: '과장',
      tierLabel: '과장 · 중간 엔진',
      engine: '중간 모델 + NAVER API HUB · YouTube (상품 조사·검증)',
      color: '#34d399',
      hair: '#1f2937',
      outfit: '#059669',
      angleDeg: -112,
      moduleUrl: './sourcing.html',
      moduleLabel: '입점 후보 소싱',
      keywords: /소싱|입점|공급|업체|후보|재검증|네이버\s*트렌드|제철\s*조사/i
    },
    {
      id: 'detail',
      name: '상세 과장',
      short: '상세',
      rank: '과장',
      tierLabel: '과장 · 중간 엔진',
      engine: 'Claude Sonnet (상세페이지 카피·8섹션·FAQ 초안)',
      color: '#818cf8',
      hair: '#312e81',
      outfit: '#4f46e5',
      angleDeg: -68,
      moduleUrl: './detail-builder.html',
      moduleLabel: '상세페이지 구성',
      keywords: /상세|카피|faq|8섹션|상세페이지/i
    },
    {
      id: 'design',
      name: '디자인 과장',
      short: '디자인',
      rank: '과장',
      tierLabel: '과장 · 이미지 엔진',
      engine: 'Nano Banana (상세 화보·실사 합성·상품 이미지 편집)',
      color: '#f472b6',
      hair: '#500724',
      outfit: '#db2777',
      angleDeg: -32,
      moduleUrl: './detail-builder.html',
      moduleLabel: '상세 디자인 화보',
      keywords: /디자인|화보|누끼|배경\s*합성|이미지\s*생성|편집|카드/i
    },
    {
      id: 'blog',
      name: '블로그 과장',
      short: '블로그',
      rank: '과장',
      tierLabel: '과장 · 중간 엔진',
      engine: 'Claude Sonnet (네이버 SEO 장문 원고·스튜디오카드)',
      color: '#a3e635',
      hair: '#14532d',
      outfit: '#4d7c0f',
      angleDeg: 22,
      moduleUrl: './blog-generator.html',
      moduleLabel: '네이버 블로그 생성',
      keywords: /블로그|원고|포스팅|seo|네이버\s*블로그|여행\s*코스|맛집/i
    },
    {
      id: 'video_script',
      name: '영상 과장',
      short: '영상과장',
      rank: '과장',
      tierLabel: '과장 · 중간 엔진',
      engine: 'ChatGPT / Claude (숏츠 30초·롱폼 3~10분 시나리오·대본)',
      color: '#fbbf24',
      hair: '#451a03',
      outfit: '#d97706',
      angleDeg: 62,
      moduleUrl: './shorts-generator.html',
      moduleLabel: '영상 대본 스튜디오',
      keywords: /대본|시나리오|스토리보드|롱폼\s*대본|숏츠\s*대본|자막/i
    },
    {
      id: 'video_dir',
      name: '영상 부장',
      short: '영상부장',
      rank: '부장',
      tierLabel: '부장 · 상위 엔진',
      engine: 'Gemini Omni / Veo (실사 영상 생성·최종 구성·렌더링)',
      color: '#c084fc',
      hair: '#2e1065',
      outfit: '#7c3aed',
      angleDeg: 118,
      moduleUrl: './shorts-generator.html',
      moduleLabel: '실사 영상 제작',
      keywords: /영상|숏츠|릴스|틱톡|롱폼|드라마|실사|렌더링|veo|omni/i
    },
    {
      id: 'qa',
      name: '검수 부장',
      short: '검수부장',
      rank: '부장',
      tierLabel: '부장 · 상위 엔진',
      engine: 'ChatGPT 상위 모델 (교차 검수·발행 추천·품질 판정)',
      color: '#fb7185',
      hair: '#4c0519',
      outfit: '#e11d48',
      angleDeg: 158,
      moduleUrl: './review.html',
      moduleLabel: '최종 검수 · 발행실',
      keywords: /검수|품질|발행|승인|오류\s*점검|체크/i
    }
  ];

  const IDLE_BUBBLES = [
    '커피 한 잔 ☕',
    '잠깐 스트레칭~',
    '다음 업무 대기 중',
    '밥상충전소 체크 중',
    '숨 고르는 중 ✨',
    '신상품 아이디어 구상'
  ];

  /* ── Runtime State ──────────────────────────────────────── */
  const canvas = $('#office-canvas');
  const ctx = canvas.getContext('2d');
  let W = 1280;
  let H = 760;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastFrameTs = performance.now();
  let animTime = 0;

  let parallaxEnabled = true;
  let targetMouseX = 0;
  let targetMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;

  let bizScope = 'babsang'; // 'babsang' | 'dephos'
  let selectedAgentId = null;
  let pendingApprovalAction = null;
  let demoTimers = [];
  let toastTimer = null;

  // Live synced workspace summary
  let liveMeta = {};
  let workerOnline = false;
  let activePanelTab = 'active';
  let officeReports = [];

  // Space stars & nebulae (3 lightweight depth layers)
  const stars = [];
  const nebulae = [
    { x: 0.22, y: 0.25, r: 0.34, color: 'rgba(14, 165, 233, 0.14)', depth: 0.25 },
    { x: 0.78, y: 0.22, r: 0.36, color: 'rgba(139, 92, 246, 0.15)', depth: 0.35 },
    { x: 0.52, y: 0.78, r: 0.32, color: 'rgba(16, 185, 129, 0.12)', depth: 0.2 }
  ];
  let shootingStar = null;

  for (let i = 0; i < 150; i++) {
    const layer = i < 70 ? 0 : i < 120 ? 1 : 2;
    stars.push({
      x: Math.random(),
      y: Math.random(),
      size: layer === 0 ? 0.9 + Math.random() * 0.7 : layer === 1 ? 1.3 + Math.random() * 0.9 : 1.9 + Math.random() * 1.1,
      depth: layer === 0 ? 14 : layer === 1 ? 32 : 58,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.2 + Math.random() * 2.2,
      hue: layer === 2 ? (Math.random() < 0.5 ? '#bae6fd' : '#d8b4fe') : '#e2e8f0'
    });
  }

  // Glowing floor pulse signals traveling from A -> B
  const floorPulses = [];

  // Central Babi live state
  const babiActor = {
    ...BABI_HUB,
    bubble: '대표님, 무엇을 지시하실까요?',
    bubbleUntil: 0,
    pulseStrength: 0
  };

  // 8 animated staff actors
  const actors = STAFF_DEFS.map((def, idx) => {
    const rad = (def.angleDeg * Math.PI) / 180;
    const deskNx = Math.cos(rad) * 0.66;
    const deskNy = Math.sin(rad) * 0.58;
    // Start idle staff spread naturally in the lounge & around the deck
    const loungeSlot = getLoungeSpot(idx);
    return {
      ...def,
      deskNx,
      deskNy,
      nx: loungeSlot.nx,
      ny: loungeSlot.ny,
      targetNx: loungeSlot.nx,
      targetNy: loungeSlot.ny,
      state: 'idle', // 'idle' | 'receiving' | 'working' | 'collaborating' | 'completed' | 'blocked'
      manualOverrideUntil: 0,
      taskText: '라운지에서 대기 중',
      bubble: '',
      bubbleTone: 'info', // 'info' | 'work' | 'ok' | 'err'
      bubbleUntil: 0,
      walkPhase: Math.random() * Math.PI * 2,
      idleAction: idx % 3 === 0 ? 'coffee' : idx % 3 === 1 ? 'stretch' : 'sit',
      nextIdleMoveAt: 4 + Math.random() * 7,
      facing: 1,
      carryingDoc: false,
      collabPartnerId: null,
      screenX: 0,
      screenY: 0,
      deskScreenX: 0,
      deskScreenY: 0
    };
  });

  function getLoungeSpot(idx) {
    // Cozy lower-left lounge area inside the circular deck
    const spots = [
      { nx: -0.58, ny: 0.44 },
      { nx: -0.45, ny: 0.52 },
      { nx: -0.34, ny: 0.48 },
      { nx: -0.52, ny: 0.34 },
      { nx: -0.25, ny: 0.55 },
      { nx: 0.38, ny: -0.46 }, // near meeting table
      { nx: 0.50, ny: -0.40 }, // near meeting table
      { nx: -0.48, ny: -0.42 } // near product shelf
    ];
    return spots[idx % spots.length];
  }

  /* ── Helpers ────────────────────────────────────────────── */
  function showToast(msg) {
    const el = $('#toast');
    const txt = $('#toastText');
    if (!el || !txt) return;
    txt.textContent = msg;
    el.classList.remove('hidden-toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden-toast'), 3200);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  }

  function kstTimeStr() {
    const d = new Date(Date.now() + 9 * 3600 * 1000);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  }

  function pushOfficeReport(who, text, tone = 'info') {
    officeReports.unshift({ who, text, tone, at: kstTimeStr() });
    officeReports = officeReports.slice(0, 25);
    renderSidePanel();
  }

  function emitFloorPulse(fromNx, fromNy, toNx, toNy, color = '#34d399') {
    floorPulses.push({ fromNx, fromNy, toNx, toNy, color, t: 0, speed: 0.95 });
  }

  function setActorBehavior(actor, nextState, { taskText, bubble, bubbleTone = 'info', durationSec = 0, targetNx, targetNy, carryingDoc = false, collabPartnerId = null } = {}) {
    if (!actor) return;
    actor.state = nextState;
    if (taskText !== undefined) actor.taskText = taskText;
    if (bubble !== undefined) {
      actor.bubble = bubble;
      actor.bubbleTone = bubbleTone;
      actor.bubbleUntil = animTime + (durationSec > 0 ? durationSec : 8);
    }
    actor.carryingDoc = Boolean(carryingDoc);
    actor.collabPartnerId = collabPartnerId;
    if (targetNx != null && targetNy != null) {
      actor.targetNx = targetNx;
      actor.targetNy = targetNy;
    } else if (nextState === 'working' || nextState === 'receiving' || nextState === 'blocked') {
      actor.targetNx = actor.deskNx;
      actor.targetNy = actor.deskNy;
    } else if (nextState === 'completed') {
      // Walk to Babi central console to report!
      const ang = Math.atan2(actor.deskNy, actor.deskNx);
      actor.targetNx = Math.cos(ang) * 0.21;
      actor.targetNy = Math.sin(ang) * 0.19;
    } else if (nextState === 'idle') {
      const spot = getLoungeSpot(actors.indexOf(actor));
      actor.targetNx = spot.nx;
      actor.targetNy = spot.ny;
    }
    if (durationSec > 0) {
      actor.manualOverrideUntil = animTime + durationSec;
    }
  }

  function speakBabi(text, sec = 6) {
    babiActor.bubble = text;
    babiActor.bubbleUntil = animTime + sec;
    babiActor.pulseStrength = 1;
  }

  /* ── Coordinate Projection (Starship Circular Isometric Deck) ── */
  function getDeckTransform() {
    const sideOpen = !$('#office-sidepanel')?.classList.contains('translate-x-[120%]') && W >= 900;
    const cx = sideOpen ? (W - 280) * 0.5 : W * 0.5;
    const cy = H * 0.51;
    const rx = Math.min((sideOpen ? W - 340 : W - 64) * 0.46, 520);
    const ry = Math.min((H - 170) * 0.44, 300);
    // Subtle mouse parallax shift on deck (gentle so clicking stays effortless)
    const deckShiftX = parallaxEnabled ? smoothMouseX * -14 : 0;
    const deckShiftY = parallaxEnabled ? smoothMouseY * -9 : 0;
    return { cx: cx + deckShiftX, cy: cy + deckShiftY, rx: Math.max(220, rx), ry: Math.max(145, ry) };
  }

  function deckToScreen(nx, ny, deck) {
    return {
      x: deck.cx + nx * deck.rx,
      y: deck.cy + ny * deck.ry
    };
  }

  /* ── Real Workspace / Firebase State Sync ───────────────── */
  function readWorkspaceMeta() {
    try {
      return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function applyLiveWorkspaceState() {
    liveMeta = readWorkspaceMeta();
    const ws = liveMeta.workerStatus || {};
    const hbAge = ws.heartbeatAt ? Date.now() - Date.parse(ws.heartbeatAt) : Infinity;
    workerOnline = Number.isFinite(hbAge) && hbAge < 5 * 60 * 1000;

    // Update worker status indicators
    const liveDot = $('#worker-live-dot');
    const antiMini = $('#anti-worker-mini');
    if (liveDot) {
      liveDot.className = workerOnline
        ? 'w-2.5 h-2.5 rounded-full bg-emerald-400 live-dot'
        : 'w-2.5 h-2.5 rounded-full bg-amber-400';
    }
    if (antiMini) {
      antiMini.textContent = workerOnline ? 'PC 워커 가동 중' : '워커 대기/오프라인';
      antiMini.className = workerOnline ? 'text-emerald-300 font-semibold' : 'text-amber-300';
    }

    const autoJobs = Array.isArray(liveMeta.autoJobs) ? liveMeta.autoJobs : [];
    const sourcingJobs = Array.isArray(liveMeta.sourcingJobs) ? liveMeta.sourcingJobs : [];
    const reviewQueue = Array.isArray(liveMeta.reviewQueue) ? liveMeta.reviewQueue : [];

    const runningAuto = autoJobs.find(j => j.status === 'running' || j.status === 'queued');
    const erroredAuto = autoJobs.find(j => j.status === 'error');
    const runningSourcing = sourcingJobs.find(j => j.status === 'running' || j.status === 'queued');
    const rebuildingReview = reviewQueue.find(r => r.status === 'rebuilding_shorts');
    const publishingReview = reviewQueue.find(r => r.status === 'publishing');
    const pendingReviews = reviewQueue.filter(r => r.status === 'pending_review');

    // Compute live target state per actor (unless currently in a user-triggered dispatch animation!)
    const activeMap = new Map(); // actorId -> { state, taskText, bubble, bubbleTone }

    if (runningSourcing) {
      const pTxt = runningSourcing.progressText || '실시간 소싱 API 수집 중…';
      activeMap.set('sourcing', {
        state: 'working',
        taskText: pTxt,
        bubble: pTxt.slice(0, 26),
        bubbleTone: 'work'
      });
    }

    if (runningAuto) {
      const p = String(runningAuto.progressText || '');
      const prod = String(runningAuto.productName || '상품').slice(0, 16);
      if (/1\/3|상세|이미지|분석/.test(p)) {
        activeMap.set('research', { state: 'working', taskText: `${prod} 원물·키워드 분석 중`, bubble: `${prod} 분석 중`, bubbleTone: 'work' });
        activeMap.set('detail', { state: 'working', taskText: `${prod} 상세페이지 8섹션 작성 중`, bubble: '상세 카피 작성 중', bubbleTone: 'work' });
        if (/실사|화보|디자인|PNG/.test(p)) {
          activeMap.set('design', { state: 'working', taskText: `${prod} 실사 화보 합성 중`, bubble: '화보 디자인 중 🎨', bubbleTone: 'work' });
        }
      } else if (/2\/3|블로그/.test(p)) {
        activeMap.set('blog', { state: 'working', taskText: `${prod} 네이버 SEO 원고·카드 생성 중`, bubble: '블로그 원고 작성 중', bubbleTone: 'work' });
      } else if (/3\/3|숏츠|영상|성우|드라마/.test(p)) {
        activeMap.set('video_script', { state: 'working', taskText: `${prod} 숏츠 대본·자막 구성 중`, bubble: '영상 대본 구성 중', bubbleTone: 'work' });
        activeMap.set('video_dir', { state: 'working', taskText: `${prod} 9:16 영상 렌더링 중`, bubble: '영상 촬영·렌더링 🎬', bubbleTone: 'work' });
      } else if (/검수|QA/.test(p)) {
        activeMap.set('qa', { state: 'working', taskText: `${prod} 교차 검수 진행 중`, bubble: '품질 교차 검수 중 🔍', bubbleTone: 'work' });
      } else {
        activeMap.set('research', { state: 'working', taskText: `${prod} 자동화 착수 중`, bubble: `${prod} 작업 접수!`, bubbleTone: 'work' });
      }
    }

    if (rebuildingReview) {
      activeMap.set('video_dir', {
        state: 'working',
        taskText: `${rebuildingReview.productName || '숏츠'} 수정본 MP4 재렌더링 중`,
        bubble: '수정본 MP4 렌더링 🎬',
        bubbleTone: 'work'
      });
    }

    if (publishingReview) {
      activeMap.set('qa', {
        state: 'working',
        taskText: `${publishingReview.productName || '콘텐츠'} 5채널 발행 확인 중`,
        bubble: '5채널 발행 체크 중 📡',
        bubbleTone: 'work'
      });
    }

    if (erroredAuto && !runningAuto) {
      activeMap.set('qa', {
        state: 'blocked',
        taskText: `막힘: ${erroredAuto.productName} (${erroredAuto.progressText || '확인 필요'})`,
        bubble: '막힘! 확인 필요 🚨',
        bubbleTone: 'err'
      });
    }

    // Apply live state to actors that are NOT in manual/demo override
    actors.forEach(a => {
      if (animTime < a.manualOverrideUntil) return;
      const live = activeMap.get(a.id);
      if (live) {
        const wasIdle = a.state === 'idle';
        setActorBehavior(a, live.state, {
          taskText: live.taskText,
          bubble: live.bubble,
          bubbleTone: live.bubbleTone
        });
        if (wasIdle) emitFloorPulse(babiActor.nx, babiActor.ny, a.deskNx, a.deskNy, a.color);
      } else if (a.state !== 'idle') {
        setActorBehavior(a, 'idle', { taskText: '라운지에서 다음 지시 대기 중' });
      }
    });

    // Update HUD counters & status summary
    const workingCount = actors.filter(a => a.state === 'working' || a.state === 'receiving' || a.state === 'collaborating').length;
    const activeCount = (runningAuto ? 1 : 0) + (runningSourcing ? 1 : 0) + (rebuildingReview ? 1 : 0) + (publishingReview ? 1 : 0);
    if ($('#cnt-active')) $('#cnt-active').textContent = String(activeCount);
    if ($('#cnt-review')) $('#cnt-review').textContent = String(pendingReviews.length);
    if ($('#cnt-working')) $('#cnt-working').textContent = `${workingCount}/8`;

    const summaryEl = $('#office-status-summary');
    if (summaryEl) {
      if (workingCount > 0) {
        const names = actors.filter(a => a.state === 'working' || a.state === 'collaborating').map(a => a.name).slice(0, 2).join(', ');
        summaryEl.textContent = `가동 중 · ${names} 작업 진행 (${workingCount}/8명)`;
      } else if (pendingReviews.length > 0) {
        summaryEl.textContent = `대표님 승인 대기 ${pendingReviews.length}건 · 직원 휴식 중`;
      } else {
        summaryEl.textContent = workerOnline
          ? 'PC 워커 온라인 · 총괄 바비 지시 대기 중 (8인 배치)'
          : '총괄 바비 대기 중 · 직원 8인 라운지 휴식';
      }
    }

    renderSidePanel();
    if (selectedAgentId) refreshPopover();
  }

  function renderSidePanel() {
    const autoJobs = Array.isArray(liveMeta.autoJobs) ? liveMeta.autoJobs : [];
    const sourcingJobs = Array.isArray(liveMeta.sourcingJobs) ? liveMeta.sourcingJobs : [];
    const reviewQueue = Array.isArray(liveMeta.reviewQueue) ? liveMeta.reviewQueue : [];
    const agentLogs = Array.isArray(liveMeta.agentLogs) ? liveMeta.agentLogs : [];

    // 1. Active Work
    const activeEl = $('#panel-active');
    if (activeEl) {
      const items = [];
      actors.filter(a => a.state !== 'idle').forEach(a => {
        const badgeCls = a.state === 'blocked' ? 'bg-rose-500/20 text-rose-300' : a.state === 'completed' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-cyan-500/20 text-cyan-200';
        const stLabel = { receiving: '접수', working: '작업중', collaborating: '협업', completed: '보고완료', blocked: '막힘' }[a.state] || a.state;
        items.push(`
          <div class="rounded-lg bg-white/5 border border-white/10 p-2 flex flex-col gap-1 cursor-pointer hover:border-cyan-400/40" data-focus-actor="${a.id}">
            <div class="flex items-center justify-between gap-1">
              <strong class="text-slate-100">${esc(a.name)}</strong>
              <span class="px-1.5 py-0.5 rounded text-[10px] ${badgeCls}">${stLabel}</span>
            </div>
            <p class="text-[11px] text-slate-300 leading-snug">${esc(a.taskText)}</p>
          </div>`);
      });
      autoJobs.filter(j => j.status === 'running' || j.status === 'queued').forEach(j => {
        items.push(`
          <div class="rounded-lg bg-emerald-500/10 border border-emerald-400/25 p-2">
            <div class="text-[11px] font-semibold text-emerald-200">🚀 완전자동 · ${esc(j.productName)}</div>
            <div class="text-[10px] text-slate-300 mt-0.5">${esc(j.progressText || '대기 중')}</div>
          </div>`);
      });
      sourcingJobs.filter(j => j.status === 'running' || j.status === 'queued').forEach(j => {
        items.push(`
          <div class="rounded-lg bg-cyan-500/10 border border-cyan-400/25 p-2">
            <div class="text-[11px] font-semibold text-cyan-200">🔎 소싱 수집 · ${esc(j.keyword || '제철 상위 5개')}</div>
            <div class="text-[10px] text-slate-300 mt-0.5">${esc(j.progressText || '수집 중')}</div>
          </div>`);
      });
      activeEl.innerHTML = items.join('') || `
        <div class="rounded-lg bg-white/5 border border-white/10 p-3 text-center text-slate-400">
          현재 진행 중인 자동화 업무가 없습니다.<br>하단 입력창이나 직원을 클릭해 지시해 보세요!
        </div>`;
    }

    // 2. Approvals waiting
    const appEl = $('#panel-approvals');
    if (appEl) {
      const pending = reviewQueue.filter(r => r.status === 'pending_review');
      appEl.innerHTML = pending.length
        ? pending.slice(0, 8).map(r => `
          <a href="./review.html" class="block rounded-lg bg-amber-500/10 border border-amber-400/30 p-2 hover:bg-amber-500/20 transition-colors">
            <div class="flex items-center justify-between gap-1">
              <strong class="text-amber-200 truncate">${esc(r.productName || '검수 대기')}</strong>
              <span class="text-[10px] text-amber-300 shrink-0">승인 ↗</span>
            </div>
            <p class="text-[10px] text-slate-300 mt-0.5 truncate">${esc(r.summary || '최종 검수 및 5채널 발행 대기')}</p>
          </a>`).join('')
        : `<div class="rounded-lg bg-white/5 border border-white/10 p-3 text-center text-slate-400">승인 대기 중인 항목이 없습니다.</div>`;
    }

    // 3. Recent reports
    const repEl = $('#panel-reports');
    if (repEl) {
      const combined = [
        ...officeReports.map(r => ({ who: r.who, text: r.text, at: r.at, tone: r.tone })),
        ...agentLogs.slice(0, 10).map(l => ({
          who: l.kind === 'full_auto' ? '자동화 Gemini' : '스튜디오 보고',
          text: l.summary || '',
          at: l.at || '',
          tone: l.status === 'error' ? 'err' : l.status === 'done' ? 'ok' : 'info'
        }))
      ].slice(0, 16);
      repEl.innerHTML = combined.length
        ? combined.map(item => `
          <div class="rounded-lg bg-white/5 border border-white/10 p-2 flex flex-col gap-0.5">
            <div class="flex items-center justify-between text-[10px]">
              <span class="font-semibold ${item.tone === 'ok' ? 'text-emerald-300' : item.tone === 'err' ? 'text-rose-300' : 'text-cyan-300'}">${esc(item.who)}</span>
              <span class="text-slate-500 font-mono">${esc(item.at)}</span>
            </div>
            <p class="text-[11px] text-slate-200 leading-snug">${esc(item.text)}</p>
          </div>`).join('')
        : `<div class="rounded-lg bg-white/5 border border-white/10 p-3 text-center text-slate-400">최근 보고 내역이 아직 없습니다.</div>`;
    }
  }

  /* ── Natural-Language Routing + Real Queue Execution ────── */
  function needsPreApproval(cmdText) {
    const t = String(cmdText || '');
    if (/배포|푸시|push|deploy/i.test(t)) return '코드/페이지 외부 배포 요청은 대표님 사전 승인 후 실행됩니다.';
    if (/이메일\s*발송|메일\s*보내|일괄\s*발송|발행해|업로드해/i.test(t)) return '외부 발송·채널 공개 발행은 대표님 사전 승인 후 실행됩니다.';
    if (/결제|충전|유료|비용\s*지출/i.test(t)) return '비용이 발생하는 작업은 대표님 사전 승인 후 실행됩니다.';
    if (/삭제|지워|초기화|제거해/i.test(t)) return '데이터 삭제 작업은 대표님 사전 승인 후 실행됩니다.';
    return '';
  }

  function detectTargetStaffIds(cmdText, forcedActorId = null) {
    if (forcedActorId && forcedActorId !== 'babi') return [forcedActorId];
    const t = String(cmdText || '');
    // Direct name callout first
    const byName = STAFF_DEFS.filter(s => t.includes(s.name) || t.includes(s.short));
    if (byName.length) return byName.map(s => s.id);
    // Full auto 3-piece production
    if (/완전자동|풀\s*자동|3종\s*제작|상세.*블로그.*숏츠/.test(t)) {
      return ['research', 'detail', 'design', 'blog', 'video_script', 'video_dir', 'qa'];
    }
    const matched = STAFF_DEFS.filter(s => s.keywords.test(t)).map(s => s.id);
    if (matched.length) return matched.slice(0, 3);
    return ['research', 'sourcing'];
  }

  function extractSubjectFromCommand(cmdText) {
    return String(cmdText || '')
      .replace(/(리서치\s*대리|소싱\s*과장|상세\s*과장|디자인\s*과장|블로그\s*과장|영상\s*과장|영상\s*부장|검수\s*부장|바비|안티)/g, '')
      .replace(/(완전자동|풀자동|3종|소싱|조사|제작|작성|만들어|해줘|해\s*줘|부탁해|불러줘|확인해|검수해|실행해|줘|좀)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 36);
  }

  async function enqueueRealWorkStudioJob(cmdText, targetIds) {
    const scopeLabel = bizScope === 'dephos' ? '[De Phos 제휴]' : '[밥상충전소]';
    const subject = extractSubjectFromCommand(cmdText);
    const meta = readWorkspaceMeta();
    const nowIso = new Date().toISOString();
    const nowLbl = kstTimeStr();

    // Case 1: Live Sourcing Research -> real PC Worker sourcingJobs queue!
    if (targetIds.includes('sourcing') && /조사|소싱|찾아|트렌드|탐색|검색/.test(cmdText)) {
      if (!Array.isArray(meta.sourcingJobs)) meta.sourcingJobs = [];
      meta.sourcingJobs.unshift({
        id: `src_off_${Date.now().toString(36)}`,
        status: 'queued',
        keyword: subject,
        periodDays: 15,
        channels: ['SNS', '쇼핑몰', '공식자료'],
        bizScope,
        createdAt: nowIso,
        progressText: `${scopeLabel} 사무실 지시 접수 → NAVER API HUB·YouTube 실시간 수집 대기`
      });
      meta.sourcingJobs = meta.sourcingJobs.slice(0, 15);
      localStorage.setItem(META_KEY, JSON.stringify(meta));
      if (window.RuahWorkspaceSync?.pushAllLocalToCloud) {
        await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
      }
      return { queuedType: 'sourcing', label: `PC 워커 실시간 소싱 큐 등록 (${subject || '제철 상위 5개'})` };
    }

    // Case 2: Full Auto 3-Piece Production -> real PC Worker autoJobs queue!
    if (/완전자동|풀\s*자동|3종\s*제작/.test(cmdText) && subject.length >= 2) {
      if (!Array.isArray(meta.autoJobs)) meta.autoJobs = [];
      meta.autoJobs.unshift({
        id: `job_off_${Date.now().toString(36)}`,
        productName: subject,
        productBrand: '',
        productPrice: '',
        notes: `${scopeLabel} AI 에이전트 사무실 자연어 지시: ${cmdText}`,
        voice: 'auto',
        bizScope,
        status: 'queued',
        createdAt: nowIso,
        createdLabel: nowLbl,
        progressText: '사무실 지시 접수 → PC 워커 자동화 대기 중'
      });
      meta.autoJobs = meta.autoJobs.slice(0, 30);
      localStorage.setItem(META_KEY, JSON.stringify(meta));
      if (window.RuahWorkspaceSync?.pushAllLocalToCloud) {
        await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
      }
      return { queuedType: 'full_auto', label: `PC 워커 완전자동 3종 큐 등록 (${subject})` };
    }

    // Case 3: General task logged to workspace tasks & agentLogs
    if (!Array.isArray(meta.agentLogs)) meta.agentLogs = [];
    meta.agentLogs.unshift({
      id: `office_${Date.now().toString(36)}`,
      kind: 'office',
      status: 'done',
      summary: `${scopeLabel} 사무실 지시 → ${targetIds.map(id => actors.find(a => a.id === id)?.name || id).join(', ')}: ${cmdText}`,
      at: nowLbl,
      iso: nowIso
    });
    meta.agentLogs = meta.agentLogs.slice(0, 80);
    localStorage.setItem(META_KEY, JSON.stringify(meta));
    if (window.RuahWorkspaceSync?.pushAllLocalToCloud) {
      window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
    }
    return { queuedType: 'office_dispatch', label: '담당 직원 배정 및 작업 기록 완료' };
  }

  async function executeOfficeCommand(cmdText, forcedActorId = null, bypassApproval = false) {
    const clean = String(cmdText || '').trim();
    if (!clean) return;

    if (!bypassApproval) {
      const gateReason = needsPreApproval(clean);
      if (gateReason) {
        pendingApprovalAction = { cmdText: clean, forcedActorId };
        $('#approval-reason').textContent = gateReason;
        $('#approval-cmd-preview').textContent = `[${bizScope === 'dephos' ? 'De Phos 외부 제휴' : '밥상충전소'}] ${clean}`;
        $('#approval-modal').classList.remove('hidden');
        return;
      }
    }

    const targetIds = detectTargetStaffIds(clean, forcedActorId);
    const targetActors = targetIds.map(id => actors.find(a => a.id === id)).filter(Boolean);
    const scopeTag = bizScope === 'dephos' ? 'De Phos 제휴' : '밥상충전소';

    // Step 1: Babi receives instruction at central console
    speakBabi(`접수 완료! ${targetActors.map(a => a.name).join('·')} 배정할게요`, 5.5);
    pushOfficeReport('총괄 바비', `[${scopeTag}] "${clean}" 접수 → ${targetActors.map(a => a.name).join(', ')} 배정`, 'info');

    // Enqueue real Firebase/PC Worker job if applicable
    const queueRes = await enqueueRealWorkStudioJob(clean, targetIds);
    showToast(`바비 접수 완료: ${queueRes.label}`);

    // Step 2: Animate glowing path + staff answering + walking to desk -> working -> QA handoff -> Babi report!
    const primary = targetActors[0];
    const qaActor = actors.find(a => a.id === 'qa');

    targetActors.forEach((actor, idx) => {
      emitFloorPulse(babiActor.nx, babiActor.ny, actor.deskNx, actor.deskNy, actor.color);
      setActorBehavior(actor, 'receiving', {
        taskText: `[${scopeTag}] ${clean}`,
        bubble: '네! 바로 자리로 이동하겠습니다',
        bubbleTone: 'info',
        durationSec: 16
      });

      const workTimer = setTimeout(() => {
        setActorBehavior(actor, 'working', {
          taskText: `[${scopeTag}] ${clean} 작업 진행 중`,
          bubble: `${actor.short} 작업 진행 중…`,
          bubbleTone: 'work',
          durationSec: 14
        });
      }, 2200 + idx * 450);
      demoTimers.push(workTimer);
    });

    // If it's a non-worker office dispatch, animate full cycle (collaborate with QA -> report to Babi -> rest)
    if (queueRes.queuedType === 'office_dispatch' && primary) {
      const tCollab = setTimeout(() => {
        if (qaActor && primary.id !== 'qa') {
          emitFloorPulse(primary.deskNx, primary.deskNy, qaActor.deskNx, qaActor.deskNy, primary.color);
          setActorBehavior(primary, 'collaborating', {
            taskText: '검수 부장에게 초안 전달 중',
            bubble: '검수 부장님, 결과물 전달드려요 📄',
            bubbleTone: 'info',
            targetNx: qaActor.deskNx * 0.85,
            targetNy: qaActor.deskNy * 0.85,
            carryingDoc: true,
            collabPartnerId: 'qa',
            durationSec: 6
          });
          setActorBehavior(qaActor, 'working', {
            taskText: `${primary.name} 결과물 교차 검수 중`,
            bubble: '기준·팩트 교차 검수 중 🔍',
            bubbleTone: 'work',
            durationSec: 6
          });
        }
      }, 7200);

      const tDone = setTimeout(() => {
        emitFloorPulse(primary.deskNx, primary.deskNy, babiActor.nx, babiActor.ny, '#34d399');
        setActorBehavior(primary, 'completed', {
          taskText: '총괄 바비에게 완료 보고',
          bubble: '보고 완료! 확인 부탁드려요 ✅',
          bubbleTone: 'ok',
          durationSec: 5
        });
        speakBabi(`${primary.name} 보고 확인! 대표님께 올려드렸습니다 ✅`, 6);
        pushOfficeReport(primary.name, `"${clean}" 1차 작업 및 검수 전달 완료`, 'ok');
      }, 12500);

      demoTimers.push(tCollab, tDone);
    }

    renderSidePanel();
  }

  /* ── Choreographed Multi-Agent Showcase Demo ────────────── */
  function clearDemoTimers() {
    demoTimers.forEach(t => clearTimeout(t));
    demoTimers = [];
  }

  function runChoreographedDemo() {
    clearDemoTimers();
    const byId = id => actors.find(a => a.id === id);
    const scopeTag = bizScope === 'dephos' ? 'De Phos 제휴 상품' : '제주 감귤 신상품';

    speakBabi(`전체 팀 호출! ${scopeTag} 풀 파이프라인 시작합니다!`, 5);
    pushOfficeReport('총괄 바비', `[시연] ${scopeTag} 전 부서 협업 파이프라인 개시`, 'info');
    showToast('🎬 AI 에이전트 8인 협업 시연을 시작합니다!');

    // T+0s: Research & Sourcing receive
    ['research', 'sourcing'].forEach(id => {
      const a = byId(id);
      emitFloorPulse(0, 0, a.deskNx, a.deskNy, a.color);
      setActorBehavior(a, 'receiving', { taskText: `${scopeTag} 트렌드·공급처 조사`, bubble: '네, 바로 조사하겠습니다!', durationSec: 9 });
    });

    // T+2.2s: Research & Sourcing working; Detail & Design called
    demoTimers.push(setTimeout(() => {
      setActorBehavior(byId('research'), 'working', { taskText: '키워드·이미지 분석 중', bubble: '검색량·후기 분석 중 📊', bubbleTone: 'work', durationSec: 7 });
      setActorBehavior(byId('sourcing'), 'working', { taskText: 'NAVER API HUB 공급처 검증', bubble: '산지 생산자 검증 중 🔎', bubbleTone: 'work', durationSec: 7 });
    }, 2200));

    // T+5.5s: Sourcing hands over to Detail -> Detail & Design & Blog start working
    demoTimers.push(setTimeout(() => {
      const src = byId('sourcing'), det = byId('detail'), des = byId('design'), blg = byId('blog');
      emitFloorPulse(src.deskNx, src.deskNy, det.deskNx, det.deskNy, src.color);
      setActorBehavior(src, 'collaborating', { taskText: '상세 과장에게 검증 자료 전달', bubble: '원물 검증서 전달드려요 📄', targetNx: det.deskNx * 0.86, targetNy: det.deskNy * 0.86, carryingDoc: true, durationSec: 4.5 });
      [det, des, blg].forEach(a => {
        emitFloorPulse(0, 0, a.deskNx, a.deskNy, a.color);
        setActorBehavior(a, 'working', { taskText: `${scopeTag} 콘텐츠 제작`, bubble: `${a.short} 작업 중 ✨`, bubbleTone: 'work', durationSec: 9 });
      });
    }, 5500));

    // T+9.5s: Video Script -> Video Director collaboration + Blog finishes
    demoTimers.push(setTimeout(() => {
      const vs = byId('video_script'), vd = byId('video_dir'), qa = byId('qa');
      emitFloorPulse(0, 0, vs.deskNx, vs.deskNy, vs.color);
      setActorBehavior(vs, 'collaborating', { taskText: '영상 부장에게 드라마 4컷 대본 전달', bubble: '드라마 4컷 대본 넘길게요 🎬', targetNx: vd.deskNx * 0.86, targetNy: vd.deskNy * 0.86, carryingDoc: true, durationSec: 5 });
      setActorBehavior(vd, 'working', { taskText: '6초×4컷 실사 영상 렌더링', bubble: '실사 9:16 촬영·합성 중 🎥', bubbleTone: 'work', durationSec: 7 });
      setActorBehavior(qa, 'working', { taskText: '상세·블로그·영상 교차 검수', bubble: '최종 품질 교차 검수 중 🔍', bubbleTone: 'work', durationSec: 8 });
      pushOfficeReport('자동화 Gemini', '리서치 → 상세·디자인·블로그 → 영상 → 검수 부장 단계 전환', 'info');
    }, 9500));

    // T+15s: QA reports completion to Babi!
    demoTimers.push(setTimeout(() => {
      const qa = byId('qa');
      emitFloorPulse(qa.deskNx, qa.deskNy, 0, 0, '#34d399');
      setActorBehavior(qa, 'completed', { taskText: '검수 통과 · 총괄 바비에게 보고', bubble: '전 항목 검수 통과! 승인 대기 등록 ✅', bubbleTone: 'ok', durationSec: 5 });
      speakBabi('전 부서 완료! 대표님 최종 검수실에 올려드렸습니다 ✅', 6);
      pushOfficeReport('검수 부장', `${scopeTag} 상세·블로그·영상 검수 통과 → 대표님 승인 대기`, 'ok');
    }, 15000));
  }

  /* ── Physics & Autonomous Lounge Animation Loop ─────────── */
  function updateActors(dt) {
    // Smooth mouse parallax interpolation
    smoothMouseX += (targetMouseX - smoothMouseX) * Math.min(1, dt * 4.5);
    smoothMouseY += (targetMouseY - smoothMouseY) * Math.min(1, dt * 4.5);

    // Occasional shooting star in space background
    if (!shootingStar && Math.random() < dt * 0.12) {
      shootingStar = {
        x: Math.random() * 0.8 + 0.1,
        y: Math.random() * 0.35 + 0.05,
        vx: (Math.random() < 0.5 ? 1 : -1) * (0.28 + Math.random() * 0.2),
        vy: 0.14 + Math.random() * 0.12,
        life: 0,
        maxLife: 0.9
      };
    }
    if (shootingStar) {
      shootingStar.x += shootingStar.vx * dt;
      shootingStar.y += shootingStar.vy * dt;
      shootingStar.life += dt;
      if (shootingStar.life >= shootingStar.maxLife) shootingStar = null;
    }

    // Floor pulses
    for (let i = floorPulses.length - 1; i >= 0; i--) {
      floorPulses[i].t += dt * floorPulses[i].speed;
      if (floorPulses[i].t >= 1) floorPulses.splice(i, 1);
    }

    if (babiActor.pulseStrength > 0) {
      babiActor.pulseStrength = Math.max(0, babiActor.pulseStrength - dt * 0.5);
    }

    // Update each staff actor
    actors.forEach((a, idx) => {
      // Return to idle gracefully after temporary override ends
      if (a.manualOverrideUntil > 0 && animTime >= a.manualOverrideUntil) {
        a.manualOverrideUntil = 0;
        if (a.state !== 'idle') {
          setActorBehavior(a, 'idle', { taskText: '라운지에서 휴식 · 대기 중' });
        }
      }

      // Autonomous cozy lounge behaviors when idle
      if (a.state === 'idle' && animTime >= a.nextIdleMoveAt) {
        a.nextIdleMoveAt = animTime + 5 + Math.random() * 7;
        const roll = Math.random();
        if (roll < 0.36) {
          // Stroll to a nearby lounge / shelf / meeting spot
          const spot = getLoungeSpot(Math.floor(Math.random() * 8));
          a.targetNx = spot.nx + (Math.random() - 0.5) * 0.09;
          a.targetNy = spot.ny + (Math.random() - 0.5) * 0.07;
          a.idleAction = 'stroll';
        } else if (roll < 0.68) {
          a.idleAction = 'coffee';
          if (Math.random() < 0.35) {
            a.bubble = IDLE_BUBBLES[idx % IDLE_BUBBLES.length];
            a.bubbleTone = 'info';
            a.bubbleUntil = animTime + 3.2;
          }
        } else {
          a.idleAction = 'stretch';
        }
      }

      // Smooth movement toward target
      const dx = a.targetNx - a.nx;
      const dy = a.targetNy - a.ny;
      const dist = Math.hypot(dx, dy);
      const speed = a.state === 'idle' ? 0.16 : 0.42;
      if (dist > 0.008) {
        const step = Math.min(dist, speed * dt);
        a.nx += (dx / dist) * step;
        a.ny += (dy / dist) * step;
        a.facing = dx >= 0 ? 1 : -1;
        a.walkPhase += dt * (a.state === 'idle' ? 7 : 12);
        a.isWalking = true;
      } else {
        a.isWalking = false;
      }
    });
  }

  /* ── Canvas Drawing Engine ──────────────────────────────── */
  function drawSpaceBackground() {
    // Deep cosmic gradient
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.85);
    bg.addColorStop(0, '#0d1a38');
    bg.addColorStop(0.5, '#070f23');
    bg.addColorStop(1, '#03060f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const px = parallaxEnabled ? smoothMouseX : 0;
    const py = parallaxEnabled ? smoothMouseY : 0;

    // Drifting Nebula layers
    nebulae.forEach((n, idx) => {
      const driftX = Math.sin(animTime * 0.12 + idx * 2) * 18;
      const driftY = Math.cos(animTime * 0.1 + idx) * 12;
      const x = n.x * W - px * 65 * n.depth + driftX;
      const y = n.y * H - py * 45 * n.depth + driftY;
      const r = Math.max(W, H) * n.r;
      const g = ctx.createRadialGradient(x, y, 10, x, y, r);
      g.addColorStop(0, n.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });

    // 3-depth parallax stars (wrapping seamlessly for endless space travel feel!)
    const travelDrift = parallaxEnabled ? animTime * 0.004 : 0;
    stars.forEach(s => {
      const sx = (((s.x + travelDrift * (s.depth / 58)) % 1) * W - px * s.depth + W * 2) % W;
      const sy = ((s.y * H - py * s.depth * 0.75) + H * 2) % H;
      const alpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(animTime * s.twinkleSpeed + s.twinklePhase));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.hue;
      ctx.beginPath();
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Shooting star
    if (shootingStar) {
      const p = shootingStar.life / shootingStar.maxLife;
      const alpha = Math.sin(p * Math.PI) * 0.85;
      const x1 = shootingStar.x * W;
      const y1 = shootingStar.y * H;
      const x2 = x1 - shootingStar.vx * 110;
      const y2 = y1 - shootingStar.vy * 110;
      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, `rgba(186, 230, 253, ${alpha})`);
      grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  function drawStarshipOfficeDeck(deck) {
    const { cx, cy, rx, ry } = deck;

    // Outer viewport cockpit glass ribs (subtle starship window arcs behind deck)
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - ry * 0.06, rx * 1.15, ry * 1.12, 0, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();

    // Soft under-glow below floating circular office platform
    const underGlow = ctx.createRadialGradient(cx, cy + ry * 0.18, ry * 0.2, cx, cy + ry * 0.15, rx * 1.08);
    underGlow.addColorStop(0, 'rgba(16, 185, 129, 0.18)');
    underGlow.addColorStop(0.6, 'rgba(14, 165, 233, 0.09)');
    underGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = underGlow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 16, rx * 1.08, ry * 1.06, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D platform rim thickness
    ctx.fillStyle = '#0c182e';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 14, rx * 1.01, ry * 1.01, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main circular deck surface
    const floorGrad = ctx.createRadialGradient(cx, cy - ry * 0.15, 20, cx, cy, rx);
    floorGrad.addColorStop(0, '#162847');
    floorGrad.addColorStop(0.55, '#0f1d36');
    floorGrad.addColorStop(1, '#091224');
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Neon rim border
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Concentric orbital rings on floor
    [0.28, 0.62, 0.90].forEach((rMul, idx) => {
      ctx.strokeStyle = idx === 0 ? 'rgba(52, 211, 153, 0.34)' : 'rgba(94, 234, 212, 0.12)';
      ctx.lineWidth = idx === 0 ? 1.8 : 1;
      ctx.setLineDash(idx === 1 ? [6, 6] : []);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * rMul, ry * rMul, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Glowing floor pathways from Central Babi Hub -> Each of 8 Staff Desks
    const hub = deckToScreen(babiActor.nx, babiActor.ny, deck);
    actors.forEach(a => {
      const deskPt = deckToScreen(a.deskNx, a.deskNy, deck);
      const isActive = a.state === 'working' || a.state === 'receiving' || a.state === 'collaborating';
      ctx.strokeStyle = isActive ? a.color : 'rgba(56, 189, 248, 0.18)';
      ctx.lineWidth = isActive ? 2.6 : 1.3;
      ctx.globalAlpha = isActive ? 0.78 : 0.55;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(deskPt.x, deskPt.y);
      ctx.stroke();

      // Traveling energy dot when actively working
      if (isActive) {
        const t = (animTime * 0.55 + (actors.indexOf(a) * 0.17)) % 1;
        const px = hub.x + (deskPt.x - hub.x) * t;
        const py = hub.y + (deskPt.y - hub.y) * t;
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;

    // One-shot dispatch pulses along floor
    floorPulses.forEach(p => {
      const a = deckToScreen(p.fromNx, p.fromNy, deck);
      const b = deckToScreen(p.toNx, p.toNy, deck);
      const x = a.x + (b.x - a.x) * p.t;
      const y = a.y + (b.y - a.y) * p.t;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    });

    ctx.restore();
  }

  function drawZoneFurniture(deck) {
    // 1. 휴식 라운지 (소파 · 커피머신) — Lower-Left
    const lPos = deckToScreen(-0.46, 0.48, deck);
    ctx.save();
    // Cozy lounge rug
    ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(lPos.x, lPos.y, 74, 34, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sofa
    ctx.fillStyle = '#1e3a5f';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.2;
    roundRect(ctx, lPos.x - 42, lPos.y - 20, 56, 18, 6);
    ctx.fill();
    ctx.stroke();
    // Coffee bar & rising steam
    ctx.fillStyle = '#334155';
    roundRect(ctx, lPos.x + 24, lPos.y - 16, 22, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(lPos.x + 31, lPos.y - 12, 8, 5);
    // Gentle steam puffs
    const steamY = (animTime * 14) % 12;
    ctx.strokeStyle = `rgba(226, 232, 240, ${0.45 * (1 - steamY / 12)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lPos.x + 35, lPos.y - 18 - steamY);
    ctx.quadraticCurveTo(lPos.x + 39, lPos.y - 23 - steamY, lPos.x + 34, lPos.y - 27 - steamY);
    ctx.stroke();
    drawZoneLabel(lPos.x, lPos.y + 26, '☕ 휴식 라운지');

    // 2. 회의 테이블 — Upper-Right
    const mPos = deckToScreen(0.45, -0.44, deck);
    ctx.fillStyle = 'rgba(139, 92, 246, 0.18)';
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(mPos.x, mPos.y, 34, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawZoneLabel(mPos.x, mPos.y + 24, '📋 회의 테이블');

    // 3. 밥상충전소 상품 진열 선반 — Upper-Left
    const sPos = deckToScreen(-0.48, -0.44, deck);
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = bizScope === 'dephos' ? 'rgba(192, 132, 252, 0.65)' : 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = 1.3;
    roundRect(ctx, sPos.x - 36, sPos.y - 18, 72, 24, 5);
    ctx.fill();
    ctx.stroke();
    // Tiny colorful product items on shelf (감귤·유정란·고구마·과메기)
    ['#fb923c', '#facc15', '#a855f7', '#38bdf8', '#4ade80'].forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sPos.x - 24 + i * 12, sPos.y - 6, 4, 0, Math.PI * 2);
      ctx.fill();
    });
    drawZoneLabel(sPos.x, sPos.y + 18, bizScope === 'dephos' ? '🛍️ De Phos 제휴 선반' : '🍊 밥상충전소 진열대');

    // 4. 개발·PC 워커 도크 (안티) — Lower-Right
    const aPos = deckToScreen(0.46, 0.46, deck);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = workerOnline ? 'rgba(52, 211, 153, 0.7)' : 'rgba(251, 191, 36, 0.5)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, aPos.x - 38, aPos.y - 16, 76, 26, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = workerOnline ? '#34d399' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(aPos.x - 26, aPos.y - 3, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 10px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('개발 · 안티', aPos.x - 17, aPos.y);
    drawZoneLabel(aPos.x, aPos.y + 22, workerOnline ? '⚙️ PC 워커 온라인' : '⚙️ PC 워커 대기');
    ctx.restore();
  }

  function drawZoneLabel(x, y, text) {
    ctx.save();
    ctx.font = '600 10px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawCentralBabiHub(deck) {
    const pos = deckToScreen(babiActor.nx, babiActor.ny, deck);
    babiActor.screenX = pos.x;
    babiActor.screenY = pos.y;

    ctx.save();
    // Pulsing holographic bridge ring
    const pulseR = 48 + Math.sin(animTime * 2.5) * 3 + babiActor.pulseStrength * 14;
    ctx.strokeStyle = `rgba(52, 211, 153, ${0.35 + babiActor.pulseStrength * 0.45})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 6, pulseR, pulseR * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Central circular console desk
    const cg = ctx.createRadialGradient(pos.x, pos.y - 2, 6, pos.x, pos.y + 4, 42);
    cg.addColorStop(0, '#134e4a');
    cg.addColorStop(1, '#0f172a');
    ctx.fillStyle = cg;
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + 6, 40, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Draw Babi sprite right behind/at the central holo-console
    drawCharacterSprite(pos.x, pos.y - 4, {
      hair: babiActor.hair,
      outfit: babiActor.outfit,
      accent: '#34d399',
      isWalking: false,
      isTyping: true,
      walkPhase: animTime * 4,
      state: 'working',
      scale: 1.12
    });

    // Label plate
    ctx.fillStyle = 'rgba(5, 15, 32, 0.88)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
    ctx.lineWidth = 1;
    roundRect(ctx, pos.x - 42, pos.y + 18, 84, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '700 10.5px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ 총괄 바비', pos.x, pos.y + 30.5);

    // Speech bubble
    if (babiActor.bubble && animTime < babiActor.bubbleUntil) {
      drawSpeechBubble(pos.x, pos.y - 46, babiActor.bubble, 'ok');
    }
    ctx.restore();
  }

  function drawStaffDesk(actor, deck) {
    const pt = deckToScreen(actor.deskNx, actor.deskNy, deck);
    actor.deskScreenX = pt.x;
    actor.deskScreenY = pt.y;
    const isWorking = actor.state === 'working';
    const isBlocked = actor.state === 'blocked';
    const isSelected = selectedAgentId === actor.id;

    ctx.save();
    // Desk glow halo if active or selected
    if (isWorking || isBlocked || isSelected) {
      ctx.strokeStyle = isBlocked ? 'rgba(244, 63, 94, 0.85)' : actor.color;
      ctx.lineWidth = isSelected ? 2.4 : 1.5;
      ctx.globalAlpha = 0.65 + 0.25 * Math.sin(animTime * 4);
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y + 5, 34, 19, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Isometric desk top
    ctx.fillStyle = '#162542';
    ctx.strokeStyle = isBlocked ? '#f43f5e' : isWorking ? actor.color : 'rgba(148, 163, 184, 0.38)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, pt.x - 24, pt.y - 7, 48, 22, 6);
    ctx.fill();
    ctx.stroke();

    // Monitor on desk
    ctx.fillStyle = isWorking ? actor.color : '#1e293b';
    ctx.globalAlpha = isWorking ? 0.88 : 0.7;
    roundRect(ctx, pt.x - 11, pt.y - 16, 22, 11, 2.5);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (isWorking) {
      // Animated monitor scanlines
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      const w1 = 6 + ((animTime * 18 + actor.angleDeg) % 10);
      ctx.fillRect(pt.x - 8, pt.y - 13, w1, 2);
      ctx.fillRect(pt.x - 8, pt.y - 9, 12, 2);
    }

    // Status LED dot on desk corner
    ctx.fillStyle = isBlocked ? '#f43f5e' : isWorking ? '#34d399' : '#64748b';
    ctx.beginPath();
    ctx.arc(pt.x + 18, pt.y - 2, 3, 0, Math.PI * 2);
    ctx.fill();

    // Nameplate below desk
    ctx.fillStyle = 'rgba(7, 15, 32, 0.85)';
    roundRect(ctx, pt.x - 36, pt.y + 18, 72, 16, 8);
    ctx.fill();
    ctx.fillStyle = isWorking ? '#ffffff' : '#cbd5e1';
    ctx.font = '600 10px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(actor.name, pt.x, pt.y + 29.5);
    ctx.restore();
  }

  function drawCharacterSprite(x, y, opts) {
    const scale = opts.scale || 1;
    const bob = opts.isWalking ? Math.abs(Math.sin(opts.walkPhase)) * -3.5 : Math.sin(animTime * 2.4 + x) * 0.9;
    const py = y + bob;

    ctx.save();
    ctx.translate(x, py);
    ctx.scale(scale, scale);

    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 14 - bob, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Legs (animated walk swing)
    const legSwing = opts.isWalking ? Math.sin(opts.walkPhase) * 4 : 0;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-3, 7);
    ctx.lineTo(-3 - legSwing, 13);
    ctx.moveTo(3, 7);
    ctx.lineTo(3 + legSwing, 13);
    ctx.stroke();

    // Body / jacket
    ctx.fillStyle = opts.outfit || '#0284c7';
    roundRect(ctx, -7.5, -5, 15, 13, 4.5);
    ctx.fill();
    // Subtle collar accent
    ctx.fillStyle = opts.accent || '#38bdf8';
    ctx.fillRect(-3, -4, 6, 3);

    // Arms (typing / blocked hands-up / stretch / coffee / carrying doc)
    ctx.strokeStyle = opts.outfit || '#0284c7';
    ctx.lineWidth = 3;
    if (opts.state === 'blocked' || opts.idleAction === 'stretch') {
      // Both hands raised!
      ctx.beginPath();
      ctx.moveTo(-7, -2); ctx.lineTo(-12, -12);
      ctx.moveTo(7, -2); ctx.lineTo(12, -12);
      ctx.stroke();
    } else if (opts.isTyping) {
      const typ = Math.sin(animTime * 18) * 1.6;
      ctx.beginPath();
      ctx.moveTo(-7, -1); ctx.lineTo(-10, 3 + typ);
      ctx.moveTo(7, -1); ctx.lineTo(10, 3 - typ);
      ctx.stroke();
    } else {
      const armSwing = opts.isWalking ? -legSwing : 0;
      ctx.beginPath();
      ctx.moveTo(-7, -1); ctx.lineTo(-10, 5 + armSwing * 0.6);
      ctx.moveTo(7, -1); ctx.lineTo(10, 5 - armSwing * 0.6);
      ctx.stroke();
    }

    // Coffee cup when relaxing in lounge
    if (opts.state === 'idle' && !opts.isWalking && opts.idleAction === 'coffee') {
      ctx.fillStyle = '#f8fafc';
      roundRect(ctx, 8, 1, 5, 6, 1.5);
      ctx.fill();
      ctx.fillStyle = '#92400e';
      ctx.fillRect(8.5, 1.5, 4, 2);
    }

    // Glowing document when collaborating!
    if (opts.carryingDoc) {
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1;
      roundRect(ctx, 7, -3, 8, 10, 1.5);
      ctx.fill();
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -12, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // Hair cap
    ctx.fillStyle = opts.hair || '#1e293b';
    ctx.beginPath();
    ctx.arc(0, -13.5, 7.5, Math.PI, Math.PI * 2);
    ctx.fill();

    // Cute eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-2.5, -11.5, 1.1, 0, Math.PI * 2);
    ctx.arc(2.5, -11.5, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Red pulsing beacon when blocked
    if (opts.state === 'blocked') {
      const r = 4 + Math.sin(animTime * 8) * 1.5;
      ctx.fillStyle = '#f43f5e';
      ctx.shadowColor = '#f43f5e';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, -25, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  function drawSpeechBubble(x, y, text, tone = 'info') {
    const label = String(text || '').slice(0, 30);
    if (!label) return;
    ctx.save();
    ctx.font = '600 10.5px "Noto Sans KR", sans-serif';
    const tw = ctx.measureText(label).width;
    const bw = Math.min(220, tw + 18);
    const bh = 22;
    const bx = Math.max(12, Math.min(W - bw - 12, x - bw / 2));
    const by = Math.max(58, y - bh);

    ctx.fillStyle = tone === 'err' ? 'rgba(136, 19, 55, 0.94)'
      : tone === 'ok' ? 'rgba(6, 78, 59, 0.94)'
      : tone === 'work' ? 'rgba(12, 42, 74, 0.94)'
      : 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = tone === 'err' ? '#fb7185'
      : tone === 'ok' ? '#34d399'
      : tone === 'work' ? '#38bdf8'
      : 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, bx, by, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + bw / 2, by + 14.5);
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function renderScene() {
    drawSpaceBackground();
    const deck = getDeckTransform();
    drawStarshipOfficeDeck(deck);
    drawZoneFurniture(deck);

    // Draw all 8 desks first
    actors.forEach(a => drawStaffDesk(a, deck));

    // Draw Central Babi Hub + all 8 actors depth-sorted by Y for clean 2D isometric overlap!
    const drawables = [
      { y: deckToScreen(babiActor.nx, babiActor.ny, deck).y, draw: () => drawCentralBabiHub(deck) },
      ...actors.map(a => {
        const pt = deckToScreen(a.nx, a.ny, deck);
        a.screenX = pt.x;
        a.screenY = pt.y;
        return {
          y: pt.y,
          draw: () => {
            const atDeskWorking = a.state === 'working' && !a.isWalking;
            drawCharacterSprite(pt.x, pt.y - 6, {
              hair: a.hair,
              outfit: a.outfit,
              accent: a.color,
              isWalking: a.isWalking,
              isTyping: atDeskWorking,
              walkPhase: a.walkPhase,
              state: a.state,
              idleAction: a.idleAction,
              carryingDoc: a.carryingDoc,
              scale: selectedAgentId === a.id ? 1.15 : 1.0
            });
            // Small floating badge when away from desk so you always know who's strolling!
            if (Math.hypot(a.nx - a.deskNx, a.ny - a.deskNy) > 0.14) {
              ctx.save();
              ctx.font = '600 9.5px "Noto Sans KR", sans-serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = a.color;
              ctx.fillText(a.short, pt.x, pt.y + 18);
              ctx.restore();
            }
          }
        };
      })
    ];

    drawables.sort((a, b) => a.y - b.y).forEach(d => d.draw());

    // Draw speech bubbles on top of every character
    actors.forEach(a => {
      if (a.bubble && animTime < a.bubbleUntil) {
        drawSpeechBubble(a.screenX, a.screenY - 30, a.bubble, a.bubbleTone);
      }
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000));
    lastFrameTs = now;
    if (!document.hidden) {
      animTime += dt;
      updateActors(dt);
      renderScene();
    }
    requestAnimationFrame(loop);
  }

  /* ── Canvas Sizing & Hit Testing ────────────────────────── */
  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    W = Math.max(320, Math.round(rect.width));
    H = Math.max(320, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function hitTestActor(clickX, clickY) {
    // Check Babi first
    if (Math.hypot(clickX - babiActor.screenX, clickY - babiActor.screenY) < 42) {
      return babiActor;
    }
    // Check 8 staff sprites or their desks
    let best = null;
    let bestDist = 42;
    for (const a of actors) {
      const dSprite = Math.hypot(clickX - a.screenX, clickY - (a.screenY - 8));
      const dDesk = Math.hypot(clickX - a.deskScreenX, clickY - a.deskScreenY);
      const d = Math.min(dSprite, dDesk);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    return best;
  }

  function refreshPopover() {
    const pop = $('#agent-popover');
    if (!pop || !selectedAgentId) return;
    const target = selectedAgentId === 'babi' ? babiActor : actors.find(a => a.id === selectedAgentId);
    if (!target) return;

    $('#pop-avatar').textContent = target.short.slice(0, 1);
    $('#pop-avatar').style.borderColor = target.color || '#34d399';
    $('#pop-name').textContent = target.name;
    $('#pop-tier').textContent = target.tierLabel;
    $('#pop-engine').textContent = target.engine;
    $('#pop-module-link').href = target.moduleUrl;
    $('#pop-module-link').textContent = `${target.moduleLabel} ↗`;

    const stMap = {
      idle: '대기 / 라운지 휴식',
      receiving: '지시 접수 · 이동 중',
      working: '책상 작업 진행 중',
      collaborating: '동료와 협업 · 전달 중',
      completed: '완료 · 총괄 보고 중',
      blocked: '막힘 · 대표님 확인 필요'
    };
    const st = target.id === 'babi' ? '중앙 콘솔 총괄 중' : (stMap[target.state] || '대기 중');
    $('#pop-state-badge').textContent = st;
    $('#pop-task').textContent = target.id === 'babi'
      ? (babiActor.bubble || '대표님 지시를 접수해 8인 직원에게 배정하고 결과를 보고합니다.')
      : (target.taskText || '라운지에서 대기 중입니다.');
  }

  function openPopoverFor(target) {
    selectedAgentId = target.id;
    refreshPopover();
    const pop = $('#agent-popover');
    if (!pop) return;
    const left = Math.max(12, Math.min(W - 332, target.screenX + 24));
    const top = Math.max(66, Math.min(H - 290, target.screenY - 80));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.classList.remove('hidden');
    $('#pop-direct-input')?.focus();
  }

  /* ── Voice Input (Korean Web Speech API) ────────────────── */
  let recognition = null;
  let isListening = false;

  function toggleVoiceCommand() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showToast('이 브라우저는 음성 인식을 지원하지 않습니다. 크롬/엣지에서 사용해 주세요.');
      return;
    }
    if (isListening && recognition) {
      recognition.stop();
      return;
    }
    recognition = new SR();
    recognition.lang = 'ko-KR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => {
      isListening = true;
      $('#office-voice-btn')?.classList.add('bg-rose-500/30', 'border-rose-400', 'text-rose-200');
      $('#office-voice-icon').textContent = 'graphic_eq';
      showToast('🎤 말씀해 주세요! (예: "제주 감귤 소싱 조사해 줘")');
    };
    recognition.onresult = ev => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        $('#office-cmd-input').value = transcript;
        executeOfficeCommand(transcript);
      }
    };
    recognition.onerror = () => showToast('음성 인식이 취소되었거나 마이크 권한이 필요합니다.');
    recognition.onend = () => {
      isListening = false;
      $('#office-voice-btn')?.classList.remove('bg-rose-500/30', 'border-rose-400', 'text-rose-200');
      $('#office-voice-icon').textContent = 'mic';
    };
    recognition.start();
  }

  /* ── Event Bindings ─────────────────────────────────────── */
  function bindEvents() {
    window.addEventListener('resize', resizeCanvas);

    // Mouse & touch space parallax
    canvas.addEventListener('mousemove', e => {
      const rect = canvas.getBoundingClientRect();
      targetMouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetMouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    });
    canvas.addEventListener('mouseleave', () => {
      targetMouseX = 0;
      targetMouseY = 0;
    });
    canvas.addEventListener('click', e => {
      const rect = canvas.getBoundingClientRect();
      const hit = hitTestActor(e.clientX - rect.left, e.clientY - rect.top);
      if (hit) openPopoverFor(hit);
      else {
        selectedAgentId = null;
        $('#agent-popover')?.classList.add('hidden');
      }
    });

    // Mobile sidebar toggle
    $('#mobile-nav-btn')?.addEventListener('click', () => {
      const sb = $('#office-sidebar');
      if (!sb) return;
      const hidden = sb.classList.contains('hidden');
      sb.classList.toggle('hidden', !hidden);
      sb.classList.toggle('flex', hidden);
      sb.classList.toggle('fixed', hidden);
      sb.classList.toggle('inset-y-0', hidden);
      sb.classList.toggle('left-0', hidden);
    });

    // Parallax ON/OFF toggle
    $('#toggle-parallax-btn')?.addEventListener('click', () => {
      parallaxEnabled = !parallaxEnabled;
      $('#parallax-btn-label').textContent = parallaxEnabled ? '우주 시차 ON' : '우주 시차 OFF';
      $('#toggle-parallax-btn').setAttribute('aria-pressed', String(parallaxEnabled));
      if (!parallaxEnabled) { targetMouseX = 0; targetMouseY = 0; }
    });

    // Slim sidepanel toggle
    $('#toggle-sidepanel-btn')?.addEventListener('click', () => {
      const p = $('#office-sidepanel');
      if (!p) return;
      p.classList.toggle('translate-x-[120%]');
    });

    // Panel tabs
    document.querySelectorAll('.panel-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activePanelTab = btn.dataset.panelTab;
        document.querySelectorAll('.panel-tab-btn').forEach(b => {
          const on = b.dataset.panelTab === activePanelTab;
          b.className = on
            ? 'panel-tab-btn py-1 rounded-md bg-cyan-500/25 text-cyan-200 font-semibold'
            : 'panel-tab-btn py-1 rounded-md text-slate-400 hover:text-slate-200';
        });
        $('#panel-active').classList.toggle('hidden', activePanelTab !== 'active');
        $('#panel-approvals').classList.toggle('hidden', activePanelTab !== 'approvals');
        $('#panel-reports').classList.toggle('hidden', activePanelTab !== 'reports');
      });
    });

    // Clicking an item in panel focuses that staff member
    $('#panel-active')?.addEventListener('click', e => {
      const card = e.target.closest('[data-focus-actor]');
      if (!card) return;
      const a = actors.find(x => x.id === card.dataset.focusActor);
      if (a) openPopoverFor(a);
    });

    // Business scope toggle (밥상충전소 vs De Phos 제휴)
    document.querySelectorAll('.biz-scope-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        bizScope = btn.dataset.bizScope === 'dephos' ? 'dephos' : 'babsang';
        document.querySelectorAll('.biz-scope-btn').forEach(b => {
          const on = b.dataset.bizScope === bizScope;
          b.className = on
            ? (bizScope === 'dephos'
                ? 'biz-scope-btn px-2.5 py-1 rounded-lg bg-violet-500/35 text-violet-200 text-[11px] font-semibold transition-colors'
                : 'biz-scope-btn px-2.5 py-1 rounded-lg bg-emerald-500/30 text-emerald-200 text-[11px] font-semibold transition-colors')
            : 'biz-scope-btn px-2.5 py-1 rounded-lg text-slate-400 hover:text-white text-[11px] font-semibold transition-colors';
        });
        showToast(bizScope === 'dephos'
          ? '외부 제휴(수수료) 프로젝트 모드 — De Phos로 전환했습니다.'
          : '자사 상품 모드 — 밥상충전소(기본)로 전환했습니다.');
      });
    });

    // Bottom command bar submit & voice
    $('#office-cmd-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const inp = $('#office-cmd-input');
      const cmd = (inp?.value || '').trim();
      if (!cmd) return;
      inp.value = '';
      executeOfficeCommand(cmd);
    });
    $('#office-voice-btn')?.addEventListener('click', toggleVoiceCommand);

    // Popover close & direct command submit
    $('#pop-close-btn')?.addEventListener('click', () => {
      selectedAgentId = null;
      $('#agent-popover')?.classList.add('hidden');
    });
    $('#pop-direct-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const inp = $('#pop-direct-input');
      const cmd = (inp?.value || '').trim();
      if (!cmd) return;
      inp.value = '';
      $('#agent-popover')?.classList.add('hidden');
      executeOfficeCommand(cmd, selectedAgentId);
    });

    // Pre-approval safety modal
    $('#approval-cancel-btn')?.addEventListener('click', () => {
      pendingApprovalAction = null;
      $('#approval-modal')?.classList.add('hidden');
      showToast('사전 승인 요청을 취소했습니다.');
    });
    $('#approval-confirm-btn')?.addEventListener('click', () => {
      const act = pendingApprovalAction;
      pendingApprovalAction = null;
      $('#approval-modal')?.classList.add('hidden');
      if (act) executeOfficeCommand(act.cmdText, act.forcedActorId, true);
    });

    // Choreographed demo button
    $('#demo-workflow-btn')?.addEventListener('click', runChoreographedDemo);
  }

  /* ── Boot ───────────────────────────────────────────────── */
  resizeCanvas();
  bindEvents();
  speakBabi('안녕하세요 대표님! 우주 관제 사무실 8인 대기 중입니다 ✨', 6);
  pushOfficeReport('총괄 바비', 'AI 에이전트 우주 관제 사무실 v2 가동 시작 (8인 직원 배치)', 'ok');
  applyLiveWorkspaceState();

  // Sync Firebase cloud state every 6 seconds so real jobs animate staff live!
  setInterval(() => {
    if (window.RuahWorkspaceSync?.pullCloudToLocal) {
      window.RuahWorkspaceSync.pullCloudToLocal().then(() => applyLiveWorkspaceState()).catch(() => applyLiveWorkspaceState());
    } else {
      applyLiveWorkspaceState();
    }
  }, 6000);

  requestAnimationFrame(loop);
})();
