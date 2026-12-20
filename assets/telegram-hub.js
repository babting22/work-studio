/* ============================================================================
 * 루아에프앤비(밥상충전소) 텔레그램 업무 지시 보드 & 실시간 완료 보고 허브
 * - 대표님 텔레그램 지시(/지시)를 전 직원 스튜디오 상단에 실시간 표시
 * - 직원 [완료 보고] 및 정산·작업 보고를 Cloudflare Worker 경유로 텔레그램 전송
 * ============================================================================ */
(() => {
  const META_STORAGE_KEY = 'ruah_workspace_meta_v1';
  const WORKER_URL_KEY = 'ruah_telegram_worker_url_v1';
  const EDITOR_NAME_KEY = 'ruah_editor_name_v1';
  const SETTLEMENT_ROWS_KEY = 'ruah_settlement_rows_v1';
  const SETTLEMENT_HOLIDAYS_KEY = 'ruah_settlement_holidays_v1';

  const SETTLEMENT_METHODS = [
    { name: '신용카드', days: 7 },
    { name: '가상계좌', days: 7 },
    { name: '카카오페이', days: 7 },
    { name: '네이버페이', days: 7 },
    { name: '페이코', days: 7 },
    { name: '토스페이', days: 7 },
    { name: '내통장결제', days: 3 }
  ];

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
  }

  function getStaticConfig() {
    return window.RUAH_CLOUD_CONFIG || {};
  }

  function getWorkerUrl() {
    const local = (localStorage.getItem(WORKER_URL_KEY) || '').trim();
    const shared = String(getStaticConfig().TELEGRAM_WORKER_URL || '').trim();
    return (local || shared).replace(/\/+$/, '');
  }

  function getStudioSecret() {
    return String(getStaticConfig().ACCESS_PIN || 'ruah2026').trim();
  }

  function getEditorName() {
    return (localStorage.getItem(EDITOR_NAME_KEY) || '직원').trim() || '직원';
  }

  function readMeta() {
    try {
      const parsed = JSON.parse(localStorage.getItem(META_STORAGE_KEY) || 'null');
      if (parsed && typeof parsed === 'object') {
        return {
          ...parsed,
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
          lastReportAt: parsed.lastReportAt || ''
        };
      }
    } catch {
      // ignore
    }
    return { tasks: [], lastReportAt: '' };
  }

  function writeMeta(meta) {
    try {
      // Triggers workspace-sync.js Storage.prototype.setItem hook -> Firestore `meta` real-time push!
      localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
    } catch {
      // ignore
    }
    renderTaskBanner();
    updateSidebarBadge();
    renderModalTaskList();
  }

  function nowLabel() {
    const d = new Date();
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  async function sendTelegramReport({ type = 'custom', title = '업무 보고', detail = '' }) {
    const workerUrl = getWorkerUrl();
    if (!workerUrl) {
      return { ok: false, error: '텔레그램 Worker 주소가 아직 설정되지 않았습니다.' };
    }
    try {
      const pageUrl = /^https?:\/\//i.test(window.location.href) ? window.location.href : '';
      const res = await fetch(`${workerUrl}/api/notify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Studio-Secret': getStudioSecret()
        },
        body: JSON.stringify({
          secret: getStudioSecret(),
          type,
          actor: getEditorName(),
          title,
          detail,
          pageUrl
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || `HTTP ${res.status}` };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message || '네트워크 연결 오류' };
    }
  }

  function buildLocalSettlementSummary() {
    let rows = [];
    let holidays = [];
    try { rows = JSON.parse(localStorage.getItem(SETTLEMENT_ROWS_KEY) || '[]') || []; } catch {}
    try { holidays = JSON.parse(localStorage.getItem(SETTLEMENT_HOLIDAYS_KEY) || '[]') || []; } catch {}
    if (!rows.length) return '아직 업로드된 정산 주문 내역이 없습니다.';

    const hSet = new Set(holidays);
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const parseD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12); };
    const isBiz = d => d.getDay() !== 0 && d.getDay() !== 6 && !hSet.has(iso(d));
    const addBiz = (start, cnt) => {
      const d = parseD(start);
      let added = 0;
      while (added < cnt) {
        d.setDate(d.getDate() + 1);
        if (isBiz(d)) added++;
      }
      return iso(d);
    };

    const today = iso(new Date());
    const days = [today];
    const cur = parseD(today);
    while (days.length < 8) {
      cur.setDate(cur.getDate() + 1);
      if (isBiz(cur)) days.push(iso(cur));
    }
    const daySet = new Set(days);
    const mMap = Object.fromEntries(SETTLEMENT_METHODS.map(m => [m.name, m.days]));
    let todayNet = 0, todayCnt = 0, weekNet = 0, weekCnt = 0;

    for (const r of rows) {
      const dCnt = mMap[r.method];
      if (!dCnt || !r.paid_date) continue;
      const due = addBiz(r.paid_date, dCnt);
      if (!daySet.has(due)) continue;
      const amt = Number(r.amount) || 0;
      const net = amt - Math.round(amt * 0.033);
      weekNet += net;
      weekCnt++;
      if (due === today) {
        todayNet += net;
        todayCnt++;
      }
    }
    const fmt = n => `₩${new Intl.NumberFormat('ko-KR').format(Math.round(n))}`;
    return `오늘(${today}) 입금 예정: ${fmt(todayNet)} (${todayCnt}건)\nD+0~D+7 총 정산 예정: ${fmt(weekNet)} (${weekCnt}건)\n누적 주문: ${rows.length.toLocaleString('ko-KR')}건`;
  }

  function detectCurrentPageContext() {
    const path = (window.location.pathname || '').toLowerCase();
    if (path.includes('detail-builder')) {
      const name = document.getElementById('product-name')?.value?.trim() || '상세페이지 작업';
      return { type: 'detail', title: `상세페이지 작업 보고 (${name})`, detail: `상품명: ${name}\n상태: 상세페이지 8섹션 구성 및 편집 진행/완료` };
    }
    if (path.includes('blog-generator')) {
      const title = document.getElementById('blog-title-input')?.value?.trim() || document.getElementById('topic-title')?.value?.trim() || '네이버 블로그 초안';
      return { type: 'blog', title: '네이버 블로그 초안 보고', detail: `제목/주제: ${title}\n상태: 네이버 SEO 블로그 초안 작성 완료` };
    }
    if (path.includes('shorts-generator')) {
      const name = document.getElementById('shorts-product-name')?.textContent?.trim() || document.getElementById('shorts-topic-title')?.value?.trim() || '숏츠 영상';
      return { type: 'shorts', title: '숏츠 영상 제작 보고', detail: `대상: ${name}\n상태: 9:16 숏츠 대본·음성·BGM 제작 완료` };
    }
    return { type: 'settlement', title: '정산 예정 현황 보고', detail: buildLocalSettlementSummary() };
  }

  function kstDateOfIso(isoStr) {
    const ms = isoStr ? Date.parse(isoStr) : Date.now();
    if (Number.isNaN(ms)) return '';
    return new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function kstTodayStr() {
    return kstDateOfIso(null);
  }

  function isTaskClosed(t) {
    return Boolean(t && (t.status === 'done' || t.status === 'cancelled' || t.status === 'error'));
  }

  function getTaskReportDateKst(t) {
    if (!t) return '';
    return String(t.completedDateKst || kstDateOfIso(t.completedAt || t.createdAt) || '');
  }

  function getLogReportDateKst(l) {
    if (!l) return '';
    return String(l.reportedDateKst || kstDateOfIso(l.reportedAt || l.iso) || '');
  }

  let rolloverRunning = false;
  async function runDailyRolloverIfNeeded() {
    if (rolloverRunning) return;
    const meta = readMeta();
    const todayKst = kstTodayStr();
    const tasks = Array.isArray(meta.tasks) ? meta.tasks : [];
    const logs = Array.isArray(meta.agentLogs) ? meta.agentLogs : [];
    const autoJobs = Array.isArray(meta.autoJobs) ? meta.autoJobs : [];

    const oldTasks = tasks.filter(t => isTaskClosed(t) && getTaskReportDateKst(t) && getTaskReportDateKst(t) < todayKst);
    const oldLogs = logs.filter(l => l.status !== 'running' && getLogReportDateKst(l) && getLogReportDateKst(l) < todayKst);
    const oldJobs = autoJobs.filter(j => (j.status === 'done' || j.status === 'error') && kstDateOfIso(j.updatedAt || j.createdAt) && kstDateOfIso(j.updatedAt || j.createdAt) < todayKst);

    if (!oldTasks.length && !oldLogs.length && !oldJobs.length) return;
    rolloverRunning = true;
    try {
      const backupDate = getTaskReportDateKst(oldTasks[0]) || getLogReportDateKst(oldLogs[0]) || kstDateOfIso(oldJobs[0]?.updatedAt || oldJobs[0]?.createdAt) || todayKst;
      const doneCnt = oldTasks.filter(t => t.status === 'done').length;
      const errCnt = oldTasks.filter(t => t.status === 'error').length;
      const cancelCnt = oldTasks.filter(t => t.status === 'cancelled').length;

      if (window.RuahArchiveHub && typeof window.RuahArchiveHub.archiveCurrentWork === 'function') {
        await window.RuahArchiveHub.archiveCurrentWork({
          kind: 'task_done',
          title: `[일일 업무·AI 처리 이력 백업] ${backupDate}`,
          brand: '일일 자동 백업',
          category: '업무·AI 이력',
          summary: `${backupDate} 마감 자동 백업 — 완료 ${doneCnt}건 · 실패 ${errCnt}건 · 취소 ${cancelCnt}건 · AI 이력 ${oldLogs.length}건`,
          tags: ['일일백업', backupDate],
          payloadObj: { backupDate, tasks: oldTasks, agentLogs: oldLogs, autoJobs: oldJobs }
        }).catch(() => {});
      }

      const fresh = readMeta();
      const maxSeq = Math.max(
        Number(fresh.lastSeqNo) || 0,
        (fresh.tasks || []).reduce((m, t) => Math.max(m, Number(t.no) || 0), 0),
        (fresh.agentLogs || []).reduce((m, l) => Math.max(m, Number(l.no) || 0), 0)
      );
      fresh.lastSeqNo = maxSeq;
      const oldTaskIds = new Set(oldTasks.map(t => t.id));
      const oldLogIds = new Set(oldLogs.map(l => l.id));
      const oldJobIds = new Set(oldJobs.map(j => j.id));
      fresh.tasks = (fresh.tasks || []).filter(t => !oldTaskIds.has(t.id));
      fresh.agentLogs = (fresh.agentLogs || []).filter(l => !oldLogIds.has(l.id));
      fresh.autoJobs = (fresh.autoJobs || []).filter(j => !oldJobIds.has(j.id));
      fresh.lastRolloverDate = todayKst;
      writeMeta(fresh);
    } finally {
      rolloverRunning = false;
    }
  }

  async function completeTask(taskId, note = '', opts = {}) {
    const meta = readMeta();
    const target = meta.tasks.find(t => t.id === taskId);
    if (!target) return;
    const cleanNote = String(note || '').trim();
    const isCancel = Boolean(opts.forceCancel) || /취소/i.test(cleanNote);
    const nowIso = new Date().toISOString();
    const todayKst = kstTodayStr();

    target.status = isCancel ? 'cancelled' : 'done';
    target.completedBy = getEditorName();
    target.completedAt = nowIso;
    target.completedDateKst = todayKst;
    target.completedLabel = nowLabel();
    target.completedNote = cleanNote || (isCancel ? '취소 처리 (DB·폴더 삭제)' : '');
    writeMeta(meta);

    if (isCancel) {
      let purgeRes = { ok: false, dbDeletedCount: 0, foldersTrashed: 0, filesTrashed: 0, sheetRowsDeleted: 0, targetName: '' };
      if (window.RuahArchiveHub && typeof window.RuahArchiveHub.purgeCancelledWork === 'function') {
        purgeRes = await window.RuahArchiveHub.purgeCancelledWork({
          taskText: target.text,
          taskNo: target.no,
          reason: target.completedNote
        }).catch(() => purgeRes);
      }

      const purgeLine = `DB 정리 결과: 영구DB ${purgeRes.dbDeletedCount || 0}건 · 드라이브 폴더 ${purgeRes.foldersTrashed || 0}개(파일 ${purgeRes.filesTrashed || 0}개) · 대장 시트 ${purgeRes.sheetRowsDeleted || 0}행 삭제${purgeRes.draftsCleared ? ' · 현재 스튜디오 초안 초기화' : ''}`;
      const cancelReportText = [
        `지시 #${target.no}: ${target.text}`,
        `취소 사유: ${target.completedNote}`,
        purgeLine
      ].join('\n');

      const res = await sendTelegramReport({
        type: 'task_done',
        title: `🗑️ 업무 취소 · DB 삭제 보고 (#${target.no})`,
        detail: cancelReportText
      });

      showHubToast(
        `#${target.no} 취소 완료! (DB ${purgeRes.dbDeletedCount || 0}건 · 드라이브 폴더 ${purgeRes.foldersTrashed || 0}개 · 시트 ${purgeRes.sheetRowsDeleted || 0}행 삭제)${res.ok ? '' : ' [텔레그램 미연결]'}`
      );
      return;
    }

    const reportText = [
      `지시 #${target.no}: ${target.text}`,
      target.completedNote ? `완료 메모: ${target.completedNote}` : ''
    ].filter(Boolean).join('\n');

    const res = await sendTelegramReport({
      type: 'task_done',
      title: `업무 완료 보고 (#${target.no})`,
      detail: reportText
    });

    // Also persist completed boss task into permanent Archive DB + Google Sheets ledger
    if (window.RuahArchiveHub && typeof window.RuahArchiveHub.archiveCurrentWork === 'function') {
      window.RuahArchiveHub.archiveCurrentWork({
        kind: 'task_done',
        title: `#${target.no} ${target.text}`.slice(0, 140),
        brand: target.assignedBy || '대표님 지시',
        category: '사내 업무 완료',
        summary: target.completedNote ? `완료 메모: ${target.completedNote}` : `${target.completedBy} 완료 처리`,
        tags: ['업무완료', target.completedBy || '직원'],
        payloadObj: { task: target }
      }).catch(() => {});
    }
    showHubToast(
      res.ok
        ? `#${target.no} 업무를 완료 처리하고 대표님 텔레그램으로 보고했습니다!`
        : `#${target.no} 업무를 완료 저장했습니다. (텔레그램 미연결: ${res.error})`
    );
  }

  function showHubToast(text) {
    const existing = document.getElementById('toast');
    const existingText = document.getElementById('toastText');
    if (existing && existingText) {
      existingText.textContent = text;
      existing.classList.remove('hidden-toast');
      setTimeout(() => existing.classList.add('hidden-toast'), 3400);
      return;
    }
    let el = document.getElementById('ruah-tg-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ruah-tg-toast';
      el.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147482600;background:#171D18;color:#ECF3EA;padding:12px 16px;border-radius:10px;font-size:13px;font-weight:600;box-shadow:0 12px 28px rgba(0,0,0,0.22);max-width:360px;';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.display = 'none'; }, 3400);
  }

  const ORCH_COLLAPSED_KEY = 'ruah_orch_board_collapsed_v1';

  const AGENT_DIRECTORY = [
    { key: 'orchestrator',    icon: 'hub',            emoji: '🧠', name: '총괄 오케스트레이터', role: '지시 해석 · 업무 배분',     kind: 'text',  legacyKey: 'orchestrator' },
    { key: 'researcher',      icon: 'travel_explore', emoji: '🔍', name: '리서치 · OCR',        role: '웹서치 · 표시사항 판독',     kind: 'text',  legacyKey: 'researcher' },
    { key: 'detail_writer',   icon: 'edit_note',      emoji: '✍️', name: '상세 작성 에이전트',  role: '8섹션 설득 카피 · FAQ',      kind: 'text',  legacyKey: 'detail' },
    { key: 'detail_designer', icon: 'palette',        emoji: '🎨', name: '상세 디자인 에이전트', role: '860px 실사 화보 · 누끼·PNG', kind: 'image', legacyKey: 'detail' },
    { key: 'blog_writer',     icon: 'article',        emoji: '📝', name: '블로그 에이전트',     role: 'SEO 장문 · 레시피 · 동선',   kind: 'text',  legacyKey: 'blog' },
    { key: 'shorts_creator',  icon: 'movie_edit',     emoji: '🎬', name: '숏츠 에이전트',       role: '30초 후킹 대본 · MP4 영상',  kind: 'text',  legacyKey: 'shorts' },
    { key: 'qa',              icon: 'verified_user',  emoji: '🛡️', name: '교차 검수(QA)',       role: '이미지·내용·레시피 검수',    kind: 'text',  legacyKey: 'qa' },
    { key: 'settlement',      icon: 'payments',       emoji: '💰', name: '정산 브리핑',         role: '매일 09:00 자동 보고',       kind: 'text',  legacyKey: 'settlement' }
  ];

  function defaultOrchestration() {
    return {
      runId: '',
      command: '',
      targetName: '',
      mode: 'idle',
      status: 'idle',
      progress: 0,
      startedAt: '',
      updatedAt: '',
      agents: {
        orchestrator:    { status: 'idle', detail: '텔레그램·스튜디오 지시 대기 중', updatedAt: '', href: '' },
        researcher:      { status: 'idle', detail: '웹서치 · 표시사항 OCR 대기', updatedAt: '', href: 'detail-builder.html' },
        detail_writer:   { status: 'idle', detail: '8섹션 설득 카피·FAQ 작성 대기', updatedAt: '', href: 'detail-builder.html' },
        detail_designer: { status: 'idle', detail: '860px 실사 화보·누끼·PNG 대기', updatedAt: '', href: 'detail-builder.html' },
        blog_writer:     { status: 'idle', detail: '네이버 SEO 장문·레시피 대기', updatedAt: '', href: 'blog-generator.html' },
        shorts_creator:  { status: 'idle', detail: '30초 4컷 대본·MP4 대기', updatedAt: '', href: 'shorts-generator.html' },
        qa:              { status: 'idle', detail: '이미지·레시피·문구 교차 검수 대기', updatedAt: '', href: 'review.html' },
        settlement:      { status: 'idle', detail: '매일 09:00 자동 브리핑 대기', updatedAt: '', href: 'index.html' }
      },
      history: []
    };
  }

  function getOrchestrationState() {
    const meta = readMeta();
    const def = defaultOrchestration();
    const raw = meta.orchestration && typeof meta.orchestration === 'object' ? meta.orchestration : {};
    const rawAgents = raw.agents || {};
    const mergedAgents = { ...def.agents, ...rawAgents };
    // Backward compatibility with legacy 5-agent snapshots (detail -> detail_writer + detail_designer, blog -> blog_writer, shorts -> shorts_creator)
    if (!rawAgents.detail_writer && rawAgents.detail) {
      mergedAgents.detail_writer = { ...rawAgents.detail, detail: rawAgents.detail.detail || '8섹션 카피·소구점 작성 완료' };
    }
    if (!rawAgents.detail_designer && rawAgents.detail) {
      mergedAgents.detail_designer = { ...rawAgents.detail };
    }
    if (!rawAgents.blog_writer && rawAgents.blog) {
      mergedAgents.blog_writer = { ...rawAgents.blog };
    }
    if (!rawAgents.shorts_creator && rawAgents.shorts) {
      mergedAgents.shorts_creator = { ...rawAgents.shorts };
    }

    const merged = {
      ...def,
      ...raw,
      agents: mergedAgents,
      history: Array.isArray(raw.history) ? raw.history : []
    };

    if (merged.status === 'idle') {
      try {
        const sp = JSON.parse(localStorage.getItem('ruah_shared_product_v1') || 'null');
        const bd = JSON.parse(localStorage.getItem('ruah_blog_draft_v2') || 'null');
        const sd = JSON.parse(localStorage.getItem('ruah_shorts_draft_v1') || 'null');
        const logs = Array.isArray(meta.agentLogs) ? meta.agentLogs : [];
        if (sp && sp.productName) {
          merged.agents.detail_writer = { ...merged.agents.detail_writer, detail: `최근 작성: ${sp.productName.slice(0, 26)}`, href: 'detail-builder.html' };
          merged.agents.detail_designer = { ...merged.agents.detail_designer, detail: `860px 디자인 연동: ${sp.productName.slice(0, 22)}`, href: 'detail-builder.html' };
        }
        if (bd && bd.post?.title) {
          merged.agents.blog_writer = { ...merged.agents.blog_writer, detail: `최근 초안: ${bd.post.title.slice(0, 28)}`, href: 'blog-generator.html' };
        }
        if (sd && sd.linkedProductName) {
          merged.agents.shorts_creator = { ...merged.agents.shorts_creator, detail: `최근 30초 숏츠: ${sd.linkedProductName.slice(0, 26)}`, href: 'shorts-generator.html' };
        }
        if (logs.length && !merged.history.length) {
          merged.history = logs.slice(0, 8).map(l => ({
            id: l.id || l.at,
            status: l.status || 'done',
            summary: l.summary || '',
            at: l.at || ''
          }));
        }
      } catch {
        // ignore
      }
    }
    return merged;
  }

  function ensureOrchStyles() {
    if (document.getElementById('ruah-orch-keyframes')) return;
    const st = document.createElement('style');
    st.id = 'ruah-orch-keyframes';
    st.textContent = `
      @keyframes ruahPulseDot {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.45); opacity: 0.45; }
      }
      .ruah-pulse-dot {
        display: inline-block;
        width: 8px;
        height: 8px;
        border-radius: 999px;
        background: #00696B;
        animation: ruahPulseDot 1.2s ease-in-out infinite;
      }
    `;
    document.head.appendChild(st);
  }

  function agentStatusStyle(status) {
    if (status === 'running') {
      return {
        pill: '<span style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;background:#D6F0F0;color:#005254;font-size:10.5px;font-weight:700;"><i class="ruah-pulse-dot"></i>작업 중</span>',
        cardBg: '#F0FAFA',
        cardBorder: '#57B0B2',
        titleColor: '#005254'
      };
    }
    if (status === 'done') {
      return {
        pill: '<span style="padding:2px 8px;border-radius:999px;background:#DCEFE0;color:#1D5B45;font-size:10.5px;font-weight:700;">✓ 완료</span>',
        cardBg: '#F6FBF6',
        cardBorder: '#A9CFAF',
        titleColor: '#1D5B45'
      };
    }
    if (status === 'queued') {
      return {
        pill: '<span style="padding:2px 8px;border-radius:999px;background:#FFF3DF;color:#8A4B00;font-size:10.5px;font-weight:700;">⏳ 대기</span>',
        cardBg: '#FFFDF8',
        cardBorder: '#E5CFA8',
        titleColor: '#7A4700'
      };
    }
    if (status === 'error') {
      return {
        pill: '<span style="padding:2px 8px;border-radius:999px;background:#FDECEB;color:#BA1A1A;font-size:10.5px;font-weight:700;">! 오류</span>',
        cardBg: '#FFF8F8',
        cardBorder: '#E6B3B0',
        titleColor: '#BA1A1A'
      };
    }
    if (status === 'skipped') {
      return {
        pill: '<span style="padding:2px 8px;border-radius:999px;background:#EFF2EE;color:#788178;font-size:10.5px;font-weight:600;">생략</span>',
        cardBg: '#FAFBFA',
        cardBorder: '#E2E7E1',
        titleColor: '#6E766E'
      };
    }
    return {
      pill: '<span style="padding:2px 8px;border-radius:999px;background:#EFF2EE;color:#5A625B;font-size:10.5px;font-weight:600;">대기</span>',
      cardBg: '#FFFFFF',
      cardBorder: '#DCE3DB',
      titleColor: '#334034'
    };
  }

  function renderAgentPipelineCards(orch, includeSettlement = false) {
    const list = includeSettlement ? AGENT_DIRECTORY : AGENT_DIRECTORY.slice(0, 7);
    const router = window.RuahAiRouter;
    return list.map(meta => {
      const ag = orch.agents[meta.key] || { status: 'idle', detail: meta.role, updatedAt: '', href: '' };
      const st = agentStatusStyle(ag.status);
      const canOpen = Boolean(ag.href) && (ag.status === 'done' || includeSettlement);
      const badge = router
        ? router.getModelBadge(meta.key)
        : { label: meta.kind === 'image' ? 'Nano Banana 2.1' : 'Gemini Flash', icon: '🔵', bg: '#EFF6FF', border: '#BFDBFE', color: '#1E40AF', modelId: '' };

      let modelControlHtml = `<span style="display:inline-flex;align-items:center;gap:3px;padding:1.5px 6px;border-radius:999px;background:${badge.bg};border:1px solid ${badge.border};color:${badge.color};font-size:10px;font-weight:700;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;">${badge.icon} ${escapeHtml(badge.label)}</span>`;
      if (includeSettlement && router) {
        const opts = meta.kind === 'image' ? router.IMAGE_MODEL_OPTIONS : router.TEXT_MODEL_OPTIONS;
        const curModel = router.getAgentModel(meta.key);
        modelControlHtml = `
          <select data-agent-model-select="${escapeHtml(meta.key)}" aria-label="${escapeHtml(meta.name)} 모델 선택" style="width:100%;padding:3px 6px;border-radius:6px;border:1px solid ${badge.border};background:${badge.bg};color:${badge.color};font-size:10.5px;font-weight:700;cursor:pointer;outline:none;">
            ${opts.map(o => `<option value="${escapeHtml(o.id)}" ${o.id === curModel ? 'selected' : ''}>${o.provider === 'claude' ? '🟠' : o.provider === 'openai' ? '🟢' : '🔵'} ${escapeHtml(o.label)} (${escapeHtml(o.tag)})</option>`).join('')}
          </select>`;
      }

      return `
        <div style="background:${st.cardBg};border:1.5px solid ${st.cardBorder};border-radius:10px;padding:10px 11px;display:flex;flex-direction:column;gap:6px;min-width:0;position:relative;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:12px;font-weight:700;color:${st.titleColor};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${meta.emoji} ${escapeHtml(meta.name)}</span>
            ${st.pill}
          </div>
          <div style="display:flex;align-items:center;gap:4px;">
            ${modelControlHtml}
          </div>
          <div style="font-size:11.5px;color:#39433A;line-height:1.45;word-break:keep-all;min-height:30px;">
            ${escapeHtml(ag.detail || meta.role)}
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:auto;padding-top:4px;border-top:1px dashed rgba(0,0,0,0.07);">
            <span style="font-size:10px;color:#788178;">${ag.updatedAt ? escapeHtml(ag.updatedAt) : escapeHtml(meta.role)}</span>
            ${canOpen ? `<a href="${escapeHtml(ag.href)}" style="font-size:10.5px;font-weight:700;color:#00696B;text-decoration:none;white-space:nowrap;">열기 ↗</a>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function isOrchestrationStale(orch) {
    if (!orch || orch.status !== 'running') return false;
    if (orch.updatedAtIso) {
      const ts = Date.parse(orch.updatedAtIso);
      if (Number.isFinite(ts) && Date.now() - ts > 2 * 60 * 1000) return true;
    }
    // Also detect older format without updatedAtIso by parsing "M/D HH:MM"
    const m = String(orch.updatedAt || orch.startedAt || '').match(/^(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})$/);
    if (m) {
      const now = new Date();
      const dt = new Date(now.getFullYear(), Number(m[1]) - 1, Number(m[2]), Number(m[3]), Number(m[4]));
      if (now.getTime() - dt.getTime() > 2 * 60 * 1000) return true;
    }
    return false;
  }

  function hasActiveRunningWork(meta) {
    const orch = meta?.orchestration || {};
    if (orch.status === 'running') return true;
    if ((meta?.autoJobs || []).some(j => j.status === 'running' || j.status === 'queued')) return true;
    if ((meta?.reviewQueue || []).some(r => r.status === 'rebuilding_shorts' || r.status === 'publishing' || r.status === 'approved')) return true;
    return false;
  }

  async function stopActiveOrchestration() {
    if (!window.confirm('현재 진행 중이거나 대기 중인 AI 에이전트·무인 제작·자동 발행 작업을 즉시 중지할까요?')) {
      return;
    }
    const meta = readMeta();
    const nowIso = new Date().toISOString();
    const nowLbl = nowLabel();
    const kstNow = new Date(Date.now() + 9 * 3600 * 1000);
    const todayKst = kstNow.toISOString().slice(0, 10);
    const prevOrch = meta.orchestration || {};
    const prevLabel = prevOrch.command || prevOrch.targetName || '진행 중 작업';
    const prevHist = Array.isArray(prevOrch.history) ? prevOrch.history : [];

    meta.stopRequestedAt = nowIso;
    meta.autoJobs = (meta.autoJobs || []).map(j =>
      (j.status === 'running' || j.status === 'queued')
        ? { ...j, status: 'cancelled', progressText: `진행 중지됨 (${nowLbl})`, updatedAt: nowIso, updatedLabel: nowLbl }
        : j
    );
    meta.reviewQueue = (meta.reviewQueue || []).map(r =>
      (r.status === 'rebuilding_shorts' || r.status === 'publishing' || r.status === 'approved')
        ? { ...r, status: 'pending_review', autoPublishAfterRebuild: false, summary: `대표님 요청으로 진행 중지됨 (${nowLbl})` }
        : r
    );
    meta.tasks = (meta.tasks || []).map(t =>
      t.agentStatus === 'running'
        ? { ...t, status: 'done', agentStatus: 'cancelled', completedBy: getEditorName(), completedLabel: nowLbl, completedAt: nowIso, completedDateKst: todayKst, completedNote: '오케스트레이션 진행 중지' }
        : t
    );

    const maxT = (meta.tasks || []).reduce((mx, t) => Math.max(mx, Number(t.no) || 0), 0);
    const maxL = (meta.agentLogs || []).reduce((mx, l) => Math.max(mx, Number(l.no) || 0), 0);
    const seqNo = Math.max(Number(meta.lastSeqNo) || 0, maxT, maxL) + 1;
    meta.lastSeqNo = seqNo;
    meta.agentLogs = [
      {
        id: `stop_${Date.now().toString(36)}`,
        no: seqNo,
        kind: 'full_auto',
        status: 'cancelled',
        summary: `[진행 중지] ${prevLabel} — 대표님 요청으로 에이전트 작업 중단`,
        links: [{ label: '검수·발행실', href: 'review.html' }],
        at: nowLbl,
        iso: nowIso,
        reportedAt: nowIso,
        reportedDateKst: todayKst
      },
      ...(meta.agentLogs || [])
    ].slice(0, 80);

    const nextOrch = defaultOrchestration();
    nextOrch.status = 'idle';
    nextOrch.progress = 0;
    nextOrch.command = '';
    nextOrch.targetName = '';
    nextOrch.updatedAt = nowLbl;
    nextOrch.updatedIso = nowIso;
    nextOrch.history = [
      { status: 'error', targetName: prevOrch.targetName || '중지됨', summary: `[진행 중지] ${prevLabel}`, at: nowLbl },
      ...prevHist
    ].slice(0, 20);
    meta.orchestration = nextOrch;

    writeMeta(meta);
    if (window.RuahWorkspaceSync?.pushAllLocalToCloud) {
      await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
    }
    renderOrchestrationBoard();
    renderOrchestrationModalBody();
    showHubToast('🛑 AI 오케스트레이션 및 대기·진행 작업을 즉시 중지했습니다.');
  }

  function resetStuckOrchestration() {
    const meta = readMeta();
    meta.orchestration = defaultOrchestration();
    meta.tasks = (meta.tasks || []).map(t =>
      t.agentStatus === 'running'
        ? { ...t, status: 'done', agentStatus: 'error', completedBy: getEditorName(), completedLabel: nowLabel(), completedNote: '시간 초과 초기화' }
        : t
    );
    writeMeta(meta);
    renderOrchestrationBoard();
    renderOrchestrationModalBody();
    showHubToast('멈춰 있던 AI 오케스트레이션 상태를 초기화했습니다.');
  }

  /* ── Top Live AI Orchestration Board ─────────────────────── */
  function renderOrchestrationBoard() {
    const main = document.querySelector('main > div') || document.querySelector('main');
    if (!main) return;
    ensureOrchStyles();

    const orch = getOrchestrationState();
    const isStale = isOrchestrationStale(orch);
    let board = document.getElementById('ruah-ai-orch-board');

    // Only auto-show top board when an AI orchestration run is active or completed
    if (orch.status === 'idle' && !orch.targetName) {
      if (board) board.remove();
      return;
    }

    if (orch.status === 'running' && !isStale) {
      sessionStorage.removeItem(ORCH_COLLAPSED_KEY);
    }
    const isCollapsed = sessionStorage.getItem(ORCH_COLLAPSED_KEY) === '1' && (orch.status !== 'running' || isStale);

    if (!board) {
      board = document.createElement('section');
      board.id = 'ruah-ai-orch-board';
      board.setAttribute('aria-label', '루아 AI 에이전트 오케스트레이션 현황');
      board.style.cssText = 'background:#FFFFFF;border:1px solid #B7D4BC;border-radius:14px;padding:12px 16px;box-shadow:0 4px 16px rgba(23,29,24,0.05);display:flex;flex-direction:column;gap:10px;';
      const taskBanner = document.getElementById('ruah-tg-task-banner');
      if (taskBanner && taskBanner.parentNode === main) {
        main.insertBefore(board, taskBanner);
      } else {
        main.insertBefore(board, main.firstChild);
      }
    }

    const statusChip = isStale
      ? '<span style="padding:3px 9px;border-radius:999px;background:#FFF0DC;color:#8A4B00;font-size:11px;font-weight:700;">⚠️ 응답 시간 초과 · 초기화 후 재지시 필요</span>'
      : orch.status === 'running'
        ? `<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:#D6F0F0;color:#005254;font-size:11px;font-weight:700;"><i class="ruah-pulse-dot"></i>AI 에이전트 가동 중 · ${orch.progress}%</span>`
        : orch.status === 'error'
          ? '<span style="padding:3px 9px;border-radius:999px;background:#FDECEB;color:#BA1A1A;font-size:11px;font-weight:700;">⚠️ 처리 오류</span>'
          : `<span style="padding:3px 9px;border-radius:999px;background:#DCEFE0;color:#1D5B45;font-size:11px;font-weight:700;">✅ 오케스트레이션 완료 (${escapeHtml(orch.updatedAt || '')})</span>`;

    board.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">
          <span class="material-symbols-outlined" style="font-size:20px;color:#00696B;" aria-hidden="true">hub</span>
          <strong style="font-size:13.5px;color:#171D18;">루아 AI 에이전트 오케스트레이션</strong>
          ${statusChip}
          ${orch.targetName ? `<span style="font-size:12px;color:#424841;font-weight:600;">· ${escapeHtml(orch.targetName)}</span>` : ''}
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          ${(orch.status === 'running' || hasActiveRunningWork(readMeta())) ? '<button type="button" data-stop-orch style="border:1px solid #DC2626;background:#FEF2F2;color:#B91C1C;border-radius:999px;padding:4px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">🛑 진행 중지</button>' : ''}
          ${(isStale || orch.status === 'error') ? '<button type="button" data-reset-orch style="border:1px solid #E5B98A;background:#FFF6EA;color:#8A4B00;border-radius:999px;padding:4px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">상태 초기화</button>' : ''}
          <button type="button" data-open-orch-modal style="border:1px solid #9EC4A3;background:#F5FBF2;color:#1D5B45;border-radius:999px;padding:4px 10px;font-size:11.5px;font-weight:700;cursor:pointer;">관제판 전체 보기</button>
          <button type="button" data-toggle-orch-board style="border:1px solid #D3DBD2;background:#FFFFFF;color:#5A625B;border-radius:999px;padding:4px 9px;font-size:11.5px;font-weight:600;cursor:pointer;">${isCollapsed ? '펼치기 ▾' : '접기 ▴'}</button>
        </div>
      </div>
      ${isCollapsed ? '' : `
        <div style="height:6px;border-radius:999px;background:#EAF0EA;overflow:hidden;">
          <div style="height:100%;width:${Math.min(100, Math.max(5, Number(orch.progress) || 0))}%;background:linear-gradient(90deg,#335337,#00696B);transition:width 400ms ease;"></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:8px;">
          ${renderAgentPipelineCards(orch, false)}
        </div>
      `}
    `;

    board.querySelector('[data-stop-orch]')?.addEventListener('click', stopActiveOrchestration);
    board.querySelector('[data-reset-orch]')?.addEventListener('click', resetStuckOrchestration);
    board.querySelector('[data-open-orch-modal]')?.addEventListener('click', openOrchestrationModal);
    board.querySelector('[data-toggle-orch-board]')?.addEventListener('click', () => {
      if (isCollapsed) sessionStorage.removeItem(ORCH_COLLAPSED_KEY);
      else sessionStorage.setItem(ORCH_COLLAPSED_KEY, '1');
      renderOrchestrationBoard();
    });
  }

  /* ── Full 6-Agent Orchestration Control Center Modal ─────── */
  function renderOrchestrationModalBody() {
    const body = document.getElementById('ruah-orch-modal-body');
    if (!body) return;
    ensureOrchStyles();
    const orch = getOrchestrationState();
    const history = orch.history || [];

    const statusText = orch.status === 'running'
      ? `⚡ 실시간 협업 가동 중 (${orch.progress}%)`
      : orch.status === 'done'
        ? `✅ 최근 작업 완료 (${orch.updatedAt || ''})`
        : orch.status === 'error'
          ? '⚠️ 최근 작업 중 오류 발생'
          : '🟢 전 에이전트 대기 중 (텔레그램 지시 시 자동 가동)';

    const curMeta = readMeta();
    const canStop = orch.status === 'running' || hasActiveRunningWork(curMeta);

    body.innerHTML = `
      <div style="padding:12px 14px;border-radius:12px;background:#F5FBF2;border:1px solid #C8DEC9;display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:13px;color:#1D5B45;">${escapeHtml(statusText)}</strong>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${orch.startedAt ? `<span style="font-size:11px;color:#5A625B;">시작 ${escapeHtml(orch.startedAt)} · 갱신 ${escapeHtml(orch.updatedAt || '')}</span>` : ''}
            ${canStop ? '<button type="button" data-modal-stop-orch style="border:1px solid #DC2626;background:#FEF2F2;color:#B91C1C;border-radius:999px;padding:4px 12px;font-size:11.5px;font-weight:700;cursor:pointer;">🛑 진행 중지</button>' : ''}
          </div>
        </div>
        ${orch.command ? `<div style="font-size:12px;color:#171D18;"><b>최근 지시:</b> “${escapeHtml(orch.command)}”</div>` : '<div style="font-size:12px;color:#5A625B;">텔레그램 봇에 <code>"유기농 우리밀국수 3종 다 만들어~"</code> 처럼 지시하면 아래 6개 담당 에이전트가 순차적으로 불이 들어오며 실시간 처리합니다.</div>'}
        <div style="height:7px;border-radius:999px;background:#E0EBE1;overflow:hidden;">
          <div style="height:100%;width:${orch.status === 'idle' ? 0 : Math.min(100, Math.max(8, Number(orch.progress) || 0))}%;background:linear-gradient(90deg,#335337,#00696B);transition:width 400ms ease;"></div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <div style="font-size:13px;font-weight:700;color:#171D18;">세분화 전문 AI 에이전트 8인 · OpenRouter 분산 모델 배정</div>
          <span style="font-size:11px;color:#00696B;font-weight:600;">각 에이전트 드롭다운에서 Claude·ChatGPT·Gemini 자유 변경 가능</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:10px;">
          ${renderAgentPipelineCards(orch, true)}
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:13px;font-weight:700;color:#171D18;">최근 오케스트레이션 실행 기록</div>
        ${history.length ? `
          <div style="display:flex;flex-direction:column;gap:5px;max-height:170px;overflow-y:auto;">
            ${history.map(h => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;background:#F8FBF7;border:1px solid #E3EAE1;font-size:12px;">
                <span style="color:#171D18;font-weight:500;">${h.status === 'error' ? '⚠️' : '✅'} ${escapeHtml(h.summary || h.targetName || '')}</span>
                <span style="font-size:11px;color:#6E766E;white-space:nowrap;">${escapeHtml(h.at || '')}</span>
              </div>
            `).join('')}
          </div>
        ` : '<div style="padding:12px;text-align:center;font-size:12px;color:#6E766E;background:#F8FBF7;border:1px dashed #C2C8BF;border-radius:8px;">아직 오케스트레이션 실행 기록이 없습니다.</div>'}
      </div>
    `;
    body.querySelector('[data-modal-stop-orch]')?.addEventListener('click', stopActiveOrchestration);
    body.querySelectorAll('[data-agent-model-select]').forEach(sel => {
      sel.addEventListener('change', () => {
        const key = sel.getAttribute('data-agent-model-select');
        const modelId = sel.value;
        if (window.RuahAiRouter && key && modelId) {
          window.RuahAiRouter.setAgentModel(key, modelId);
          renderOrchestrationBoard();
          renderOrchestrationModalBody();
          const meta = AGENT_DIRECTORY.find(a => a.key === key);
          const mLabel = window.RuahAiRouter.getModelMeta(modelId).label;
          showHubToast(`✅ [${meta?.name || key}] 담당 모델을 ${mLabel}로 변경했습니다.`);
        }
      });
    });
  }

  function openOrchestrationModal() {
    let modal = document.getElementById('ruah-orch-modal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'ruah-orch-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.style.cssText = 'position:fixed;inset:0;z-index:2147482510;background:rgba(23,29,24,0.52);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Noto Sans KR",sans-serif;';

    modal.innerHTML = `
      <div style="width:100%;max-width:760px;max-height:90vh;overflow-y:auto;background:#FFFFFF;border:1px solid #C2C8BF;border-radius:16px;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,0.24);display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="material-symbols-outlined" style="font-size:26px;color:#00696B;">hub</span>
            <div>
              <h2 style="margin:0;font-size:17px;font-weight:700;color:#171D18;">루아 AI 에이전트 오케스트레이션 관제판 (OpenRouter 분산)</h2>
              <p style="margin:2px 0 0;font-size:12px;color:#5A625B;">총괄·리서치·상세작성(Claude)·상세디자인(Nano Banana)·블로그(Claude)·숏츠(GPT)·교차검수(GPT)가 역할을 분담해 실시간 협업합니다.</p>
            </div>
          </div>
          <button type="button" id="ruah-orch-close" aria-label="닫기" style="border:0;background:none;font-size:22px;color:#5A625B;cursor:pointer;padding:4px;">×</button>
        </div>

        <div id="ruah-orch-modal-body" style="display:flex;flex-direction:column;gap:14px;"></div>

        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-top:10px;border-top:1px solid #E5ECE4;">
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <a href="detail-builder.html" style="padding:6px 10px;border-radius:8px;background:#F5FBF2;border:1px solid #B7CEB9;color:#1D5B45;font-size:12px;font-weight:700;text-decoration:none;">🛍️ 상세페이지</a>
            <a href="blog-generator.html" style="padding:6px 10px;border-radius:8px;background:#F5FBF2;border:1px solid #B7CEB9;color:#1D5B45;font-size:12px;font-weight:700;text-decoration:none;">📝 네이버 블로그</a>
            <a href="shorts-generator.html" style="padding:6px 10px;border-radius:8px;background:#F5FBF2;border:1px solid #B7CEB9;color:#1D5B45;font-size:12px;font-weight:700;text-decoration:none;">🎬 숏츠 영상</a>
          </div>
          <button type="button" id="ruah-orch-open-tg" style="border:0;background:#335337;color:#FFFFFF;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;">📋 업무 지시·보고 창 열기</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    renderOrchestrationModalBody();

    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    document.getElementById('ruah-orch-close').addEventListener('click', () => modal.remove());
    document.getElementById('ruah-orch-open-tg').addEventListener('click', () => {
      modal.remove();
      openTelegramModal();
    });
  }

  function renderTaskLinksHtml(links) {
    if (!Array.isArray(links) || !links.length) return '';
    return `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:5px;">${links.map(lk =>
      `<a href="${escapeHtml(lk.href)}" style="display:inline-flex;align-items:center;padding:3px 8px;border-radius:6px;background:#FFFFFF;border:1px solid #9EC4A3;color:#1D5B45;font-size:11px;font-weight:700;text-decoration:none;">↗ ${escapeHtml(lk.label)}</a>`
    ).join('')}</div>`;
  }

  function taskStatusBadgeHtml(t) {
    if (t.agentStatus === 'running') {
      return '<span style="padding:2px 7px;border-radius:999px;background:#00696B;color:#FFFFFF;font-size:10.5px;font-weight:700;white-space:nowrap;">🤖 AI 작업 중…</span>';
    }
    if (t.agentStatus === 'ready') {
      return '<span style="padding:2px 7px;border-radius:999px;background:#1D5B45;color:#FFFFFF;font-size:10.5px;font-weight:700;white-space:nowrap;">✅ AI 초안 완료</span>';
    }
    if (t.agentStatus === 'error') {
      return '<span style="padding:2px 7px;border-radius:999px;background:#BA1A1A;color:#FFFFFF;font-size:10.5px;font-weight:700;white-space:nowrap;">⚠️ AI 오류</span>';
    }
    return '';
  }

  /* ── Top Live Boss Task Banner ───────────────────────────── */
  function renderTaskBanner() {
    const main = document.querySelector('main > div') || document.querySelector('main');
    if (!main) return;

    const meta = readMeta();
    const pending = meta.tasks.filter(t => !isTaskClosed(t));
    let banner = document.getElementById('ruah-tg-task-banner');

    if (!pending.length) {
      if (banner) banner.remove();
      return;
    }

    if (!banner) {
      banner = document.createElement('section');
      banner.id = 'ruah-tg-task-banner';
      banner.setAttribute('aria-label', '대표님 텔레그램 업무 지시');
      banner.style.cssText = 'background:#ECF5EE;border:1px solid #9EC4A3;border-radius:12px;padding:12px 16px;display:flex;flex-direction:column;gap:8px;';
      main.insertBefore(banner, main.firstChild);
    }

    const topTasks = pending.slice(0, 3);
    banner.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="material-symbols-outlined" style="font-size:19px;color:#1D5B45;" aria-hidden="true">send</span>
          <strong style="font-size:13px;color:#171D18;">대표님 텔레그램 업무 · AI 진행 현황 (${pending.length}건 진행 중)</strong>
        </div>
        <button type="button" data-open-tg-modal style="border:1px solid #B7CEB9;background:#FFFFFF;color:#1D5B45;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;cursor:pointer;">전체 보기 · 보고하기</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        ${topTasks.map(t => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:#FFFFFF;border:1px solid #DCE9DD;border-radius:8px;padding:8px 12px;">
            <div style="min-width:0;flex:1;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span style="padding:2px 7px;border-radius:999px;background:#335337;color:#FFFFFF;font-size:11px;font-weight:700;white-space:nowrap;">#${escapeHtml(t.no)}</span>
                ${taskStatusBadgeHtml(t)}
                <span style="font-size:13px;color:#171D18;font-weight:600;word-break:keep-all;">${escapeHtml(t.text)}</span>
                <span style="font-size:11px;color:#6E766E;white-space:nowrap;">${escapeHtml(t.updatedLabel || t.createdLabel || '')}</span>
              </div>
              ${renderTaskLinksHtml(t.links)}
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <button type="button" data-quick-done="${escapeHtml(t.id)}" style="border:0;background:#00696B;color:#FFFFFF;border-radius:7px;padding:6px 11px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">완료 보고</button>
              <button type="button" data-quick-cancel="${escapeHtml(t.id)}" title="취소 처리 및 생성된 DB·이미지·블로그·숏츠·폴더 삭제" style="border:1px solid #DFB4B0;background:#FFF5F4;color:#A12C22;border-radius:7px;padding:6px 9px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">취소·삭제</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    banner.querySelector('[data-open-tg-modal]')?.addEventListener('click', openTelegramModal);
    banner.querySelectorAll('[data-quick-done]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const taskId = btn.dataset.quickDone;
        const note = window.prompt('완료 보고 메모를 입력하세요 ("취소" 포함 시 생성된 DB·폴더가 자동 삭제됩니다):', '');
        if (note === null) return;
        btn.disabled = true;
        btn.textContent = /취소/i.test(note) ? '취소·삭제 중…' : '보고 중…';
        await completeTask(taskId, note);
      });
    });
    banner.querySelectorAll('[data-quick-cancel]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const taskId = btn.dataset.quickCancel;
        const reason = window.prompt('취소 사유를 입력하세요 (확인을 누르면 생성된 DB·이미지·블로그·숏츠·구글 드라이브 폴더가 삭제됩니다):', '진행 취소');
        if (reason === null) return;
        btn.disabled = true;
        btn.textContent = '삭제 중…';
        await completeTask(taskId, reason || '취소', { forceCancel: true });
      });
    });
  }

  /* ── Sidebar Buttons & Live Badges ───────────────────────── */
  function injectSidebarButton() {
    const sidebar = document.getElementById('app-sidebar');
    if (!sidebar) return;

    const footer = sidebar.querySelector('div.border-t');
    if (!footer) return;

    if (!document.getElementById('sidebar-telegram-btn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'sidebar-telegram-btn';
      btn.className = 'w-full flex items-center justify-between gap-sm px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant hover:border-light-secondary transition-colors duration-state-change text-left';
      btn.innerHTML = `
        <span class="flex items-center gap-sm min-w-0">
          <span class="material-symbols-outlined text-light-secondary text-title-md shrink-0" aria-hidden="true">send</span>
          <span class="font-label text-label-md text-light-on-surface truncate">텔레그램 지시·보고</span>
        </span>
        <span id="sidebar-tg-badge" class="px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-surface-container text-light-on-surface-variant">설정</span>
      `;
      btn.addEventListener('click', openTelegramModal);
      footer.insertBefore(btn, footer.firstChild);
    }

    if (!document.getElementById('sidebar-orch-btn')) {
      const orchBtn = document.createElement('button');
      orchBtn.type = 'button';
      orchBtn.id = 'sidebar-orch-btn';
      orchBtn.className = 'w-full flex items-center justify-between gap-sm px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary transition-colors duration-state-change text-left';
      orchBtn.innerHTML = `
        <span class="flex items-center gap-sm min-w-0">
          <span class="material-symbols-outlined text-light-primary text-title-md shrink-0" aria-hidden="true">hub</span>
          <span class="font-label text-label-md text-light-on-surface truncate">AI 오케스트레이션</span>
        </span>
        <span id="sidebar-orch-badge" class="px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-surface-container text-light-on-surface-variant">대기</span>
      `;
      orchBtn.addEventListener('click', openOrchestrationModal);
      footer.insertBefore(orchBtn, footer.firstChild);
    }

    updateSidebarBadge();
  }

  function updateSidebarBadge() {
    const badge = document.getElementById('sidebar-tg-badge');
    const pendingCount = readMeta().tasks.filter(t => !isTaskClosed(t)).length;
    const hasUrl = Boolean(getWorkerUrl());

    if (badge) {
      if (pendingCount > 0) {
        badge.textContent = `지시 ${pendingCount}`;
        badge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-warning-container text-light-on-warning-container';
      } else if (hasUrl) {
        badge.textContent = '연동됨';
        badge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-success-container text-light-on-success-container';
      } else {
        badge.textContent = '설정';
        badge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-surface-container text-light-on-surface-variant';
      }
    }

    const orchBadge = document.getElementById('sidebar-orch-badge');
    if (orchBadge) {
      const orch = getOrchestrationState();
      if (orch.status === 'running') {
        orchBadge.textContent = `가동 ${orch.progress}%`;
        orchBadge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-secondary-container text-light-on-secondary-container';
      } else if (orch.status === 'done') {
        orchBadge.textContent = '완료';
        orchBadge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-success-container text-light-on-success-container';
      } else if (orch.status === 'error') {
        orchBadge.textContent = '오류';
        orchBadge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-warning-container text-light-on-warning-container';
      } else {
        orchBadge.textContent = '대기';
        orchBadge.className = 'px-sm py-0.5 rounded-full font-label text-label-sm shrink-0 bg-light-surface-container text-light-on-surface-variant';
      }
    }
  }

  /* ── Telegram Hub Modal ──────────────────────────────────── */
  function renderModalTaskList() {
    const wrap = document.getElementById('ruah-tg-modal-tasks');
    if (!wrap) return;
    const meta = readMeta();
    const todayKst = kstTodayStr();
    const pending = meta.tasks.filter(t => !isTaskClosed(t));
    // Show ALL items completed/failed/cancelled TODAY (based on completion report date, not instruction date!)
    const doneToday = meta.tasks.filter(t => isTaskClosed(t) && getTaskReportDateKst(t) === todayKst);

    // Combine today's agentLogs + any today's autoJobs not yet mirrored into agentLogs, guaranteeing every entry has a #number!
    const rawLogs = Array.isArray(meta.agentLogs) ? meta.agentLogs : [];
    const todayLogs = rawLogs.filter(l => l.status === 'running' || getLogReportDateKst(l) === todayKst);
    const seenJobIds = new Set(todayLogs.map(l => l.id));
    const extraAutoLogs = (Array.isArray(meta.autoJobs) ? meta.autoJobs : [])
      .filter(j => {
        const dt = kstDateOfIso(j.updatedAt || j.createdAt);
        const key = j.taskId || `task_${j.id}`;
        return (j.status === 'running' || j.status === 'queued' || dt === todayKst) && !seenJobIds.has(key);
      })
      .map((j, idx) => ({
        id: j.taskId || `task_${j.id}`,
        no: Number(j.taskNo) || (idx + 1),
        kind: 'full_auto',
        status: j.status === 'done' ? 'done' : (j.status === 'error' ? 'error' : 'running'),
        summary: `[풀 자동화 ${j.status === 'done' ? '완료' : (j.status === 'error' ? '실패' : '진행 중')}] ${j.productName} — ${j.progressText || ''}`,
        links: [{ label: '검수·발행실', href: 'review.html' }],
        at: j.updatedLabel || j.createdLabel || '',
        reportedAt: j.updatedAt || j.createdAt || ''
      }));

    const logs = [...todayLogs, ...extraAutoLogs].sort((a, b) =>
      String(b.reportedAt || b.iso || '').localeCompare(String(a.reportedAt || a.iso || ''))
    );

    if (!pending.length && !doneToday.length && !logs.length) {
      wrap.innerHTML = `<div style="padding:14px;text-align:center;font-size:12px;color:#6E766E;background:#F8FBF7;border:1px dashed #C2C8BF;border-radius:8px;">오늘(${escapeHtml(todayKst)}) 기준 등록·완료된 업무가 없습니다.<br>전날 이전 이력은 자동으로 영구 DB에 백업·초기화되며, 텔레그램 지시 시 실시간 표시됩니다.</div>`;
      return;
    }

    const parts = [
      `<div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#5A625B;padding:2px 2px 4px;">
        <span>📅 <b>오늘(${escapeHtml(todayKst)}) 완료·보고 기준</b> · 진행 ${pending.length}건 · 완료/실패/취소 ${doneToday.length}건</span>
        <span style="color:#00696B;font-weight:600;">자정 자동 DB 백업·초기화</span>
      </div>`,
      ...pending.map(t => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:8px;background:#EFF5ED;border:1px solid #C2D9C4;">
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="padding:1px 6px;border-radius:999px;background:#335337;color:#FFF;font-size:11px;font-weight:700;">#${escapeHtml(t.no)}</span>
              ${taskStatusBadgeHtml(t)}
              <span style="font-size:11px;color:#5A625B;">${escapeHtml(t.assignedBy || '대표님')} · ${escapeHtml(t.updatedLabel || t.createdLabel || '')}</span>
            </div>
            <div style="margin-top:3px;font-size:13px;font-weight:600;color:#171D18;">${escapeHtml(t.text)}</div>
            ${renderTaskLinksHtml(t.links)}
          </div>
          <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
            <button type="button" data-modal-done="${escapeHtml(t.id)}" style="border:0;background:#00696B;color:#FFF;border-radius:7px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">완료 보고</button>
            <button type="button" data-modal-cancel="${escapeHtml(t.id)}" title="취소 및 DB·폴더 삭제" style="border:1px solid #DFB4B0;background:#FFF5F4;color:#A12C22;border-radius:7px;padding:6px 8px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;">취소·삭제</button>
          </div>
        </div>
      `),
      ...doneToday.map(t => {
        const isCancelled = t.status === 'cancelled';
        const isError = t.status === 'error';
        const bg = isCancelled ? '#FFF8F7' : (isError ? '#FFF5F5' : (t.isAgentJob ? '#F4FAF5' : '#F8FBF7'));
        const bd = isCancelled ? '#EBC8C5' : (isError ? '#F1B8B8' : (t.isAgentJob ? '#CFE3D2' : '#E3EAE1'));
        const badgeBg = isCancelled ? '#8C3B34' : (isError ? '#B91C1C' : '#335337');
        const subColor = isCancelled ? '#A12C22' : (isError ? '#B91C1C' : '#1D5B45');
        const statusText = isCancelled ? '🗑️ 취소 · DB 삭제됨' : (isError ? '❌ 실패 보고' : '✅ 완료 보고');
        return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 11px;border-radius:8px;background:${bg};border:1px solid ${bd};">
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="padding:1px 6px;border-radius:999px;background:${badgeBg};color:#FFF;font-size:11px;font-weight:700;">#${escapeHtml(t.no)}</span>
              <span style="font-size:12.5px;color:${isCancelled ? '#8C3B34' : '#171D18'};${isCancelled ? 'text-decoration:line-through;' : 'font-weight:600;'}">${escapeHtml(t.text)}</span>
            </div>
            <div style="margin-top:3px;font-size:11px;color:${subColor};">${statusText}: ${escapeHtml(t.completedBy || '직원')} (${escapeHtml(t.completedLabel || '')})${t.completedNote ? ` · ${escapeHtml(t.completedNote)}` : ''}</div>
            ${isCancelled ? '' : renderTaskLinksHtml(t.links)}
          </div>
          ${isCancelled ? '' : `<button type="button" data-modal-cancel="${escapeHtml(t.id)}" title="취소 및 DB·폴더 삭제" style="border:1px solid #E2C6C4;background:#FFF;color:#A12C22;border-radius:7px;padding:5px 8px;font-size:11px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;">취소·DB삭제</button>`}
        </div>
      `;
      })
    ];

    if (logs.length) {
      parts.push(`
        <div style="margin-top:6px;padding:10px 12px;border-radius:8px;background:#F2F8F8;border:1px solid #C6DFDF;">
          <div style="font-size:11.5px;font-weight:700;color:#00696B;margin-bottom:6px;">🤖 AI 에이전트 오늘 자동 처리 이력 (${escapeHtml(todayKst)} · 총 ${logs.length}건)</div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${logs.map((l, idx) => {
              const displayNo = l.no || (logs.length - idx);
              const icon = l.status === 'running' ? '⏳' : (l.status === 'error' ? '❌' : '✅');
              const noBg = l.status === 'error' ? '#B91C1C' : (l.status === 'running' ? '#00696B' : '#335337');
              return `
              <div style="font-size:11.5px;color:#273128;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:3px 0;border-bottom:1px dashed #DCECEB;">
                <span style="display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap;">
                  <span style="padding:0px 5px;border-radius:999px;background:${noBg};color:#FFF;font-size:10.5px;font-weight:700;">#${escapeHtml(displayNo)}</span>
                  <span>${icon} [${escapeHtml(l.at || '')}] ${escapeHtml(l.summary || '')}</span>
                </span>
                ${Array.isArray(l.links) && l.links.length ? `<span style="display:inline-flex;gap:6px;">${l.links.map(lk => `<a href="${escapeHtml(lk.href)}" ${/^https?:\/\//i.test(lk.href) ? 'target="_blank" rel="noopener noreferrer"' : ''} style="color:#00696B;font-weight:700;text-decoration:underline;">${escapeHtml(lk.label)}</a>`).join(' ')}</span>` : ''}
              </div>
            `;
            }).join('')}
          </div>
        </div>
      `);
    }

    wrap.innerHTML = parts.join('');

    wrap.querySelectorAll('[data-modal-done]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const note = window.prompt('완료 보고 메모를 입력하세요 ("취소" 포함 시 생성된 DB·폴더가 자동 삭제됩니다):', '');
        if (note === null) return;
        btn.disabled = true;
        btn.textContent = /취소/i.test(note) ? '취소·삭제 중…' : '보고 중…';
        await completeTask(btn.dataset.modalDone, note);
      });
    });
    wrap.querySelectorAll('[data-modal-cancel]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const reason = window.prompt('취소 사유를 입력하세요 (확인을 누르면 생성된 DB·이미지·블로그·숏츠·구글 드라이브 폴더가 삭제됩니다):', '진행 취소');
        if (reason === null) return;
        btn.disabled = true;
        btn.textContent = '삭제 중…';
        await completeTask(btn.dataset.modalCancel, reason || '취소', { forceCancel: true });
      });
    });
  }

  function openTelegramModal() {
    let modal = document.getElementById('ruah-tg-modal');
    if (modal) modal.remove();

    const currentUrl = getWorkerUrl();
    const currentEditor = getEditorName();

    modal = document.createElement('div');
    modal.id = 'ruah-tg-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.style.cssText = 'position:fixed;inset:0;z-index:2147482500;background:rgba(23,29,24,0.48);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Noto Sans KR",sans-serif;';

    modal.innerHTML = `
      <div style="width:100%;max-width:580px;max-height:90vh;overflow-y:auto;background:#FFFFFF;border:1px solid #C2C8BF;border-radius:16px;padding:24px;box-shadow:0 24px 60px rgba(0,0,0,0.22);display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="material-symbols-outlined" style="font-size:24px;color:#00696B;">send</span>
            <div>
              <h2 style="margin:0;font-size:17px;font-weight:700;color:#171D18;">텔레그램 업무 지시 · 실시간 보고</h2>
              <p style="margin:2px 0 0;font-size:12px;color:#5A625B;">Cloudflare 무료 24시간 봇으로 대표님 텔레그램과 스튜디오를 양방향 연동합니다.</p>
            </div>
          </div>
          <button type="button" id="ruah-tg-close" aria-label="닫기" style="border:0;background:none;font-size:22px;color:#5A625B;cursor:pointer;padding:4px;">×</button>
        </div>

        <!-- 1. Boss Tasks & Live AI Agent Jobs -->
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:13px;font-weight:700;color:#171D18;">1. 대표님 업무 지시 · AI 자동 처리 현황</div>
          <div id="ruah-tg-modal-tasks" style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto;"></div>
        </div>

        <!-- 2. Instant Report to Boss Telegram -->
        <div style="padding:14px;border-radius:12px;background:#F5FBF2;border:1px solid #DCE9DD;display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:13px;font-weight:700;color:#1D5B45;">2. 대표님 텔레그램으로 바로 보고 보내기</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <button type="button" id="ruah-tg-report-settlement" style="border:1px solid #B7CEB9;background:#FFFFFF;color:#1D5B45;border-radius:8px;padding:7px 11px;font-size:12px;font-weight:700;cursor:pointer;">💰 정산 현황 보고</button>
            <button type="button" id="ruah-tg-report-page" style="border:1px solid #B7CEB9;background:#FFFFFF;color:#1D5B45;border-radius:8px;padding:7px 11px;font-size:12px;font-weight:700;cursor:pointer;">📝 현재 작업 완료 보고</button>
          </div>
          <div style="display:flex;gap:8px;">
            <input id="ruah-tg-custom-msg" type="text" placeholder="예: 유기농 백밀가루 상세페이지 및 숏츠 작업 완료했습니다!" style="flex:1;min-width:0;padding:8px 10px;border:1px solid #C2C8BF;border-radius:8px;font-size:13px;background:#FFF;">
            <button type="button" id="ruah-tg-send-custom" style="border:0;background:#335337;color:#FFF;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">보고 전송</button>
          </div>
        </div>

        <!-- 3. Worker URL Setup -->
        <div style="padding:14px;border-radius:12px;background:#F8FBF7;border:1px solid #DCE4DC;display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:13px;font-weight:700;color:#171D18;">3. Cloudflare 무료 봇 연동 설정</div>
          <div style="display:grid;grid-template-columns:1fr 140px;gap:8px;">
            <input id="ruah-tg-worker-input" type="url" value="${escapeHtml(currentUrl)}" placeholder="https://ruah-telegram-bot.본인계정.workers.dev" style="width:100%;padding:8px 10px;border:1px solid #C2C8BF;border-radius:8px;font-size:12px;font-family:monospace;background:#FFF;">
            <input id="ruah-tg-editor-input" type="text" value="${escapeHtml(currentEditor)}" placeholder="보고자 이름" style="width:100%;padding:8px 10px;border:1px solid #C2C8BF;border-radius:8px;font-size:12px;background:#FFF;">
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            <button type="button" id="ruah-tg-save-url" style="border:0;background:#00696B;color:#FFF;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;">주소 저장</button>
            <button type="button" id="ruah-tg-test-btn" style="border:1px solid #C2C8BF;background:#FFF;color:#171D18;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;">테스트 알림 보내기</button>
            <span id="ruah-tg-modal-msg" style="font-size:12px;color:#1D5B45;font-weight:600;"></span>
          </div>
          <div style="font-size:11px;color:#5A625B;line-height:1.55;">
            • 봇 배포 후 <code>assets/firebase-config.js</code>의 <code>TELEGRAM_WORKER_URL</code>에 주소를 넣어 GitHub에 올리면 모든 직원이 자동 연결됩니다.<br>
            • 텔레그램 명령어: <code>/정산</code> · <code>/지시 내용</code> · <code>/현황</code> · <code>/상세 상품명</code> · <code>/블로그 주제</code> · <code>/숏츠 주제</code>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    renderModalTaskList();

    const msgEl = document.getElementById('ruah-tg-modal-msg');
    const setMsg = (txt, isErr = false) => {
      if (!msgEl) return;
      msgEl.style.color = isErr ? '#BA1A1A' : '#1D5B45';
      msgEl.textContent = txt;
    };

    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    document.getElementById('ruah-tg-close').addEventListener('click', () => modal.remove());

    document.getElementById('ruah-tg-save-url').addEventListener('click', () => {
      const val = document.getElementById('ruah-tg-worker-input').value.trim().replace(/\/+$/, '');
      const ed = document.getElementById('ruah-tg-editor-input').value.trim();
      if (val) localStorage.setItem(WORKER_URL_KEY, val);
      else localStorage.removeItem(WORKER_URL_KEY);
      if (ed) localStorage.setItem(EDITOR_NAME_KEY, ed);
      updateSidebarBadge();
      setMsg(val ? 'Worker 주소와 보고자 이름을 저장했습니다!' : 'Worker 주소를 초기화했습니다.');
    });

    document.getElementById('ruah-tg-test-btn').addEventListener('click', async () => {
      const val = document.getElementById('ruah-tg-worker-input').value.trim().replace(/\/+$/, '');
      if (val) localStorage.setItem(WORKER_URL_KEY, val);
      setMsg('텔레그램 테스트 알림 전송 중…');
      const res = await sendTelegramReport({
        type: 'test',
        title: '스튜디오 연결 테스트 성공!',
        detail: '루아에프앤비 스튜디오와 텔레그램 봇이 정상적으로 연결되었습니다.'
      });
      setMsg(res.ok ? '대표님 텔레그램으로 테스트 알림을 보냈습니다!' : `전송 실패: ${res.error}`, !res.ok);
      updateSidebarBadge();
    });

    document.getElementById('ruah-tg-report-settlement').addEventListener('click', async () => {
      setMsg('정산 현황 보고 전송 중…');
      const res = await sendTelegramReport({
        type: 'settlement',
        title: '정산 예정 현황 보고',
        detail: buildLocalSettlementSummary()
      });
      setMsg(res.ok ? '정산 현황을 대표님 텔레그램으로 보고했습니다!' : `전송 실패: ${res.error}`, !res.ok);
    });

    document.getElementById('ruah-tg-report-page').addEventListener('click', async () => {
      setMsg('현재 작업 보고 전송 중…');
      const ctx = detectCurrentPageContext();
      const res = await sendTelegramReport(ctx);
      setMsg(res.ok ? '현재 작업 현황을 대표님 텔레그램으로 보고했습니다!' : `전송 실패: ${res.error}`, !res.ok);
    });

    document.getElementById('ruah-tg-send-custom').addEventListener('click', async () => {
      const input = document.getElementById('ruah-tg-custom-msg');
      const text = input.value.trim();
      if (!text) return;
      setMsg('보고 전송 중…');
      const res = await sendTelegramReport({
        type: 'custom',
        title: '직원 수시 업무 보고',
        detail: text
      });
      if (res.ok) {
        input.value = '';
        setMsg('대표님 텔레그램으로 보고를 전송했습니다!');
      } else {
        setMsg(`전송 실패: ${res.error}`, true);
      }
    });
  }

  function init() {
    injectSidebarButton();
    renderTaskBanner();
    renderOrchestrationBoard();
    setTimeout(() => runDailyRolloverIfNeeded().catch(() => {}), 1500);
    window.addEventListener('ruah:agent-models-changed', () => {
      renderOrchestrationBoard();
      renderOrchestrationModalBody();
    });
    window.addEventListener('ruah:meta-updated', () => {
      runDailyRolloverIfNeeded().catch(() => {});
      renderTaskBanner();
      renderOrchestrationBoard();
      updateSidebarBadge();
      renderModalTaskList();
      renderOrchestrationModalBody();
      const orch = getOrchestrationState();
      if (orch.status === 'running') {
        showHubToast(`🤖 AI 에이전트 가동 중 (${orch.progress}%): ${orch.targetName || '작업 진행 중'}`);
        return;
      }
      const pending = readMeta().tasks.filter(t => !isTaskClosed(t));
      if (pending.length) {
        showHubToast(`대표님 텔레그램 새 업무 지시 (#${pending[0].no}): ${pending[0].text.slice(0, 32)}`);
      }
    });
  }

  window.RuahTelegramHub = {
    openModal: openTelegramModal,
    openOrchestrationModal,
    sendReport: sendTelegramReport,
    refresh: () => { renderTaskBanner(); renderOrchestrationBoard(); updateSidebarBadge(); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
