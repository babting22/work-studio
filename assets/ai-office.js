/* ============================================================================
 * 밥상충전소 AI 에이전트 사무실 v2 (2.5D 일러스트 우주선 + SD 캐릭터 10인 + 창밖 성운 유영)
 * - 총괄: 바비(중앙 콘솔) · 개발/PC워커: 안티(개발실) · 자동화 순서: Gemini
 * - 8인 직원: 리서치 대리, 소싱 과장, 상세 과장, 디자인 과장, 블로그 과장,
 *            영상 과장(숏츠·롱폼 대본), 영상 부장(실사 영상), 검수 부장
 * ============================================================================ */
(() => {
  'use strict';

  const META_KEY = 'ruah_workspace_meta_v1';
  const REPORTS_STORAGE_KEY = 'ruah_office_reports_v1';
  const TG_AUTO_KEY = 'ruah_office_tg_report_v1';
  const $ = sel => document.querySelector(sel);

  /* ── 10 Character Roster Mapped Precisely onto 1600x1200 office-bg.jpg ── */
  const CHARACTER_DEFS = [
    {
      id: 'babi',
      name: '바비',
      fullName: '총괄 바비',
      rank: '총괄',
      tierLabel: '총괄 오케스트레이터',
      engine: '대표님 지시 접수 · 담당 배정 · 진행·막힘 보고',
      sprite: './assets/images/office/babi.png?v=20261228f',
      defaultWorkTask: '대표님 지시 접수 · 8인 팀원 업무 배정 조율 중',
      defaultIdleTask: '대기 중 · 중앙 콘솔에서 대표님 지시 대기 중',
      dotColor: '#facc15',
      homeX: 48.5, homeY: 46.8,
      seatFace: 'center',
      workIcon: '✨',
      loungeX: 48.5, loungeY: 46.8,
      meetingX: 50.0, meetingY: 44.0,
      moduleUrl: './review.html',
      moduleLabel: '관제·검수실',
      isHub: true,
      keywords: /바비|총괄|일정|보고/i
    },
    {
      id: 'anti',
      name: '안티',
      fullName: '개발 안티',
      rank: '개발',
      tierLabel: '개발 · PC 워커',
      engine: '워크스튜디오·오토커머스 코드 개발 · PC 무인 워커·자동 발행',
      sprite: './assets/images/office/anti.png',
      defaultWorkTask: 'PC 무인 워커·5채널 자동 발행 파이프라인 점검 중',
      defaultIdleTask: '대기 중 · 개발실에서 다음 코드 요청 대기 중',
      dotColor: '#38bdf8',
      homeX: 50.0, homeY: 81.2,
      seatFace: 'center',
      workIcon: '⚙️',
      loungeX: 46.5, loungeY: 78.5,
      meetingX: 45.0, meetingY: 58.0,
      moduleUrl: './review.html',
      moduleLabel: '5채널 자동 발행실',
      isDev: true,
      keywords: /안티|개발|코드|수정|워커|버그|배포|오류|에러|라우팅|기능\s*추가|화면\s*수정|버튼|연동|api|스크립트/i
    },
    {
      id: 'research',
      name: '리서치 대리',
      fullName: '리서치 대리',
      rank: '대리',
      tierLabel: '대리 · 경량 엔진',
      engine: 'Gemini Flash (이미지·키워드 분석·OCR·단순 분류)',
      sprite: './assets/images/office/research.png',
      defaultWorkTask: '제철 상품 키워드·경쟁사 리뷰 OCR 분석 중',
      defaultIdleTask: '대기 중 · 라운지에서 휴식 중',
      dotColor: '#facc15',
      homeX: 23.4, homeY: 43.2,
      seatFace: 'left',
      workIcon: '🔎',
      loungeX: 34.5, loungeY: 47.0,
      meetingX: 39.5, meetingY: 36.5,
      moduleUrl: './detail-builder.html',
      moduleLabel: '상세페이지 리서치',
      keywords: /리서치|자료\s*조사|시장\s*조사|키워드\s*조사|키워드\s*분석|ocr|문서\s*추출|분류|이미지\s*분석|경쟁사\s*조사/i
    },
    {
      id: 'sourcing',
      name: '소싱 과장',
      fullName: '소싱 과장',
      rank: '과장',
      tierLabel: '과장 · 중간 엔진',
      engine: '중간 모델 + NAVER API HUB · YouTube (상품 조사·후보 검증)',
      sprite: './assets/images/office/sourcing.png',
      defaultWorkTask: '제철 농수산물 입점 후보 10곳 조건 검증 중',
      defaultIdleTask: '대기 중 · 라운지에서 휴식 중',
      dotColor: '#34d399',
      homeX: 35.0, homeY: 32.5,
      seatFace: 'left',
      workIcon: '📦',
      loungeX: 40.5, loungeY: 36.5,
      meetingX: 45.0, meetingY: 30.5,
      moduleUrl: './sourcing.html',
      moduleLabel: '입점 후보 소싱',
      keywords: /소싱|입점|공급|업체|후보|재검증|네이버\s*트렌드|제철|도매|산지|제안서|상품\s*발굴/i
    },
    {
      id: 'detail',
      name: '상세 과장',
      fullName: '상세 과장',
      rank: '과장',
      tierLabel: '과장 · 중간 엔진',
      engine: 'Claude Sonnet (상세페이지 8섹션 카피·FAQ 초안)',
      sprite: './assets/images/office/detail.png',
      defaultWorkTask: '신상품 상세페이지 8섹션 카피·FAQ 초안 작성 중',
      defaultIdleTask: '대기 중 · 라운지에서 휴식 중',
      dotColor: '#4ade80',
      homeX: 79.8, homeY: 51.8,
      seatFace: 'right',
      workIcon: '⌨️',
      loungeX: 24.5, loungeY: 82.8,
      meetingX: 60.5, meetingY: 36.5,
      moduleUrl: './detail-builder.html',
      moduleLabel: '상세페이지 구성',
      keywords: /상세페이지|상세\s*페이지|상세\s*카피|상세|카피|faq|8섹션|오토커머스|상품\s*등록|스마트스토어/i
    },
    {
      id: 'design',
      name: '디자인 과장',
      fullName: '디자인 과장',
      rank: '과장',
      tierLabel: '과장 · 이미지 엔진',
      engine: 'Nano Banana (상세 화보·누끼 합성·상품 이미지 편집)',
      sprite: './assets/images/office/design.png',
      defaultWorkTask: '상세페이지 실사 화보 3장·누끼 합성 제작 중',
      defaultIdleTask: '대기 중 · 라운지에서 휴식 중',
      dotColor: '#2dd4bf',
      homeX: 74.8, homeY: 64.5,
      seatFace: 'right',
      workIcon: '🎨',
      loungeX: 22.8, loungeY: 74.8,
      meetingX: 63.5, meetingY: 46.0,
      moduleUrl: './detail-builder.html',
      moduleLabel: '상세 디자인 화보',
      keywords: /디자인|화보|누끼|배경\s*합성|이미지\s*생성|이미지\s*편집|썸네일|배너|카드뉴스|포스터|로고/i
    },
    {
      id: 'blog',
      name: '블로그 과장',
      fullName: '블로그 과장',
      rank: '과장',
      tierLabel: '과장 · 중간 엔진',
      engine: 'Claude Sonnet (네이버 SEO 장문 원고·스튜디오카드)',
      sprite: './assets/images/office/blog.png',
      defaultWorkTask: '네이버 SEO 블로그 원고·스튜디오카드 초안 작성 중',
      defaultIdleTask: '대기 중 · 라운지에서 휴식 중',
      dotColor: '#60a5fa',
      homeX: 23.0, homeY: 58.2,
      seatFace: 'left',
      workIcon: '📝',
      loungeX: 14.2, loungeY: 74.2,
      meetingX: 38.5, meetingY: 48.0,
      moduleUrl: './blog-generator.html',
      moduleLabel: '네이버 블로그 생성',
      keywords: /블로그|원고|포스팅|seo|네이버\s*블로그|스튜디오카드|여행|맛집/i
    },
    {
      id: 'video_script',
      name: '영상 과장',
      fullName: '영상 과장',
      rank: '과장',
      tierLabel: '과장 · 중간 엔진',
      engine: 'ChatGPT / Claude (숏츠 30초·롱폼 3~10분 시나리오·대본)',
      sprite: './assets/images/office/video_script.png',
      defaultWorkTask: '숏츠·롱폼 시나리오·내레이션 대본 구성 중',
      defaultIdleTask: '대기 중 · 라운지에서 휴식 중',
      dotColor: '#60a5fa',
      homeX: 36.8, homeY: 73.0,
      seatFace: 'left',
      workIcon: '✍️',
      loungeX: 35.0, loungeY: 62.0,
      meetingX: 43.0, meetingY: 58.5,
      moduleUrl: './shorts-generator.html',
      moduleLabel: '영상 대본 스튜디오',
      keywords: /대본|시나리오|스토리보드|롱폼\s*대본|숏츠\s*대본|자막|내레이션|나레이션|스크립트/i
    },
    {
      id: 'video_dir',
      name: '영상 부장',
      fullName: '영상 부장',
      rank: '부장',
      tierLabel: '부장 · 상위 엔진',
      engine: 'Gemini Omni / Veo (실사 영상 생성·최종 구성·렌더링)',
      sprite: './assets/images/office/video_dir.png',
      defaultWorkTask: '밥상충전소 홍보 영상 렌더링·오디오 믹싱 중',
      defaultIdleTask: '대기 중 · 라운지에서 휴식 중',
      dotColor: '#f472b6',
      homeX: 63.2, homeY: 74.8,
      seatFace: 'right',
      workIcon: '🎬',
      loungeX: 64.0, loungeY: 58.0,
      meetingX: 54.0, meetingY: 28.5,
      moduleUrl: './shorts-generator.html',
      moduleLabel: '실사 영상 제작',
      keywords: /영상|숏츠|릴스|틱톡|롱폼|드라마|실사|렌더링|veo|omni|유튜브|인스타|페이스북/i
    },
    {
      id: 'qa',
      name: '검수 부장',
      fullName: '검수 부장',
      rank: '부장',
      tierLabel: '부장 · 상위 엔진',
      engine: 'ChatGPT 상위 모델 (교차 검수·발행 추천·품질 판정)',
      sprite: './assets/images/office/qa.png',
      defaultWorkTask: '상세·블로그·영상 교차 검수 및 발행 품질 확인 중',
      defaultIdleTask: '대기 중 · 라운지에서 휴식 중',
      dotColor: '#f472b6',
      homeX: 74.5, homeY: 36.8,
      seatFace: 'right',
      workIcon: '🔍',
      loungeX: 63.0, loungeY: 36.5,
      meetingX: 59.5, meetingY: 28.5,
      moduleUrl: './review.html',
      moduleLabel: '최종 검수 · 발행실',
      keywords: /검수|품질|발행|승인|점검|체크|팩트체크/i
    }
  ];

  const IDLE_LINES = [
    '커피 한 잔 마시는 중 ☕',
    '잠깐 스트레칭~',
    '신상품 아이디어 체크 중',
    '라운지에서 숨 고르는 중 ✨',
    '다음 업무 대기 중이에요'
  ];

  /* ── Runtime State ──────────────────────────────────────── */
  const spaceCanvas = $('#space-canvas');
  const sctx = spaceCanvas.getContext('2d');
  const fxCanvas = $('#stage-fx-canvas');
  const fctx = fxCanvas.getContext('2d');

  let viewMode = 'office'; // 'office' | 'space'
  let bizScope = 'babsang'; // 'babsang' | 'dephos'
  let activeQuickCmd = 'rest';
  let selectedId = null;
  let pendingApproval = null;
  let activePanelTab = 'active';
  let historyAgentFilter = 'all';
  let historyOutcomeFilter = 'all';
  const selectedBlockedIds = new Set();
  let liveMeta = {};
  let workerOnline = false;
  let officeReports = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(REPORTS_STORAGE_KEY) || '[]');
      return Array.isArray(saved) ? saved.slice(0, 24) : [];
    } catch { return []; }
  })();
  let tgAutoReport = (() => {
    try { return localStorage.getItem(TG_AUTO_KEY) !== 'off'; } catch { return true; }
  })();
  let currentReplyReport = null;
  let modalReport = null;
  let officeTasks = []; // Real-time Babi intake -> assignment -> work -> Babi review -> CEO report pipeline
  const announcedCmdIds = new Set(); // Track PC-worker completed officeCommands already shown to CEO
  let seqTimers = [];
  let toastTimer = null;

  // Cosmic parallax & drag-to-swim state
  let animTime = 0;
  let lastTs = performance.now();
  let mouseNormX = 0, mouseNormY = 0;
  let smoothMouseX = 0, smoothMouseY = 0;
  let dragOffsetX = 0, dragOffsetY = 0;
  let dragVelX = 0;
  let isDraggingSpace = false;
  let dragLastX = 0, dragLastY = 0;

  // Starfield + volumetric nebula panorama for cosmic voyage
  const spaceNebulaImg = new Image();
  let spaceNebulaReady = false;
  spaceNebulaImg.onload = () => { spaceNebulaReady = true; };
  spaceNebulaImg.src = './assets/images/office/space-nebula.jpg';

  const stars = Array.from({ length: 320 }, (_, i) => {
    const layer = i < 165 ? 0 : i < 275 ? 1 : 2;
    const palette = ['#ffffff', '#f8fafc', '#e0f2fe', '#ede9fe', '#ffedd5'];
    return {
      x: Math.random(),
      y: Math.random(),
      r: layer === 0 ? 0.65 + Math.random() * 0.55 : layer === 1 ? 1.1 + Math.random() * 0.7 : 1.7 + Math.random() * 1.0,
      depth: layer === 0 ? 16 : layer === 1 ? 42 : 84,
      phase: Math.random() * Math.PI * 2,
      speed: 1.0 + Math.random() * 2.4,
      glow: layer === 2 && Math.random() < 0.45,
      color: palette[i % palette.length]
    };
  });
  const nebulae = [
    { x: 0.40, y: 0.66, r: 0.30, c1: 'rgba(251, 134, 72, 0.24)', depth: 0.55 },
    { x: 0.78, y: 0.52, r: 0.34, c1: 'rgba(59, 102, 246, 0.25)', depth: 0.62 },
    { x: 0.50, y: 0.46, r: 0.30, c1: 'rgba(139, 92, 246, 0.18)', depth: 0.35 },
    { x: 0.90, y: 0.14, r: 0.22, c1: 'rgba(245, 130, 66, 0.17)', depth: 0.48 }
  ];
  let shootingStar = null;

  // Floor light pulses inside office stage (normalized 0..100%)
  const stagePulses = [];

  // Create live DOM character actors
  const charsLayer = $('#characters-layer');
  const actors = CHARACTER_DEFS.map((def, idx) => {
    // Honest default: NO fake tasks when idle! Staff rest in lounge until real Firebase job or CEO instruction starts them.
    const startX = (def.isHub || def.isDev) ? def.homeX : def.loungeX;
    const startY = (def.isHub || def.isDev) ? def.homeY : def.loungeY;

    const el = document.createElement('div');
    el.className = 'char-node is-idle';
    el.dataset.id = def.id;
    el.dataset.face = def.seatFace || 'center';
    el.innerHTML = `
      <div class="char-sprite-wrap">
        <div class="char-bubble hidden"></div>
        <div class="char-seat-box">
          <img class="char-img" src="${def.sprite}" alt="${def.fullName}" draggable="false">
          <span class="char-work-fx" aria-hidden="true">
            <span>${def.workIcon || '⌨️'}</span>
            <span class="typing-dots"><i></i><i></i><i></i></span>
          </span>
        </div>
        <span class="char-nametag">
          <span class="char-dot w-2 h-2 rounded-full" style="background:${def.dotColor};"></span>
          <span>${def.name}</span>
        </span>
      </div>`;
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      openPopover(def.id);
    });
    charsLayer.appendChild(el);

    return {
      ...def,
      el,
      bubbleEl: el.querySelector('.char-bubble'),
      dotEl: el.querySelector('.char-dot'),
      x: startX,
      y: startY,
      targetX: startX,
      targetY: startY,
      state: 'idle',
      taskText: def.defaultIdleTask,
      bubble: '',
      bubbleTone: 'info',
      bubbleUntil: 0,
      manualUntil: 0,
      nextWanderAt: 6 + idx * 1.4,
      isWalking: false
    };
  });

  /* ── Utilities ──────────────────────────────────────────── */
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  }

  function showToast(msg) {
    const t = $('#toast'), tx = $('#toastText');
    if (!t || !tx) return;
    tx.textContent = msg;
    t.classList.remove('hidden-toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden-toast'), 3000);
  }

  function kstHHMM() {
    const d = new Date(Date.now() + 9 * 3600 * 1000);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  }

  function kstMMDDHHMM(ms = Date.now()) {
    const d = new Date(ms + 9 * 3600 * 1000);
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mi = String(d.getUTCMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${mi}`;
  }

  function parseSortTs(item) {
    if (!item) return 0;
    if (Number.isFinite(Number(item.ts)) && Number(item.ts) > 1e12) return Number(item.ts);
    for (const key of ['updatedAt', 'reportedAt', 'iso', 'createdAt', 'startedAt']) {
      const v = item[key];
      if (v) {
        const p = Date.parse(v);
        if (Number.isFinite(p)) return p;
      }
    }
    const label = String(item.at || item.updatedLabel || item.createdLabel || '').trim();
    const md = label.match(/^(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})$/);
    if (md) {
      const nowKst = new Date(Date.now() + 9 * 3600 * 1000);
      let year = nowKst.getUTCFullYear();
      const mon = Number(md[1]);
      if (mon > nowKst.getUTCMonth() + 2) year -= 1;
      return Date.UTC(year, mon - 1, Number(md[2]), Number(md[3]) - 9, Number(md[4]));
    }
    // Legacy undated HH:MM items from older localStorage -> place below dated real-time records
    const hm = label.match(/^(\d{1,2}):(\d{2})$/);
    if (hm) {
      return Number(hm[1]) * 60 + Number(hm[2]);
    }
    return 0;
  }

  function setTicker(msg) {
    const el = $('#live-ticker-pill');
    if (el && msg) el.textContent = msg;
  }

  function saveReports() {
    try { localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify(officeReports.slice(0, 24))); } catch {}
  }

  function getTelegramEndpoint() {
    const cfg = window.RUAH_CLOUD_CONFIG || {};
    const localUrl = (() => { try { return localStorage.getItem('ruah_telegram_worker_url_v1') || ''; } catch { return ''; } })();
    const workerUrl = String(localUrl || cfg.TELEGRAM_WORKER_URL || '').trim().replace(/\/+$/, '');
    const secret = String(cfg.ACCESS_PIN || 'ruah2026').trim();
    return { workerUrl, secret };
  }

  async function sendReportToTelegram(report) {
    const { workerUrl, secret } = getTelegramEndpoint();
    if (!workerUrl) return { ok: false, reason: '텔레그램 워커 주소 미설정' };
    try {
      const pageUrl = /^https?:\/\//i.test(window.location.href) ? window.location.href : 'https://babting22.github.io/work-studio/ai-office.html';
      const title = `📋 [${report.who}] ${report.cmd ? report.cmd.slice(0, 32) : report.text.slice(0, 32)}`;
      const detail = report.detail || report.text || '';
      const res = await fetch(`${workerUrl}/api/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Studio-Secret': secret },
        body: JSON.stringify({ secret, type: 'custom', actor: report.who || '총괄 바비', title, detail, pageUrl })
      });
      if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
      report.tgSent = true;
      saveReports();
      renderAuxDrawer();
      if (currentReplyReport && currentReplyReport.id === report.id) {
        $('#babi-reply-tg-badge')?.classList.remove('hidden');
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err?.message || '네트워크 오류' };
    }
  }

  function showBabiReplyCard(report) {
    currentReplyReport = report;
    const card = $('#babi-reply-card');
    if (!card || !report) return;
    $('#babi-reply-title').textContent = `${report.who} (${report.at})`;
    $('#babi-reply-body').textContent = report.detail || report.text || '';
    $('#babi-reply-tg-badge')?.classList.toggle('hidden', !report.tgSent);
    const linkEl = $('#babi-reply-module-link');
    if (linkEl) {
      if (report.moduleUrl) {
        linkEl.href = report.moduleUrl;
        linkEl.textContent = `${report.moduleLabel || '담당 스튜디오'} ↗`;
        linkEl.classList.remove('hidden');
      } else {
        linkEl.classList.add('hidden');
      }
    }
    card.classList.remove('hidden');
  }

  function openReportDetailModal(report) {
    if (!report) return;
    modalReport = report;
    $('#rep-modal-title').textContent = report.who || '총괄 바비 업무 보고서';
    $('#rep-modal-meta').textContent = `${report.at || ''} · ${report.tgSent ? '✈️ 대표님 텔레그램 발송 완료' : '화면 보고서함 보관 (아래 버튼으로 텔레그램 전송 가능)'}`;
    const cmdWrap = $('#rep-modal-cmd-wrap');
    if (report.cmd) {
      cmdWrap?.classList.remove('hidden');
      $('#rep-modal-cmd').textContent = report.cmd;
    } else {
      cmdWrap?.classList.add('hidden');
    }
    $('#rep-modal-detail').textContent = report.detail || report.text || '상세 보고 내용이 없습니다.';
    const linkEl = $('#rep-modal-module-link');
    if (linkEl) {
      if (report.moduleUrl) {
        linkEl.href = report.moduleUrl;
        linkEl.textContent = `${report.moduleLabel || '담당 스튜디오'} 열기 ↗`;
        linkEl.classList.remove('hidden');
      } else {
        linkEl.classList.add('hidden');
      }
    }
    $('#report-detail-modal')?.classList.remove('hidden');
  }

  function pushReport(who, text, tone = 'info', extra = {}) {
    const nowMs = Date.now();
    const rec = {
      id: `rep_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      who,
      text,
      detail: extra.detail || text,
      cmd: extra.cmd || '',
      moduleUrl: extra.moduleUrl || '',
      moduleLabel: extra.moduleLabel || '',
      tgSent: false,
      tone,
      ts: nowMs,
      iso: new Date(nowMs).toISOString(),
      at: kstMMDDHHMM(nowMs)
    };
    officeReports.unshift(rec);
    officeReports = officeReports.slice(0, 24);
    saveReports();
    setTicker(`${who}: ${text}`);
    renderAuxDrawer();
    if (extra.showCard) showBabiReplyCard(rec);
    if (extra.sendTelegram && tgAutoReport) {
      sendReportToTelegram(rec);
    }
    return rec;
  }

  function emitPulse(fromActor, toActor, color = '#38bdf8') {
    if (!fromActor || !toActor) return;
    stagePulses.push({
      x1: fromActor.x, y1: fromActor.y - 3,
      x2: toActor.x, y2: toActor.y - 3,
      color, t: 0, speed: 0.9
    });
  }

  function getActor(id) { return actors.find(a => a.id === id); }

  function setActorState(actor, nextState, { x, y, taskText, bubble, tone = 'info', holdSec = 0 } = {}) {
    if (!actor) return;
    actor.state = nextState;
    if (x != null) actor.targetX = x;
    if (y != null) actor.targetY = y;
    if (taskText !== undefined) actor.taskText = taskText;
    if (bubble !== undefined) {
      actor.bubble = bubble;
      actor.bubbleTone = tone;
      actor.bubbleUntil = animTime + (holdSec > 0 ? holdSec : 6.5);
    }
    if (holdSec > 0) actor.manualUntil = animTime + holdSec;
    updateTopCounts();
  }

  function updateTopCounts() {
    const staffOnly = actors.filter(a => !a.isHub);
    const working = staffOnly.filter(a => a.state === 'working').length;
    const moving = staffOnly.filter(a => a.state === 'receiving' || a.state === 'collaborating' || a.state === 'reporting' || a.state === 'completed' || a.isWalking).length;
    const resting = Math.max(0, staffOnly.length - working - moving);
    const el = $('#top-counts-text');
    if (el) el.textContent = `업무 중 ${working} · 이동/보고 ${moving} · 휴식 ${resting}`;
  }

  /* ── View Mode Switch ([사무실] <-> [창밖]) ──────────────── */
  function setViewMode(mode) {
    viewMode = mode === 'space' ? 'space' : 'office';
    const isSpace = viewMode === 'space';
    $('#office-stage')?.classList.toggle('space-only', isSpace);

    const offBtn = $('#view-office-btn');
    const spBtn = $('#view-space-btn');
    if (offBtn && spBtn) {
      offBtn.className = !isSpace
        ? 'px-3.5 py-1 rounded-full bg-sky-500 text-white text-xs font-bold transition-colors'
        : 'px-3.5 py-1 rounded-full text-slate-300 hover:text-white text-xs font-semibold transition-colors';
      spBtn.className = isSpace
        ? 'px-3.5 py-1 rounded-full bg-sky-500 text-white text-xs font-bold transition-colors'
        : 'px-3.5 py-1 rounded-full text-slate-300 hover:text-white text-xs font-semibold transition-colors';
    }

    const spaceChip = document.querySelector('.quick-chip[data-quick-cmd="space"]');
    if (spaceChip) {
      spaceChip.textContent = isSpace ? '사무실로 돌아가기' : '창밖 보기';
      document.querySelectorAll('.quick-chip').forEach(btn => {
        if (isSpace) {
          btn.classList.toggle('active', btn === spaceChip);
        } else {
          btn.classList.toggle('active', btn.dataset.quickCmd === (activeQuickCmd === 'space' ? 'all_work' : activeQuickCmd));
        }
      });
    }
  }

  /* ── 6 Quick Action Modes (Matching Concept Image Chips) ── */
  function clearSeqTimers() {
    seqTimers.forEach(t => clearTimeout(t));
    seqTimers = [];
  }

  function runQuickAction(cmd) {
    clearSeqTimers();
    activeQuickCmd = cmd;
    document.querySelectorAll('.quick-chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.quickCmd === cmd);
    });

    const babi = getActor('babi');
    if (cmd === 'space') {
      if (viewMode === 'space') {
        setViewMode('office');
        document.querySelectorAll('.quick-chip').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.quickCmd === 'all_work');
        });
        showToast('🏢 AI 에이전트 사무실로 돌아왔습니다.');
      } else {
        setViewMode('space');
        showToast('🌌 창밖 성운 유영 모드입니다. 좌우로 드래그해 보세요!');
      }
      return;
    }

    setViewMode('office');

    if (cmd === 'all_work') {
      setActorState(babi, 'working', { x: babi.homeX, y: babi.homeY, taskText: babi.defaultWorkTask, bubble: '전원 자리로! 업무 시작합니다 ✨', tone: 'ok', holdSec: 18 });
      actors.filter(a => !a.isHub).forEach(a => {
        emitPulse(babi, a, a.dotColor);
        setActorState(a, 'working', {
          x: a.homeX, y: a.homeY,
          taskText: a.defaultWorkTask,
          bubble: a.id === 'anti' ? 'PC 워커 · 코드 점검 중 ⚙️' : `${a.defaultWorkTask.slice(0, 18)}…`,
          tone: 'work',
          holdSec: 20
        });
      });
      pushReport('총괄 바비', '전원 업무 시작 지시 — 8인 직원 및 안티 배치 완료', 'ok');
    } else if (cmd === 'autocommerce') {
      setActorState(babi, 'working', { x: babi.homeX, y: babi.homeY, taskText: '밥상충전소·오토커머스 전 공정 협업 총괄 중', bubble: '밥상충전소·오토커머스 협업 개시!', tone: 'ok', holdSec: 22 });
      const src = getActor('sourcing'), det = getActor('detail'), des = getActor('design'), vd = getActor('video_dir'), qa = getActor('qa'), anti = getActor('anti');
      const autoTasksMap = {
        sourcing: '오토커머스 제철 입점 후보 10곳 검증 중',
        detail: '오토커머스 신상품 상세페이지 8섹션 카피 작성 중',
        design: '오토커머스 상세페이지 실사 화보 3장 제작 중',
        video_dir: '오토커머스 홍보 영상 최종 렌더링 중',
        anti: '스마트스토어·자사몰 연동 및 자동화 점검 중'
      };
      [src, det, des, vd, anti].forEach(a => {
        emitPulse(babi, a, a.dotColor);
        setActorState(a, 'working', { x: a.homeX, y: a.homeY, taskText: autoTasksMap[a.id] || a.defaultWorkTask, bubble: '작업 착수했습니다!', tone: 'work', holdSec: 18 });
      });
      seqTimers.push(setTimeout(() => {
        emitPulse(src, det, '#34d399');
        setActorState(src, 'collaborating', { x: det.homeX - 5, y: det.homeY + 2, taskText: '상세 과장에게 검증 자료 전달', bubble: '산지 검증서 전달드려요 📄', tone: 'info', holdSec: 6 });
        emitPulse(vd, qa, '#f472b6');
        setActorState(vd, 'reporting', { x: qa.homeX - 4, y: qa.homeY + 1, taskText: '검수 부장에게 영상 최종본 전달', bubble: '밥충이 목소리·영상 검수 부탁해요 🎬', tone: 'info', holdSec: 7 });
        setActorState(qa, 'working', { x: qa.homeX, y: qa.homeY, taskText: '상세·영상 교차 검수 진행 중', bubble: '품질 교차 검수 중 🔍', tone: 'work', holdSec: 8 });
      }, 3800));
      seqTimers.push(setTimeout(() => {
        emitPulse(qa, babi, '#34d399');
        setActorState(qa, 'completed', { x: babi.homeX + 5, y: babi.homeY - 6, taskText: '바비에게 최종 검수 통과 보고', bubble: '검수 통과! 대표님 승인 대기 등록 ✅', tone: 'ok', holdSec: 6 });
        setActorState(babi, 'working', { bubble: '검수 보고 접수 완료! 대표님 확인 부탁드려요 ✅', tone: 'ok', holdSec: 6 });
        pushReport('검수 부장', '밥상충전소·오토커머스 협업 검수 완료 → 바비 보고', 'ok');
      }, 9500));
      pushReport('총괄 바비', '오토커머스 협업 시퀀스 가동 (소싱→상세→디자인→영상→검수)', 'info');
    } else if (cmd === 'rest') {
      setActorState(babi, 'idle', { x: babi.homeX, y: babi.homeY, taskText: babi.defaultIdleTask, bubble: '잠시 쉬면서 재충전해요 🌿', tone: 'info', holdSec: 16 });
      actors.filter(a => !a.isHub).forEach((a, i) => {
        setActorState(a, 'idle', {
          x: a.loungeX + ((i % 3) - 1) * 2.2,
          y: a.loungeY + ((i % 2) - 0.5) * 2.0,
          taskText: a.defaultIdleTask,
          bubble: IDLE_LINES[i % IDLE_LINES.length],
          tone: 'info',
          holdSec: 18
        });
      });
      pushReport('총괄 바비', '전 직원 휴식 시간 전환 — 라운지 이동', 'info');
    } else if (cmd === 'meeting') {
      setActorState(babi, 'working', { x: 51.5, y: 44.0, taskText: '전체 팀 합동 회의 주재 · 우선순위 조율 중', bubble: '전원 회의 소집! 진행 상황 공유해요 📋', tone: 'ok', holdSec: 18 });
      actors.filter(a => !a.isHub).forEach(a => {
        emitPulse(babi, a, '#fbbf24');
        setActorState(a, 'reporting', {
          x: a.meetingX, y: a.meetingY,
          taskText: `합동 회의 참석 · ${a.defaultWorkTask.replace(/ 중$/, '')} 진행 공유 중`,
          bubble: '네, 회의 참석합니다! 📋',
          tone: 'info',
          holdSec: 18
        });
      });
      pushReport('총괄 바비', '전체 팀 합동 회의 소집', 'info');
    } else if (cmd === 'coffee') {
      setActorState(babi, 'idle', { x: 35.0, y: 63.0, taskText: '대기 중 · 라운지에서 팀원들과 커피 타임 ☕', bubble: '커피 타임! 다 같이 한 잔 해요 ☕', tone: 'ok', holdSec: 18 });
      const spots = [
        [15.5, 72.0], [21.5, 73.0], [18.5, 78.5], [25.5, 76.5],
        [13.5, 76.5], [28.0, 71.0], [22.0, 68.5], [31.0, 74.0], [26.0, 81.0]
      ];
      actors.filter(a => !a.isHub).forEach((a, i) => {
        const sp = spots[i % spots.length];
        setActorState(a, 'idle', {
          x: sp[0], y: sp[1],
          taskText: '대기 중 · 라운지에서 커피 타임 휴식 중 ☕',
          bubble: i % 2 === 0 ? '따뜻한 라떼 한 잔 ☕' : '아아 수혈 완료! ✨',
          tone: 'info',
          holdSec: 18
        });
      });
      pushReport('총괄 바비', '라운지 커피 타임 시작 ☕', 'info');
    }
  }

  /* ── Real Firebase / PC Worker / Babi(Muse) Live Sync ───── */
  const LIVE_AGENT_ALIAS = {
    babi: 'babi', orchestrator: 'babi',
    anti: 'anti', dev: 'anti', developer: 'anti',
    research: 'research', researcher: 'research',
    sourcing: 'sourcing', sourcing_manager: 'sourcing',
    detail: 'detail', detail_writer: 'detail',
    design: 'design', detail_designer: 'design',
    blog: 'blog', blog_writer: 'blog',
    video_script: 'video_script', shorts: 'video_script', shorts_creator: 'video_script',
    video_dir: 'video_dir', video_director: 'video_dir',
    qa: 'qa', review: 'qa', settlement: 'babi'
  };

  function resolveLiveAgentId(rawId, fallbackText = '') {
    const key = String(rawId || '').trim().toLowerCase();
    if (LIVE_AGENT_ALIAS[key]) return LIVE_AGENT_ALIAS[key];
    const guessed = detectTargets(String(fallbackText || ''));
    return guessed[0] || 'babi';
  }

  function readMeta() {
    try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch { return {}; }
  }

  let cloudLiveTaskCards = []; // Live tasks synced from Firebase (officeLiveTasks / orchestration / tasks / jobs)

  function syncLiveWorkspace() {
    liveMeta = readMeta();
    const nowMs = Date.now();
    const ws = liveMeta.workerStatus || {};
    const hbAge = ws.heartbeatAt ? nowMs - Date.parse(ws.heartbeatAt) : Infinity;
    workerOnline = Number.isFinite(hbAge) && hbAge < 5 * 60 * 1000;

    const liveDot = $('#worker-live-dot');
    const antiMini = $('#anti-worker-mini');
    if (liveDot) liveDot.className = workerOnline ? 'w-2 h-2 rounded-full bg-emerald-400' : 'w-2 h-2 rounded-full bg-amber-400';
    if (antiMini) {
      antiMini.textContent = workerOnline ? 'PC 워커 온라인' : '워커 대기';
      antiMini.className = workerOnline ? 'text-emerald-300 font-semibold' : 'text-amber-300';
    }

    const autoJobs = Array.isArray(liveMeta.autoJobs) ? liveMeta.autoJobs : [];
    const sourcingJobs = Array.isArray(liveMeta.sourcingJobs) ? liveMeta.sourcingJobs : [];
    const reviewQueue = Array.isArray(liveMeta.reviewQueue) ? liveMeta.reviewQueue : [];
    const officeCommands = Array.isArray(liveMeta.officeCommands) ? liveMeta.officeCommands : [];
    const openMetaTasks = (Array.isArray(liveMeta.tasks) ? liveMeta.tasks : []).filter(t => t && !t.done && t.status !== 'done' && t.status !== 'completed');
    const rawLiveTasks = Array.isArray(liveMeta.officeLiveTasks) ? liveMeta.officeLiveTasks : [];
    const orch = liveMeta.orchestration || null;

    // 0) Watch real PC-worker completed/errored officeCommands and deliver the ACTUAL result card immediately!
    officeCommands.slice(0, 10).forEach(c => {
      if (!c || !c.id) return;
      const localTask = officeTasks.find(t => t.cmdId === c.id);
      if (c.status === 'running' && localTask) {
        localTask.stage = 'working';
        localTask.assigneeLabel = c.assigneeNames || localTask.assigneeLabel;
        localTask.statusNote = `${c.assigneeNames || '담당 직원'}이(가) 실제 자료 조회 후 결과물을 작성 중입니다…`;
      } else if (c.status === 'done' && !announcedCmdIds.has(c.id)) {
        const doneMs = Date.parse(c.completedAt || c.updatedAt || '');
        const isFresh = Number.isFinite(doneMs) && (nowMs - doneMs < 10 * 60 * 1000);
        announcedCmdIds.add(c.id);
        if (localTask) {
          localTask.stage = 'reported_to_ceo';
          localTask.statusNote = `실제 결과물 생성 및 보고 완료 (${c.modelUsed || 'AI'})`;
        }
        if (localTask || isFresh) {
          const babi = getActor('babi');
          emitPulse(babi, { x: 53.0, y: 18.0 }, '#fbbf24');
          setActorState(babi, 'reporting', {
            x: 52.5, y: 29.0,
            taskText: `[실행 결과 보고] ${String(c.cmd || '').slice(0, 22)}`,
            bubble: '대표님! 요청하신 실제 결과물 보고 올렸습니다 ✅',
            tone: 'ok',
            holdSec: 8
          });
          const rec = pushReport('총괄 바비 → 대표님', `[실행 완료 · ${c.assigneeNames || '바비'}] ${c.cmd}`, 'ok', {
            cmd: c.cmd,
            detail: c.resultBody || '실행 완료',
            showCard: true,
            sendTelegram: false, // PC worker already sent real Telegram report!
            moduleUrl: c.moduleUrl || './ai-office.html',
            moduleLabel: c.moduleLabel || '담당 스튜디오'
          });
          rec.tgSent = true;
          saveReports();
          $('#babi-reply-tg-badge')?.classList.remove('hidden');
          showToast(`✅ ${c.assigneeNames || '바비'} 실제 실행 결과 도착! (화면 + 텔레그램)`);
        }
      } else if (c.status === 'error' && !announcedCmdIds.has(c.id)) {
        announcedCmdIds.add(c.id);
        if (localTask) {
          localTask.stage = 'reported_to_ceo';
          localTask.statusNote = `실행 오류: ${c.error || '알 수 없는 오류'}`;
          pushReport('총괄 바비 (오류 보고)', `[실행 실패] ${c.cmd}`, 'err', {
            cmd: c.cmd,
            detail: `죄송합니다, 대표님. PC 워커 실행 중 오류가 발생했습니다.\n\n• 오류 내용: ${c.error || '알 수 없는 오류'}\n• 확인: auto-worker/.env의 OPENROUTER_API_KEY 잔액 또는 워커 상태를 확인해 주세요.`,
            showCard: true,
            sendTelegram: false
          });
        }
      }
    });

    const runningAuto = autoJobs.find(j => j.status === 'running' || j.status === 'queued');
    const erroredAuto = autoJobs.find(j => j.status === 'error');
    const runningSrc = sourcingJobs.find(j => j.status === 'running' || j.status === 'queued');
    const rebuilding = reviewQueue.find(r => r.status === 'rebuilding_shorts');
    const publishing = reviewQueue.find(r => r.status === 'publishing');
    const pendingReviews = reviewQueue.filter(r => r.status === 'pending_review');

    const badgeEl = $('#drawer-badge');
    if (badgeEl) {
      badgeEl.textContent = String(pendingReviews.length);
      badgeEl.classList.toggle('hidden', pendingReviews.length === 0);
    }

    const activeOverrides = new Map();
    const syncedCards = [];
    const assignOverride = (agentId, data) => {
      if (!agentId) return;
      activeOverrides.set(agentId, data);
    };

    // 1) Official Babi(Muse) + PC Worker real-time officeLiveTasks (highest priority!)
    const activeLiveTasks = rawLiveTasks.filter(t => {
      if (!t || t.stage === 'done') return false;
      const ttlMs = Math.max(2, Number(t.ttlMinutes) || 25) * 60 * 1000;
      const ts = Date.parse(t.updatedAt || t.startedAt || '');
      return Number.isFinite(ts) ? (nowMs - ts < ttlMs) : true;
    });

    activeLiveTasks.forEach(t => {
      const aid = resolveLiveAgentId(t.agentId, `${t.title || ''} ${t.detail || ''}`);
      const stage = String(t.stage || 'working');
      const concreteText = String(t.detail || t.title || '').trim();
      if (!concreteText) return;
      const actorMeta = getActor(aid);
      const assigneeName = actorMeta ? actorMeta.name : '총괄 바비';
      const mappedState = stage === 'received' ? 'working'
        : stage === 'assigned' ? 'receiving'
        : stage === 'reported_to_babi' ? 'completed'
        : stage === 'reported_to_ceo' ? 'reporting'
        : 'working';
      const targetPos = stage === 'reported_to_babi'
        ? { x: 54.5, y: 45.0 }
        : stage === 'reported_to_ceo'
          ? { x: 52.5, y: 29.0 }
          : (actorMeta ? { x: actorMeta.homeX, y: actorMeta.homeY } : undefined);

      assignOverride(aid, {
        state: mappedState,
        x: targetPos?.x,
        y: targetPos?.y,
        taskText: concreteText,
        bubble: concreteText.slice(0, 26),
        tone: stage === 'reported_to_ceo' || stage === 'reported_to_babi' ? 'ok' : 'work'
      });

      syncedCards.push({
        id: t.id,
        agentId: aid,
        cmd: t.title || concreteText,
        scopeTag: t.source === 'anti_chat' ? '안티 실시간' : (t.source === 'babi_muse' ? '바비 실시간' : (t.source === 'pc_worker' ? 'PC 워커' : '실시간 업무')),
        source: t.source || 'pc_worker',
        at: t.updatedLabel || kstMMDDHHMM(),
        ts: parseSortTs(t) || nowMs,
        startedAt: t.startedAt || t.updatedAt || new Date(nowMs).toISOString(),
        updatedAt: t.updatedAt || t.startedAt || new Date(nowMs).toISOString(),
        progress: Number.isFinite(Number(t.progress)) ? Number(t.progress) : null,
        stepLabel: String(t.stepLabel || '').trim(),
        expectedSec: Number(t.expectedSec) || 0,
        stage: ['received', 'assigned', 'working', 'reported_to_babi', 'reported_to_ceo'].includes(stage) ? stage : 'working',
        assigneeLabel: assigneeName,
        statusNote: concreteText
      });
    });

    // 2) Live orchestration state (when actively running within 25 minutes)
    if (orch && orch.status === 'running' && orch.agents) {
      const orchTs = Date.parse(orch.updatedAtIso || orch.updatedIso || '');
      if (!Number.isFinite(orchTs) || (nowMs - orchTs < 25 * 60 * 1000)) {
        Object.entries(orch.agents).forEach(([k, info]) => {
          if (!info || info.status !== 'running') return;
          const aid = resolveLiveAgentId(k, info.detail || orch.targetName || '');
          const txt = String(info.detail || orch.targetName || '').trim();
          if (!txt || activeOverrides.has(aid)) return;
          assignOverride(aid, { state: 'working', taskText: txt, bubble: txt.slice(0, 26), tone: 'work' });
        });
      }
    }

    // 3) Open Telegram / Babi tasks in meta.tasks (e.g. 주문·발주 확인, 검수실 등록, 블로그 발행 등)
    openMetaTasks.slice(0, 6).forEach(t => {
      const txt = String(t.text || t.title || t.command || '').trim();
      if (!txt) return;
      const aid = resolveLiveAgentId(t.agentId || t.assignee, txt);
      if (!activeOverrides.has(aid)) {
        assignOverride(aid, { state: 'working', taskText: txt, bubble: txt.slice(0, 26), tone: 'work' });
      }
      syncedCards.push({
        id: `m_${t.id || txt.slice(0, 10)}`,
        cmd: txt,
        scopeTag: '바비·텔레그램',
        at: t.at || t.createdLabel || kstMMDDHHMM(),
        ts: parseSortTs(t) || nowMs,
        stage: 'working',
        assigneeLabel: getActor(aid)?.name || '총괄 바비',
        statusNote: `배정된 실제 작업: ${txt}`
      });
    });

    // 4) Active PC Worker queues (sourcingJobs / autoJobs / reviewQueue publishing & rebuilding)
    if (runningSrc && !activeOverrides.has('sourcing')) {
      const srcTxt = runningSrc.progressText || `${runningSrc.keyword || '제철 상품'} 실시간 소싱 API 수집 중`;
      assignOverride('sourcing', { state: 'working', taskText: srcTxt, bubble: srcTxt.slice(0, 26), tone: 'work' });
    }
    if (runningAuto) {
      const p = String(runningAuto.progressText || '');
      const prod = String(runningAuto.productName || '상품').slice(0, 16);
      if (/1\/3|상세|이미지|분석/.test(p)) {
        if (!activeOverrides.has('research')) assignOverride('research', { state: 'working', taskText: `${prod} 원물·키워드 분석 중`, bubble: `${prod} 분석 중 📊`, tone: 'work' });
        if (!activeOverrides.has('detail')) assignOverride('detail', { state: 'working', taskText: `${prod} 상세페이지 8섹션 작성 중`, bubble: '상세 8섹션 작성 중', tone: 'work' });
        if (/실사|화보|디자인|PNG/.test(p) && !activeOverrides.has('design')) {
          assignOverride('design', { state: 'working', taskText: `${prod} 실사 화보 합성 중`, bubble: '화보 디자인 중 🎨', tone: 'work' });
        }
      } else if (/2\/3|블로그/.test(p)) {
        if (!activeOverrides.has('blog')) assignOverride('blog', { state: 'working', taskText: `${prod} 네이버 SEO 원고 작성 중`, bubble: '블로그 원고 작성 중', tone: 'work' });
      } else if (/3\/3|숏츠|영상|성우|드라마/.test(p)) {
        if (!activeOverrides.has('video_script')) assignOverride('video_script', { state: 'working', taskText: `${prod} 영상 대본 구성 중`, bubble: '영상 대본 구성 중 🎬', tone: 'work' });
        if (!activeOverrides.has('video_dir')) assignOverride('video_dir', { state: 'working', taskText: `${prod} 최종 영상 렌더링 중`, bubble: '영상 렌더링 중 🎥', tone: 'work' });
      } else if (!activeOverrides.has('qa')) {
        assignOverride('qa', { state: 'working', taskText: `${prod} 교차 검수 진행 중`, bubble: '교차 검수 중 🔍', tone: 'work' });
      }
    }
    if (rebuilding && !activeOverrides.has('video_dir')) {
      assignOverride('video_dir', { state: 'working', taskText: `${rebuilding.productName} 수정본 MP4 재렌더링 중`, bubble: '수정본 MP4 제작 🎬', tone: 'work' });
    }
    if (publishing) {
      const chs = Array.isArray(publishing.selectedChannels) ? publishing.selectedChannels : [];
      const isBlog = chs.includes('naver_blog');
      if (isBlog && !activeOverrides.has('blog')) {
        assignOverride('blog', { state: 'working', taskText: `${publishing.productName} 네이버 블로그 자동 발행 중`, bubble: '네이버 블로그 발행 중 📝', tone: 'ok' });
      }
      if ((!isBlog || chs.length > 1) && !activeOverrides.has('anti')) {
        assignOverride('anti', { state: 'working', taskText: `${publishing.productName} 멀티채널 자동 발행 중`, bubble: '채널 자동 발행 중 🚀', tone: 'ok' });
      }
    }
    if (erroredAuto && !runningAuto && !activeOverrides.has('qa')) {
      assignOverride('qa', { state: 'blocked', taskText: `막힘: ${erroredAuto.productName} (${erroredAuto.progressText || '확인 필요'})`, bubble: '막힘! 확인 필요 🚨', tone: 'err' });
    }

    // 5) Freshly registered reviewQueue item (< 3 minutes old) -> briefly show QA & Babi reporting to CEO
    const freshReview = pendingReviews.find(r => {
      const ts = Date.parse(r.createdAt || '');
      return Number.isFinite(ts) && (nowMs - ts) >= 0 && (nowMs - ts) < 3 * 60 * 1000;
    });
    if (freshReview && !activeOverrides.has('qa')) {
      const prod = String(freshReview.productName || '신규 콘텐츠').slice(0, 24);
      assignOverride('qa', {
        state: 'reporting',
        x: 54.5, y: 45.0,
        taskText: `"${prod}" 검수실 등록 완료 · 대표님 승인 대기`,
        bubble: '검수실 등록 완료! 승인 대기 📋',
        tone: 'ok'
      });
    }

    // 6) 총괄 바비 coordinator reflection: active ONLY when at least 1 real task is active!
    const nonBabiLive = Array.from(activeOverrides.entries()).filter(([id]) => id !== 'babi');
    if (nonBabiLive.length > 0 && !activeOverrides.has('babi')) {
      const summary = nonBabiLive.map(([id, v]) => `${getActor(id)?.name || id}: ${v.taskText}`).slice(0, 2).join(' · ');
      assignOverride('babi', {
        state: 'working',
        taskText: `[총괄 모니터링] ${summary}`,
        bubble: `${getActor(nonBabiLive[0][0])?.name || '팀원'} 진행 모니터링 중 ✨`,
        tone: 'ok'
      });
    }

    cloudLiveTaskCards = syncedCards;

    // Apply live overrides or return cleanly to honest idle/resting state when nothing is running!
    const anyLiveWork = activeOverrides.size > 0;
    actors.forEach(a => {
      if (animTime < a.manualUntil) return;
      const live = activeOverrides.get(a.id);
      if (live) {
        const wasIdle = a.state === 'idle';
        setActorState(a, live.state, {
          x: live.x != null ? live.x : a.homeX,
          y: live.y != null ? live.y : a.homeY,
          taskText: live.taskText,
          bubble: live.bubble,
          tone: live.tone
        });
        if (wasIdle && !a.isHub) emitPulse(getActor('babi'), a, a.dotColor);
      } else {
        const idleText = a.isDev && workerOnline
          ? '대기 중 · PC 워커 온라인 (10초 주기 바비 요청 감시 중)'
          : a.defaultIdleTask;
        if (a.state !== 'idle' || a.taskText !== idleText) {
          a.state = 'idle';
          a.taskText = idleText;
          a.targetX = (a.isHub || a.isDev) ? a.homeX : a.loungeX;
          a.targetY = (a.isHub || a.isDev) ? a.homeY : a.loungeY;
        }
      }
    });

    if (anyLiveWork) {
      const firstEntry = nonBabiLive[0] || Array.from(activeOverrides.entries())[0];
      if (firstEntry) {
        const who = getActor(firstEntry[0])?.name || '총괄 바비';
        setTicker(`실시간 가동 중 · ${who}: ${firstEntry[1].taskText}`);
      }
    } else if (!officeTasks.some(t => t.stage !== 'reported_to_ceo')) {
      setTicker(pendingReviews.length
        ? `현재 진행 중인 업무 없음 · 검수실 승인 대기 ${pendingReviews.length}건`
        : '현재 진행 중인 업무 없음 · 총괄 바비가 대표님 지시를 대기 중입니다');
    }

    updateTopCounts();
    renderAuxDrawer();
    if (selectedId) refreshPopover();
  }

  function formatElapsedSecKo(sec) {
    const s = Math.max(0, Math.floor(sec));
    if (s < 60) return `${s}초`;
    const m = Math.floor(s / 60);
    const r = s % 60;
    return r ? `${m}분 ${r}초` : `${m}분`;
  }

  function computeLiveCardProgress(t, nowMs = Date.now()) {
    const startMs = Date.parse(t.startedAt || '') || (Number.isFinite(Number(t.ts)) ? Number(t.ts) : nowMs);
    const updMs = Date.parse(t.updatedAt || '') || startMs;
    const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const ageSec = Math.max(0, Math.floor((nowMs - updMs) / 1000));
    const stageDefault = { received: 12, assigned: 24, working: 52, reported_to_babi: 88, reported_to_ceo: 100 };

    let pct = Number.isFinite(Number(t.progress)) && t.progress !== null
      ? Math.max(4, Math.min(100, Math.round(Number(t.progress))))
      : (stageDefault[t.stage] || 40);

    // If working without explicit numeric progress, give a gentle realistic curve capped at 85%
    if ((t.progress === null || t.progress === undefined) && t.stage === 'working') {
      const exp = Number(t.expectedSec) > 0 ? Number(t.expectedSec) : 150;
      pct = Math.min(85, Math.max(25, Math.round(25 + (1 - Math.exp(-elapsedSec / exp)) * 60)));
    }

    const isPcTask = t.source === 'pc_worker' || t.scopeTag === 'PC 워커';
    let health = 'healthy'; // 'healthy' | 'slow' | 'stalled'
    let healthText = ageSec < 12 ? '🟢 정상 진행 중 · 방금 갱신' : `🟢 정상 진행 중 · ${formatElapsedSecKo(ageSec)} 전 갱신`;
    let healthCls = 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35';
    let barCls = 'from-cyan-400 via-sky-400 to-emerald-400';

    if (isPcTask && !workerOnline) {
      health = 'stalled';
      healthText = '🔴 PC 워커 오프라인 · 막힘 의심';
      healthCls = 'text-rose-200 bg-rose-500/20 border-rose-400/50';
      barCls = 'from-rose-500 to-pink-400';
    } else if (ageSec >= 180) {
      health = 'stalled';
      healthText = `🔴 응답 없음 (${formatElapsedSecKo(ageSec)} 정체 · 막힘 의심)`;
      healthCls = 'text-rose-200 bg-rose-500/20 border-rose-400/50';
      barCls = 'from-rose-500 to-amber-500';
    } else if (ageSec >= 45) {
      health = 'slow';
      healthText = `🟡 작업 처리 대기 중 · ${formatElapsedSecKo(ageSec)} 전 갱신`;
      healthCls = 'text-amber-200 bg-amber-500/20 border-amber-400/45';
      barCls = 'from-amber-400 to-cyan-400';
    }

    return {
      pct,
      elapsedText: formatElapsedSecKo(elapsedSec),
      ageSec,
      health,
      healthText,
      healthCls,
      barCls
    };
  }

  async function forceMarkLiveTaskBlocked(taskId) {
    if (!taskId) return;
    const meta = readMeta();
    const list = Array.isArray(meta.officeLiveTasks) ? meta.officeLiveTasks : [];
    const target = list.find(t => t && t.id === taskId);
    if (!target) {
      showToast('해당 진행 업무가 이미 종료되었습니다.');
      return;
    }
    const nowIso = new Date().toISOString();
    const nowLabel = kstMMDDHHMM();
    meta.officeLiveTasks = list.filter(t => t && t.id !== taskId);
    if (!Array.isArray(meta.officeWorkHistory)) meta.officeWorkHistory = [];
    const histItem = {
      id: `wh_${taskId}`,
      agentId: target.agentId || 'babi',
      agentName: getActor(target.agentId)?.fullName || target.agentId || '총괄 바비',
      title: target.title || target.detail || '중단된 업무',
      detail: `대표님 수동 막힘 전환 (응답 정체로 중단 · ${target.detail || ''})`,
      startedAt: target.startedAt || nowIso,
      startedLabel: target.startedAt ? kstMMDDHHMM(Date.parse(target.startedAt)) : nowLabel,
      endedAt: nowIso,
      endedLabel: nowLabel,
      durationText: formatDurationKo(target.startedAt, nowIso),
      outcome: 'blocked',
      outcomeLabel: '막힘',
      source: target.source || 'pc_worker',
      jobType: taskId.startsWith('ocmd_') ? 'office_command' : (taskId.startsWith('src_') ? 'sourcing' : (taskId.startsWith('pub_') ? 'publish' : '')),
      jobId: taskId.replace(/^(ocmd_|src_|pub_)/, ''),
      cmd: target.title || ''
    };
    meta.officeWorkHistory = [histItem, ...meta.officeWorkHistory.filter(x => x && x.id !== histItem.id)].slice(0, 150);
    localStorage.setItem(META_KEY, JSON.stringify(meta));
    liveMeta = meta;
    if (window.RuahWorkspaceSync?.pushAllLocalToCloud) {
      await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
    }
    syncLiveWorkspace();
    showToast('⛔ 해당 정체 업무를 [업무 이력 → 막힘]으로 전환했습니다. 필요 시 체크 후 재개할 수 있습니다.');
  }

  function renderAuxDrawer() {
    const autoJobs = Array.isArray(liveMeta.autoJobs) ? liveMeta.autoJobs : [];
    const sourcingJobs = Array.isArray(liveMeta.sourcingJobs) ? liveMeta.sourcingJobs : [];
    const reviewQueue = Array.isArray(liveMeta.reviewQueue) ? liveMeta.reviewQueue : [];
    const agentLogs = Array.isArray(liveMeta.agentLogs) ? liveMeta.agentLogs : [];

    const stageMeta = {
      received:         { step: 1, badge: '바비 접수 완료', cls: 'bg-amber-500/25 text-amber-200 border-amber-400/50' },
      assigned:         { step: 2, badge: '바비 배정 완료', cls: 'bg-sky-500/25 text-sky-200 border-sky-400/50' },
      working:          { step: 3, badge: '담당 진행 중',   cls: 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50' },
      reported_to_babi: { step: 4, badge: '바비 검수 중',   cls: 'bg-violet-500/25 text-violet-200 border-violet-400/50' },
      reported_to_ceo:  { step: 5, badge: '대표님 보고 완료', cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50' }
    };
    const stepNames = ['바비접수', '담당배정', '진행', '바비보고', '대표님보고'];

    const activeEl = $('#panel-active');
    if (activeEl) {
      const blocks = [];

      // 1) Babi-first workflow tracker cards sorted strictly newest-first!
      const mergedLiveCards = [
        ...cloudLiveTaskCards,
        ...officeTasks.filter(t => t.stage !== 'reported_to_ceo')
      ]
        .sort((a, b) => parseSortTs(b) - parseSortTs(a))
        .slice(0, 8);
      const nowMs = Date.now();
      const agentProgressMap = new Map();
      mergedLiveCards.forEach(t => {
        const sm = stageMeta[t.stage] || stageMeta.received;
        const prog = computeLiveCardProgress(t, nowMs);
        if (t.agentId) agentProgressMap.set(t.agentId, prog.pct);
        const stepPills = stepNames.map((label, idx) => {
          const done = idx + 1 < sm.step;
          const cur = idx + 1 === sm.step;
          const pillCls = cur
            ? 'bg-amber-400 text-slate-950 font-bold'
            : done
              ? 'bg-emerald-500/25 text-emerald-200'
              : 'bg-white/5 text-slate-500';
          return `<span class="px-1.5 py-0.5 rounded text-[9px] ${pillCls}">${label}</span>`;
        }).join('');
        blocks.push(`
          <div class="rounded-xl bg-slate-900/90 border ${prog.health === 'stalled' ? 'border-rose-400/60' : (sm.cls.split(' ').find(c => c.startsWith('border-')) || 'border-amber-400/40')} p-2.5 flex flex-col gap-1.5">
            <div class="flex items-center justify-between gap-1.5">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold border ${sm.cls}">${sm.badge}</span>
              <span class="text-[10px] font-bold text-cyan-200 tabular-nums">${prog.pct}% · ⏱ ${esc(prog.elapsedText)}</span>
            </div>
            <div class="text-xs font-semibold text-white leading-snug">[${esc(t.scopeTag)}] ${esc(t.cmd)}</div>
            <div class="text-[11px] text-amber-200/90 flex items-center justify-between gap-1">
              <span>총괄 바비 → <strong class="text-cyan-200">${esc(t.assigneeLabel)}</strong></span>
              ${t.stepLabel ? `<span class="text-[10px] text-slate-300 truncate">${esc(t.stepLabel)}</span>` : ''}
            </div>
            <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden border border-white/10">
              <div class="h-full rounded-full bg-gradient-to-r ${prog.barCls} transition-all duration-500" style="width:${prog.pct}%"></div>
            </div>
            <div class="flex items-center justify-between gap-1.5 flex-wrap">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold border ${prog.healthCls}">${esc(prog.healthText)}</span>
              ${prog.health === 'stalled' && t.id ? `<button type="button" data-force-block-live="${esc(t.id)}" class="px-2 py-0.5 rounded-md bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-100 text-[10px] font-bold cursor-pointer">⛔ 막힘 전환</button>` : ''}
            </div>
            <div class="text-[11px] text-slate-300">${esc(t.statusNote)}</div>
            <div class="flex flex-wrap gap-1 pt-0.5">${stepPills}</div>
          </div>`);
      });

      // 2) Live PC worker queues sorted strictly newest-first
      autoJobs
        .filter(j => j.status === 'running' || j.status === 'queued')
        .sort((a, b) => parseSortTs(b) - parseSortTs(a))
        .forEach(j => {
          blocks.push(`<div class="rounded-xl bg-emerald-500/15 border border-emerald-400/35 p-2.5"><div class="flex justify-between gap-1"><span class="font-bold text-emerald-200 truncate">🚀 완전자동 · ${esc(j.productName)}</span><span class="text-[10px] text-slate-400 shrink-0">${esc(j.createdLabel || '')}</span></div><div class="text-[11px] text-slate-200 mt-0.5">${esc(j.progressText || '대기 중')}</div></div>`);
        });
      sourcingJobs
        .filter(j => j.status === 'running' || j.status === 'queued')
        .sort((a, b) => parseSortTs(b) - parseSortTs(a))
        .forEach(j => {
          blocks.push(`<div class="rounded-xl bg-sky-500/15 border border-sky-400/35 p-2.5"><div class="flex justify-between gap-1"><span class="font-bold text-sky-200 truncate">🔎 소싱 수집 · ${esc(j.keyword || '제철 상위 5개')}</span><span class="text-[10px] text-slate-400 shrink-0">${esc(j.updatedLabel || '')}</span></div><div class="text-[11px] text-slate-200 mt-0.5">${esc(j.progressText || '수집 중')}</div></div>`);
        });

      // 3) Active staff cards — INCLUDES 총괄 바비 at top whenever active!
      const stateLabels = {
        receiving: '배정 접수',
        working: '진행 중',
        collaborating: '협업 중',
        reporting: '보고 중',
        completed: '보고 완료',
        blocked: '막힘'
      };
      const activeActors = actors
        .filter(a => a.state !== 'idle')
        .sort((a, b) => (a.isHub ? -1 : b.isHub ? 1 : 0));
      activeActors.forEach(a => {
        const pctTag = agentProgressMap.has(a.id) ? ` · ${agentProgressMap.get(a.id)}%` : '';
        blocks.push(`
          <div class="rounded-xl ${a.isHub ? 'bg-amber-500/10 border-amber-400/35' : 'bg-white/5 border-white/10'} border p-2.5 flex items-center gap-2.5 cursor-pointer hover:border-sky-400/50" data-focus-id="${a.id}">
            <img src="${a.sprite}" alt="${esc(a.name)}" class="w-9 h-9 object-contain shrink-0">
            <div class="min-w-0 flex-1">
              <div class="flex justify-between items-center">
                <strong class="${a.isHub ? 'text-amber-200' : 'text-white'}">${esc(a.fullName)}</strong>
                <span class="text-[10px] ${a.state === 'blocked' ? 'text-rose-300' : a.isHub ? 'text-amber-300' : 'text-cyan-300'}">${stateLabels[a.state] || '진행'}${pctTag}</span>
              </div>
              <p class="text-[11px] text-slate-300 truncate">${esc(a.taskText)}</p>
            </div>
          </div>`);
      });

      activeEl.innerHTML = blocks.join('') || '<div class="rounded-xl bg-white/5 border border-white/10 p-4 text-center flex flex-col gap-1.5"><div class="text-xs font-semibold text-slate-200">현재 진행 중인 업무가 없습니다</div><p class="text-[11px] text-slate-400 leading-relaxed">전 직원이 대기·휴식 중입니다.<br>하단에서 바비에게 지시하면 바로 접수·배정됩니다.</p></div>';
    }

    const appEl = $('#panel-approvals');
    if (appEl) {
      const pending = reviewQueue
        .filter(r => r.status === 'pending_review')
        .sort((a, b) => parseSortTs(b) - parseSortTs(a));
      appEl.innerHTML = pending.length
        ? pending.slice(0, 10).map(r => {
            const pTs = parseSortTs(r);
            const atStr = pTs > 1e12 ? kstMMDDHHMM(pTs) : (r.updatedLabel || r.createdLabel || '');
            return `
          <a href="./review.html" class="block rounded-xl bg-amber-500/15 border border-amber-400/35 p-2.5 hover:bg-amber-500/25">
            <div class="flex justify-between gap-1"><strong class="text-amber-200 truncate">${esc(r.productName || '검수 대기')}</strong><span class="text-[10px] text-amber-300 shrink-0">${esc(atStr ? `${atStr} · ` : '')}열기 ↗</span></div>
            <p class="text-[11px] text-slate-300 truncate mt-0.5">${esc(r.summary || '대표님 최종 승인 대기')}</p>
          </a>`;
          }).join('')
        : '<p class="text-center text-slate-400 py-6">승인 대기 중인 항목이 없습니다.</p>';
    }

    const repEl = $('#panel-reports');
    if (repEl) {
      const localRows = officeReports.map(r => ({ ...r, sortTs: parseSortTs(r) }));
      const logRows = agentLogs.slice(0, 14).map((l, i) => {
        const sTs = parseSortTs(l);
        return {
          id: `log_${l.id || i}`,
          who: l.who || (l.kind === 'full_auto' ? '자동화 Gemini' : (l.kind === 'external_upload' ? '총괄 바비 · 검수실' : (l.kind === 'anti_chat' ? '개발 안티 → 대표님' : (l.kind === 'office_result' ? '총괄 바비 → 대표님' : '스튜디오 기록')))),
          text: l.summary || '',
          detail: l.detail || `${l.summary || ''}\n\n• 기록 시각: ${l.at || (sTs > 1e12 ? kstMMDDHHMM(sTs) : '-')}\n• 구분: ${l.kind || '실제 업무 기록'}`,
          cmd: l.cmd || '',
          moduleUrl: l.moduleUrl || (l.kind === 'external_upload' ? './review.html' : ''),
          moduleLabel: l.moduleLabel || (l.kind === 'external_upload' ? '검수실 열기' : ''),
          at: l.at || (sTs > 1e12 ? kstMMDDHHMM(sTs) : ''),
          sortTs: sTs,
          tone: l.status === 'done' ? 'ok' : 'info',
          tgSent: l.kind === 'office_result'
        };
      });
      const orchHistRows = (Array.isArray(liveMeta.orchestration?.history) ? liveMeta.orchestration.history : []).slice(0, 10).map((h, i) => {
        const sTs = parseSortTs(h);
        return {
          id: `hist_${i}_${h.at || ''}`,
          who: 'PC 워커 발행 보고',
          text: h.summary || h.targetName || '',
          detail: `${h.summary || ''}\n\n• 대상: ${h.targetName || '-'}\n• 완료 시각: ${h.at || '-'}`,
          cmd: '',
          moduleUrl: './review.html',
          moduleLabel: '검수실 · 발행 이력',
          at: h.at || '',
          sortTs: sTs,
          tone: h.status === 'done' ? 'ok' : 'info',
          tgSent: false
        };
      });
      const seen = new Set();
      const rows = [...localRows, ...logRows, ...orchHistRows]
        .filter(r => {
          const sig = `${(r.text || '').trim().slice(0, 48)}|${r.at || ''}`;
          if (!r.text || seen.has(sig)) return false;
          seen.add(sig);
          return true;
        })
        .sort((a, b) => (b.sortTs || 0) - (a.sortTs || 0))
        .slice(0, 24);
      repEl._renderedRows = rows;
      repEl.innerHTML = rows.length
        ? rows.map((r, idx) => `
          <button type="button" data-report-idx="${idx}" class="w-full text-left rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-cyan-400/45 p-2.5 transition-colors cursor-pointer">
            <div class="flex justify-between items-center gap-1 text-[10px]">
              <span class="font-bold ${r.tone === 'ok' ? 'text-emerald-300' : 'text-sky-300'} truncate">${esc(r.who)}</span>
              <span class="text-slate-400 shrink-0">${r.tgSent ? '✈️ ' : ''}${esc(r.at)}</span>
            </div>
            <p class="text-[11px] text-slate-200 mt-0.5 leading-snug line-clamp-2">${esc(r.text)}</p>
            <div class="text-[10px] text-cyan-300/80 mt-1 flex items-center justify-between">
              <span>${r.tgSent ? '텔레그램 발송됨' : '클릭해 보고서 전문 보기'}</span>
              <span>상세 ›</span>
            </div>
          </button>`).join('')
        : '<p class="text-center text-slate-400 py-6">최근 보고가 없습니다.</p>';
    }

    renderWorkHistoryPanel();
  }

  function formatDurationKo(startIso, endIso) {
    const s = Date.parse(startIso || '');
    const e = Date.parse(endIso || '');
    if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return '';
    const sec = Math.max(0, Math.round((e - s) / 1000));
    if (sec < 60) return `${sec}초`;
    const min = Math.floor(sec / 60);
    const rem = sec % 60;
    return rem ? `${min}분 ${rem}초` : `${min}분`;
  }

  function buildUnifiedWorkHistory() {
    const items = [];
    const seen = new Set();
    const seenIds = new Set();
    const seenJobs = new Set();
    const pushItem = (raw) => {
      if (!raw || !raw.title) return;
      const itemId = String(raw.id || `wh_${items.length}`);
      const jobKey = (raw.jobType && raw.jobId) ? `${raw.jobType}:${raw.jobId}` : '';
      if (seenIds.has(itemId)) return;
      if (jobKey && seenJobs.has(jobKey)) return;
      const aid = resolveLiveAgentId(raw.agentId, raw.title);
      const actor = getActor(aid);
      const endMs = Number.isFinite(Date.parse(raw.endedAt || '')) ? Date.parse(raw.endedAt) : parseSortTs(raw);
      const startMs = Number.isFinite(Date.parse(raw.startedAt || '')) ? Date.parse(raw.startedAt) : endMs;
      const startedLabel = raw.startedLabel || (startMs > 1e12 ? kstMMDDHHMM(startMs) : '-');
      const endedLabel = raw.endedLabel || (endMs > 1e12 ? kstMMDDHHMM(endMs) : '-');
      const outcome = (raw.outcome === 'blocked' || raw.outcome === 'error')
        ? 'blocked'
        : (raw.outcome === 'resumed' ? 'resumed' : 'done');
      const sig = `${aid}|${String(raw.title).trim().slice(0, 40)}|${endedLabel}|${outcome}`;
      if (seen.has(sig)) return;
      seen.add(sig);
      seenIds.add(itemId);
      if (jobKey) seenJobs.add(jobKey);
      items.push({
        id: itemId,
        agentId: aid,
        agentName: raw.agentName || actor?.fullName || aid,
        sprite: actor?.sprite || './assets/images/office/babi.png?v=20261228f',
        title: String(raw.title).trim(),
        detail: String(raw.detail || raw.title).trim(),
        startedAt: raw.startedAt || '',
        startedLabel,
        endedAt: raw.endedAt || '',
        endedLabel,
        durationText: raw.durationText || formatDurationKo(raw.startedAt, raw.endedAt),
        outcome,
        outcomeLabel: outcome === 'blocked' ? '막힘' : (outcome === 'resumed' ? '재개됨' : '완료'),
        source: raw.source || 'pc_worker',
        jobType: raw.jobType || '',
        jobId: raw.jobId || '',
        cmd: raw.cmd || '',
        bizScope: raw.bizScope || '',
        checkpoint: raw.checkpoint || null,
        moduleUrl: raw.moduleUrl || actor?.moduleUrl || '',
        moduleLabel: raw.moduleLabel || actor?.moduleLabel || '',
        sortTs: endMs || startMs || 0
      });
    };

    // 1) Primary Firestore per-staff work history (completed, blocked & resumed)
    (Array.isArray(liveMeta.officeWorkHistory) ? liveMeta.officeWorkHistory : []).forEach(pushItem);

    // 2) Fallback: completed/errored officeCommands (for entries created before officeWorkHistory)
    (Array.isArray(liveMeta.officeCommands) ? liveMeta.officeCommands : []).forEach(c => {
      if (!c || (c.status !== 'done' && c.status !== 'error')) return;
      pushItem({
        id: `wh_ocmd_${c.id}`,
        agentId: c.primaryAgentId || (Array.isArray(c.targetIds) && c.targetIds[0]) || 'babi',
        title: c.cmd || '사무실 지시',
        detail: c.status === 'error' ? `실행 막힘: ${c.error || '오류 발생'}` : (c.resultBody || c.resultTitle || c.cmd),
        startedAt: c.createdAt,
        endedAt: c.completedAt || c.updatedAt || c.createdAt,
        outcome: c.status === 'error' ? 'blocked' : 'done',
        source: 'office_command',
        jobType: 'office_command',
        jobId: c.id,
        cmd: c.cmd || '',
        bizScope: c.bizScope || '',
        checkpoint: c.checkpoint || null,
        moduleUrl: c.moduleUrl || '',
        moduleLabel: c.moduleLabel || ''
      });
    });

    // 3) Fallback: completed/errored sourcingJobs
    (Array.isArray(liveMeta.sourcingJobs) ? liveMeta.sourcingJobs : []).forEach(j => {
      if (!j || (j.status !== 'done' && j.status !== 'error')) return;
      pushItem({
        id: `wh_src_${j.id}`,
        agentId: 'sourcing',
        title: j.kind === 'verify_vendors' ? `입점 후보 ${(j.vendors || []).length}곳 공식 API 검증` : `${j.keyword || '제철 상품'} 실시간 소싱 수집`,
        detail: j.progressText || j.error || '소싱 작업 종료',
        startedAt: j.createdAt,
        endedAt: j.updatedAt || j.createdAt,
        outcome: j.status === 'error' ? 'blocked' : 'done',
        source: 'sourcing',
        jobType: 'sourcing',
        jobId: j.id,
        moduleUrl: './sourcing.html',
        moduleLabel: '입점 후보 소싱'
      });
    });

    // 4) Fallback: completed/errored autoJobs
    (Array.isArray(liveMeta.autoJobs) ? liveMeta.autoJobs : []).forEach(j => {
      if (!j || (j.status !== 'done' && j.status !== 'error')) return;
      pushItem({
        id: `wh_auto_${j.id}`,
        agentId: j.status === 'error' ? 'qa' : 'video_dir',
        title: `완전자동 3종 · ${j.productName || '상품'}`,
        detail: j.progressText || j.error || '완전자동 제작 종료',
        startedAt: j.createdAt,
        endedAt: j.updatedAt || j.createdAt,
        outcome: j.status === 'error' ? 'blocked' : 'done',
        source: 'full_auto',
        jobType: 'full_auto',
        jobId: j.id,
        moduleUrl: './review.html',
        moduleLabel: '검수·발행실'
      });
    });

    return items.sort((a, b) => (b.sortTs || 0) - (a.sortTs || 0)).slice(0, 150);
  }

  async function unblockAndResumeHistoryItems(itemsToResume) {
    const targets = (Array.isArray(itemsToResume) ? itemsToResume : []).filter(it => it && it.outcome === 'blocked');
    if (!targets.length) {
      showToast('막힘 해제할 업무를 1건 이상 체크해 주세요.');
      return;
    }

    const meta = readMeta();
    const nowIso = new Date().toISOString();
    const nowLabel = kstMMDDHHMM();
    const resumedLabels = [];
    const resumedAgents = new Set();

    if (!Array.isArray(meta.officeWorkHistory)) meta.officeWorkHistory = [];
    if (!Array.isArray(meta.officeCommands)) meta.officeCommands = [];
    if (!Array.isArray(meta.sourcingJobs)) meta.sourcingJobs = [];
    if (!Array.isArray(meta.autoJobs)) meta.autoJobs = [];
    if (!Array.isArray(meta.reviewQueue)) meta.reviewQueue = [];

    targets.forEach(item => {
      selectedBlockedIds.delete(item.id);
      resumedAgents.add(item.agentId || 'babi');

      // 1) Mark blocked history item as resumed (clears ⛔ 막힘 status cleanly!)
      const histIdx = meta.officeWorkHistory.findIndex(h => h && h.id === item.id);
      if (histIdx >= 0) {
        meta.officeWorkHistory[histIdx] = {
          ...meta.officeWorkHistory[histIdx],
          outcome: 'resumed',
          outcomeLabel: '재개됨',
          unblockedAt: nowIso,
          unblockedLabel: nowLabel
        };
      }

      // 2) Infer exact queue type & resume from where it stopped!
      const rawId = String(item.id || '');
      let jType = item.jobType || '';
      let jId = item.jobId || '';
      if (!jType) {
        if (rawId.startsWith('wh_ocmd_')) { jType = 'office_command'; jId = rawId.replace(/^wh_ocmd_/, ''); }
        else if (rawId.startsWith('wh_src_')) { jType = 'sourcing'; jId = rawId.replace(/^wh_src_/, ''); }
        else if (rawId.startsWith('wh_auto_')) { jType = 'full_auto'; jId = rawId.replace(/^wh_auto_/, ''); }
        else if (rawId.startsWith('wh_pub_')) { jType = 'publish'; jId = rawId.replace(/^wh_pub_/, ''); }
      }
      // Handle double-prefixed liveTaskId (`wh_ocmd_ocmd_xxx`)
      const cleanCmdId = jId.replace(/^ocmd_ocmd_/, 'ocmd_');

      if (jType === 'sourcing') {
        const srcJob = meta.sourcingJobs.find(j => j && (j.id === jId || `src_${j.id}` === jId));
        if (srcJob) {
          srcJob.status = 'queued';
          srcJob.error = '';
          srcJob.updatedAt = nowIso;
          srcJob.updatedLabel = nowLabel;
          srcJob.progressText = '🔓 막힘 해제 → 멈췄던 소싱 작업 재개 대기';
          resumedLabels.push(`소싱 재개: ${item.title}`);
          return;
        }
      }

      if (jType === 'full_auto') {
        const autoJob = meta.autoJobs.find(j => j && j.id === jId);
        if (autoJob) {
          autoJob.status = 'queued';
          autoJob.error = '';
          autoJob.updatedAt = nowIso;
          autoJob.updatedLabel = nowLabel;
          autoJob.progressText = '🔓 막힘 해제 → 멈췄던 완전자동 작업 재개 대기';
          resumedLabels.push(`완전자동 재개: ${autoJob.productName || item.title}`);
          return;
        }
      }

      if (jType === 'publish') {
        const revItem = meta.reviewQueue.find(r => r && (r.id === jId || `pub_${r.id}` === jId));
        if (revItem) {
          const prevChs = Array.isArray(revItem.selectedChannels) ? revItem.selectedChannels : [];
          const pr = revItem.publishResults || {};
          const failedOnly = prevChs.filter(ch => pr[ch]?.status !== 'done');
          if (failedOnly.length) revItem.selectedChannels = failedOnly;
          revItem.status = 'approved';
          revItem.updatedAt = nowIso;
          revItem.updatedLabel = nowLabel;
          revItem.summary = `🔓 막힘 해제 → 미완료 채널(${(revItem.selectedChannels || []).join('·')}) 이어서 발행 대기`;
          resumedLabels.push(`발행 재개: ${revItem.productName || item.title}`);
          return;
        }
      }

      // Default / office_command -> re-queue exact command with saved checkpoint so PC worker continues from stopped step!
      const origCmd = meta.officeCommands.find(c => c && (c.id === cleanCmdId || c.id === jId || c.cmd === (item.cmd || item.title)));
      const savedCheckpoint = origCmd?.checkpoint || item.checkpoint || null;
      const resumeCmdText = origCmd?.cmd || item.cmd || item.title;

      if (origCmd) {
        announcedCmdIds.delete(origCmd.id);
        origCmd.status = 'queued';
        origCmd.stage = 'received';
        origCmd.error = '';
        origCmd.resumeCheckpoint = savedCheckpoint;
        origCmd.resumedAt = nowIso;
        origCmd.updatedAt = nowIso;
        origCmd.updatedLabel = nowLabel;
      } else {
        const newId = `ocmd_res_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        meta.officeCommands.unshift({
          id: newId,
          cmd: resumeCmdText,
          bizScope: item.bizScope || bizScope,
          targetIds: item.agentId ? [item.agentId] : ['babi'],
          status: 'queued',
          stage: 'received',
          resumeCheckpoint: savedCheckpoint,
          resumedFromHistoryId: item.id,
          createdAt: nowIso,
          updatedAt: nowIso,
          createdLabel: nowLabel
        });
        meta.officeCommands = meta.officeCommands.slice(0, 25);
      }

      const cpNote = savedCheckpoint?.stageLabel ? ` (${savedCheckpoint.stageLabel}부터 이어서)` : '';
      resumedLabels.push(`${resumeCmdText}${cpNote}`);
    });

    localStorage.setItem(META_KEY, JSON.stringify(meta));
    liveMeta = meta;
    if (window.RuahWorkspaceSync?.pushAllLocalToCloud) {
      await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
    }

    // Animate Babi & resumed staff back to work immediately
    const babi = getActor('babi');
    setActorState(babi, 'working', {
      x: babi.homeX, y: babi.homeY,
      taskText: `막힘 해제 ${targets.length}건 재개 지시 완료`,
      bubble: `막힘 해제 ${targets.length}건 이어서 재개합니다! 🔓`,
      tone: 'ok',
      holdSec: 12
    });
    resumedAgents.forEach(aid => {
      const a = getActor(aid);
      if (a && !a.isHub) {
        emitPulse(babi, a, '#34d399');
        setActorState(a, 'working', {
          x: a.homeX, y: a.homeY,
          taskText: '막힘 해제 완료 · 멈췄던 지점부터 이어서 작업 재개 중…',
          bubble: '막힘 해제! 이어서 진행할게요 🚀',
          tone: 'ok',
          holdSec: 15
        });
      }
    });

    pushReport(
      '총괄 바비 → 대표님',
      `🔓 막힘 해제 ${targets.length}건 — 멈췄던 지점부터 이어서 재개 시작`,
      'ok',
      {
        detail: `대표님 지시로 막혀 있던 업무 ${targets.length}건을 해제하고 PC 무인 워커에 즉시 재개 등록했습니다.\n\n${resumedLabels.map((l, i) => `${i + 1}. ${l}`).join('\n')}`,
        showCard: false,
        sendTelegram: false
      }
    );

    renderAuxDrawer();
    if (selectedId) refreshPopover();
    showToast(`🔓 ${targets.length}건 막힘 해제 완료! 멈췄던 부분부터 이어서 재개합니다.`);
  }

  function openWorkHistoryDetail(item) {
    if (!item) return;
    const badgeTxt = item.outcome === 'blocked' ? '⛔ 막힘' : (item.outcome === 'resumed' ? '🔄 재개됨' : '✅ 완료');
    const timeLine = `시작 ${item.startedLabel} → 종료 ${item.endedLabel}${item.durationText ? ` (${item.durationText})` : ''}`;
    openReportDetailModal({
      who: `${item.agentName} · 업무 이력 (${badgeTxt})`,
      at: timeLine,
      cmd: item.title,
      detail: [
        `• 담당 직원: ${item.agentName}`,
        `• 처리 결과: ${badgeTxt}`,
        `• 시작 시각: ${item.startedLabel}`,
        `• 종료 시각: ${item.endedLabel}${item.durationText ? ` (소요 ${item.durationText})` : ''}`,
        ...(item.checkpoint?.stageLabel ? [`• 저장된 재개 지점: ${item.checkpoint.stageLabel} (${item.checkpoint.productName || ''})`] : []),
        `────────────────────`,
        item.detail || item.title
      ].join('\n'),
      moduleUrl: item.moduleUrl || '',
      moduleLabel: item.moduleLabel || '담당 스튜디오',
      tgSent: false
    });
  }

  function renderWorkHistoryPanel() {
    const histEl = $('#panel-history');
    if (!histEl) return;
    const allItems = buildUnifiedWorkHistory();

    // Per-staff counts for filter chips
    const countByAgent = {};
    allItems.forEach(it => { countByAgent[it.agentId] = (countByAgent[it.agentId] || 0) + 1; });

    const filtered = allItems.filter(it => {
      if (historyAgentFilter !== 'all' && it.agentId !== historyAgentFilter) return false;
      if (historyOutcomeFilter !== 'all' && it.outcome !== historyOutcomeFilter) return false;
      return true;
    });
    histEl._renderedHistory = filtered;

    // Prune stale checked IDs that are no longer blocked
    const visibleBlocked = filtered.filter(it => it.outcome === 'blocked');
    const visibleBlockedIds = new Set(visibleBlocked.map(it => it.id));
    Array.from(selectedBlockedIds).forEach(id => {
      if (!allItems.some(it => it.id === id && it.outcome === 'blocked')) selectedBlockedIds.delete(id);
    });
    const checkedVisibleCount = visibleBlocked.filter(it => selectedBlockedIds.has(it.id)).length;
    const allVisibleChecked = visibleBlocked.length > 0 && checkedVisibleCount === visibleBlocked.length;

    const agentPills = [
      `<button type="button" data-hist-agent="all" class="px-2 py-0.5 rounded-full text-[10px] border transition-colors ${historyAgentFilter === 'all' ? 'bg-sky-500/35 border-sky-400/70 text-sky-100 font-bold' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'}">전체 (${allItems.length})</button>`,
      ...CHARACTER_DEFS.map(c => {
        const cnt = countByAgent[c.id] || 0;
        const on = historyAgentFilter === c.id;
        return `<button type="button" data-hist-agent="${c.id}" class="px-2 py-0.5 rounded-full text-[10px] border transition-colors ${on ? 'bg-cyan-500/35 border-cyan-300/75 text-cyan-100 font-bold' : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'}">${esc(c.name)}${cnt ? ` ${cnt}` : ''}</button>`;
      })
    ].join('');

    const blockedTotalCount = allItems.filter(it => it.outcome === 'blocked').length;
    const outcomePills = [
      { key: 'all', label: '전체 결과' },
      { key: 'done', label: '✅ 완료' },
      { key: 'blocked', label: `⛔ 막힘${blockedTotalCount ? ` ${blockedTotalCount}` : ''}` }
    ].map(o => {
      const on = historyOutcomeFilter === o.key;
      const onCls = o.key === 'blocked'
        ? 'bg-rose-500/30 border-rose-400/65 text-rose-100 font-bold'
        : o.key === 'done'
          ? 'bg-emerald-500/30 border-emerald-400/65 text-emerald-100 font-bold'
          : 'bg-sky-500/30 border-sky-400/65 text-sky-100 font-bold';
      return `<button type="button" data-hist-outcome="${o.key}" class="px-2 py-0.5 rounded-full text-[10px] border transition-colors ${on ? onCls : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'}">${o.label}</button>`;
    }).join('');

    // Unblock & Resume bulk control bar (appears whenever there is at least 1 blocked task!)
    const unblockBarHtml = visibleBlocked.length > 0 ? `
      <div class="rounded-xl bg-rose-950/45 border border-rose-400/35 p-2 flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-2 text-[10px]">
          <label class="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer select-none font-semibold">
            <input type="checkbox" id="hist-select-all-blocked" ${allVisibleChecked ? 'checked' : ''} class="rounded border-rose-400/60 bg-slate-900 text-cyan-400 focus:ring-cyan-400 w-3.5 h-3.5 cursor-pointer">
            <span>막힘 전체 선택 (${checkedVisibleCount}/${visibleBlocked.length})</span>
          </label>
          <span class="text-rose-200/80">체크 후 재개</span>
        </div>
        <button type="button" id="hist-unblock-selected-btn" ${checkedVisibleCount === 0 ? 'disabled' : ''} class="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${checkedVisibleCount > 0 ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg cursor-pointer' : 'bg-white/10 text-slate-400 cursor-not-allowed'}">
          <span>🔓</span>
          <span>${checkedVisibleCount > 0 ? `선택 ${checkedVisibleCount}건 막힘 해제 · 이어서 재개` : '재개할 막힘 업무를 체크해 주세요'}</span>
        </button>
      </div>
    ` : '';

    const cardsHtml = filtered.length
      ? filtered.slice(0, 40).map((it, idx) => {
          const isBlocked = it.outcome === 'blocked';
          const isResumed = it.outcome === 'resumed';
          const isChecked = isBlocked && selectedBlockedIds.has(it.id);
          const badgeCls = isBlocked
            ? 'bg-rose-500/25 text-rose-200 border-rose-400/50'
            : isResumed
              ? 'bg-sky-500/25 text-sky-200 border-sky-400/50'
              : 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50';
          const badgeText = isBlocked ? '⛔ 막힘' : (isResumed ? '🔄 재개됨' : '✅ 완료');
          const cardBorder = isChecked
            ? 'border-cyan-400/80 bg-cyan-500/10'
            : isBlocked
              ? 'border-rose-400/35 bg-white/5 hover:border-rose-400/65'
              : 'border-white/10 bg-white/5 hover:border-cyan-400/45';
          return `
            <div data-hist-card="${idx}" class="w-full text-left rounded-xl border ${cardBorder} p-2.5 transition-colors flex flex-col gap-1.5">
              <div class="flex items-center justify-between gap-1.5">
                <div class="flex items-center gap-1.5 min-w-0">
                  ${isBlocked ? `<input type="checkbox" data-hist-check="${esc(it.id)}" ${isChecked ? 'checked' : ''} aria-label="막힘 해제 선택" class="rounded border-rose-400/70 bg-slate-900 text-cyan-400 focus:ring-cyan-400 w-3.5 h-3.5 shrink-0 cursor-pointer">` : ''}
                  <img src="${it.sprite}" alt="${esc(it.agentName)}" class="w-5 h-5 object-contain shrink-0">
                  <span class="text-[11px] font-bold text-white truncate">${esc(it.agentName)}</span>
                </div>
                <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold border shrink-0 ${badgeCls}">${badgeText}</span>
              </div>
              <button type="button" data-hist-idx="${idx}" class="w-full text-left flex flex-col gap-1 cursor-pointer">
                <div class="text-[11px] font-semibold text-slate-100 leading-snug line-clamp-2">${esc(it.title)}</div>
                <div class="text-[10px] text-cyan-200/85">시작 ${esc(it.startedLabel)} → 종료 ${esc(it.endedLabel)}${it.durationText ? ` (${esc(it.durationText)})` : ''}</div>
                ${it.checkpoint?.stageLabel ? `<div class="text-[10px] text-amber-200/90">📍 재개 지점: ${esc(it.checkpoint.stageLabel)}</div>` : ''}
                ${it.detail && it.detail !== it.title ? `<p class="text-[10px] text-slate-300 line-clamp-2 leading-snug">${esc(it.detail)}</p>` : ''}
              </button>
              ${isBlocked ? `
              <div class="flex items-center justify-end pt-1 border-t border-white/10">
                <button type="button" data-hist-unblock-one="${esc(it.id)}" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[10px] font-bold transition-colors cursor-pointer">🔓 막힘 해제 · 이어서 재개</button>
              </div>` : ''}
            </div>`;
        }).join('')
      : `<div class="rounded-xl bg-white/5 border border-white/10 p-4 text-center text-[11px] text-slate-400">선택한 조건의 업무 이력이 아직 없습니다.</div>`;

    histEl.innerHTML = `
      <div class="flex flex-col gap-1.5 pb-1.5 border-b border-white/10">
        <div class="flex flex-wrap gap-1">${agentPills}</div>
        <div class="flex items-center gap-1">${outcomePills}</div>
        ${unblockBarHtml}
      </div>
      <div class="flex flex-col gap-1.5">${cardsHtml}</div>
    `;
  }

  /* ── Natural-Language Command Handling & Safety Gate ────── */
  function checkPreApproval(cmd) {
    if (/배포|푸시|push|deploy/i.test(cmd)) return '외부 배포 작업은 대표님 사전 승인 후 실행됩니다.';
    if (/이메일\s*발송|메일\s*보내|일괄\s*발송|발행해|업로드해/i.test(cmd)) return '외부 발송·공개 발행은 대표님 사전 승인 후 실행됩니다.';
    if (/결제|충전|유료|비용\s*지출/i.test(cmd)) return '비용 발생 작업은 대표님 사전 승인 후 실행됩니다.';
    if (/삭제|지워|초기화|제거해/i.test(cmd)) return '데이터 삭제 작업은 대표님 사전 승인 후 실행됩니다.';
    return '';
  }

  function detectTargets(cmd, forcedId = null) {
    // Direct staff click (if user clicked a specific staff member other than Babi)
    if (forcedId && forcedId !== 'babi') return [forcedId];

    // 1) Explicit staff name mention
    const byName = CHARACTER_DEFS.filter(c => !c.isHub && (cmd.includes(c.name) || cmd.includes(c.fullName)));
    if (byName.length) return byName.map(c => c.id);

    // 2) Full-auto 3-in-1 pipeline
    if (/완전자동|풀\s*자동|3종\s*제작/.test(cmd)) {
      return ['detail', 'design', 'blog', 'video_script', 'video_dir', 'qa'];
    }

    // 3) Task-nature priority routing (deliverable intent takes priority over generic shop words like "오토커머스"!)
    const matched = [];
    const add = id => { if (!matched.includes(id)) matched.push(id); };

    if (/안티|개발|코드|수정|워커|버그|배포|오류|에러|라우팅|기능\s*추가|화면\s*수정|버튼|연동|api/.test(cmd) && !/자막|대본|스크립트|구간|초/.test(cmd)) add('anti');
    if (/자막|대본|시나리오|스토리보드|롱폼\s*대본|숏츠\s*대본|내레이션|나레이션|스크립트|구간|초\s*구간|~초|잘린|수정\s*지시/.test(cmd)) add('video_script');
    if (/안티|개발|코드|워커|버그|배포|오류|에러|라우팅|기능\s*추가|화면\s*수정|버튼|연동|api/.test(cmd) && !/자막|대본|스크립트|구간|초/.test(cmd)) { if (!matched.includes('anti')) add('anti'); }
    if (/숏폼|영상|숏츠|릴스|틱톡|롱폼|드라마|실사|렌더링|veo|omni|유튜브|인스타|페이스북/i.test(cmd)) {
      if (!matched.includes('video_script')) add('video_script');
      add('video_dir');
    }
    if (/블로그|원고|포스팅|seo|네이버\s*블로그|스튜디오카드|여행|맛집/i.test(cmd)) add('blog');
    if (/디자인|화보|누끼|배경\s*합성|이미지\s*생성|이미지\s*편집|썸네일|배너|카드뉴스|포스터|로고/i.test(cmd)) add('design');
    if (/상세페이지|상세\s*페이지|상세\s*카피|카피|faq|8섹션|상품\s*등록|스마트스토어/i.test(cmd)) add('detail');
    if (/소싱|입점|공급|업체|후보|재검증|네이버\s*트렌드|제철|도매|산지|제안서|상품\s*발굴/i.test(cmd)) add('sourcing');
    if (/검수|품질|발행|승인|점검|체크|팩트체크/i.test(cmd)) add('qa');
    if (/리서치|자료\s*조사|시장\s*조사|키워드\s*조사|키워드\s*분석|ocr|문서\s*추출|분류|이미지\s*분석|경쟁사\s*조사/i.test(cmd)) add('research');
    if (!matched.length && /오토커머스|상세/i.test(cmd)) add('detail');

    if (matched.length) return matched.slice(0, 3);

    // 4) No specialist keyword matched -> Babi handles/triages directly (empty specialist list, NEVER research fallback!)
    return [];
  }

  function extractSubject(cmd) {
    return String(cmd || '')
      .replace(/(리서치\s*대리|소싱\s*과장|상세\s*과장|디자인\s*과장|블로그\s*과장|영상\s*과장|영상\s*부장|검수\s*부장|바비|안티)/g, '')
      .replace(/(완전자동|풀자동|3종|소싱|조사|제작|작성|만들어|해줘|해\s*줘|부탁해|불러줘|확인해|검수해|실행해|줘|좀)/g, '')
      .replace(/\s+/g, ' ').trim().slice(0, 36);
  }

  async function enqueueWorkStudioJob(cmd, targetIds) {
    const scopeLabel = bizScope === 'dephos' ? '[De Phos 제휴]' : '[밥상충전소]';
    const subject = extractSubject(cmd);
    const meta = readMeta();
    const nowIso = new Date().toISOString();

    if (targetIds.includes('sourcing') && /조사|소싱|찾아|트렌드|탐색|검색/.test(cmd)) {
      if (!Array.isArray(meta.sourcingJobs)) meta.sourcingJobs = [];
      meta.sourcingJobs.unshift({
        id: `src_off_${Date.now().toString(36)}`,
        status: 'queued',
        keyword: subject,
        periodDays: 15,
        channels: ['SNS', '쇼핑몰', '공식자료'],
        bizScope,
        createdAt: nowIso,
        progressText: `${scopeLabel} 사무실 지시 → NAVER API HUB·YouTube 실시간 수집 대기`
      });
      meta.sourcingJobs = meta.sourcingJobs.slice(0, 15);
      localStorage.setItem(META_KEY, JSON.stringify(meta));
      if (window.RuahWorkspaceSync?.pushAllLocalToCloud) await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
      return { type: 'sourcing', msg: `PC 워커 실시간 소싱 큐 등록 (${subject || '제철 상위 5개'})` };
    }

    if (/완전자동|풀\s*자동|3종\s*제작/.test(cmd) && subject.length >= 2) {
      if (!Array.isArray(meta.autoJobs)) meta.autoJobs = [];
      meta.autoJobs.unshift({
        id: `job_off_${Date.now().toString(36)}`,
        productName: subject,
        notes: `${scopeLabel} AI 사무실 자연어 지시: ${cmd}`,
        voice: 'auto',
        bizScope,
        status: 'queued',
        createdAt: nowIso,
        createdLabel: kstHHMM(),
        progressText: '사무실 지시 접수 → PC 워커 자동화 대기'
      });
      meta.autoJobs = meta.autoJobs.slice(0, 30);
      localStorage.setItem(META_KEY, JSON.stringify(meta));
      if (window.RuahWorkspaceSync?.pushAllLocalToCloud) await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
      return { type: 'full_auto', msg: `PC 워커 완전자동 3종 큐 등록 (${subject})` };
    }

    // Real AI Office Command Queue -> PC Worker picks up within 5s, executes real AI work or actual MP4 video render!
    const isVideoRender = !/[?？]$|어디서|어떻게|방법|알려/.test(cmd) && (
      /(?:영상|숏폼|숏츠|릴스|틱톡)\s*(?:을|를|도)?\s*(?:생성|제작|렌더|렌더링|만들|뽑아|진행)(?:어줘|어\s*줘|어봐|어\s*봐|어|해|해줘|해\s*줘|진행|진행해|시작|시작해|부탁|줘|해봐|해\s*봐|하자|고|고고|해라|시켜)/i.test(cmd) ||
      /(?:영상|숏폼|숏츠|릴스|틱톡)\s*(?:생성|제작)\s*(?:진행|시작|실행)/i.test(cmd)
    ) && !/(?:시나리오|대본|스크립트|스토리보드)\s*(?:만|을|를)?\s*(?:구성|작성|써|짜|만들|기획)(?:해|해줘|해봐|줘)?[.!]*$/.test(cmd);

    const cmdId = `ocmd_${Date.now().toString(36)}`;
    if (!Array.isArray(meta.officeCommands)) meta.officeCommands = [];
    meta.officeCommands.unshift({
      id: cmdId,
      cmd,
      bizScope,
      targetIds: isVideoRender ? ['video_script', 'video_dir'] : (targetIds.length ? targetIds : ['babi']),
      status: 'queued',
      stage: 'received',
      createdAt: nowIso,
      updatedAt: nowIso,
      createdLabel: kstMMDDHHMM()
    });
    meta.officeCommands = meta.officeCommands.slice(0, 20);
    localStorage.setItem(META_KEY, JSON.stringify(meta));
    if (window.RuahWorkspaceSync?.pushAllLocalToCloud) await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
    return {
      type: 'office_ai',
      cmdId,
      isVideoRender,
      msg: isVideoRender
        ? 'PC 워커 실제 9:16 MP4 영상 생성 큐 등록 완료 (AI 성우 + 상단 자막 + 드라이브 백업 + 검수실 자동 등록, 약 1~2분 소요)'
        : 'PC 워커 AI 실실행 큐 등록 완료 (5~20초 내 실제 결과 보고)'
    };
  }

  function buildLiveStatusAnswer(cmd) {
    const meta = readMeta();
    const autoJobs = (Array.isArray(meta.autoJobs) ? meta.autoJobs : []).filter(j => j.status === 'running' || j.status === 'queued');
    const srcJobs = (Array.isArray(meta.sourcingJobs) ? meta.sourcingJobs : []).filter(j => j.status === 'running' || j.status === 'queued');
    const pendingReviews = (Array.isArray(meta.reviewQueue) ? meta.reviewQueue : []).filter(r => r.status === 'pending_review');
    const workingCount = actors.filter(a => !a.isHub && a.state === 'working').length;

    const lines = [];
    if (/준비|됐어|할\s*수/.test(cmd)) {
      lines.push('네, 대표님! 총괄 바비와 8인 팀원·개발 안티 모두 바로 업무 투입 가능한 대기 상태입니다.');
    } else if (/보고|없는데|올린거/.test(cmd)) {
      lines.push('대표님, 방금까지의 업무 보고서는 우측 [보조 관제 현황 → 최근 보고]에서 항목을 클릭하시면 전문을 바로 보실 수 있고, [텔레그램 보고 ON] 상태일 때 대표님 텔레그램으로도 자동 발송됩니다.');
    } else if (/진행하나|진짜|실제/.test(cmd)) {
      lines.push('여기서 "제주 감귤 소싱 조사해줘" 또는 "유정란 완전자동 제작해줘"처럼 지시하시면 실제 Firebase 작업 큐에 등록되어 PC 워커가 바로 실행하고, 완료 시 검수실과 텔레그램으로 결과물을 보고합니다.');
    } else {
      lines.push('대표님, 현재 AI 에이전트 사무실 실시간 현황 보고드립니다.');
    }

    lines.push('');
    lines.push(`• PC 무인 워커: ${workerOnline ? '🟢 온라인 (실시간 대기 · 10초 감시 중)' : '🟡 오프라인/확인 중'}`);
    lines.push(`• 실제 진행 중 큐: 완전자동 ${autoJobs.length}건 · 실시간 소싱 ${srcJobs.length}건`);
    lines.push(`• 대표님 최종 승인 대기(검수실): ${pendingReviews.length}건`);
    lines.push(`• 현재 사무실 배치: 업무 중 ${workingCount}명 · 대기/휴식 ${9 - workingCount}명`);
    return lines.join('\n');
  }

  function isQuestionOrChat(cmd) {
    const isAction = /조사해|소싱해|제작해|만들어|작성해|수정해|고쳐|등록해|검수해|실행해|완전자동|풀\s*자동|3종\s*제작/.test(cmd);
    if (isAction) return false;
    return /[?？]$|준비|됐어|맞아|없는데|진행하나|현황|상태\s*알려|몇\s*건|뭐\s*해|뭐\s*하고|보고\s*어디|확인할\s*수/.test(cmd);
  }

  async function runCommand(rawCmd, forcedId = null, approved = false) {
    const cmd = String(rawCmd || '').trim();
    if (!cmd) return;

    if (!approved) {
      const gate = checkPreApproval(cmd);
      if (gate) {
        pendingApproval = { cmd, forcedId };
        $('#approval-reason').textContent = gate;
        $('#approval-cmd-preview').textContent = `[${bizScope === 'dephos' ? 'De Phos 외부 제휴' : '밥상충전소'}] ${cmd}`;
        $('#approval-modal')?.classList.remove('hidden');
        return;
      }
    }

    setViewMode('office');
    clearSeqTimers();

    const babi = getActor('babi');
    const scopeTag = bizScope === 'dephos' ? 'De Phos' : '밥상충전소';
    const cmdShort = cmd.length > 18 ? `${cmd.slice(0, 18)}…` : cmd;

    // ── CASE 0: 대표님 질문/현황 확인 -> 가짜 "업무 완료" 대신 실제 현황을 바비 답변 카드로 즉시 답변! ──
    if (!forcedId && isQuestionOrChat(cmd)) {
      const answerText = buildLiveStatusAnswer(cmd);
      setActorState(babi, 'reporting', {
        x: 52.5, y: 29.0,
        taskText: `대표님 질문 답변 완료: "${cmdShort}"`,
        bubble: '대표님, 답변과 실시간 현황 올려드렸어요! 📋',
        tone: 'ok',
        holdSec: 7
      });
      pushReport(
        '총괄 바비 답변',
        answerText.split('\n')[0],
        'ok',
        { cmd, detail: answerText, showCard: true, sendTelegram: false, moduleUrl: './review.html', moduleLabel: '검수실 · 현황 확인' }
      );
      seqTimers.push(setTimeout(() => {
        setActorState(babi, 'idle', { x: babi.homeX, y: babi.homeY, taskText: babi.defaultIdleTask, bubble: '', holdSec: 0 });
      }, 6500));
      return;
    }

    const targets = detectTargets(cmd, forcedId).map(getActor).filter(Boolean);
    const targetIds = targets.map(a => a.id);
    const targetNames = targets.length ? targets.map(a => a.name).join('·') : '총괄 바비 직접 확인';

    // ── STEP 1 (즉시): 총괄 바비가 먼저 대답하고 접수 확인 표시 ──
    const taskRecord = {
      id: `task_${Date.now().toString(36)}`,
      cmd,
      scopeTag,
      ts: Date.now(),
      at: kstMMDDHHMM(),
      stage: 'received',
      assigneeLabel: '담당 배정 검토 중',
      statusNote: '총괄 바비가 대표님 지시를 접수하고 업무 성격을 확인 중입니다.'
    };
    officeTasks.unshift(taskRecord);
    officeTasks = officeTasks.slice(0, 8);

    setActorState(babi, 'working', {
      x: babi.homeX, y: babi.homeY,
      taskText: `[접수 확인] "${cmdShort}" 내용 분석 및 담당 배정 검토 중`,
      bubble: '네, 대표님! 접수했습니다. 내용 확인 후 담당 배정할게요 ✨',
      tone: 'ok',
      holdSec: 20
    });
    pushReport('총괄 바비', `[${scopeTag}] 대표님 지시 접수: "${cmd}"`, 'info', {
      cmd,
      detail: `대표님 지시를 접수했습니다.\n\n• 지시 내용: ${cmd}\n• 사업 범위: ${scopeTag}\n• 현재 단계: 업무 성격 분석 및 담당 배정 검토 중`
    });
    showToast(`총괄 바비 접수 완료 · 내용 확인 후 담당 배정 중…`);

    const qRes = await enqueueWorkStudioJob(cmd, targetIds.length ? targetIds : ['babi']);
    if (qRes.cmdId) taskRecord.cmdId = qRes.cmdId;

    // ── STEP 2 (1.2s): 바비가 업무 성격 확인 후 적합한 담당 직원(들)에게 배정 & PC 워커 실제 AI 실행 대기 ──
    const assignedActors = targets.length ? targets : [babi];
    seqTimers.push(setTimeout(() => {
      taskRecord.stage = 'assigned';
      taskRecord.assigneeLabel = targetNames;
      taskRecord.statusNote = qRes.type === 'office_ai'
        ? `총괄 바비가 ${targetNames}에게 배정 완료 — PC 워커가 실제 자료 조회 후 결과물을 작성 중입니다.`
        : `총괄 바비가 ${targetNames}에게 배정 완료 — ${qRes.msg}`;
      setActorState(babi, 'working', {
        x: babi.homeX, y: babi.homeY,
        taskText: `[배정·실행 대기] ${targetNames} → "${cmdShort}"`,
        bubble: `확인 완료! ${targetNames}에게 실제 작성 맡겼어요 📋`,
        tone: 'ok',
        holdSec: 25
      });
      showToast(`바비 배정 완료 → ${targetNames} 실제 작업 시작 (완료 시 결과 보고)`);

      assignedActors.forEach(a => {
        if (!a.isHub) emitPulse(babi, a, a.dotColor);
        setActorState(a, 'working', {
          x: a.homeX, y: a.homeY,
          taskText: `[바비 배정 · 실제 작성 중] ${cmd}`,
          bubble: a.isHub ? '실제 자료 확인하며 작성 중…' : '네, 바비님! 바로 작성 시작합니다 💻',
          tone: 'work',
          holdSec: 45
        });
      });

      // Sourcing / full-auto long-running queues immediately notify CEO that real worker queue started
      // ── 수정 지시(자막·스크립트 구간 등) 감지 → 담당 직원에게 실제 패치 작업 라우팅 ──
      const isEditInstruction = /자막|스크립트|구간|대본|수정\s*지시|잘린|~초|초\s*구간/.test(cmd);
      if (isEditInstruction && qRes.type === 'office_ai') {
        const editTargetNames = assignedActors.map(a => a.name).join('·') || '영상 과장';
        const editDetail = [
          `✅ 수정 지시가 ${editTargetNames}에게 실제 배정되었습니다.`,
          '',
          `• 수정 지시 내용: ${cmd}`,
          `• 담당 직원: ${editTargetNames}`,
          `• 처리 방식: PC 워커(office-command-runner)가 해당 구간을 실제 파일에 패치합니다.`,
          `• 현재 PC 워커 상태: ${workerOnline ? '🟢 온라인 (곧 자동 실행 시작)' : '🟡 오프라인 — PC 워커 실행 시 자동 처리'}`,
          `• 결과 확인: 패치 완료 시 대표님 텔레그램과 [영상 대본 스튜디오]에 수정 결과가 자동 보고됩니다.`
        ].join('\n');
        const isRuahPickCmd = /루아픽|ruahpick|오토커머스|스마트스토어|가습기|무드등|센서등|넥워머|건조대|바라클라바/i.test(cmd);
        pushReport('총괄 바비 → 대표님', `[수정 지시 배정] ${editTargetNames}: ${cmd}`, 'ok', {
          cmd,
          detail: editDetail,
          showCard: true,
          sendTelegram: true,
          moduleUrl: isRuahPickCmd ? 'https://babting22.github.io/ruahpick-autocommerce/content/' : './shorts-generator.html',
          moduleLabel: isRuahPickCmd ? '루아픽 상세·숏폼 스튜디오' : '영상 대본 스튜디오'
        });
      }

      if (qRes.type === 'sourcing' || qRes.type === 'full_auto') {
        const realBody = [
          `✅ 실제 PC 무인 워커 작업 큐에 등록되었습니다!`,
          '',
          `• 대표님 지시: ${cmd}`,
          `• 담당 배정: ${targetNames}`,
          `• 큐 등록 내용: ${qRes.msg}`,
          `• 현재 PC 워커 상태: ${workerOnline ? '🟢 온라인 (곧 자동 실행 시작)' : '🟡 오프라인 — PC 워커 실행 시 자동 처리'}`,
          `• 결과 확인: 작업이 완료되면 대표님 텔레그램과 [${qRes.type === 'sourcing' ? '입점 후보 소싱' : '최종 검수실'}]에 실제 결과물이 자동 등록됩니다.`
        ].join('\n');
        pushReport('총괄 바비 → 대표님', `[실제 워커 큐 등록] ${qRes.msg}`, 'ok', {
          cmd,
          detail: realBody,
          showCard: true,
          sendTelegram: true,
          moduleUrl: qRes.type === 'sourcing' ? './sourcing.html' : './review.html',
          moduleLabel: qRes.type === 'sourcing' ? '입점 후보 소싱' : '최종 검수실'
        });
      }
      renderAuxDrawer();
    }, 1200));
  }

  /* ── Character Popover ──────────────────────────────────── */
  function refreshPopover() {
    if (!selectedId) return;
    const a = getActor(selectedId);
    if (!a) return;
    $('#pop-img').src = a.sprite;
    $('#pop-name').textContent = a.fullName;
    $('#pop-tier').textContent = a.tierLabel;
    $('#pop-engine').textContent = a.engine;
    $('#pop-module-link').href = a.moduleUrl;
    $('#pop-module-link').textContent = `${a.moduleLabel} ↗`;
    const stMap = { idle: '라운지 휴식/대기', receiving: '접수 · 이동 중', working: '책상 작업 중', collaborating: '동료 협업 중', reporting: '회의 · 보고 중', completed: '보고 완료', blocked: '막힘 · 확인 필요' };
    $('#pop-state-badge').textContent = stMap[a.state] || '대기 중';
    $('#pop-task').textContent = a.taskText || '대기 중입니다.';

    // Per-staff recent work history inside character card popover
    const popHistEl = $('#pop-history-list');
    if (popHistEl) {
      const staffHist = buildUnifiedWorkHistory().filter(it => it.agentId === a.id).slice(0, 5);
      popHistEl._items = staffHist;
      popHistEl.innerHTML = staffHist.length
        ? staffHist.map((it, idx) => {
            const isBlocked = it.outcome === 'blocked';
            const bCls = isBlocked ? 'text-rose-300 bg-rose-500/20 border-rose-400/40' : 'text-emerald-300 bg-emerald-500/20 border-emerald-400/40';
            return `
              <button type="button" data-pop-hist-idx="${idx}" class="w-full text-left rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 px-2.5 py-1.5 transition-colors cursor-pointer">
                <div class="flex items-center justify-between gap-1.5">
                  <span class="text-[11px] font-semibold text-slate-100 truncate">${esc(it.title)}</span>
                  <span class="px-1.5 py-0.2 rounded-full text-[9px] font-bold border shrink-0 ${bCls}">${isBlocked ? '막힘' : '완료'}</span>
                </div>
                <div class="text-[10px] text-cyan-200/80 mt-0.5">${esc(it.startedLabel)} → ${esc(it.endedLabel)}${it.durationText ? ` (${esc(it.durationText)})` : ''}</div>
              </button>`;
          }).join('')
        : '<div class="text-[11px] text-slate-400 py-1.5 text-center">아직 기록된 업무 이력이 없습니다.</div>';
    }
  }

  function openPopover(id) {
    selectedId = id;
    refreshPopover();
    $('#agent-popover')?.classList.remove('hidden');
    $('#pop-direct-input')?.focus();
  }

  /* ── Voice Recognition (ko-KR) ──────────────────────────── */
  let speechRec = null;
  let listening = false;
  function toggleVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { showToast('이 브라우저는 음성 인식을 지원하지 않습니다.'); return; }
    if (listening && speechRec) { speechRec.stop(); return; }
    speechRec = new SR();
    speechRec.lang = 'ko-KR';
    speechRec.onstart = () => {
      listening = true;
      $('#office-voice-btn')?.classList.add('bg-rose-500/40', 'border-rose-400', 'text-rose-200');
      $('#office-voice-icon').textContent = 'graphic_eq';
      showToast('🎤 말씀해 주세요! (예: "제주 감귤 소싱 조사해줘")');
    };
    speechRec.onresult = ev => {
      const txt = ev.results?.[0]?.[0]?.transcript || '';
      if (txt) {
        $('#office-cmd-input').value = txt;
        runCommand(txt);
      }
    };
    speechRec.onerror = () => showToast('음성 인식이 취소되었거나 마이크 권한이 필요합니다.');
    speechRec.onend = () => {
      listening = false;
      $('#office-voice-btn')?.classList.remove('bg-rose-500/40', 'border-rose-400', 'text-rose-200');
      $('#office-voice-icon').textContent = 'mic';
    };
    speechRec.start();
  }

  /* ── Space Parallax Canvas + Stage FX + Smooth Character Movement Loop ── */
  function fitStageFrame() {
    const mainEl = $('#office-main');
    const stageEl = $('#office-stage');
    if (!mainEl || !stageEl) return;
    const cs = window.getComputedStyle(mainEl);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const mw = Math.max(240, mainEl.clientWidth - padX);
    const mh = Math.max(200, mainEl.clientHeight - padY);
    const aspect = 4 / 3;
    let w = mw;
    let h = w / aspect;
    if (h > mh) {
      h = mh;
      w = h * aspect;
    }
    const fw = Math.floor(w);
    const fh = Math.floor(h);
    stageEl.style.width = `${fw}px`;
    stageEl.style.height = `${fh}px`;
    stageEl.style.setProperty('--stage-h', `${fh}px`);
  }

  function resizeCanvases() {
    fitStageFrame();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    spaceCanvas.width = Math.round(window.innerWidth * dpr);
    spaceCanvas.height = Math.round(window.innerHeight * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rect = fxCanvas.getBoundingClientRect();
    fxCanvas.width = Math.max(1, Math.round(rect.width * dpr));
    fxCanvas.height = Math.max(1, Math.round(rect.height * dpr));
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawSpaceCanvas(dt) {
    const sw = window.innerWidth;
    const sh = window.innerHeight;
    smoothMouseX += (mouseNormX - smoothMouseX) * Math.min(1, dt * 4.2);
    smoothMouseY += (mouseNormY - smoothMouseY) * Math.min(1, dt * 4.2);

    if (!isDraggingSpace) {
      dragOffsetX += dragVelX * dt;
      dragVelX *= Math.pow(0.08, dt);
      // Gentle cosmic drift when exploring deep space
      dragOffsetX += (viewMode === 'space' ? 11 : 4) * dt;
    }

    // Deep cosmic indigo-violet base void
    const bg = sctx.createRadialGradient(sw * 0.5, sh * 0.46, 20, sw * 0.5, sh * 0.5, Math.max(sw, sh) * 0.85);
    bg.addColorStop(0, '#191130');
    bg.addColorStop(0.45, '#0b0a1f');
    bg.addColorStop(1, '#04050e');
    sctx.fillStyle = bg;
    sctx.fillRect(0, 0, sw, sh);

    const panX = dragOffsetX + smoothMouseX * 85;
    const panY = dragOffsetY + smoothMouseY * 42;

    // 1) Seamless mirrored panoramic deep-space nebula backdrop (warm orange-amber + cobalt-blue + violet clouds)
    if (spaceNebulaReady && spaceNebulaImg.naturalWidth > 0) {
      const breathe = 1.08 + Math.sin(animTime * 0.18) * 0.025;
      const imgAspect = spaceNebulaImg.naturalWidth / spaceNebulaImg.naturalHeight;
      const drawH = Math.max(sh * breathe, (sw * breathe) / imgAspect);
      const drawW = drawH * imgAspect;
      const cycleW = drawW * 2;
      const shiftX = (((panX * 0.36) % cycleW) + cycleW) % cycleW;
      const baseY = (sh - drawH) * 0.5 - Math.max(-45, Math.min(45, panY * 0.25));

      sctx.save();
      sctx.globalAlpha = viewMode === 'space' ? 0.96 : 0.48;
      // Draw seamless mirrored tiles: [normal][flipped][normal] covering full viewport
      const startX = -shiftX;
      for (let tile = -1; tile <= 2; tile++) {
        const tx = startX + tile * drawW;
        if (tx + drawW < -10 || tx > sw + 10) continue;
        const mirrored = ((tile % 2) + 2) % 2 === 1;
        if (mirrored) {
          sctx.save();
          sctx.translate(tx + drawW, baseY);
          sctx.scale(-1, 1);
          sctx.drawImage(spaceNebulaImg, 0, 0, drawW, drawH);
          sctx.restore();
        } else {
          sctx.drawImage(spaceNebulaImg, tx, baseY, drawW, drawH);
        }
      }
      sctx.restore();
    }

    // 2) Secondary parallax drifting volumetric nebula glow layer (creates rich 3D depth on drag!)
    sctx.save();
    sctx.globalCompositeOperation = 'screen';
    nebulae.forEach((n, i) => {
      const span = sw * 1.45;
      const nx = (((n.x * sw - panX * n.depth) % span) + span) % span - sw * 0.22;
      const ny = n.y * sh - panY * n.depth * 0.42 + Math.sin(animTime * 0.3 + i * 1.7) * 16;
      const r = Math.max(sw, sh) * n.r;
      const g = sctx.createRadialGradient(nx, ny, 4, nx, ny, r);
      g.addColorStop(0, n.c1);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, sw, sh);
    });
    sctx.restore();

    // 3) Radiant pulsing white-violet central star / core (dead-center inside violet nebula glow!)
    const starSpan = sw * 1.8;
    const coreX = ((((sw * 0.50 + sw * 0.4) - panX * 0.26) % starSpan) + starSpan) % starSpan - sw * 0.4;
    const coreY = sh * 0.46 - Math.max(-35, Math.min(35, panY * 0.18));
    const pulse = 1 + Math.sin(animTime * 2.1) * 0.08;
    const coreScale = viewMode === 'space' ? 1.0 : 0.45;
    sctx.save();
    sctx.globalCompositeOperation = 'screen';
    sctx.globalAlpha = viewMode === 'space' ? 1 : 0.35;
    // Outer lavender-violet aura
    const haloR = Math.min(sw, sh) * 0.24 * coreScale * pulse;
    const halo = sctx.createRadialGradient(coreX, coreY, 2, coreX, coreY, haloR);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    halo.addColorStop(0.08, 'rgba(245, 232, 255, 0.82)');
    halo.addColorStop(0.24, 'rgba(186, 148, 255, 0.34)');
    halo.addColorStop(0.55, 'rgba(116, 78, 198, 0.11)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = halo;
    sctx.beginPath();
    sctx.arc(coreX, coreY, haloR, 0, Math.PI * 2);
    sctx.fill();
    // Bright crisp stellar core
    const coreR = 13 * coreScale * pulse;
    const core = sctx.createRadialGradient(coreX, coreY, 0, coreX, coreY, coreR);
    core.addColorStop(0, 'rgba(255, 255, 255, 1)');
    core.addColorStop(0.55, 'rgba(255, 248, 255, 0.92)');
    core.addColorStop(1, 'rgba(232, 210, 255, 0)');
    sctx.fillStyle = core;
    sctx.beginPath();
    sctx.arc(coreX, coreY, coreR, 0, Math.PI * 2);
    sctx.fill();
    sctx.restore();

    // 4) 3-layer twinkling 3D parallax starfield
    stars.forEach(s => {
      const sx = (((s.x * sw - panX * (s.depth / 60)) % sw) + sw) % sw;
      const sy = (((s.y * sh - panY * (s.depth / 90)) % sh) + sh) % sh;
      const alpha = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(animTime * s.speed + s.phase));
      sctx.globalAlpha = alpha;
      sctx.fillStyle = s.color;
      if (s.glow) {
        sctx.shadowColor = s.color;
        sctx.shadowBlur = 8;
      }
      sctx.beginPath();
      sctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      sctx.fill();
      if (s.glow) sctx.shadowBlur = 0;
    });
    sctx.globalAlpha = 1;

    // Shooting star
    if (!shootingStar && Math.random() < dt * 0.22) {
      shootingStar = { x: Math.random() * sw, y: Math.random() * sh * 0.45, vx: (Math.random() < 0.5 ? 1 : -1) * 460, vy: 210, life: 0, maxLife: 0.75 };
    }
    if (shootingStar) {
      shootingStar.x += shootingStar.vx * dt;
      shootingStar.y += shootingStar.vy * dt;
      shootingStar.life += dt;
      const a = Math.sin((shootingStar.life / shootingStar.maxLife) * Math.PI) * 0.9;
      const g = sctx.createLinearGradient(shootingStar.x, shootingStar.y, shootingStar.x - shootingStar.vx * 0.18, shootingStar.y - shootingStar.vy * 0.18);
      g.addColorStop(0, `rgba(224, 242, 254, ${a})`);
      g.addColorStop(1, 'rgba(224, 242, 254, 0)');
      sctx.strokeStyle = g;
      sctx.lineWidth = 2.2;
      sctx.beginPath();
      sctx.moveTo(shootingStar.x, shootingStar.y);
      sctx.lineTo(shootingStar.x - shootingStar.vx * 0.18, shootingStar.y - shootingStar.vy * 0.18);
      sctx.stroke();
      if (shootingStar.life >= shootingStar.maxLife) shootingStar = null;
    }
  }

  function updateCharactersAndStageFx(dt) {
    const rect = fxCanvas.getBoundingClientRect();
    const fw = rect.width;
    const fh = rect.height;
    fctx.clearRect(0, 0, fw, fh);

    // Draw glowing energy beams for traveling dispatch pulses
    for (let i = stagePulses.length - 1; i >= 0; i--) {
      const p = stagePulses[i];
      p.t += dt * p.speed;
      if (p.t >= 1) { stagePulses.splice(i, 1); continue; }
      const x1 = (p.x1 / 100) * fw, y1 = (p.y1 / 100) * fh;
      const x2 = (p.x2 / 100) * fw, y2 = (p.y2 / 100) * fh;
      const cx = x1 + (x2 - x1) * p.t;
      const cy = y1 + (y2 - y1) * p.t;

      fctx.save();
      fctx.strokeStyle = p.color;
      fctx.globalAlpha = 0.55 * (1 - p.t * 0.5);
      fctx.lineWidth = 2.5;
      fctx.beginPath();
      fctx.moveTo(x1, y1);
      fctx.lineTo(x2, y2);
      fctx.stroke();

      fctx.globalAlpha = 1;
      fctx.fillStyle = p.color;
      fctx.shadowColor = p.color;
      fctx.shadowBlur = 16;
      fctx.beginPath();
      fctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      fctx.fill();
      fctx.restore();
    }

    // Subtle 3D tilt on office stage following mouse parallax
    const stageEl = $('#office-stage');
    if (stageEl && viewMode === 'office') {
      const tx = smoothMouseX * -5;
      const ty = smoothMouseY * -3.5;
      stageEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
    }

    // Smooth character movement + idle cozy wandering
    let countDirty = false;
    actors.forEach((a, idx) => {
      if (a.manualUntil > 0 && animTime >= a.manualUntil) {
        a.manualUntil = 0;
        if (!a.isHub && a.state !== 'idle') {
          a.state = 'idle';
          a.taskText = a.defaultIdleTask;
          a.targetX = a.isDev ? a.homeX : a.loungeX;
          a.targetY = a.isDev ? a.homeY : a.loungeY;
          countDirty = true;
          renderAuxDrawer();
        }
      }

      // Cozy gentle relaxation wandering around each staff member's rest spot when idle
      if (!a.isHub && !a.isDev && a.state === 'idle' && animTime >= a.nextWanderAt) {
        a.nextWanderAt = animTime + 8 + Math.random() * 9;
        if (Math.random() < 0.42) {
          a.targetX = Math.max(12, Math.min(72, a.loungeX + (Math.random() - 0.5) * 4.5));
          a.targetY = Math.max(32, Math.min(84, a.loungeY + (Math.random() - 0.5) * 3.5));
        }
        if (Math.random() < 0.30) {
          a.bubble = IDLE_LINES[idx % IDLE_LINES.length];
          a.bubbleTone = 'info';
          a.bubbleUntil = animTime + 3.4;
        }
      }

      const dx = a.targetX - a.x;
      const dy = a.targetY - a.y;
      const dist = Math.hypot(dx, dy);
      const speed = a.state === 'idle' ? 7.5 : 16.5; // % per sec
      const wasWalking = a.isWalking;
      if (dist > 0.35) {
        const step = Math.min(dist, speed * dt);
        a.x += (dx / dist) * step;
        a.y += (dy / dist) * step;
        a.isWalking = true;
      } else {
        a.isWalking = false;
      }
      if (wasWalking !== a.isWalking) countDirty = true;

      // Update DOM transform & depth-sort z-index by Y position!
      const atHomeDesk = Math.hypot(a.x - a.homeX, a.y - a.homeY) < 2.2;
      const seatedWorking = !a.isWalking && a.state === 'working' && atHomeDesk;
      const seatedLounge = !a.isWalking && a.state === 'idle' && !a.isHub && a.x < 34 && a.y > 65;

      a.el.style.left = `${a.x.toFixed(2)}%`;
      a.el.style.top = `${a.y.toFixed(2)}%`;
      a.el.style.zIndex = String(Math.round(a.y));
      a.el.classList.toggle('is-walking', a.isWalking);
      a.el.classList.toggle('is-working', a.state === 'working');
      a.el.classList.toggle('is-seated-working', seatedWorking);
      a.el.classList.toggle('is-seated-lounge', seatedLounge);
      a.el.classList.toggle('is-idle', a.state === 'idle');
      a.el.classList.toggle('is-blocked', a.state === 'blocked');

      // Speech bubble visibility
      const showBubble = Boolean(a.bubble && animTime < a.bubbleUntil);
      a.bubbleEl.classList.toggle('hidden', !showBubble);
      if (showBubble) {
        if (a.bubbleEl.textContent !== a.bubble) a.bubbleEl.textContent = a.bubble;
        a.bubbleEl.className = `char-bubble tone-${a.bubbleTone || 'info'}`;
      }

      // Status dot color
      a.dotEl.style.background = a.state === 'blocked' ? '#fb7185' : a.state === 'working' ? '#34d399' : a.dotColor;
    });
    if (countDirty) updateTopCounts();
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    if (!document.hidden) {
      animTime += dt;
      drawSpaceCanvas(dt);
      updateCharactersAndStageFx(dt);
    }
    requestAnimationFrame(frame);
  }

  /* ── Event Bindings ─────────────────────────────────────── */
  function bindEvents() {
    window.addEventListener('resize', resizeCanvases);
    if (typeof ResizeObserver !== 'undefined') {
      const mainEl = $('#office-main');
      if (mainEl) {
        const ro = new ResizeObserver(() => resizeCanvases());
        ro.observe(mainEl);
      }
    }
    ['#nav-drawer', '#aux-drawer'].forEach(sel => {
      $(sel)?.addEventListener('transitionend', () => resizeCanvases());
    });

    // Mouse parallax across whole window
    window.addEventListener('mousemove', e => {
      mouseNormX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseNormY = (e.clientY / window.innerHeight - 0.5) * 2;
      if (isDraggingSpace) {
        const dx = e.clientX - dragLastX;
        const dy = e.clientY - dragLastY;
        dragOffsetX -= dx * 1.15;
        dragOffsetY -= dy * 0.45;
        dragVelX = -dx * 16;
        dragLastX = e.clientX;
        dragLastY = e.clientY;
      }
    });

    // Prevent space-canvas drag when scrolling inside reply card / modals / side drawers!
    const startDrag = (clientX, clientY, target) => {
      if (target.closest('button, input, form, a, aside, #agent-popover, #babi-reply-card, #report-detail-modal, #approval-modal')) return;
      isDraggingSpace = true;
      dragLastX = clientX;
      dragLastY = clientY;
      dragVelX = 0;
    };
    window.addEventListener('mousedown', e => startDrag(e.clientX, e.clientY, e.target));
    window.addEventListener('mouseup', () => { isDraggingSpace = false; });
    window.addEventListener('touchstart', e => {
      if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }, { passive: true });
    window.addEventListener('touchmove', e => {
      if (!isDraggingSpace || !e.touches[0]) return;
      const dx = e.touches[0].clientX - dragLastX;
      dragOffsetX -= dx * 1.25;
      dragVelX = -dx * 14;
      dragLastX = e.touches[0].clientX;
    }, { passive: true });
    window.addEventListener('touchend', () => { isDraggingSpace = false; });

    // Top-right view mode buttons
    $('#view-office-btn')?.addEventListener('click', () => setViewMode('office'));
    $('#view-space-btn')?.addEventListener('click', () => setViewMode('space'));

    // Side panels: visible by default on desktop (>= 1024px); clicking icon toggles hide/show!
    function setSidePanel(drawerId, btnId, open) {
      const drawer = $(drawerId);
      const btn = $(btnId);
      if (!drawer) return;
      drawer.classList.toggle('is-collapsed', !open);
      if (btn) {
        btn.classList.toggle('panel-open', open);
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      // Refit starship stage & FX canvas during/after smooth width transition
      setTimeout(resizeCanvases, 60);
      setTimeout(resizeCanvases, 270);
    }

    const isMobileInit = window.innerWidth < 1024;
    setSidePanel('#nav-drawer', '#open-nav-btn', !isMobileInit);
    setSidePanel('#aux-drawer', '#toggle-drawer-btn', !isMobileInit);

    $('#open-nav-btn')?.addEventListener('click', () => {
      const currentlyOpen = !$('#nav-drawer')?.classList.contains('is-collapsed');
      setSidePanel('#nav-drawer', '#open-nav-btn', !currentlyOpen);
    });
    $('#close-nav-btn')?.addEventListener('click', () => setSidePanel('#nav-drawer', '#open-nav-btn', false));
    $('#toggle-drawer-btn')?.addEventListener('click', () => {
      const currentlyOpen = !$('#aux-drawer')?.classList.contains('is-collapsed');
      setSidePanel('#aux-drawer', '#toggle-drawer-btn', !currentlyOpen);
    });
    $('#close-drawer-btn')?.addEventListener('click', () => setSidePanel('#aux-drawer', '#toggle-drawer-btn', false));

    // Aux drawer tabs (진행 업무 / 승인 대기 / 최근 보고 / 업무 이력)
    function switchAuxTab(tabName) {
      activePanelTab = tabName;
      document.querySelectorAll('.panel-tab-btn').forEach(b => {
        const on = b.dataset.panelTab === activePanelTab;
        b.className = on ? 'panel-tab-btn py-1 rounded-md bg-sky-500/30 text-sky-200 font-semibold' : 'panel-tab-btn py-1 rounded-md text-slate-400';
      });
      $('#panel-active')?.classList.toggle('hidden', activePanelTab !== 'active');
      $('#panel-approvals')?.classList.toggle('hidden', activePanelTab !== 'approvals');
      $('#panel-reports')?.classList.toggle('hidden', activePanelTab !== 'reports');
      $('#panel-history')?.classList.toggle('hidden', activePanelTab !== 'history');
      if (activePanelTab === 'history') renderWorkHistoryPanel();
    }

    document.querySelectorAll('.panel-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchAuxTab(btn.dataset.panelTab));
    });

    // Work history panel filters, multi-select unblock checkboxes & detail modal open
    $('#panel-history')?.addEventListener('change', e => {
      const selAll = e.target.closest('#hist-select-all-blocked');
      if (selAll) {
        const rows = ($('#panel-history')._renderedHistory || []).filter(it => it.outcome === 'blocked');
        if (selAll.checked) rows.forEach(it => selectedBlockedIds.add(it.id));
        else rows.forEach(it => selectedBlockedIds.delete(it.id));
        renderWorkHistoryPanel();
        return;
      }
      const chk = e.target.closest('[data-hist-check]');
      if (chk) {
        const id = chk.dataset.histCheck;
        if (chk.checked) selectedBlockedIds.add(id);
        else selectedBlockedIds.delete(id);
        renderWorkHistoryPanel();
      }
    });

    $('#panel-history')?.addEventListener('click', e => {
      if (e.target.closest('input[type="checkbox"], label')) return;
      const bulkBtn = e.target.closest('#hist-unblock-selected-btn');
      if (bulkBtn) {
        const rows = ($('#panel-history')._renderedHistory || []).filter(it => it.outcome === 'blocked' && selectedBlockedIds.has(it.id));
        unblockAndResumeHistoryItems(rows);
        return;
      }
      const singleUnblockBtn = e.target.closest('[data-hist-unblock-one]');
      if (singleUnblockBtn) {
        const id = singleUnblockBtn.dataset.histUnblockOne;
        const rows = $('#panel-history')._renderedHistory || [];
        const item = rows.find(it => it.id === id);
        if (item) unblockAndResumeHistoryItems([item]);
        return;
      }
      const agentBtn = e.target.closest('[data-hist-agent]');
      if (agentBtn) {
        historyAgentFilter = agentBtn.dataset.histAgent || 'all';
        renderWorkHistoryPanel();
        return;
      }
      const outcomeBtn = e.target.closest('[data-hist-outcome]');
      if (outcomeBtn) {
        historyOutcomeFilter = outcomeBtn.dataset.histOutcome || 'all';
        renderWorkHistoryPanel();
        return;
      }
      const cardBtn = e.target.closest('[data-hist-idx]');
      if (cardBtn) {
        const rows = $('#panel-history')._renderedHistory || [];
        const item = rows[Number(cardBtn.dataset.histIdx)];
        if (item) openWorkHistoryDetail(item);
      }
    });

    // Character popover: open per-staff history item or jump to full history tab filtered to this staff!
    $('#pop-history-list')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-pop-hist-idx]');
      if (!btn) return;
      const items = $('#pop-history-list')._items || [];
      const item = items[Number(btn.dataset.popHistIdx)];
      if (item) openWorkHistoryDetail(item);
    });
    $('#pop-open-history-btn')?.addEventListener('click', () => {
      if (!selectedId) return;
      historyAgentFilter = selectedId;
      historyOutcomeFilter = 'all';
      setSidePanel('#aux-drawer', '#toggle-drawer-btn', true);
      switchAuxTab('history');
      $('#agent-popover')?.classList.add('hidden');
    });

    $('#panel-active')?.addEventListener('click', e => {
      const forceBtn = e.target.closest('[data-force-block-live]');
      if (forceBtn) {
        e.stopPropagation();
        forceMarkLiveTaskBlocked(forceBtn.dataset.forceBlockLive);
        return;
      }
      const card = e.target.closest('[data-focus-id]');
      if (card) openPopover(card.dataset.focusId);
    });

    // Click any report card in 최근 보고 to open full report modal!
    $('#panel-reports')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-report-idx]');
      if (!btn) return;
      const rows = $('#panel-reports')._renderedRows || [];
      const rep = rows[Number(btn.dataset.reportIdx)];
      if (rep) openReportDetailModal(rep);
    });

    // Live Babi reply card actions
    $('#babi-reply-close')?.addEventListener('click', () => $('#babi-reply-card')?.classList.add('hidden'));
    $('#babi-reply-open-detail')?.addEventListener('click', () => {
      if (currentReplyReport) openReportDetailModal(currentReplyReport);
    });
    $('#babi-reply-copy')?.addEventListener('click', async () => {
      const txt = currentReplyReport?.detail || currentReplyReport?.text || '';
      if (!txt) return;
      try {
        await navigator.clipboard.writeText(txt);
        showToast('📋 보고서 전문을 클립보드에 복사했습니다!');
      } catch {
        showToast('복사 권한이 필요합니다.');
      }
    });
    $('#babi-reply-send-tg')?.addEventListener('click', async () => {
      if (!currentReplyReport) return;
      const res = await sendReportToTelegram(currentReplyReport);
      showToast(res.ok ? '✈️ 대표님 텔레그램으로 보고서를 전송했습니다!' : `텔레그램 전송 실패: ${res.reason}`);
    });

    // Report detail modal actions (backdrop click & ESC close cleanly!)
    const closeRepModal = () => { modalReport = null; $('#report-detail-modal')?.classList.add('hidden'); };
    $('#rep-modal-close')?.addEventListener('click', closeRepModal);
    $('#rep-modal-ok')?.addEventListener('click', closeRepModal);
    $('#report-detail-modal')?.addEventListener('click', e => {
      if (e.target === $('#report-detail-modal')) closeRepModal();
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('#report-detail-modal')?.classList.contains('hidden')) closeRepModal();
    });
    $('#rep-modal-copy')?.addEventListener('click', async () => {
      const txt = modalReport?.detail || modalReport?.text || '';
      if (!txt) return;
      try {
        await navigator.clipboard.writeText(txt);
        showToast('📋 보고서 전문을 클립보드에 복사했습니다!');
      } catch {
        showToast('복사 권한이 필요합니다. 본문을 드래그해 복사해 주세요.');
      }
    });
    $('#rep-modal-send-tg')?.addEventListener('click', async () => {
      if (!modalReport) return;
      const res = await sendReportToTelegram(modalReport);
      if (res.ok) {
        $('#rep-modal-meta').textContent = `${modalReport.at || ''} · ✈️ 대표님 텔레그램 발송 완료`;
        showToast('✈️ 대표님 텔레그램으로 보고서를 전송했습니다!');
      } else {
        showToast(`텔레그램 전송 실패: ${res.reason}`);
      }
    });

    // Telegram auto-report toggle button
    function refreshTgToggleBtn() {
      const btn = $('#tg-auto-report-btn');
      if (!btn) return;
      btn.textContent = tgAutoReport ? '✈️ 텔레그램 보고 ON' : '✈️ 텔레그램 보고 OFF';
      btn.className = tgAutoReport
        ? 'px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-semibold hover:bg-emerald-500/30'
        : 'px-2 py-0.5 rounded-full bg-white/5 border border-white/15 text-slate-400 font-semibold hover:bg-white/10';
    }
    refreshTgToggleBtn();
    $('#tg-auto-report-btn')?.addEventListener('click', () => {
      tgAutoReport = !tgAutoReport;
      try { localStorage.setItem(TG_AUTO_KEY, tgAutoReport ? 'on' : 'off'); } catch {}
      refreshTgToggleBtn();
      showToast(tgAutoReport ? '✈️ 바비 최종 보고를 대표님 텔레그램으로도 자동 발송합니다.' : '텔레그램 자동 발송을 껐습니다. (화면 보고서함에는 계속 저장됩니다)');
    });

    // Business scope toggle pill (밥상충전소 <-> De Phos 제휴)
    $('#biz-scope-pill')?.addEventListener('click', () => {
      bizScope = bizScope === 'dephos' ? 'babsang' : 'dephos';
      const pill = $('#biz-scope-pill');
      if (bizScope === 'dephos') {
        pill.textContent = 'De Phos 외부 제휴 · 수수료 프로젝트 운영 중';
        pill.className = 'cosmic-pill rounded-full px-3.5 py-1 text-[11px] font-semibold bg-violet-950/90 border border-violet-400/60 text-violet-200 hover:opacity-90 transition-opacity';
        showToast('외부 제휴(수수료) 모드 — De Phos로 전환했습니다.');
      } else {
        pill.textContent = '밥상충전소 · 오토커머스 함께 운영 중';
        pill.className = 'cosmic-pill cosmic-pill-gold rounded-full px-3.5 py-1 text-[11px] font-semibold hover:opacity-90 transition-opacity';
        showToast('밥상충전소 · 오토커머스 기본 모드로 전환했습니다.');
      }
    });

    // 6 Quick Action Chips
    document.querySelectorAll('.quick-chip').forEach(btn => {
      btn.addEventListener('click', () => runQuickAction(btn.dataset.quickCmd));
    });

    // Bottom command bar + voice
    $('#office-cmd-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const inp = $('#office-cmd-input');
      const cmd = (inp?.value || '').trim();
      if (!cmd) return;
      inp.value = '';
      runCommand(cmd);
    });
    $('#office-voice-btn')?.addEventListener('click', toggleVoice);

    // Popover close & direct command
    $('#pop-close-btn')?.addEventListener('click', () => {
      selectedId = null;
      $('#agent-popover')?.classList.add('hidden');
    });
    $('#pop-direct-form')?.addEventListener('submit', e => {
      e.preventDefault();
      const inp = $('#pop-direct-input');
      const cmd = (inp?.value || '').trim();
      if (!cmd) return;
      inp.value = '';
      $('#agent-popover')?.classList.add('hidden');
      runCommand(cmd, selectedId);
    });

    // Close popover when clicking background
    $('#office-stage')?.addEventListener('click', () => {
      selectedId = null;
      $('#agent-popover')?.classList.add('hidden');
    });

    // Pre-approval modal
    $('#approval-cancel-btn')?.addEventListener('click', () => {
      pendingApproval = null;
      $('#approval-modal')?.classList.add('hidden');
      showToast('사전 승인 요청을 취소했습니다.');
    });
    $('#approval-confirm-btn')?.addEventListener('click', () => {
      const p = pendingApproval;
      pendingApproval = null;
      $('#approval-modal')?.classList.add('hidden');
      if (p) runCommand(p.cmd, p.forcedId, true);
    });
  }

  /* ── Boot ───────────────────────────────────────────────── */
  resizeCanvases();
  bindEvents();
  updateTopCounts();
  syncLiveWorkspace();
  setTicker('현재 진행 중인 업무 없음 · 총괄 바비가 대표님 지시를 대기 중입니다');

  setInterval(() => {
    if (window.RuahWorkspaceSync?.pullCloudToLocal) {
      window.RuahWorkspaceSync.pullCloudToLocal().then(() => syncLiveWorkspace()).catch(() => syncLiveWorkspace());
    } else {
      syncLiveWorkspace();
    }
  }, 3500);

  // Live 1-second elapsed timer & health badge ticker while any task is active!
  setInterval(() => {
    if (activePanelTab === 'active' && (cloudLiveTaskCards.length > 0 || officeTasks.some(t => t.stage !== 'reported_to_ceo'))) {
      renderAuxDrawer();
    }
  }, 1000);

  requestAnimationFrame(frame);
})();
