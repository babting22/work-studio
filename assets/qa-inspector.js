/* ============================================================================
 * 밥상충전소 웹 스튜디오 실시간 🛡️ GPT-4o 시각·문맥 교차 검수 에이전트 (QA Inspector)
 * - 상세페이지 · 네이버 블로그 · 숏츠 영상 · 최종 검수실 화면에서 1클릭으로
 *   실제 렌더링된 이미지(Vision) + 글(계절·문맥·금칙어) + 숏츠 분량을 교차 검수하고
 *   불합격 항목마다 즉시 재수정 버튼까지 제공합니다.
 * ============================================================================ */
(() => {
  function detectPageKind() {
    const p = String(window.location.pathname || '').toLowerCase();
    if (p.includes('detail-builder')) return 'detail';
    if (p.includes('blog-generator')) return 'blog';
    if (p.includes('shorts-generator')) return 'shorts';
    if (p.includes('review')) return 'review';
    return '';
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function downscaleImageElementToDataUrl(imgEl, maxDim = 680) {
    return new Promise(resolve => {
      if (!imgEl || !imgEl.src) return resolve('');
      if (imgEl.src.startsWith('data:image/') && imgEl.src.length < 180000) return resolve(imgEl.src);
      const runDraw = (im) => {
        try {
          const w = im.naturalWidth || im.width || 0;
          const h = im.naturalHeight || im.height || 0;
          if (!w || !h) return resolve('');
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const cw = Math.max(1, Math.round(w * scale));
          const ch = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(im, 0, 0, cw, ch);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          resolve(imgEl.src.startsWith('data:image/') ? imgEl.src : '');
        }
      };
      if (imgEl.complete && imgEl.naturalWidth > 0) {
        runDraw(imgEl);
      } else {
        const tmp = new Image();
        tmp.crossOrigin = 'anonymous';
        tmp.onload = () => runDraw(tmp);
        tmp.onerror = () => resolve('');
        tmp.src = imgEl.src;
      }
    });
  }

  async function collectLiveAuditPackage(pageKind) {
    const images = [];
    const pushDomImg = async (label, el) => {
      if (!el || images.length >= 6) return;
      const url = await downscaleImageElementToDataUrl(el, 680);
      if (url && !images.some(x => x.url === url)) {
        images.push({ label, url });
      }
    };

    if (pageKind === 'detail') {
      const prodName = document.getElementById('product-name')?.value?.trim() || '';
      const prodPrice = document.getElementById('product-price')?.value?.trim() || '';
      const previewEl = document.getElementById('previewCanvas');
      const imgEls = Array.from(previewEl?.querySelectorAll('img') || []);
      for (let i = 0; i < imgEls.length && images.length < 6; i++) {
        const alt = imgEls[i].getAttribute('alt') || `상세 섹션 이미지 ${i + 1}`;
        await pushDomImg(`상세 이미지 ${i + 1} (${alt})`, imgEls[i]);
      }
      const previewText = (previewEl?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 2200);
      return {
        pageLabel: '상세페이지 (8섹션)',
        dossier: { productName: prodName, productPrice: prodPrice, visiblePreviewText: previewText, imageLabels: images.map((x, i) => `(${i + 1}) ${x.label}`) },
        images
      };
    }

    if (pageKind === 'blog') {
      const mainKw = document.getElementById('main-keyword')?.value?.trim() || '';
      const canvasEl = document.getElementById('blogCanvas');
      const figures = Array.from(canvasEl?.querySelectorAll('figure') || []);
      for (let i = 0; i < figures.length && images.length < 6; i++) {
        const im = figures[i].querySelector('img');
        const cap = figures[i].querySelector('figcaption')?.innerText?.trim() || `블로그 사진 ${i + 1}`;
        await pushDomImg(`블로그 사진 ${i + 1} [캡션: ${cap}]`, im);
      }
      const blogText = (canvasEl?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 2600);
      return {
        pageLabel: '네이버 블로그 원고 & 사진',
        dossier: { mainKeyword: mainKw, visibleBlogText: blogText, imageLabels: images.map((x, i) => `(${i + 1}) ${x.label}`) },
        images
      };
    }

    if (pageKind === 'shorts') {
      const cards = Array.from(document.querySelectorAll('[data-scene-card]'));
      const scenes = [];
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const im = card.querySelector('img');
        const ta = card.querySelector('[data-scene-caption]');
        const timeSpan = card.querySelector('.font-mono')?.innerText?.trim() || '';
        const speakBtn = card.querySelector('[data-scene-speak]')?.innerText?.trim() || '';
        const cap = (ta?.value || '').trim();
        scenes.push({ cut: i + 1, timing: timeSpan, voiceBadge: speakBtn, charCount: cap.length, caption: cap });
        if (im) await pushDomImg(`숏츠 씬 ${i + 1} [자막: ${cap.slice(0, 35)}]`, im);
      }
      const voiceSel = document.getElementById('ai-voice');
      const voiceLabel = voiceSel?.options?.[voiceSel.selectedIndex]?.text || '';
      const totalDur = document.getElementById('total-duration-label')?.innerText?.trim() || '';
      const bgmVol = document.getElementById('bgm-volume-label')?.innerText?.trim() || '';
      return {
        pageLabel: '숏츠 영상 4컷 대본 · 음성 · 장면',
        dossier: { totalDuration: totalDur, selectedVoice: voiceLabel, bgmVolume: bgmVol, scenes, imageLabels: images.map((x, i) => `(${i + 1}) ${x.label}`) },
        images
      };
    }

    // review page
    const mainText = (document.querySelector('main')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 2200);
    const revImgs = Array.from(document.querySelectorAll('main img')).slice(0, 5);
    for (let i = 0; i < revImgs.length; i++) {
      await pushDomImg(`검수 이미지 ${i + 1}`, revImgs[i]);
    }
    return {
      pageLabel: '최종 검수실',
      dossier: { visibleReviewText: mainText, imageLabels: images.map((x, i) => `(${i + 1}) ${x.label}`) },
      images
    };
  }

  function buildQuickFixActions(pageKind, result) {
    const actions = [];
    const failedIds = new Set((result.checks || []).filter(c => !c.pass).map(c => c.id));
    const issuesJoined = (result.issues || []).join(' ');

    if (pageKind === 'detail') {
      if (failedIds.has('image_physics') || /테두리|누끼|주전자|공중|히어로/.test(issuesJoined)) {
        actions.push({ label: '✨ 히어로 배경 재합성', run: () => document.querySelector('[data-quick-compose], [data-img-compose]')?.click() });
      }
      if (failedIds.has('image_match') || failedIds.has('text_image_sync') || /병|라벨|꿀|실사/.test(issuesJoined)) {
        actions.push({ label: '🎨 실사 이미지 일괄 재생성', run: () => document.getElementById('generate-all-images-btn')?.click() });
      }
      if (failedIds.has('season_accuracy') || failedIds.has('brand_and_link') || failedIds.has('fact_accuracy')) {
        actions.push({ label: '✍️ 8섹션 원고 다시 구성', run: () => document.getElementById('regenerate-btn')?.click() });
      }
    } else if (pageKind === 'blog') {
      if (failedIds.has('text_image_sync') || failedIds.has('image_physics') || failedIds.has('image_match')) {
        const recBtn = document.querySelector('[data-regen-blog-photo="2"]');
        const pairBtn = document.querySelector('[data-regen-blog-photo="3"]');
        if (recBtn) actions.push({ label: '🔄 3번(레시피) 본문 맞춤 사진 교체', run: () => recBtn.click() });
        if (pairBtn) actions.push({ label: '🔄 4번(조합) 본문 맞춤 사진 교체', run: () => pairBtn.click() });
      }
      if (failedIds.has('season_accuracy') || failedIds.has('brand_and_link') || failedIds.has('fact_accuracy')) {
        actions.push({ label: '✍️ 계절 맞춤 장문 원고 다시 생성', run: () => document.getElementById('regenerate-blog-btn')?.click() });
      }
    } else if (pageKind === 'shorts') {
      if (failedIds.has('shorts_quality') || failedIds.has('season_accuracy')) {
        actions.push({ label: '🎬 GPT-4o 풍성한 4컷 대본 다시 생성', run: () => document.getElementById('regenerate-scenes-btn')?.click() });
      }
      actions.push({ label: '🎙️ 전 컷 AI 성우 음성 다시 생성', run: () => document.getElementById('gen-all-voice-btn')?.click() });
    }
    return actions;
  }

  function openQaModal() {
    let modal = document.getElementById('ruah-live-qa-modal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'ruah-live-qa-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.style.cssText = 'position:fixed;inset:0;z-index:2147482600;background:rgba(23,29,24,0.56);backdrop-filter:blur(2px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Noto Sans KR",sans-serif;';
    modal.innerHTML = `
      <div style="width:100%;max-width:680px;max-height:90vh;overflow-y:auto;background:#FFFFFF;border:1px solid #C2C8BF;border-radius:16px;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,0.28);display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid #E5ECE4;padding-bottom:12px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="font-size:24px;">🛡️</span>
            <div>
              <h2 style="margin:0;font-size:17px;font-weight:700;color:#171D18;">GPT-4o 시각·문맥 교차 품질 검수</h2>
              <p id="ruah-qa-subtitle" style="margin:2px 0 0;font-size:12px;color:#5A625B;">물리 결함 · 실제 상품 일치 · 본문-사진 일치 · 현재 계절 · 숏츠 분량을 정밀 검수합니다.</p>
            </div>
          </div>
          <button type="button" id="ruah-qa-close" aria-label="닫기" style="border:0;background:none;font-size:22px;color:#5A625B;cursor:pointer;padding:4px;">×</button>
        </div>
        <div id="ruah-qa-body" style="display:flex;flex-direction:column;gap:12px;"></div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) modal.remove(); });
    document.getElementById('ruah-qa-close').addEventListener('click', () => modal.remove());
    return modal;
  }

  async function runLiveQaInspection() {
    const pageKind = detectPageKind();
    if (!pageKind) return;

    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    if (!orKey || !window.RuahAiRouter?.callOpenRouterMultiVisionJson) {
      alert('GPT-4o 품질 검수를 실행하려면 좌측 하단 [AI API 키 설정]에서 OpenRouter API 키를 먼저 등록해 주세요.');
      document.getElementById('sidebar-api-btn')?.click();
      return;
    }

    const modal = openQaModal();
    const body = document.getElementById('ruah-qa-body');
    const qaModelLabel = window.RuahAiRouter.getModelMeta(window.RuahAiRouter.getAgentModel('qa')).label;
    body.innerHTML = `
      <div style="padding:28px 16px;text-align:center;background:#F6FAF5;border:1px solid #D5E4D5;border-radius:12px;">
        <div style="font-size:28px;margin-bottom:8px;">🔍</div>
        <div style="font-size:14px;font-weight:700;color:#171D18;">${escapeHtml(qaModelLabel)} 검수 에이전트가 화면의 실제 이미지와 원고를 정밀 검수 중입니다…</div>
        <div style="font-size:12px;color:#5A625B;margin-top:6px;">누끼 테두리 · 공중 부양 · 상품 라벨 일치 · 레시피-사진 일치 · 겨울/현재 계절 · 자막 분량 확인 중 (약 8~15초)</div>
      </div>
    `;

    try {
      const pkg = await collectLiveAuditPackage(pageKind);
      const systemPrompt = [
        '당신은 "밥상충전소" 스튜디오의 최고 엄격 품질 검수(QA) 총괄 에이전트(GPT-4o Vision)입니다.',
        '첨부된 실제 화면 이미지들과 원고 데이터를 눈으로 직접 비교 검수하여, 대표님이 수정할 부분이 없도록 치명적 결함을 놓치지 말고 모두 잡아내세요.',
        '',
        '필수 6대 무관용 검수 기준 (1개라도 위반 시 반드시 verdict="REJECT", 70점 이하 부여):',
        '1. image_physics (이미지 물리·합성 결함): 사각형 누끼 테두리/회색 박스, 사람 손 없이 공중에 떠서 혼자 따르는 주전자·병, 어색한 합성 경계가 보이면 pass=false.',
        '2. image_match (실제 상품·라벨 일관성): 실제 상품과 다른 라벨 없는 빈 병, 엉뚱한 영문 라벨(예: Honey 등), 타사 브랜드가 보이면 pass=false.',
        '3. text_image_sync (본문·레시피-사진·요리 상식 일치성): 레시피 제목·캡션(예: 겨울 무생채 무침)과 실제 사진 속 음식/장면이 다르거나, 식재료 용도 상식에 어긋나는 억지 레시피(예: 식용유·콩기름으로 시금치 나물 무침이나 된장찌개 생마무리, 해외 산지 상품에 한국 맷돌·항아리·한옥 배경, 식탁 위 식용유 병 직립 배치)가 있으면 pass=false.',
        '4. season_accuracy (현재 날짜·계절 정합성): 오늘 한국 계절에 어긋나는 표현(예: 겨울인데 "날씨가 포근해지면서", "시원한 여름 음료", "무더위", "봄나들이")이 있으면 pass=false.',
        '5. shorts_quality (분량·가독성·완성도): 숏츠의 경우 6~9초 컷에 25자 미만의 지나치게 짧은 문구나 15초 이상 비정상 긴 음성(독백)이 있으면 pass=false. 상세/블로그는 분량과 자연스러움 점검.',
        '6. brand_and_link (브랜드·금칙어): 고객 노출 문구에 금지어("루아에프앤비")가 없고 브랜드명 "밥상충전소"가 자연스럽게 쓰였는지 점검.',
        '7. fact_accuracy (근거·허위 제조사 방지): 입력 상품명·사진에 없는 임의의 해외 제조사명·착유소명·공장명을 AI가 추측해 지어냈거나 의학적 과장 효능이 있으면 pass=false.',
        '',
        '반드시 아래 순수 JSON으로만 응답하세요:',
        '{',
        '  "verdict": "PASS" 또는 "REJECT",',
        '  "score": 0~100 정수,',
        '  "summary": "대표님이 한눈에 파악할 1~2문장 총평",',
        '  "checks": [',
        '    {"id": "image_physics", "label": "이미지 물리·합성 자연스러움", "pass": true/false, "note": "구체적 관찰 소견"},',
        '    {"id": "image_match", "label": "실제 상품·라벨 일관성", "pass": true/false, "note": "구체적 관찰 소견"},',
        '    {"id": "text_image_sync", "label": "본문·레시피-사진·요리상식 일치성", "pass": true/false, "note": "구체적 관찰 소견"},',
        '    {"id": "season_accuracy", "label": "현재 계절·시의성 정합성", "pass": true/false, "note": "구체적 관찰 소견"},',
        '    {"id": "shorts_quality", "label": "원고·자막 분량 및 완성도", "pass": true/false, "note": "구체적 관찰 소견"},',
        '    {"id": "brand_and_link", "label": "브랜드·금칙어 점검", "pass": true/false, "note": "구체적 관찰 소견"},',
        '    {"id": "fact_accuracy", "label": "근거·허위 제조사 방지", "pass": true/false, "note": "구체적 관찰 소견"}',
        '  ],',
        '  "issues": ["구체적 지적 사항 1 (어느 사진/어느 문구인지 명시)", "지적 사항 2"]',
        '}'
      ].join('\n');

      const res = await window.RuahAiRouter.callOpenRouterMultiVisionJson('qa', {
        systemPrompt,
        userText: `[검수 대상: ${pkg.pageLabel}]\n첨부된 ${pkg.images.length}장의 실제 화면 이미지와 아래 텍스트 데이터를 엄격하게 교차 검수해 JSON으로 판정하세요.\n\n${JSON.stringify(pkg.dossier, null, 2)}`,
        imageUrls: pkg.images.map(x => x.url),
        temperature: 0.12,
        maxTokens: 2400
      });

      const r = res.parsed || {};
      const verdict = String(r.verdict || '').toUpperCase() === 'REJECT' ? 'REJECT' : 'PASS';
      const score = Math.max(0, Math.min(100, Number(r.score) || (verdict === 'PASS' ? 92 : 55)));
      const checks = Array.isArray(r.checks) ? r.checks : [];
      const issues = Array.isArray(r.issues) ? r.issues.filter(Boolean) : [];
      const fixActions = buildQuickFixActions(pageKind, { checks, issues });
      const isPass = verdict === 'PASS';

      body.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-radius:12px;background:${isPass ? '#ECFDF5' : '#FEF2F2'};border:1px solid ${isPass ? '#A7F3D0' : '#FECACA'};">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="padding:3px 10px;border-radius:999px;font-size:12px;font-weight:800;background:${isPass ? '#059669' : '#DC2626'};color:#FFFFFF;">${isPass ? '✅ 검수 합격 (PASS)' : '❌ 수정 필요 (REJECT)'}</span>
              <span style="font-size:16px;font-weight:800;color:#171D18;">${score}점</span>
              <span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#FFFFFF;border:1px solid #C2C8BF;color:#065F46;">🟢 ${escapeHtml(res.label || qaModelLabel)} · 사진 ${pkg.images.length}장 시각 검수</span>
            </div>
            <p style="margin:6px 0 0;font-size:13px;font-weight:600;color:#171D18;line-height:1.45;">${escapeHtml(r.summary || '')}</p>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:8px;">
          ${checks.map(c => `
            <div style="padding:10px 12px;border-radius:10px;background:${c.pass ? '#F8FBF7' : '#FFF5F5'};border:1px solid ${c.pass ? '#D5E4D5' : '#F5C2C2'};">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                <strong style="font-size:12.5px;color:#171D18;">${escapeHtml(c.label || c.id)}</strong>
                <span style="font-size:11px;font-weight:800;color:${c.pass ? '#15803D' : '#B91C1C'};">${c.pass ? '✅ 통과' : '❌ 불합격'}</span>
              </div>
              <p style="margin:4px 0 0;font-size:11.5px;color:#4B554D;line-height:1.4;">${escapeHtml(c.note || '')}</p>
            </div>
          `).join('')}
        </div>

        ${issues.length ? `
          <div style="padding:12px 14px;border-radius:10px;background:#FFFBEB;border:1px solid #FDE68A;">
            <strong style="font-size:12.5px;color:#92400E;">⚠️ 발견된 구체적 수정 사항 (${issues.length}건)</strong>
            <ul style="margin:6px 0 0;padding-left:18px;font-size:12.5px;color:#78350F;line-height:1.55;">
              ${issues.map(it => `<li>${escapeHtml(it)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        ${fixActions.length ? `
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-top:8px;border-top:1px solid #E5ECE4;">
            <span style="font-size:12px;font-weight:700;color:#171D18;">⚡ 바로 자동 수정:</span>
            ${fixActions.map((a, idx) => `
              <button type="button" data-qa-fix="${idx}" style="border:0;background:#335337;color:#FFFFFF;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;">${escapeHtml(a.label)}</button>
            `).join('')}
          </div>
        ` : ''}

        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:6px;">
          <button type="button" id="ruah-qa-rerun" style="border:1px solid #B7CEB9;background:#F5FBF2;color:#1D5B45;border-radius:8px;padding:7px 12px;font-size:12px;font-weight:700;cursor:pointer;">🔄 다시 검수</button>
          <button type="button" id="ruah-qa-ok" style="border:0;background:#171D18;color:#FFFFFF;border-radius:8px;padding:7px 14px;font-size:12px;font-weight:700;cursor:pointer;">확인</button>
        </div>
      `;

      body.querySelectorAll('[data-qa-fix]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-qa-fix'));
          modal.remove();
          fixActions[idx]?.run();
        });
      });
      document.getElementById('ruah-qa-rerun')?.addEventListener('click', runLiveQaInspection);
      document.getElementById('ruah-qa-ok')?.addEventListener('click', () => modal.remove());
    } catch (err) {
      body.innerHTML = `
        <div style="padding:16px;border-radius:10px;background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;font-size:13px;">
          <strong>⚠️ GPT-4o 품질 검수 실행 실패</strong><br>${escapeHtml(err?.message || '알 수 없는 오류')}
        </div>
      `;
    }
  }

  function injectHeaderQaButton() {
    const pageKind = detectPageKind();
    if (!pageKind || document.getElementById('ruah-live-qa-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'ruah-live-qa-btn';
    btn.type = 'button';
    btn.title = 'GPT-4o 시각·문맥 교차 품질 검수 (누끼·상품일치·본문사진일치·계절·자막분량)';
    btn.className = 'inline-flex items-center justify-center gap-xs px-md py-md rounded bg-[#00696B] text-white hover:opacity-90 transition-opacity font-label text-label-lg shadow-sm shrink-0';
    btn.innerHTML = '<span aria-hidden="true">🛡️</span><span>GPT-4o 품질 검수</span>';
    btn.addEventListener('click', runLiveQaInspection);

    // Mount cleanly inside the page header's right action bar
    const anchor =
      document.getElementById('download-png-btn') ||
      document.getElementById('copy-smart-btn') ||
      document.getElementById('render-video-btn') ||
      document.querySelector('main header button');

    if (anchor && anchor.parentElement) {
      anchor.parentElement.insertBefore(btn, anchor);
    } else {
      btn.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147482400;padding:10px 16px;border-radius:999px;background:#00696B;color:#FFFFFF;font-weight:700;font-size:13px;border:0;box-shadow:0 8px 24px rgba(0,0,0,0.22);cursor:pointer;';
      document.body.appendChild(btn);
    }
  }

  window.RuahQaInspector = { run: runLiveQaInspection };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectHeaderQaButton);
  } else {
    injectHeaderQaButton();
  }
})();
