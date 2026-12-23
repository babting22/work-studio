/* ============================================================================
 * 루아에프앤비(밥상충전소) 대표님 최종 검수 · 4채널(YouTube·Instagram·TikTok·Facebook) 자동 발행실
 * Firebase state/meta (ruah_workspace_meta_v1)와 실시간 동기화되어
 * 로컬 PC 백그라운드 Playwright 워커(auto-worker)와 양방향 연동됩니다.
 * ============================================================================ */
(() => {
  const META_KEY = 'ruah_workspace_meta_v1';
  const $ = sel => document.querySelector(sel);

  let toastTimer = null;
  function showToast(msg) {
    const t = $('#toast');
    const txt = $('#toastText');
    if (!t || !txt) return;
    txt.textContent = msg;
    t.classList.remove('hidden-toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden-toast'), 2400);
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
  }

  function nowKstLabel() {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${mm}/${dd} ${hh}:${mi}`;
  }

  function readMeta() {
    try {
      const raw = JSON.parse(localStorage.getItem(META_KEY) || '{}') || {};
      return {
        ...raw,
        tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
        autoJobs: Array.isArray(raw.autoJobs) ? raw.autoJobs : [],
        reviewQueue: Array.isArray(raw.reviewQueue) ? raw.reviewQueue : [],
        workerStatus: raw.workerStatus || null
      };
    } catch {
      return { tasks: [], autoJobs: [], reviewQueue: [], workerStatus: null };
    }
  }

  function saveMeta(meta) {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
    renderAll();
  }

  const CHANNEL_META = [
    { id: 'youtube', label: 'YouTube Shorts', icon: '▶', color: '#DC2626' },
    { id: 'instagram', label: 'Instagram Reels', icon: '◎', color: '#C026D3' },
    { id: 'tiktok', label: 'TikTok', icon: '♪', color: '#111827' },
    { id: 'facebook', label: 'Facebook Reels', icon: 'f', color: '#2563EB' },
    { id: 'naver_blog', label: '네이버 블로그', icon: 'N', color: '#03C75A' }
  ];

  function renderWorkerStatus(meta) {
    const badge = $('#worker-live-badge');
    const pills = $('#channel-status-pills');
    const ws = meta.workerStatus || {};
    const hbMs = Date.parse(ws.heartbeatAt || '') || 0;
    const isOnline = hbMs > 0 && (Date.now() - hbMs) < 90 * 1000;

    if (badge) {
      if (isOnline) {
        badge.textContent = `🟢 PC 자동제작 워커 가동 중 (${ws.heartbeatLabel || '실시간'})`;
        badge.className = 'inline-flex items-center gap-1.5 px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm';
      } else {
        badge.textContent = '⚪ PC 워커 오프라인 (PC에서 auto-worker 실행 시 자동 처리)';
        badge.className = 'inline-flex items-center gap-1.5 px-sm py-0.5 rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-sm';
      }
    }

    if (pills) {
      const ch = ws.channels || {};
      const channelHtml = CHANNEL_META.map(c => {
        const connected = Boolean(ch[c.id]);
        const cls = connected
          ? 'bg-light-success-container text-light-on-success-container'
          : 'bg-light-surface-container text-light-on-surface-variant';
        return `<span class="inline-flex items-center gap-1 px-sm py-0.5 rounded-full font-label text-label-sm ${cls}">
          <span>${c.icon}</span>
          <span>${c.label}: ${connected ? '연결됨' : '키 미등록'}</span>
        </span>`;
      }).join('');
      const qaConnected = Boolean(ch.openai_qa);
      const qaPill = `<span class="inline-flex items-center gap-1 px-sm py-0.5 rounded-full font-label text-label-sm ${qaConnected ? 'bg-light-success-container text-light-on-success-container' : 'bg-light-warning-container text-light-on-warning-container'}">
        <span>🛡️</span>
        <span>ChatGPT 검수: ${qaConnected ? '연결됨' : 'OpenAI 키 필요'}</span>
      </span>`;
      pills.innerHTML = channelHtml + qaPill;
    }
  }

  function renderAutoJobs(meta) {
    const box = $('#auto-jobs-list');
    if (!box) return;
    const jobs = (meta.autoJobs || []).slice(0, 8);
    if (!jobs.length) {
      box.innerHTML = `<p class="font-label text-label-sm text-light-on-surface-variant">진행 중이거나 최근 요청된 무인 3종 제작 작업이 없습니다. 위에서 상품명을 입력하거나 텔레그램에서 <code>/완전자동 상품명</code>을 보내보세요!</p>`;
      return;
    }

    const statusBadge = st => {
      if (st === 'done') return '<span class="px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm">✓ 검수 대기 등록됨</span>';
      if (st === 'running') return '<span class="px-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">⏳ 무인 제작 중…</span>';
      if (st === 'error') return '<span class="px-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">⚠️ 오류</span>';
      return '<span class="px-sm py-0.5 rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-sm">🕒 PC 워커 대기</span>';
    };

    box.innerHTML = jobs.map(j => `
      <div class="px-md py-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-wrap items-center justify-between gap-sm">
        <div class="flex flex-wrap items-center gap-sm min-w-0">
          ${j.taskNo ? `<span class="px-sm py-0.5 rounded bg-light-primary text-light-on-primary font-mono text-label-sm font-bold">#${escapeHtml(j.taskNo)}</span>` : ''}
          ${statusBadge(j.status)}
          <strong class="font-title text-title-sm text-light-on-surface truncate">${escapeHtml(j.productName)}</strong>
          ${j.progressText ? `<span class="font-label text-label-sm text-light-on-surface-variant">· ${escapeHtml(j.progressText)}</span>` : ''}
        </div>
        <div class="flex items-center gap-sm shrink-0">
          <span class="font-mono text-label-sm text-light-on-surface-variant">${escapeHtml(j.updatedLabel || j.createdLabel || '')}</span>
          ${j.status === 'queued' || j.status === 'error' ? `<button type="button" data-del-job="${escapeHtml(j.id)}" class="font-label text-label-sm text-light-on-surface-variant hover:text-light-error">취소</button>` : ''}
        </div>
      </div>
    `).join('');

    box.querySelectorAll('[data-del-job]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = readMeta();
        const victim = (m.autoJobs || []).find(x => x.id === btn.dataset.delJob);
        const noLabel = victim?.taskNo ? `#${victim.taskNo} ` : '';
        m.autoJobs = (m.autoJobs || []).filter(x => x.id !== btn.dataset.delJob);
        if (victim) {
          const nowIso = new Date().toISOString();
          const nowLbl = nowKstLabel();
          const todayKst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
          m.agentLogs = [
            {
              id: `cancel_job_${Date.now().toString(36)}`,
              no: victim.taskNo || 0,
              kind: 'full_auto',
              status: 'cancelled',
              summary: `[${noLabel}대기 작업 취소] ${victim.productName}`,
              links: [{ label: '검수·발행실', href: 'review.html' }],
              at: nowLbl,
              iso: nowIso,
              reportedAt: nowIso,
              reportedDateKst: todayKst
            },
            ...(m.agentLogs || [])
          ].slice(0, 80);
        }
        saveMeta(m);
        showToast(`${noLabel}"${victim?.productName || '대기 작업'}" 무인 제작 작업을 취소했습니다.`);
      });
    });
  }

  function renderQaReportCard(qa) {
    if (!qa || qa.skipped || qa.verdict === 'SKIPPED') return '';
    const isPass = qa.verdict === 'PASS';
    const boxCls = isPass
      ? 'bg-light-success-container/40 border-light-success/40'
      : 'bg-light-error-container/40 border-light-error/40';
    const titleCls = isPass ? 'text-light-on-success-container' : 'text-light-on-error-container';
    const checksHtml = (qa.checks || []).map(c => `
      <span class="inline-flex items-center gap-1 px-sm py-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm ${c.pass ? 'text-light-on-surface' : 'text-light-error font-bold'}" title="${escapeHtml(c.note || '')}">
        <span>${c.pass ? '✅' : '❌'}</span>
        <span>${escapeHtml(c.label || c.id)}</span>
      </span>
    `).join('');
    const issuesHtml = (qa.issues || []).length
      ? `<ul class="mt-xs pl-md list-disc font-body text-body-sm text-light-error space-y-0.5">${qa.issues.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`
      : '';
    return `
      <div class="p-sm rounded border ${boxCls} flex flex-col gap-xs">
        <div class="flex flex-wrap items-center justify-between gap-xs">
          <strong class="font-label text-label-md ${titleCls}">
            ${isPass ? `🛡️ ChatGPT 교차 검수 통과 (${escapeHtml(qa.score)}점 · 발행 추천)` : `⚠️ ChatGPT 검수 주의 (${escapeHtml(qa.score)}점 · 대표님 직접 확인 필요)`}
          </strong>
          <span class="font-mono text-label-sm text-light-on-surface-variant">${escapeHtml(qa.model || 'gpt-4o')} · ${escapeHtml(qa.attempts || 1)}회차 · ${escapeHtml(qa.reviewedLabel || '')}</span>
        </div>
        ${qa.summary ? `<p class="font-body text-body-sm text-light-on-surface">${escapeHtml(qa.summary)}</p>` : ''}
        ${checksHtml ? `<div class="flex flex-wrap items-center gap-1">${checksHtml}</div>` : ''}
        ${issuesHtml}
      </div>
    `;
  }

  function renderChannelResultChip(chId, pubState) {
    const info = CHANNEL_META.find(c => c.id === chId) || { label: chId, icon: '•' };
    const st = pubState?.[chId];
    if (!st) return '';
    if (st.status === 'done') {
      const linkHtml = st.url
        ? `<a href="${escapeHtml(st.url)}" target="_blank" rel="noopener" class="underline font-bold">게시물 보기 ↗</a>`
        : '업로드 완료';
      return `<span class="inline-flex items-center gap-1 px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm">✅ ${info.label}: ${linkHtml}</span>`;
    }
    if (st.status === 'uploading') {
      return `<span class="inline-flex items-center gap-1 px-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">⏳ ${info.label}: 업로드 중…</span>`;
    }
    if (st.status === 'error') {
      return `<span class="inline-flex items-center gap-1 px-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">⚠️ ${info.label}: ${escapeHtml((st.error || '실패').slice(0, 60))}</span>`;
    }
    if (st.status === 'queued') {
      return `<span class="inline-flex items-center gap-1 px-sm py-0.5 rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-sm">🕒 ${info.label}: 발행 대기</span>`;
    }
    return '';
  }

  function renderReviewQueue(meta) {
    const list = $('#review-queue-list');
    const countBadge = $('#review-count-badge');
    if (!list) return;

    const items = meta.reviewQueue || [];
    const pendingCount = items.filter(it => it.status === 'pending_review').length;
    if (countBadge) countBadge.textContent = `검수 대기 ${pendingCount}건 · 전체 ${items.length}건`;

    if (!items.length) {
      list.innerHTML = `
        <div class="p-2xl rounded-md bg-light-surface-container-lowest border border-dashed border-light-outline-variant text-center flex flex-col items-center gap-sm">
          <span class="material-symbols-outlined text-[40px] text-light-on-surface-variant" aria-hidden="true">fact_check</span>
          <p class="font-title text-title-md text-light-on-surface">아직 검수 대기 중인 완성 콘텐츠가 없습니다</p>
          <p class="font-body text-body-sm text-light-on-surface-variant max-w-md">
            위에서 <strong>[무인 제작]</strong>을 실행하거나 텔레그램에서 <code>/완전자동 상품명</code>을 지시하면, PC 워커가 상세 PNG·블로그 ZIP·숏츠 영상을 모두 만든 뒤 이곳에 검수 카드로 올려드립니다.
          </p>
        </div>
      `;
      return;
    }

    const connectedChannels = meta.workerStatus?.channels || {};

    list.innerHTML = items.map(it => {
      const isPublished = it.status === 'published';
      const isRebuilding = it.status === 'rebuilding_shorts';
      const isPublishing = it.status === 'publishing' || it.status === 'approved';
      const selected = Array.isArray(it.selectedChannels) ? it.selectedChannels : ['youtube', 'instagram', 'tiktok', 'facebook', 'naver_blog'];
      const pubResultsHtml = CHANNEL_META.map(c => renderChannelResultChip(c.id, it.publishResults)).filter(Boolean).join('');

      const statusPill = isPublished
        ? '<span class="px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm font-bold">✅ 발행 완료</span>'
        : isRebuilding
          ? '<span class="px-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm font-bold">🔄 숏츠 수정본 MP4 재렌더링 중…</span>'
          : isPublishing
            ? '<span class="px-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm font-bold">🚀 5채널 자동 업로드 진행 중…</span>'
            : '<span class="px-sm py-0.5 rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-sm font-bold">👀 대표님 검수 대기</span>';

      return `
        <article data-review-card="${escapeHtml(it.id)}" class="p-lg rounded-md bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-md">
          <div class="flex flex-wrap items-start justify-between gap-sm">
            <div class="flex flex-col gap-xs min-w-0">
              <div class="flex flex-wrap items-center gap-xs">
                ${it.taskNo ? `<span class="px-sm py-0.5 rounded bg-light-primary text-light-on-primary font-mono text-label-sm font-bold">#${escapeHtml(it.taskNo)}</span>` : ''}
                ${statusPill}
                ${it.qaReport && !it.qaReport.skipped
                  ? (it.qaReport.verdict === 'PASS'
                      ? `<span class="px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm font-bold">🛡️ ChatGPT 검수 통과 (${escapeHtml(it.qaReport.score)}점)</span>`
                      : `<span class="px-sm py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm font-bold">⚠️ ChatGPT 검수 주의 (${escapeHtml(it.qaReport.score)}점)</span>`)
                  : ''}
                ${it.source === 'external_upload' ? '<span class="px-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm font-bold">🎬 완성 영상 업로드</span>' : ''}
                <span class="font-mono text-label-sm text-light-on-surface-variant">${escapeHtml(it.createdLabel || '')}</span>
                ${it.productBrand ? `<span class="px-sm py-0.5 rounded bg-light-surface-container font-label text-label-sm text-light-on-surface-variant">${escapeHtml(it.productBrand)}</span>` : ''}
                ${it.blogUpdatedLabel ? `<span class="px-sm py-0.5 rounded bg-light-success-container text-light-on-success-container font-label text-label-sm">📝 블로그 수정 반영 (${escapeHtml(it.blogUpdatedLabel)})</span>` : ''}
                ${isRebuilding
                  ? `<span class="px-sm py-0.5 rounded bg-light-warning-container text-light-on-warning-container font-label text-label-sm">⏳ 수정본 MP4 제작 중 (${escapeHtml(it.shortsRebuildRequestedLabel || it.shortsUpdatedLabel || '')})</span>`
                  : (it.shortsUpdatedLabel ? `<span class="px-sm py-0.5 rounded bg-light-success-container text-light-on-success-container font-label text-label-sm">🎬 숏츠 수정본 교체 완료 (${escapeHtml(it.shortsUpdatedLabel)})</span>` : '')}
              </div>
              <h3 class="font-title text-title-lg text-light-on-surface">${escapeHtml(it.productName)}</h3>
              ${it.summary ? `<p class="font-body text-body-sm text-light-on-surface-variant">${escapeHtml(it.summary)}</p>` : ''}
            </div>
            <div class="flex flex-wrap items-center gap-xs shrink-0">
              ${it.driveFolderUrl ? `<a href="${escapeHtml(it.driveFolderUrl)}" target="_blank" rel="noopener" class="inline-flex items-center gap-1 px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant hover:bg-light-surface-container font-label text-label-sm text-light-primary">☁️ 드라이브 폴더 ↗</a>` : ''}
              <a href="./detail-builder.html" class="inline-flex items-center gap-1 px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant hover:bg-light-surface-container font-label text-label-sm text-light-on-surface">🛍️ 상세</a>
              <a href="./blog-generator.html?reviewId=${encodeURIComponent(it.id)}" class="inline-flex items-center gap-1 px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant hover:bg-light-surface-container font-label text-label-sm text-light-on-surface">📝 블로그 수정</a>
              <a href="./shorts-generator.html?reviewId=${encodeURIComponent(it.id)}" class="inline-flex items-center gap-1 px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant hover:bg-light-surface-container font-label text-label-sm text-light-on-surface">🎬 숏츠 수정</a>
            </div>
          </div>

          ${renderQaReportCard(it.qaReport)}

          <!-- Output Files Summary -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-sm p-sm rounded bg-light-surface-container-low border border-light-outline-variant/70">
            <div class="flex flex-col gap-0.5">
              <span class="font-label text-label-sm text-light-on-surface-variant">1) 상세페이지 PNG</span>
              <span class="font-label text-label-md text-light-on-surface truncate">${it.files?.detailPngName ? `✅ ${escapeHtml(it.files.detailPngName)}` : '미생성'}</span>
              ${it.files?.detailPngDriveUrl ? `<a href="${escapeHtml(it.files.detailPngDriveUrl)}" target="_blank" rel="noopener" class="font-label text-label-sm text-light-primary underline">드라이브에서 미리보기 ↗</a>` : ''}
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="font-label text-label-sm text-light-on-surface-variant">2) 네이버 블로그 ZIP</span>
              <span class="font-label text-label-md text-light-on-surface truncate">${it.blogTitle ? `✅ ${escapeHtml(it.blogTitle)}` : (it.files?.blogZipName ? `✅ ${escapeHtml(it.files.blogZipName)}` : '미생성')}</span>
              <a href="./blog-generator.html?reviewId=${encodeURIComponent(it.id)}" class="font-label text-label-sm text-light-primary underline">블로그 수정 · 네이버 자동입력 ↗</a>
            </div>
            <div class="flex flex-col gap-0.5">
              <span class="font-label text-label-sm text-light-on-surface-variant">3) 9:16 숏츠 영상</span>
              ${isRebuilding
                ? `<span class="font-label text-label-md text-light-secondary font-bold">⏳ 수정본 MP4 새로 렌더링 중…</span>
                   <span class="font-label text-label-sm text-light-on-surface-variant">완료(약 1~2분) 시 새 수정본 링크로 자동 교체됩니다</span>`
                : `<span class="font-label text-label-md text-light-on-surface truncate">${it.files?.shortsVideoName ? `✅ ${escapeHtml(it.files.shortsVideoName)}` : '미생성'}</span>
                   ${it.files?.shortsDriveUrl ? `<a href="${escapeHtml(it.files.shortsDriveUrl)}" target="_blank" rel="noopener" class="font-label text-label-sm text-light-primary underline">${it.source === 'external_upload' ? '업로드 영상 미리보기 ↗' : (it.shortsUpdatedLabel ? '수정본 영상 미리보기(드라이브) ↗' : '영상 미리보기(드라이브) ↗')}</a>` : ''}`}
            </div>
          </div>

          <!-- Editable Publish Metadata for 4 Short-form Platforms -->
          <div class="grid grid-cols-1 md:grid-cols-12 gap-sm">
            <div class="md:col-span-5 flex flex-col gap-1">
              <label class="font-label text-label-sm text-light-on-surface-variant">숏츠·릴스·틱톡 게시 제목</label>
              <input type="text" data-rev-field="publishTitle" data-rev-id="${escapeHtml(it.id)}" value="${escapeHtml(it.publishTitle || `${it.productName}`)}" class="w-full px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface">
            </div>
            <div class="md:col-span-4 flex flex-col gap-1">
              <label class="font-label text-label-sm text-light-on-surface-variant">해시태그 (공백 구분)</label>
              <input type="text" data-rev-field="publishTags" data-rev-id="${escapeHtml(it.id)}" value="${escapeHtml(it.publishTags || '#밥상충전소 #건강먹거리')}" class="w-full px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface">
            </div>
            <div class="md:col-span-3 flex flex-col gap-1">
              <label class="font-label text-label-sm text-light-on-surface-variant">숏츠·블로그 공개 범위</label>
              <select data-rev-field="privacy" data-rev-id="${escapeHtml(it.id)}" class="w-full px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface">
                <option value="public" ${(it.privacy || 'public') === 'public' ? 'selected' : ''}>전체 공개 (즉시 발행 · 기본)</option>
                <option value="unlisted" ${it.privacy === 'unlisted' ? 'selected' : ''}>일부공개 / 비공개 (안전 테스트)</option>
              </select>
            </div>
            <div class="md:col-span-9 flex flex-col gap-1">
              <label class="font-label text-label-sm text-light-on-surface-variant">게시 설명 · 자사몰 구매 링크 포함</label>
              <textarea rows="2" data-rev-field="publishDesc" data-rev-id="${escapeHtml(it.id)}" class="w-full px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface">${escapeHtml(it.publishDesc || `${it.productName}\n구매 바로가기: https://ruahfnb848.flexg.shop/`)}</textarea>
            </div>
            <div class="md:col-span-3 flex flex-col gap-1">
              <label class="font-label text-label-sm text-light-on-surface-variant">네이버 블로그 발행 방식</label>
              <select data-rev-field="naverBlogMode" data-rev-id="${escapeHtml(it.id)}" class="w-full px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface">
                <option value="publish" ${(it.naverBlogMode || 'publish') === 'publish' ? 'selected' : ''}>바로 발행 (전체공개 · 기본)</option>
                <option value="draft" ${it.naverBlogMode === 'draft' ? 'selected' : ''}>임시저장만 하기</option>
              </select>
            </div>
          </div>

          <!-- 4-Channel Selection & Approve Button -->
          <div class="flex flex-wrap items-center justify-between gap-md pt-sm border-t border-light-outline-variant">
            <div class="flex flex-wrap items-center gap-sm">
              <span class="font-label text-label-sm text-light-on-surface-variant font-bold">자동 발행 채널:</span>
              ${CHANNEL_META.map(c => {
                const checked = selected.includes(c.id);
                const readyHint = connectedChannels[c.id] ? '' : ' (키 필요)';
                return `
                  <label class="inline-flex items-center gap-1.5 px-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-low cursor-pointer font-label text-label-sm text-light-on-surface">
                    <input type="checkbox" data-rev-ch="${c.id}" data-rev-id="${escapeHtml(it.id)}" ${checked ? 'checked' : ''} class="rounded text-light-primary focus:ring-light-primary">
                    <span>${c.icon} ${c.label}${readyHint}</span>
                  </label>
                `;
              }).join('')}
            </div>

            <div class="flex items-center gap-xs shrink-0">
              <button type="button" data-rev-remove="${escapeHtml(it.id)}" class="px-md py-sm rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container font-label text-label-md">삭제</button>
              <button type="button" data-rev-approve="${escapeHtml(it.id)}" ${(isPublishing || isRebuilding) ? 'disabled' : ''} class="inline-flex items-center gap-xs px-lg py-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg disabled:opacity-50">
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">publish</span>
                <span>${isRebuilding ? '수정본 MP4 제작 중…' : isPublished ? '선택 채널 재발행' : isPublishing ? '자동 업로드 중…' : '최종 승인 · 선택 채널 자동 발행'}</span>
              </button>
            </div>
          </div>

          ${pubResultsHtml ? `<div class="flex flex-wrap items-center gap-xs pt-xs">${pubResultsHtml}</div>` : ''}
        </article>
      `;
    }).join('');

    // Wire editable fields
    list.querySelectorAll('[data-rev-field]').forEach(el => {
      el.addEventListener('change', () => {
        const m = readMeta();
        const target = m.reviewQueue.find(x => x.id === el.dataset.revId);
        if (!target) return;
        target[el.dataset.revField] = el.value;
        saveMeta(m);
      });
    });

    // Wire channel checkboxes
    list.querySelectorAll('[data-rev-ch]').forEach(chk => {
      chk.addEventListener('change', () => {
        const m = readMeta();
        const target = m.reviewQueue.find(x => x.id === chk.dataset.revId);
        if (!target) return;
        const set = new Set(Array.isArray(target.selectedChannels) ? target.selectedChannels : ['youtube', 'instagram', 'tiktok', 'facebook', 'naver_blog']);
        if (chk.checked) set.add(chk.dataset.revCh);
        else set.delete(chk.dataset.revCh);
        target.selectedChannels = Array.from(set);
        saveMeta(m);
      });
    });

    // Wire approve & publish button
    list.querySelectorAll('[data-rev-approve]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const card = list.querySelector(`[data-review-card="${btn.dataset.revApprove}"]`);
        const m = readMeta();
        const target = m.reviewQueue.find(x => x.id === btn.dataset.revApprove);
        if (!target) return;

        // Read latest edited values from DOM before queuing publish
        if (card) {
          card.querySelectorAll('[data-rev-field]').forEach(el => {
            target[el.dataset.revField] = el.value;
          });
          const checkedChs = Array.from(card.querySelectorAll('[data-rev-ch]:checked')).map(c => c.dataset.revCh);
          target.selectedChannels = checkedChs;
        }

        if (!target.selectedChannels || !target.selectedChannels.length) {
          showToast('발행할 채널을 최소 1개 이상 선택해 주세요.');
          return;
        }

        const prevStatus = target.status;
        btn.disabled = true;
        const btnLabelSpan = btn.querySelector('span:last-child');
        if (btnLabelSpan) btnLabelSpan.textContent = '클라우드 전송 중…';

        target.status = 'approved';
        target.approvedAt = new Date().toISOString();
        target.approvedLabel = nowKstLabel();
        target.publishResults = target.publishResults || {};
        target.selectedChannels.forEach(ch => {
          target.publishResults[ch] = { status: 'queued' };
        });

        const noTag = target.taskNo ? `#${target.taskNo} ` : '';
        const nowIso = new Date().toISOString();
        const nowLbl = nowKstLabel();
        const todayKst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
        m.agentLogs = [
          {
            id: `approve_${target.id}_${Date.now().toString(36)}`,
            no: target.taskNo || 0,
            kind: 'publish',
            status: 'running',
            summary: `[${noTag}최종 승인 · 발행 시작] ${target.productName} (${target.selectedChannels.length}개 채널)`,
            links: [{ label: '검수·발행실', href: 'review.html' }],
            at: nowLbl,
            iso: nowIso,
            reportedAt: nowIso,
            reportedDateKst: todayKst
          },
          ...(m.agentLogs || [])
        ].slice(0, 80);

        saveMeta(m);
        if (window.RuahWorkspaceSync?.pushKeyNow) {
          const pushRes = await window.RuahWorkspaceSync.pushKeyNow(META_KEY);
          if (!pushRes || !pushRes.ok) {
            const rollback = readMeta();
            const rt = rollback.reviewQueue.find(x => x.id === target.id);
            if (rt) rt.status = prevStatus;
            saveMeta(rollback);
            showToast(`⚠️ 클라우드 발행 요청 전송 실패: ${pushRes?.error || '잠시 후 다시 눌러주세요.'}`);
            return;
          }
        }
        showToast(`✅ ${noTag}"${target.productName}" 승인 완료! PC 자동 워커가 5초 내 업로드를 시작합니다.`);
      });
    });

    // Wire remove button
    list.querySelectorAll('[data-rev-remove]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = readMeta();
        const victim = (m.reviewQueue || []).find(x => x.id === btn.dataset.revRemove);
        if (!victim) return;
        const noTag = victim.taskNo ? `#${victim.taskNo} ` : '';
        if (!window.confirm(`${noTag}"${victim.productName}" 검수 항목을 삭제할까요?`)) return;

        m.reviewQueue = (m.reviewQueue || []).filter(x => x.id !== btn.dataset.revRemove);
        const nowIso = new Date().toISOString();
        const nowLbl = nowKstLabel();
        const todayKst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
        m.agentLogs = [
          {
            id: `del_rev_${victim.id}_${Date.now().toString(36)}`,
            no: victim.taskNo || 0,
            kind: 'full_auto',
            status: 'cancelled',
            summary: `[${noTag}검수 항목 삭제] ${victim.productName}`,
            links: [{ label: '검수·발행실', href: 'review.html' }],
            at: nowLbl,
            iso: nowIso,
            reportedAt: nowIso,
            reportedDateKst: todayKst
          },
          ...(m.agentLogs || [])
        ].slice(0, 80);
        saveMeta(m);
        if (window.RuahWorkspaceSync?.pushKeyNow) {
          window.RuahWorkspaceSync.pushKeyNow(META_KEY).catch(() => {});
        }
        showToast(`🗑️ ${noTag}"${victim.productName}" 검수 항목을 삭제했습니다.`);
      });
    });
  }

  /* ── 완성 영상 업로드 (외부 제작 MP4 → Firebase Storage → 검수 항목 등록) ──
   * PC 워커는 reviewQueue 항목의 externalVideoUrl(또는 files.shortsDriveUrl)을
   * 다운로드해 선택 채널에 발행해야 한다. source='external_upload' 항목은
   * 상세 PNG·블로그 ZIP이 없으므로 숏츠 채널 발행만 수행하면 된다. */
  const FB_CDN_VER = '11.6.0';
  let extSelectedFile = null;
  let extUploading = false;

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`스크립트 로드 실패: ${src}`));
      document.head.appendChild(s);
    });
  }

  function getFirebaseConfig() {
    try {
      const local = JSON.parse(localStorage.getItem('ruah_firebase_local_config_v1'));
      if (local && local.apiKey && local.projectId) return local;
    } catch { /* ignore */ }
    const staticCfg = (window.RUAH_CLOUD_CONFIG || {}).FIREBASE_CONFIG;
    if (staticCfg && staticCfg.apiKey && staticCfg.projectId) return staticCfg;
    return null;
  }

  async function ensureStorage() {
    const config = getFirebaseConfig();
    if (!config) throw new Error('Firebase 설정이 없습니다. assets/firebase-config.js의 FIREBASE_CONFIG를 확인해 주세요.');
    if (!config.storageBucket) throw new Error('Firebase 설정에 storageBucket이 없습니다. Firebase 콘솔에서 Storage를 활성화하고 설정을 확인해 주세요.');
    await loadScriptOnce(`https://www.gstatic.com/firebasejs/${FB_CDN_VER}/firebase-app-compat.js`);
    await loadScriptOnce(`https://www.gstatic.com/firebasejs/${FB_CDN_VER}/firebase-auth-compat.js`);
    await loadScriptOnce(`https://www.gstatic.com/firebasejs/${FB_CDN_VER}/firebase-storage-compat.js`);
    if (!window.firebase || !window.firebase.storage) throw new Error('Firebase Storage SDK를 불러오지 못했습니다.');
    // workspace-sync.js와 같은 앱 이름(ruah_<projectId>)을 재사용한다.
    const appName = `ruah_${config.projectId}`;
    const existing = (window.firebase.apps || []).find(a => a.name === appName);
    const app = existing || window.firebase.initializeApp(config, appName);
    try {
      const auth = app.auth();
      if (auth && !auth.currentUser) await auth.signInAnonymously();
    } catch (authErr) {
      // 익명 로그인이 막혀 있어도 Storage 규칙이 허용하면 업로드될 수 있어 계속 진행한다.
      console.warn('[완성 영상 업로드] 익명 로그인 실패:', authErr?.code || authErr?.message);
    }
    return app.storage();
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${(bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0)} ${units[i]}`;
  }

  function setExtStatus(msg, isError) {
    const el = $('#ext-upload-status');
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('hidden', !msg);
    el.className = `md:col-span-12 font-body text-body-sm ${isError ? 'text-light-error font-bold' : 'text-light-on-surface-variant'}${msg ? '' : ' hidden'}`;
  }

  function setExtProgress(pct, label) {
    const wrap = $('#ext-progress-wrap');
    const bar = $('#ext-progress-bar');
    const lbl = $('#ext-progress-label');
    if (wrap) wrap.classList.remove('hidden');
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    if (lbl) lbl.textContent = label;
  }

  function describeStorageError(err) {
    const code = err?.code || '';
    if (code === 'storage/unauthorized') return 'Storage 보안 규칙이 업로드를 거부했습니다(storage/unauthorized). Firebase 콘솔 > Storage > 규칙에서 videos/ 경로 쓰기 허용(예: request.auth != null)과 익명 로그인 활성화를 확인해 주세요.';
    if (code === 'storage/quota-exceeded') return 'Firebase Storage 용량을 초과했습니다(storage/quota-exceeded). 콘솔에서 사용량을 확인해 주세요.';
    if (code === 'storage/canceled') return '업로드가 취소됐습니다.';
    if (code === 'storage/retry-limit-exceeded') return '네트워크 문제로 업로드 재시도 한도를 초과했습니다. 연결을 확인하고 다시 시도해 주세요.';
    if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') return `Storage 버킷을 찾지 못했습니다(${code}). Firebase 콘솔에서 Storage가 활성화됐는지 확인해 주세요.`;
    return `업로드 실패${code ? ` (${code})` : ''}: ${err?.message || '알 수 없는 오류'}`;
  }

  function pickExtFile(file) {
    const label = $('#ext-file-label');
    if (!file) { extSelectedFile = null; return; }
    const isMp4 = file.type === 'video/mp4' || /\.mp4$/i.test(file.name);
    if (!isMp4) {
      extSelectedFile = null;
      setExtStatus('MP4 파일만 업로드할 수 있습니다.', true);
      if (label) label.textContent = 'MP4 파일을 여기에 끌어다 놓거나 클릭해서 선택하세요';
      return;
    }
    extSelectedFile = file;
    setExtStatus('', false);
    if (label) label.textContent = `🎬 ${file.name} (${formatBytes(file.size)})`;
    const titleInput = $('#ext-title');
    if (titleInput && !titleInput.value.trim()) {
      titleInput.value = file.name.replace(/\.mp4$/i, '').replace(/[_-]+/g, ' ').trim();
    }
  }


  // 파일 업로드와 URL 등록이 같은 필드로 검수 항목을 만들도록 공유한다.
  // 동기화 실패 시 사유 문자열을 반환하고, 성공하면 빈 문자열을 반환한다.
  async function registerExternalVideo({ title, selectedChannels, videoUrl, fileName, storagePath, fileSize, summary }) {
    const m = readMeta();
    const maxT = (m.tasks || []).reduce((mx, t) => Math.max(mx, Number(t.no) || 0), 0);
    const maxL = (m.agentLogs || []).reduce((mx, l) => Math.max(mx, Number(l.no) || 0), 0);
    const nextNo = Math.max(Number(m.lastSeqNo) || 0, maxT, maxL) + 1;
    m.lastSeqNo = nextNo;
    const nowIso = new Date().toISOString();
    const nowLbl = nowKstLabel();
    const todayKst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const item = {
      id: `rev_ext_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      taskNo: nextNo,
      productName: title,
      summary,
      status: 'pending_review',
      source: 'external_upload',
      selectedChannels,
      publishTitle: title,
      publishTags: ($('#ext-tags')?.value || '').trim() || '#밥상충전소 #밥충이',
      publishDesc: ($('#ext-desc')?.value || '').trim() || `${title}\n구매 바로가기: https://ruahfnb848.flexg.shop/`,
      privacy: $('#ext-privacy')?.value || 'public',
      naverBlogMode: 'publish',
      externalVideoUrl: videoUrl,
      externalVideoPath: storagePath || '',
      externalVideoName: fileName,
      externalVideoSize: fileSize || 0,
      files: {
        shortsVideoName: fileName,
        shortsDriveUrl: videoUrl
      },
      createdAt: nowIso,
      createdLabel: nowLbl
    };
    m.reviewQueue.unshift(item);
    m.agentLogs = [
      {
        id: `ext_upload_${item.id}`,
        no: nextNo,
        kind: 'external_upload',
        status: 'done',
        summary: `[완성 영상 업로드] ${title} — 검수 대기 등록 (${selectedChannels.length}개 채널 선택)`,
        links: [{ label: '검수·발행실', href: 'review.html' }],
        at: nowLbl,
        iso: nowIso,
        reportedAt: nowIso,
        reportedDateKst: todayKst
      },
      ...(m.agentLogs || [])
    ].slice(0, 80);
    saveMeta(m);

    if (window.RuahWorkspaceSync?.pushKeyNow) {
      const pushRes = await window.RuahWorkspaceSync.pushKeyNow(META_KEY);
      if (!pushRes || !pushRes.ok) {
        return ` 다만 클라우드 동기화에 실패했습니다(${pushRes?.error || '사유 미확인'}). 항목은 이 브라우저에 저장됐으니, 연결 후 새로고침으로 동기화를 확인해 주세요.`;
      }
    }
    return '';
  }

  function readExtFormBasics() {
    const title = ($('#ext-title')?.value || '').trim();
    const selectedChannels = Array.from(document.querySelectorAll('input[name="ext-channel"]:checked')).map(c => c.value);
    return { title, selectedChannels };
  }

  function resetExtForm() {
    extSelectedFile = null;
    const fileInput = $('#ext-video-file');
    if (fileInput) fileInput.value = '';
    const urlInput = $('#ext-video-url');
    if (urlInput) urlInput.value = '';
    const label = $('#ext-file-label');
    if (label) label.textContent = 'MP4 파일을 여기에 끌어다 놓거나 클릭해서 선택하세요';
    const titleInput = $('#ext-title');
    if (titleInput) titleInput.value = '';
    const descInput = $('#ext-desc');
    if (descInput) descInput.value = '';
  }

  async function handleExtUrlRegister() {
    if (extUploading) return;
    const { title, selectedChannels } = readExtFormBasics();
    const rawUrl = ($('#ext-video-url')?.value || '').trim();
    if (!rawUrl) { setExtStatus('영상 URL을 입력해 주세요.', true); return; }
    let parsed;
    try { parsed = new URL(rawUrl); } catch { setExtStatus('올바른 URL 형식이 아닙니다. https://로 시작하는 MP4 주소를 입력해 주세요.', true); return; }
    if (!/^https?:$/.test(parsed.protocol) || !/\.mp4$/i.test(parsed.pathname)) {
      setExtStatus('http(s) 주소이면서 .mp4로 끝나는 공개 영상 URL만 등록할 수 있습니다.', true);
      return;
    }
    if (!title) { setExtStatus('제목을 입력해 주세요.', true); return; }
    if (!selectedChannels.length) { setExtStatus('발행할 채널을 최소 1개 이상 선택해 주세요.', true); return; }

    let fileName = 'video.mp4';
    try { fileName = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || fileName); } catch { /* 파일명 기본값 유지 */ }

    const btn = $('#ext-url-btn');
    extUploading = true;
    if (btn) btn.disabled = true;
    setExtStatus('', false);
    try {
      const syncNote = await registerExternalVideo({
        title,
        selectedChannels,
        videoUrl: rawUrl,
        fileName,
        storagePath: '',
        fileSize: 0,
        summary: '외부 완성 영상 URL로 등록된 숏폼입니다.'
      });
      setExtStatus(`✅ "${title}" 영상을 URL로 검수 대기 항목에 등록했습니다. 아래 카드에서 [최종 승인 · 자동 발행]을 누르면 PC 워커가 발행합니다.${syncNote}`, Boolean(syncNote));
      showToast(`🎬 "${title}" 검수 대기 등록 완료!`);
      resetExtForm();
    } catch (err) {
      console.error('[완성 영상 URL 등록]', err);
      setExtStatus(`⚠️ URL 등록에 실패했습니다: ${err?.message || '알 수 없는 오류'}`, true);
    } finally {
      extUploading = false;
      if (btn) btn.disabled = false;
    }
  }

  async function handleExtUpload(e) {
    e.preventDefault();
    if (extUploading) return;
    const title = ($('#ext-title')?.value || '').trim();
    if (!extSelectedFile) { setExtStatus('먼저 MP4 파일을 선택해 주세요.', true); return; }
    if (!title) { setExtStatus('제목을 입력해 주세요.', true); return; }
    const selectedChannels = Array.from(document.querySelectorAll('input[name="ext-channel"]:checked')).map(c => c.value);
    if (!selectedChannels.length) { setExtStatus('발행할 채널을 최소 1개 이상 선택해 주세요.', true); return; }

    const file = extSelectedFile;
    const btn = $('#ext-upload-btn');
    const btnLabel = $('#ext-upload-btn-label');
    extUploading = true;
    if (btn) btn.disabled = true;
    if (btnLabel) btnLabel.textContent = '업로드 중…';
    setExtStatus('', false);
    setExtProgress(0, 'Firebase Storage 연결 중…');

    try {
      const storage = await ensureStorage();
      const safeName = file.name.replace(/[^\w.\-가-힣]+/g, '_');
      const storagePath = `videos/${Date.now()}_${safeName}`;
      const ref = storage.ref(storagePath);
      const task = ref.put(file, { contentType: 'video/mp4' });

      const downloadUrl = await new Promise((resolve, reject) => {
        task.on('state_changed',
          snap => {
            const pct = snap.totalBytes ? (snap.bytesTransferred / snap.totalBytes) * 100 : 0;
            setExtProgress(pct, `업로드 중… ${Math.floor(pct)}% (${formatBytes(snap.bytesTransferred)} / ${formatBytes(snap.totalBytes)})`);
          },
          reject,
          async () => {
            try { resolve(await task.snapshot.ref.getDownloadURL()); }
            catch (err) { reject(err); }
          });
      });

      // 업로드 성공 후에만 검수 항목을 만든다.
      const syncNote = await registerExternalVideo({
        title,
        selectedChannels,
        videoUrl: downloadUrl,
        fileName: file.name,
        storagePath,
        fileSize: file.size,
        summary: '외부 완성 영상 업로드로 등록된 숏폼입니다.'
      });

      setExtProgress(100, '업로드 완료 · 검수 대기 등록됨');
      setExtStatus(`✅ "${title}" 영상을 업로드하고 검수 대기 항목으로 등록했습니다. 아래 카드에서 [최종 승인 · 자동 발행]을 누르면 PC 워커가 발행합니다.${syncNote}`, Boolean(syncNote));
      showToast(`🎬 "${title}" 검수 대기 등록 완료!`);
      resetExtForm();
    } catch (err) {
      console.error('[완성 영상 업로드]', err);
      setExtProgress(0, '업로드 실패');
      setExtStatus(`⚠️ ${describeStorageError(err)} 검수 항목은 만들지 않았습니다. 영상 파일이 공개 URL에 있다면 위 '영상 URL' 칸에 주소를 넣고 [URL로 검수 등록]으로 대신 등록할 수 있습니다.`, true);
      showToast('⚠️ 영상 업로드에 실패했습니다. 사유를 확인해 주세요.');
    } finally {
      extUploading = false;
      if (btn) btn.disabled = false;
      if (btnLabel) btnLabel.textContent = '영상 업로드 · 검수 등록';
    }
  }

  function bindExtUpload() {
    const form = $('#ext-upload-form');
    const dropzone = $('#ext-dropzone');
    const fileInput = $('#ext-video-file');
    if (!form || !dropzone || !fileInput) return;
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener('change', () => pickExtFile(fileInput.files?.[0] || null));
    ['dragenter', 'dragover'].forEach(ev => dropzone.addEventListener(ev, e => {
      e.preventDefault();
      dropzone.classList.add('border-light-primary');
    }));
    ['dragleave', 'drop'].forEach(ev => dropzone.addEventListener(ev, e => {
      e.preventDefault();
      dropzone.classList.remove('border-light-primary');
    }));
    dropzone.addEventListener('drop', e => pickExtFile(e.dataTransfer?.files?.[0] || null));
    form.addEventListener('submit', handleExtUpload);
    const urlBtn = $('#ext-url-btn');
    if (urlBtn) urlBtn.addEventListener('click', handleExtUrlRegister);
  }

  function renderAll() {
    const meta = readMeta();
    renderWorkerStatus(meta);
    renderAutoJobs(meta);
    renderReviewQueue(meta);
  }

  function bindEvents() {
    const mobileBtn = $('#mobile-menu-btn');
    const sidebar = $('#app-sidebar');
    if (mobileBtn && sidebar) {
      mobileBtn.addEventListener('click', () => {
        const isHidden = sidebar.classList.contains('hidden');
        sidebar.classList.toggle('hidden', !isHidden);
        sidebar.classList.toggle('flex', isHidden);
        mobileBtn.setAttribute('aria-expanded', String(isHidden));
      });
    }

    const form = $('#auto-job-form');
    if (form) {
      form.addEventListener('submit', e => {
        e.preventDefault();
        const productName = ($('#auto-product-name')?.value || '').trim();
        if (!productName) {
          showToast('상품명을 입력해 주세요.');
          return;
        }
        const m = readMeta();
        const maxT = (m.tasks || []).reduce((mx, t) => Math.max(mx, Number(t.no) || 0), 0);
        const maxL = (m.agentLogs || []).reduce((mx, l) => Math.max(mx, Number(l.no) || 0), 0);
        const nextNo = Math.max(Number(m.lastSeqNo) || 0, maxT, maxL) + 1;
        m.lastSeqNo = nextNo;
        const nowIso = new Date().toISOString();
        const nowLbl = nowKstLabel();
        const todayKst = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
        const taskId = `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        const job = {
          id: `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          taskId,
          taskNo: nextNo,
          productName,
          productBrand: ($('#auto-product-brand')?.value || '').trim(),
          productPrice: ($('#auto-product-price')?.value || '').trim(),
          notes: ($('#auto-product-notes')?.value || '').trim(),
          voice: ($('#auto-voice-select')?.value || 'female_announcer').trim(),
          status: 'queued',
          progressText: 'PC 백그라운드 워커 픽업 대기 중',
          createdAt: nowIso,
          updatedAt: nowIso,
          createdLabel: nowLbl,
          updatedLabel: nowLbl
        };
        m.autoJobs.unshift(job);
        m.autoJobs = m.autoJobs.slice(0, 40);
        m.tasks = [
          {
            id: taskId,
            no: nextNo,
            text: `[풀 자동화 진행 중] ${productName} — 상세 PNG · 블로그 ZIP · 숏츠 MP4`,
            status: 'pending',
            isAgentJob: true,
            agentKind: 'full_auto',
            agentStatus: 'running',
            links: [{ label: '검수·발행실', href: 'review.html' }],
            assignedBy: '대표님 → 풀 자동화',
            createdAt: nowIso,
            createdLabel: nowLbl,
            updatedLabel: nowLbl,
            completedBy: '',
            completedAt: '',
            completedDateKst: '',
            completedNote: ''
          },
          ...(m.tasks || [])
        ].slice(0, 100);
        m.agentLogs = [
          {
            id: taskId,
            no: nextNo,
            kind: 'full_auto',
            status: 'running',
            summary: `[풀 자동화 접수] ${productName} — PC 무인 워커 대기/제작 중`,
            links: [{ label: '검수·발행실', href: 'review.html' }],
            at: nowLbl,
            iso: nowIso,
            reportedAt: nowIso,
            reportedDateKst: todayKst
          },
          ...(m.agentLogs || [])
        ].slice(0, 80);
        saveMeta(m);
        $('#auto-product-name').value = '';
        $('#auto-product-brand').value = '';
        $('#auto-product-price').value = '';
        $('#auto-product-notes').value = '';
        showToast(`"${productName}" 무인 3종 완전자동 제작을 예약했습니다!`);
      });
    }

    $('#refresh-review-btn')?.addEventListener('click', async () => {
      if (window.RuahWorkspaceSync?.pullAllFromCloud) {
        await window.RuahWorkspaceSync.pullAllFromCloud(false, false);
      }
      renderAll();
      showToast('최신 워커·검수 상태를 새로고침했습니다.');
    });

    bindExtUpload();

    window.addEventListener('ruah:meta-updated', renderAll);
    setInterval(() => renderWorkerStatus(readMeta()), 15000);
  }

  bindEvents();
  renderAll();
})();
