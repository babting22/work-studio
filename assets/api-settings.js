(() => {
  const OPENROUTER_KEY_STORAGE = 'ruah_openrouter_api_key_v1';
  const API_KEY_STORAGE = 'ruah_gemini_api_key_v1';
  const OPENAI_KEY_STORAGE = 'ruah_openai_api_key_v1';

  function getOpenRouterKey() {
    return (localStorage.getItem(OPENROUTER_KEY_STORAGE) || '').trim();
  }
  function getApiKey() {
    return (localStorage.getItem(API_KEY_STORAGE) || '').trim();
  }
  function getOpenAiKey() {
    return (localStorage.getItem(OPENAI_KEY_STORAGE) || '').trim();
  }

  function injectSidebarButton() {
    const sidebar = document.getElementById('app-sidebar');
    if (!sidebar || document.getElementById('sidebar-api-btn')) return;

    const footer = sidebar.lastElementChild;
    if (!footer) return;

    const btn = document.createElement('button');
    btn.id = 'sidebar-api-btn';
    btn.type = 'button';
    btn.className = 'w-full flex items-center justify-between gap-sm px-md py-sm rounded bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant transition-colors duration-state-change text-left';
    btn.innerHTML = `
      <span class="flex items-center gap-sm min-w-0">
        <span class="material-symbols-outlined text-light-secondary text-title-md shrink-0" aria-hidden="true">key</span>
        <span class="font-label text-label-md text-light-on-surface truncate">AI API 키 설정</span>
      </span>
      <span id="sidebar-api-status" class="px-sm py-0.5 rounded-full font-label text-label-sm shrink-0"></span>
    `;
    btn.addEventListener('click', openModal);
    footer.insertBefore(btn, footer.firstElementChild);
    refreshStatus();
  }

  function injectModal() {
    if (document.getElementById('gemini-settings-modal')) return;

    const overlay = document.createElement('div');
    overlay.id = 'gemini-settings-modal';
    overlay.className = 'hidden fixed inset-0 z-50 bg-light-inverse-surface/50 backdrop-blur-[2px] flex items-center justify-center p-lg';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'gemini-modal-title');

    overlay.innerHTML = `
      <div class="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-xl shadow-xl flex flex-col gap-lg">
        <header class="flex items-start justify-between gap-md">
          <div class="flex items-center gap-sm">
            <div class="w-9 h-9 rounded-md bg-light-surface-container text-light-secondary flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-title-lg" aria-hidden="true">key</span>
            </div>
            <div class="flex flex-col">
              <h2 id="gemini-modal-title" class="font-title text-title-md text-light-on-surface">AI API 키 설정 (OpenRouter 통합 추천)</h2>
              <span class="font-label text-label-sm text-light-on-surface-variant">현재 브라우저 로컬에만 안전하게 저장됩니다</span>
            </div>
          </div>
          <button type="button" id="gemini-modal-close" aria-label="닫기" class="w-8 h-8 inline-flex items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low">
            <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </header>

        <div class="flex flex-col gap-md">
          <div class="p-md rounded bg-light-success-container/40 border border-light-primary/30 flex flex-col gap-xs">
            <span class="font-label text-label-md text-light-primary font-bold">🚀 OpenRouter 통합 키 1개만으로 8인 AI 사무실 분산 실행!</span>
            <ul class="font-body text-label-md text-light-on-surface-variant list-disc pl-lg flex flex-col gap-0.5">
              <li><strong>대리(낮은 엔진)</strong>: 🔍 리서치 대리 → 🔵 Gemini 3.8 Flash (OCR·단순분류)</li>
              <li><strong>과장(중간 모델)</strong>: 📦 소싱·✍️ 상세·📝 블로그 과장(Claude/중간) · 🎨 디자인 과장(Nano Banana) · 🎬 영상 과장(대본)</li>
              <li><strong>부장(높은/전용)</strong>: 🎥 영상 부장(Gemini Veo) · 🛡️ 검수 부장(ChatGPT 상위 모델)</li>
            </ul>
          </div>

          <div class="flex flex-col gap-xs">
            <div class="flex items-center justify-between gap-sm">
              <label for="modal-openrouter-key" class="font-label text-label-md text-light-primary font-bold">⭐ OpenRouter 통합 API Key (1순위 추천)</label>
              <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-0.5 font-label text-label-sm text-light-secondary hover:underline">
                키 발급 · 충전
                <span class="material-symbols-outlined text-label-md" aria-hidden="true">open_in_new</span>
              </a>
            </div>
            <div class="relative flex items-center">
              <input id="modal-openrouter-key" type="password" placeholder="sk-or-v1-..." autocomplete="off" class="w-full pr-10 px-md py-sm rounded bg-light-surface-container-low border-2 border-light-primary/40 text-light-on-surface font-mono text-mono-md focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary">
              <button type="button" id="modal-toggle-or-vis" aria-label="OpenRouter 키 표시 전환" class="absolute right-2 text-light-on-surface-variant hover:text-light-on-surface p-xs">
                <span id="modal-or-vis-icon" class="material-symbols-outlined text-title-md" aria-hidden="true">visibility</span>
              </button>
            </div>
          </div>

          <details class="rounded border border-light-outline-variant bg-light-surface-container-low/60 p-sm">
            <summary class="font-label text-label-md text-light-on-surface-variant cursor-pointer select-none">개별 직접 키 설정 (선택 · Gemini / OpenAI)</summary>
            <div class="flex flex-col gap-sm mt-sm">
              <div class="flex flex-col gap-xs">
                <div class="flex items-center justify-between gap-sm">
                  <label for="modal-gemini-key" class="font-label text-label-sm text-light-on-surface-variant">Gemini API Key (직접 호출 백업)</label>
                  <a href="https://aistudio.google.com/projects" target="_blank" rel="noopener noreferrer" class="font-label text-label-sm text-light-secondary hover:underline">AI Studio ↗</a>
                </div>
                <div class="relative flex items-center">
                  <input id="modal-gemini-key" type="password" placeholder="AIza..." autocomplete="off" class="w-full pr-10 px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-mono-md">
                  <button type="button" id="modal-toggle-vis" aria-label="Gemini 키 표시 전환" class="absolute right-2 text-light-on-surface-variant p-xs">
                    <span id="modal-vis-icon" class="material-symbols-outlined text-title-md" aria-hidden="true">visibility</span>
                  </button>
                </div>
              </div>

              <div class="flex flex-col gap-xs">
                <div class="flex items-center justify-between gap-sm">
                  <label for="modal-openai-key" class="font-label text-label-sm text-light-on-surface-variant">OpenAI API Key (직접 호출 백업)</label>
                  <a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noopener noreferrer" class="font-label text-label-sm text-light-secondary hover:underline">OpenAI Billing ↗</a>
                </div>
                <div class="relative flex items-center">
                  <input id="modal-openai-key" type="password" placeholder="sk-proj-..." autocomplete="off" class="w-full pr-10 px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-mono text-mono-md">
                  <button type="button" id="modal-toggle-openai-vis" aria-label="OpenAI 키 표시 전환" class="absolute right-2 text-light-on-surface-variant p-xs">
                    <span id="modal-openai-vis-icon" class="material-symbols-outlined text-title-md" aria-hidden="true">visibility</span>
                  </button>
                </div>
              </div>
            </div>
          </details>

          <p id="modal-key-feedback" class="font-label text-label-sm min-h-[18px] text-light-on-surface-variant"></p>
        </div>

        <footer class="flex flex-wrap items-center justify-between gap-sm pt-md border-t border-light-outline-variant">
          <div class="flex items-center gap-xs">
            <button type="button" id="modal-test-key" class="px-md py-sm rounded bg-light-surface-container-low text-light-secondary border border-light-outline-variant hover:bg-light-surface-container font-label text-label-md transition-colors duration-state-change">
              연결 · 잔액 테스트
            </button>
            <button type="button" id="modal-clear-key" class="px-md py-sm rounded bg-light-surface-container-lowest text-light-tertiary border border-light-outline-variant hover:bg-light-warning-container font-label text-label-md transition-colors duration-state-change">
              키 삭제
            </button>
          </div>
          <button type="button" id="modal-save-key" class="px-lg py-sm rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-state-change">
            저장
          </button>
        </footer>
      </div>
    `;

    document.body.appendChild(overlay);

    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeModal();
    });
    document.getElementById('gemini-modal-close').addEventListener('click', closeModal);

    const bindEye = (btnId, inpId, iconId) => {
      document.getElementById(btnId)?.addEventListener('click', () => {
        const input = document.getElementById(inpId);
        const icon = document.getElementById(iconId);
        const isPwd = input.type === 'password';
        input.type = isPwd ? 'text' : 'password';
        icon.textContent = isPwd ? 'visibility_off' : 'visibility';
      });
    };
    bindEye('modal-toggle-or-vis', 'modal-openrouter-key', 'modal-or-vis-icon');
    bindEye('modal-toggle-vis', 'modal-gemini-key', 'modal-vis-icon');
    bindEye('modal-toggle-openai-vis', 'modal-openai-key', 'modal-openai-vis-icon');

    document.getElementById('modal-save-key').addEventListener('click', () => {
      const orVal = document.getElementById('modal-openrouter-key').value.trim();
      const gemVal = document.getElementById('modal-gemini-key').value.trim();
      const oaiVal = document.getElementById('modal-openai-key').value.trim();

      if (orVal) localStorage.setItem(OPENROUTER_KEY_STORAGE, orVal);
      else localStorage.removeItem(OPENROUTER_KEY_STORAGE);
      if (gemVal) localStorage.setItem(API_KEY_STORAGE, gemVal);
      else localStorage.removeItem(API_KEY_STORAGE);
      if (oaiVal) localStorage.setItem(OPENAI_KEY_STORAGE, oaiVal);
      else localStorage.removeItem(OPENAI_KEY_STORAGE);

      const parts = [orVal ? 'OpenRouter 통합' : '', gemVal ? 'Gemini' : '', oaiVal ? 'OpenAI' : ''].filter(Boolean);
      setFeedback(
        parts.length
          ? `${parts.join(' + ')} API 키를 저장했습니다. 모든 에이전트에 즉시 적용됩니다.`
          : 'API 키를 비웠습니다. 내장 기본 엔진으로 동작합니다.',
        parts.length ? 'success' : 'muted'
      );
      refreshStatus();
      window.dispatchEvent(new CustomEvent('ruah:apikey-changed'));
      setTimeout(closeModal, 700);
    });

    document.getElementById('modal-clear-key').addEventListener('click', () => {
      localStorage.removeItem(OPENROUTER_KEY_STORAGE);
      localStorage.removeItem(API_KEY_STORAGE);
      localStorage.removeItem(OPENAI_KEY_STORAGE);
      document.getElementById('modal-openrouter-key').value = '';
      document.getElementById('modal-gemini-key').value = '';
      document.getElementById('modal-openai-key').value = '';
      setFeedback('저장된 API 키를 모두 삭제했습니다.', 'muted');
      refreshStatus();
      window.dispatchEvent(new CustomEvent('ruah:apikey-changed'));
    });

    document.getElementById('modal-test-key').addEventListener('click', async () => {
      const orVal = document.getElementById('modal-openrouter-key').value.trim();
      const gemVal = document.getElementById('modal-gemini-key').value.trim();
      const oaiVal = document.getElementById('modal-openai-key').value.trim();
      if (!orVal && !gemVal && !oaiVal) {
        setFeedback('테스트할 OpenRouter / Gemini / OpenAI API 키를 먼저 입력해 주세요.', 'error');
        return;
      }
      const btn = document.getElementById('modal-test-key');
      btn.disabled = true;
      setFeedback('API 연결 및 잔액을 확인하고 있습니다…', 'muted');
      const results = [];
      let anyOk = false;
      let anyErr = false;
      try {
        if (orVal) {
          if (!/^sk-or-/i.test(orVal)) {
            anyErr = true;
            results.push('OpenRouter: 키 형식 오류 (sk-or-v1-... 로 시작하는 OpenRouter API 키를 입력해 주세요)');
          } else {
            try {
              const res = await fetch('https://openrouter.ai/api/v1/key', {
                headers: { 'Authorization': `Bearer ${orVal}` }
              });
              const txt = await res.text().catch(() => '');
              let j = {};
              try { j = JSON.parse(txt); } catch {}
              if (res.ok) {
                anyOk = true;
                const d = j?.data || {};
                const rem = d.limit_remaining;
                const remStr = Number.isFinite(rem) ? `잔액 $${rem.toFixed(2)}` : '연결 정상';
                const extra = d.is_provisioning_key ? ' (⚠️ 관리용 키 — 일반 API Key로 재발급 필요)' : '';
                if (d.is_provisioning_key) anyErr = true;
                results.push(`OpenRouter: ${d.is_provisioning_key ? '⚠️' : '✅'} ${remStr}${extra}`);
              } else {
                anyErr = true;
                const errMsg = j?.error?.message || j?.message || '';
                const hint = res.status === 403
                  ? ' — Management(관리) 키이거나 Credit Limit 한도/비활성화 상태인지 확인해 주세요'
                  : '';
                results.push(`OpenRouter: 실패(HTTP ${res.status}${errMsg ? `: ${errMsg.slice(0, 90)}` : ''}${hint})`);
              }
            } catch {
              anyErr = true;
              results.push('OpenRouter: 네트워크 오류');
            }
          }
        }
        if (gemVal) {
          try {
            const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=10&key=${encodeURIComponent(gemVal)}`);
            results.push(res.ok ? 'Gemini: 키 유효' : `Gemini: 실패(HTTP ${res.status})`);
            if (res.ok) anyOk = true; else anyErr = true;
          } catch {
            anyErr = true;
            results.push('Gemini: 네트워크 오류');
          }
        }
        if (oaiVal) {
          try {
            const res = await fetch('https://api.openai.com/v1/models', {
              headers: { 'Authorization': `Bearer ${oaiVal}` }
            });
            results.push(res.ok ? 'OpenAI: 키 유효' : `OpenAI: 실패(HTTP ${res.status})`);
            if (res.ok) anyOk = true; else anyErr = true;
          } catch {
            anyErr = true;
            results.push('OpenAI: 네트워크 오류');
          }
        }
        setFeedback(results.join(' · '), anyErr ? 'error' : (anyOk ? 'success' : 'error'));
      } finally {
        btn.disabled = false;
      }
    });

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !overlay.classList.contains('hidden')) closeModal();
    });
  }

  function setFeedback(text, type) {
    const el = document.getElementById('modal-key-feedback');
    if (!el) return;
    el.textContent = text;
    el.className = 'font-label text-label-sm min-h-[18px] ' + (
      type === 'success' ? 'text-light-success'
        : type === 'error' ? 'text-light-error'
          : 'text-light-on-surface-variant'
    );
  }

  function refreshStatus() {
    const badge = document.getElementById('sidebar-api-status');
    if (!badge) return;
    const hasOr = Boolean(getOpenRouterKey());
    const hasGem = Boolean(getApiKey());
    const hasOai = Boolean(getOpenAiKey());
    badge.textContent = hasOr ? 'OpenRouter' : (hasGem && hasOai) ? '2종 연결' : (hasGem || hasOai) ? '연결됨' : '미설정';
    badge.className = (hasOr || hasGem || hasOai)
      ? 'px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm shrink-0'
      : 'px-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm shrink-0';
  }

  function openModal() {
    injectModal();
    const overlay = document.getElementById('gemini-settings-modal');
    const orInput = document.getElementById('modal-openrouter-key');
    const input = document.getElementById('modal-gemini-key');
    const oaiInput = document.getElementById('modal-openai-key');
    if (orInput) { orInput.value = getOpenRouterKey(); orInput.type = 'password'; }
    if (input) { input.value = getApiKey(); input.type = 'password'; }
    if (oaiInput) { oaiInput.value = getOpenAiKey(); oaiInput.type = 'password'; }
    ['modal-or-vis-icon', 'modal-vis-icon', 'modal-openai-vis-icon'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = 'visibility';
    });
    const saved = [getOpenRouterKey() ? 'OpenRouter 통합' : '', getApiKey() ? 'Gemini' : '', getOpenAiKey() ? 'OpenAI' : ''].filter(Boolean);
    setFeedback(saved.length ? `현재 ${saved.join(' + ')} API 키가 저장되어 있습니다.` : 'OpenRouter 키 1개만 입력하면 Claude·ChatGPT·Gemini를 모두 분산 호출할 수 있습니다.', 'muted');
    overlay.classList.remove('hidden');
    if (orInput) orInput.focus();
  }

  function closeModal() {
    const overlay = document.getElementById('gemini-settings-modal');
    if (overlay) overlay.classList.add('hidden');
  }

  window.addEventListener('ruah:apikey-changed', refreshStatus);
  window.addEventListener('storage', e => {
    if (e.key === OPENROUTER_KEY_STORAGE || e.key === API_KEY_STORAGE || e.key === OPENAI_KEY_STORAGE) {
      refreshStatus();
      window.dispatchEvent(new CustomEvent('ruah:apikey-changed'));
    }
  });

  injectSidebarButton();
})();
