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

  async function completeTask(taskId, note = '') {
    const meta = readMeta();
    const target = meta.tasks.find(t => t.id === taskId);
    if (!target) return;
    target.status = 'done';
    target.completedBy = getEditorName();
    target.completedAt = new Date().toISOString();
    target.completedLabel = nowLabel();
    target.completedNote = String(note || '').trim();
    writeMeta(meta);

    const reportText = [
      `지시 #${target.no}: ${target.text}`,
      target.completedNote ? `완료 메모: ${target.completedNote}` : ''
    ].filter(Boolean).join('\n');

    const res = await sendTelegramReport({
      type: 'task_done',
      title: `업무 완료 보고 (#${target.no})`,
      detail: reportText
    });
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
    const pending = meta.tasks.filter(t => t.status !== 'done');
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
            <button type="button" data-quick-done="${escapeHtml(t.id)}" style="border:0;background:#00696B;color:#FFFFFF;border-radius:7px;padding:6px 11px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">완료 보고</button>
          </div>
        `).join('')}
      </div>
    `;

    banner.querySelector('[data-open-tg-modal]')?.addEventListener('click', openTelegramModal);
    banner.querySelectorAll('[data-quick-done]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const taskId = btn.dataset.quickDone;
        const note = window.prompt('완료 보고 메모를 입력하세요 (생략 가능):', '');
        if (note === null) return;
        btn.disabled = true;
        btn.textContent = '보고 중…';
        await completeTask(taskId, note);
      });
    });
  }

  /* ── Sidebar Button & Badge ──────────────────────────────── */
  function injectSidebarButton() {
    const sidebar = document.getElementById('app-sidebar');
    if (!sidebar || document.getElementById('sidebar-telegram-btn')) return;

    const footer = sidebar.querySelector('div.border-t');
    if (!footer) return;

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
    updateSidebarBadge();
  }

  function updateSidebarBadge() {
    const badge = document.getElementById('sidebar-tg-badge');
    if (!badge) return;
    const pendingCount = readMeta().tasks.filter(t => t.status !== 'done').length;
    const hasUrl = Boolean(getWorkerUrl());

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

  /* ── Telegram Hub Modal ──────────────────────────────────── */
  function renderModalTaskList() {
    const wrap = document.getElementById('ruah-tg-modal-tasks');
    if (!wrap) return;
    const meta = readMeta();
    const pending = meta.tasks.filter(t => t.status !== 'done');
    const done = meta.tasks.filter(t => t.status === 'done').slice(0, 6);
    const logs = Array.isArray(meta.agentLogs) ? meta.agentLogs.slice(0, 5) : [];

    if (!pending.length && !done.length && !logs.length) {
      wrap.innerHTML = '<div style="padding:14px;text-align:center;font-size:12px;color:#6E766E;background:#F8FBF7;border:1px dashed #C2C8BF;border-radius:8px;">아직 등록된 텔레그램 업무 지시가 없습니다.<br>대표님이 텔레그램에 자연어로 지시하면 AI 처리 현황과 업무가 이곳에 실시간 표시됩니다.</div>';
      return;
    }

    const parts = [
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
          <button type="button" data-modal-done="${escapeHtml(t.id)}" style="border:0;background:#00696B;color:#FFF;border-radius:7px;padding:6px 10px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">완료 보고</button>
        </div>
      `),
      ...done.map(t => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 11px;border-radius:8px;background:#F8FBF7;border:1px solid #E3EAE1;opacity:0.85;">
          <div style="min-width:0;flex:1;">
            <div style="font-size:12px;color:#5A625B;text-decoration:line-through;">#${escapeHtml(t.no)} ${escapeHtml(t.text)}</div>
            <div style="font-size:11px;color:#1D5B45;">✓ 완료: ${escapeHtml(t.completedBy || '직원')} (${escapeHtml(t.completedLabel || '')})${t.completedNote ? ` · ${escapeHtml(t.completedNote)}` : ''}</div>
          </div>
        </div>
      `)
    ];

    if (logs.length) {
      parts.push(`
        <div style="margin-top:6px;padding:10px 12px;border-radius:8px;background:#F2F8F8;border:1px solid #C6DFDF;">
          <div style="font-size:11.5px;font-weight:700;color:#00696B;margin-bottom:6px;">🤖 AI 에이전트 최근 자동 처리 이력</div>
          <div style="display:flex;flex-direction:column;gap:4px;">
            ${logs.map(l => `
              <div style="font-size:11.5px;color:#273128;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                <span>${l.status === 'running' ? '⏳' : l.status === 'error' ? '⚠️' : '✅'} [${escapeHtml(l.at || '')}] ${escapeHtml(l.summary || '')}</span>
                ${Array.isArray(l.links) && l.links.length ? `<span style="display:inline-flex;gap:4px;">${l.links.map(lk => `<a href="${escapeHtml(lk.href)}" style="color:#00696B;font-weight:700;text-decoration:underline;">${escapeHtml(lk.label)}</a>`).join(' ')}</span>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `);
    }

    wrap.innerHTML = parts.join('');

    wrap.querySelectorAll('[data-modal-done]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const note = window.prompt('완료 보고 메모를 입력하세요 (생략 가능):', '');
        if (note === null) return;
        btn.disabled = true;
        btn.textContent = '보고 중…';
        await completeTask(btn.dataset.modalDone, note);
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
    window.addEventListener('ruah:meta-updated', () => {
      renderTaskBanner();
      updateSidebarBadge();
      renderModalTaskList();
      const pending = readMeta().tasks.filter(t => t.status !== 'done');
      if (pending.length) {
        showHubToast(`대표님 텔레그램 새 업무 지시 (#${pending[0].no}): ${pending[0].text.slice(0, 32)}`);
      }
    });
  }

  window.RuahTelegramHub = {
    openModal: openTelegramModal,
    sendReport: sendTelegramReport,
    refresh: () => { renderTaskBanner(); updateSidebarBadge(); }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
