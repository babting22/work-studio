/* ============================================================================
 * 루아에프앤비(밥상충전소) 통합 멀티-에이전트 AI 라우터 (OpenRouter 1-Key Gateway)
 * - OpenRouter API 키 1개로 Claude · ChatGPT · Gemini · Nano Banana / Image 2를
 *   에이전트별 역할에 맞게 분산 호출합니다.
 * ============================================================================ */
(() => {
  const OPENROUTER_KEY_STORAGE = 'ruah_openrouter_api_key_v1';
  const AGENT_MODELS_STORAGE = 'ruah_agent_models_v1';

  const TEXT_MODEL_OPTIONS = [
    { id: 'google/gemini-3.8-flash',     label: 'Gemini 3.8 Flash',  provider: 'gemini', tier: 'low',  tag: '대리·단순업무 추천' },
    { id: 'google/gemini-2.5-flash',     label: 'Gemini 2.5 Flash',  provider: 'gemini', tier: 'low',  tag: '대리·초고속 가성비' },
    { id: 'anthropic/claude-sonnet-4.6', label: 'Claude Sonnet 4.6', provider: 'claude', tier: 'mid',  tag: '과장·카피/블로그 추천' },
    { id: 'openai/gpt-4o-mini',          label: 'ChatGPT GPT-4o mini', provider: 'openai', tier: 'mid', tag: '과장·중간 분석' },
    { id: 'openai/gpt-4o',               label: 'ChatGPT GPT-4o',    provider: 'openai', tier: 'high', tag: '부장·검수/대본 추천' },
    { id: 'openai/gpt-5.6-terra',        label: 'ChatGPT GPT-5.6',   provider: 'openai', tier: 'high', tag: '부장·최상위 판단' },
    { id: 'anthropic/claude-sonnet-5',   label: 'Claude Sonnet 5',   provider: 'claude', tier: 'high', tag: '부장·고난이도 작문' }
  ];

  const IMAGE_MODEL_OPTIONS = [
    { id: 'google/gemini-nano-banana-2.1', label: 'Nano Banana 2.1',    provider: 'gemini', tier: 'mid', tag: '과장·실사 화보 추천' },
    { id: 'google/gemini-nano-banana-3',   label: 'Nano Banana 3',      provider: 'gemini', tier: 'mid', tag: '최신 고화질' },
    { id: 'openai/gpt-5.4-image-2',        label: 'OpenAI Image 2',     provider: 'openai', tier: 'high', tag: '고화질 실사' },
    { id: 'google/gemini-3.1-flash-image', label: 'Gemini Flash Image', provider: 'gemini', tier: 'low', tag: '고속 실사' }
  ];

  const VIDEO_MODEL_OPTIONS = [
    { id: 'google/gemini-veo-2',         label: 'Gemini Veo',         provider: 'gemini', tier: 'high', tag: '부장·실사 영상 생성' },
    { id: 'google/gemini-omni-1.2-flash',label: 'Gemini Omni 1.2',    provider: 'gemini', tier: 'high', tag: '실사 컷 렌더링' }
  ];

  // 직급 = 엔진 등급 (대리=낮은 엔진, 과장=중간 모델, 부장=높은/전용 모델)
  const AGENT_PROFILES = {
    orchestrator:     { name: '워크스튜디오 자동화 순서 담당', rank: '자동화', tier: 'low',  role: '실행 순서 조율 (총괄: 바비)' },
    researcher:       { name: '리서치 대리',   rank: '대리', tier: 'low',  role: '이미지·키워드 분석, OCR, 단순 분류' },
    sourcing_manager: { name: '소싱 과장',     rank: '과장', tier: 'mid',  role: '상품 조사, 후보 검증' },
    detail_writer:    { name: '상세 과장',     rank: '과장', tier: 'mid',  role: '상세페이지 카피, FAQ 초안' },
    detail_designer:  { name: '디자인 과장',   rank: '과장', tier: 'mid',  role: '상세페이지 이미지, 상품 이미지 편집' },
    blog_writer:      { name: '블로그 과장',   rank: '과장', tier: 'mid',  role: '블로그 원고 초안' },
    shorts_creator:   { name: '영상 과장',     rank: '과장', tier: 'mid',  role: '숏츠·롱폼 시나리오와 대본' },
    video_director:   { name: '영상 부장',     rank: '부장', tier: 'high', role: '실제 영상 생성, 최종 구성 판단' },
    qa:               { name: '검수 부장',     rank: '부장', tier: 'high', role: '교차 검수, 발행 추천 판단' },
    settlement:       { name: '정산 브리핑',   rank: '대리', tier: 'low',  role: '정산 요약 · 매일 09:00 보고' }
  };

  const DEFAULT_AGENT_MODELS = {
    orchestrator:     'google/gemini-3.8-flash',
    researcher:       'google/gemini-3.8-flash',
    sourcing_manager: 'google/gemini-3.8-flash',
    detail_writer:    'anthropic/claude-sonnet-4.6',
    detail_designer:  'google/gemini-nano-banana-2.1',
    blog_writer:      'anthropic/claude-sonnet-4.6',
    shorts_creator:   'openai/gpt-4o',
    video_director:   'google/gemini-veo-2',
    qa:               'openai/gpt-4o',
    settlement:       'google/gemini-3.8-flash'
  };

  function getOpenRouterKey() {
    return (localStorage.getItem(OPENROUTER_KEY_STORAGE) || '').trim();
  }

  function setOpenRouterKey(val) {
    const clean = String(val || '').trim();
    if (clean) localStorage.setItem(OPENROUTER_KEY_STORAGE, clean);
    else localStorage.removeItem(OPENROUTER_KEY_STORAGE);
    window.dispatchEvent(new CustomEvent('ruah:apikey-changed'));
  }

  function getAgentModels() {
    try {
      const saved = JSON.parse(localStorage.getItem(AGENT_MODELS_STORAGE) || '{}') || {};
      return { ...DEFAULT_AGENT_MODELS, ...saved };
    } catch {
      return { ...DEFAULT_AGENT_MODELS };
    }
  }

  function getAgentModel(agentKey) {
    const map = getAgentModels();
    return map[agentKey] || DEFAULT_AGENT_MODELS[agentKey] || 'google/gemini-3.8-flash';
  }

  function setAgentModel(agentKey, modelId) {
    if (!agentKey || !modelId) return;
    const map = getAgentModels();
    map[agentKey] = String(modelId).trim();
    localStorage.setItem(AGENT_MODELS_STORAGE, JSON.stringify(map));
    // Also mirror non-secret model routing into workspace_meta so PC Auto-Worker picks it up automatically!
    try {
      const meta = JSON.parse(localStorage.getItem('ruah_workspace_meta_v1') || '{}') || {};
      meta.agentModelRouting = map;
      localStorage.setItem('ruah_workspace_meta_v1', JSON.stringify(meta));
    } catch { /* ignore */ }
    window.dispatchEvent(new CustomEvent('ruah:agent-models-changed', { detail: { agentKey, modelId } }));
  }

  function getModelMeta(modelId) {
    const all = [...TEXT_MODEL_OPTIONS, ...IMAGE_MODEL_OPTIONS, ...VIDEO_MODEL_OPTIONS];
    const found = all.find(m => m.id === modelId);
    if (found) return found;
    const id = String(modelId || '');
    if (id.includes('veo')) return { id, label: 'Gemini Veo', provider: 'gemini', tier: 'high', tag: '' };
    if (id.includes('claude')) return { id, label: 'Claude', provider: 'claude', tag: '' };
    if (id.includes('openai') || id.includes('gpt')) return { id, label: 'ChatGPT', provider: 'openai', tag: '' };
    return { id, label: 'Gemini', provider: 'gemini', tag: '' };
  }

  function getAgentProfile(agentKey) {
    return AGENT_PROFILES[agentKey] || { name: agentKey, rank: '대리', tier: 'low', role: '' };
  }

  // 난이도별 엔진 라우팅: 단순 업무에는 높은 엔진을 쓰지 않음
  function routeByDifficulty(difficulty = 'low', agentKey = '') {
    const d = String(difficulty || 'low').toLowerCase();
    if (d === 'image') return getAgentModel('detail_designer');
    if (d === 'video') return getAgentModel('video_director');
    if (d === 'low' || d === 'simple') return 'google/gemini-3.8-flash';
    if (d === 'mid' || d === 'medium') return agentKey ? getAgentModel(agentKey) : 'anthropic/claude-sonnet-4.6';
    if (d === 'high' || d === 'qa') return agentKey ? getAgentModel(agentKey) : 'openai/gpt-4o';
    return agentKey ? getAgentModel(agentKey) : 'google/gemini-3.8-flash';
  }

  function getModelBadge(agentKey) {
    const modelId = getAgentModel(agentKey);
    const meta = getModelMeta(modelId);
    if (meta.provider === 'claude') {
      return { modelId, label: meta.label, icon: '🟠', bg: '#FFF4E6', border: '#F5CBA7', color: '#9A3412' };
    }
    if (meta.provider === 'openai') {
      return { modelId, label: meta.label, icon: '🟢', bg: '#ECFDF5', border: '#A7F3D0', color: '#065F46' };
    }
    return { modelId, label: meta.label, icon: '🔵', bg: '#EFF6FF', border: '#BFDBFE', color: '#1E40AF' };
  }

  function repairJsonControlChars(str) {
    // Escape literal newlines/tabs inside double-quoted JSON strings so long Korean outputs never fail JSON.parse
    let out = '';
    let inStr = false;
    let esc = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (inStr) {
        if (esc) {
          out += ch;
          esc = false;
        } else if (ch === '\\') {
          out += ch;
          esc = true;
        } else if (ch === '"') {
          out += ch;
          inStr = false;
        } else if (ch === '\n') {
          out += '\\n';
        } else if (ch === '\r') {
          // skip CR
        } else if (ch === '\t') {
          out += ' ';
        } else {
          out += ch;
        }
      } else {
        if (ch === '"') inStr = true;
        out += ch;
      }
    }
    return out;
  }

  function extractJsonFromText(rawText) {
    const stripped = String(rawText || '').replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const first = stripped.indexOf('{');
    const last = stripped.lastIndexOf('}');
    if (first < 0 || last <= first) throw new Error('JSON 응답 형식이 올바르지 않습니다.');
    const candidate = stripped.slice(first, last + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      const repaired = repairJsonControlChars(candidate)
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
      return JSON.parse(repaired);
    }
  }

  function getKoreanSeasonContext() {
    // Use Korea Standard Time (UTC+9) so date/season are always exact for Korean shoppers
    const now = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth() + 1;
    const d = now.getUTCDate();
    let season = '겨울';
    let tone = '찬 바람 부는 겨울철, 추운 날씨 속 따뜻한 집밥·국물·건강 관리·따뜻한 차/음료·연말/새해 식탁에 어울리는 자연스러운 표현을 사용하세요.';
    let forbid = '"날씨가 포근해지면서", "따뜻한 봄바람", "봄나들이", "무더운 여름", "더위를 식히는 시원한 여름 음료", "선선한 가을바람", "단풍" 등 겨울과 맞지 않는 다른 계절 표현을 절대 쓰지 마세요.';
    if (m >= 3 && m <= 5) {
      season = '봄';
      tone = '봄철 환절기·꽃샘추위·입맛 돋우는 산뜻한 봄 식탁·나들이에 어울리는 자연스러운 표현을 사용하세요.';
      forbid = '"한겨울 혹한", "찬 겨울바람", "폭염/한여름 무더위", "가을 단풍" 등 봄과 맞지 않는 다른 계절 표현을 절대 쓰지 마세요.';
    } else if (m >= 6 && m <= 8) {
      season = '여름';
      tone = '더운 여름철·무더위·입맛 살리는 상큼하고 시원한 요리·불 없이 간단한 여름 식탁에 어울리는 자연스러운 표현을 사용하세요.';
      forbid = '"한겨울 추위", "찬 바람 부는 겨울", "날씨가 포근해지면서(봄 표현)", "가을 단풍" 등 여름과 맞지 않는 다른 계절 표현을 절대 쓰지 마세요.';
    } else if (m >= 9 && m <= 11) {
      season = '가을';
      tone = '선선한 가을·일교차 큰 환절기·풍성한 제철 가을 식탁·따뜻한 국물과 반찬에 어울리는 자연스러운 표현을 사용하세요.';
      forbid = '"무더운 한여름", "폭염", "한겨울 혹한", "봄꽃/날씨가 포근해지면서" 등 가을과 맞지 않는 다른 계절 표현을 절대 쓰지 마세요.';
    }
    return [
      `[필수 시점·계절 기준] 오늘 한국 날짜는 ${y}년 ${m}월 ${d}일이며, 현재 대한민국 계절은 "${season}(${m}월)"입니다.`,
      `- 계절 맞춤 작성: ${tone}`,
      `- 금지 표현: ${forbid}`,
      `- 자연스러운 절제: 계절·날씨 표현은 도입부나 본문 흐름에 자연스럽게 1~2회만 녹이세요. 사계절 먹는 일상 요리명·레시피 소제목·추천 조합 제목마다 억지로 "${season} 두부조림", "${season} 감자전", "${season} 계란후라이"처럼 "${season}"을 반복해서 붙이지 마세요!`,
      '',
      '[절대 팩트 안전 규칙 — 허위 제조사·공장·브랜드명 창작 금지]',
      '- 사용자 입력(상품명·브랜드·메모) 또는 첨부된 실제 상품/표시사항 사진에 명시적으로 적혀 있지 않은 특정 제조사명·착유소명·공장명·농장명·해외 브랜드명(예: 임의 추정 해외 회사/공방명)을 사전 지식에서 추측하거나 지어내어 절대 적지 마세요.',
      '- 확인되지 않은 고유명사 대신 "유기농 인증 원물 선별", "엄격한 위생 공정", "꼼꼼한 품질 검수" 등 확인 가능한 사실 기반 표현만 사용하세요.',
      '',
      '[한국 주방 상식 & 식재료 용도 절대 규칙]',
      '- 실제로 한국 가정에서 해 먹는 검증되고 자연스러운 레시피·활용법만 작성하세요. 식재료 본래 용도와 어긋나는 억지 레시피를 절대 지어내지 마세요.',
      '- 식용유·콩기름·대두유·카놀라유·포도씨유·해바라기유·현미유: 향이 없고 뒷맛이 담백한 "가열 조리용(부침·전·볶음·구이·튀김)" 기름입니다. 절대 참기름·들기름처럼 나물 무침(시금치 무침 등)이나 완성된 국·찌개(된장찌개 등)에 생으로 둘러 "고소한 풍미를 올린다"고 쓰지 마세요!',
      '- 참기름·들기름: 고소한 향을 더하는 무침·비빔·마무리 향미유입니다. 고온 깊은 튀김용으로 쓰지 마세요.',
      '- 엑스트라버진 올리브유: 샐러드·드레싱·파스타·가벼운 볶음용입니다. 고온 깊은 튀김용으로 과장하지 마세요.',
      '- 식초(매실식초·사과식초·현미식초): 무침·냉국·드레싱·희석음료(에이드)용입니다. 꿀이나 시럽과 혼동하지 마세요.',
      '- 해외 원산지 상품(프랑스·이탈리아·스페인·유럽·미국 등)에 한국 전통 소품(한옥·맷돌·항아리·장독대)이나 "국내 산지 직송" 같은 모순된 표현을 절대 섞지 마세요.'
    ].join('\n');
  }

  async function callOpenRouterJson(agentKey, { systemPrompt = '', userPrompt = '', temperature = 0.4, maxTokens = 4096 } = {}) {
    const orKey = getOpenRouterKey();
    if (!orKey) {
      const e = new Error('OpenRouter API 키가 설정되지 않았습니다.');
      e.code = 'NO_KEY';
      throw e;
    }

    const primary = getAgentModel(agentKey);
    const fallbacks = [primary, 'google/gemini-3.8-flash', 'openai/gpt-4o', 'anthropic/claude-sonnet-4.6']
      .filter((m, idx, arr) => m && arr.indexOf(m) === idx);

    const seasonRule = getKoreanSeasonContext();
    const combinedSystem = systemPrompt ? `${systemPrompt}\n\n${seasonRule}` : seasonRule;

    const messages = [
      { role: 'system', content: combinedSystem },
      { role: 'user', content: userPrompt }
    ];

    let lastErr = '';
    for (const model of fallbacks) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${orKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': window.location.origin || 'https://babting22.github.io/work-studio/',
            'X-Title': 'Ruah F&B Work Studio'
          },
          body: JSON.stringify({
            model,
            messages,
            temperature,
            max_tokens: maxTokens
          })
        });
        const txt = await res.text().catch(() => '');
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try { msg = `HTTP ${res.status} (${JSON.parse(txt)?.error?.message?.slice(0, 110) || ''})`; } catch {}
          lastErr = `${model}: ${msg}`;
          if (res.status === 402 || /insufficient credits|credits/i.test(txt)) {
            const e = new Error('OpenRouter 크레딧 잔액이 부족합니다. https://openrouter.ai/credits 에서 충전해 주세요.');
            e.code = 'CREDITS_DEPLETED';
            throw e;
          }
          if (res.status === 401) {
            const e = new Error('OpenRouter API 키가 올바르지 않습니다. 좌측 [AI API 키 설정]에서 다시 확인해 주세요.');
            e.code = 'AUTH_FAILED';
            throw e;
          }
          continue;
        }
        const data = JSON.parse(txt);
        const content = data?.choices?.[0]?.message?.content || '';
        const parsed = extractJsonFromText(content);
        return { parsed, model, provider: 'openrouter' };
      } catch (err) {
        if (err?.code === 'CREDITS_DEPLETED' || err?.code === 'AUTH_FAILED') throw err;
        lastErr = `${model}: ${err?.message || '호출 실패'}`;
      }
    }
    throw new Error(lastErr || 'OpenRouter 호출에 실패했습니다.');
  }

  function extractImageDataUrlFromOpenRouter(data) {
    const msg = data?.choices?.[0]?.message;
    if (!msg) return '';
    // Standard OpenRouter image response format: message.images = [{ type:'image_url', image_url:{ url:'data:image/...' } }]
    if (Array.isArray(msg.images)) {
      for (const im of msg.images) {
        const u = im?.image_url?.url || im?.url || '';
        if (u && (/^data:image\//i.test(u) || /^https?:\/\//i.test(u))) return u;
      }
    }
    // Multimodal content array fallback
    if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        const u = part?.image_url?.url || part?.url || '';
        if (u && (/^data:image\//i.test(u) || /^https?:\/\//i.test(u))) return u;
      }
    }
    if (typeof msg.content === 'string') {
      const m = msg.content.match(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/);
      if (m) return m[0];
    }
    return '';
  }

  async function callOpenRouterVisionJson(agentKey, { prompt = '', imageDataUrl = '', temperature = 0.2, maxTokens = 2048 } = {}) {
    const orKey = getOpenRouterKey();
    if (!orKey) {
      const e = new Error('OpenRouter API 키가 설정되지 않았습니다.');
      e.code = 'NO_KEY';
      throw e;
    }
    const primary = getAgentModel(agentKey || 'researcher');
    const fallbacks = [primary, 'google/gemini-3.8-flash', 'openai/gpt-4o', 'anthropic/claude-sonnet-4.6']
      .filter((m, idx, arr) => m && arr.indexOf(m) === idx);
    const content = imageDataUrl
      ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: imageDataUrl } }]
      : prompt;
    let lastErr = '';
    for (const model of fallbacks) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${orKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': window.location.origin || 'https://babting22.github.io/work-studio/',
            'X-Title': 'Ruah F&B Work Studio'
          },
          body: JSON.stringify({ model, messages: [{ role: 'user', content }], temperature, max_tokens: maxTokens })
        });
        const txt = await res.text().catch(() => '');
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try { msg = `HTTP ${res.status} (${JSON.parse(txt)?.error?.message?.slice(0, 110) || ''})`; } catch {}
          lastErr = `${model}: ${msg}`;
          if (res.status === 402 || /insufficient credits|credits/i.test(txt)) {
            const e = new Error('OpenRouter 크레딧 잔액이 부족합니다.');
            e.code = 'CREDITS_DEPLETED';
            throw e;
          }
          continue;
        }
        const data = JSON.parse(txt);
        const parsed = extractJsonFromText(data?.choices?.[0]?.message?.content || '');
        return { parsed, model, provider: 'openrouter' };
      } catch (err) {
        if (err?.code === 'CREDITS_DEPLETED') throw err;
        lastErr = `${model}: ${err?.message || '호출 실패'}`;
      }
    }
    throw new Error(lastErr || 'OpenRouter 비전 분석에 실패했습니다.');
  }

  async function callOpenRouterMultiVisionJson(agentKey, { systemPrompt = '', userText = '', imageUrls = [], temperature = 0.15, maxTokens = 3072 } = {}) {
    const orKey = getOpenRouterKey();
    if (!orKey) {
      const e = new Error('OpenRouter API 키가 설정되지 않았습니다.');
      e.code = 'NO_KEY';
      throw e;
    }
    const primary = getAgentModel(agentKey || 'qa');
    const fallbacks = [primary, 'openai/gpt-4o', 'anthropic/claude-sonnet-4.6', 'google/gemini-3.8-flash']
      .filter((m, idx, arr) => m && arr.indexOf(m) === idx);
    const seasonRule = getKoreanSeasonContext();
    const combinedSystem = systemPrompt ? `${systemPrompt}\n\n${seasonRule}` : seasonRule;
    const content = [{ type: 'text', text: userText }];
    for (const u of (imageUrls || []).slice(0, 6)) {
      if (u && (/^data:image\//i.test(u) || /^https?:\/\//i.test(u))) {
        content.push({ type: 'image_url', image_url: { url: u, detail: 'auto' } });
      }
    }
    let lastErr = '';
    for (const model of fallbacks) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${orKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': window.location.origin || 'https://babting22.github.io/work-studio/',
            'X-Title': 'Ruah F&B Work Studio'
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: combinedSystem },
              { role: 'user', content }
            ],
            temperature,
            max_tokens: maxTokens
          })
        });
        const txt = await res.text().catch(() => '');
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try { msg = `HTTP ${res.status} (${JSON.parse(txt)?.error?.message?.slice(0, 110) || ''})`; } catch {}
          lastErr = `${model}: ${msg}`;
          if (res.status === 402 || /insufficient credits|credits/i.test(txt)) {
            const e = new Error('OpenRouter 크레딧 잔액이 부족합니다.');
            e.code = 'CREDITS_DEPLETED';
            throw e;
          }
          continue;
        }
        const data = JSON.parse(txt);
        const parsed = extractJsonFromText(data?.choices?.[0]?.message?.content || '');
        return { parsed, model, label: getModelMeta(model).label, provider: 'openrouter' };
      } catch (err) {
        if (err?.code === 'CREDITS_DEPLETED') throw err;
        lastErr = `${model}: ${err?.message || '호출 실패'}`;
      }
    }
    throw new Error(lastErr || 'OpenRouter 멀티이미지 검수 호출에 실패했습니다.');
  }

  async function callOpenRouterImage(agentKey, { prompt, aspectRatio = '4:3', referenceImageDataUrl = '' } = {}) {
    const orKey = getOpenRouterKey();
    if (!orKey) {
      const e = new Error('OpenRouter API 키가 설정되지 않았습니다.');
      e.code = 'NO_KEY';
      throw e;
    }

    const primary = getAgentModel(agentKey || 'detail_designer');
    const fallbacks = [
      primary,
      'google/gemini-nano-banana-2.1',
      'google/gemini-nano-banana-3',
      'google/gemini-3.1-flash-image',
      'openai/gpt-5.4-image-2',
      'google/gemini-2.5-flash-image'
    ].filter((m, idx, arr) => m && arr.indexOf(m) === idx);

    const msgContent = referenceImageDataUrl
      ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: referenceImageDataUrl } }
        ]
      : prompt;

    let lastErr = '';
    for (const model of fallbacks) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${orKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': window.location.origin || 'https://babting22.github.io/work-studio/',
            'X-Title': 'Ruah F&B Work Studio'
          },
          body: JSON.stringify({
            model,
            modalities: ['image', 'text'],
            image_config: { aspect_ratio: aspectRatio },
            messages: [{ role: 'user', content: msgContent }]
          })
        });
        const txt = await res.text().catch(() => '');
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try { msg = `HTTP ${res.status} (${JSON.parse(txt)?.error?.message?.slice(0, 110) || ''})`; } catch {}
          lastErr = `${model}: ${msg}`;
          if (res.status === 402 || /insufficient credits|credits/i.test(txt)) {
            const e = new Error('OpenRouter 크레딧 잔액이 부족합니다. https://openrouter.ai/credits 에서 충전해 주세요.');
            e.code = 'CREDITS_DEPLETED';
            throw e;
          }
          if (res.status === 401) {
            const e = new Error('OpenRouter API 키가 올바르지 않습니다.');
            e.code = 'AUTH_FAILED';
            throw e;
          }
          continue;
        }
        const data = JSON.parse(txt);
        const imgUrl = extractImageDataUrlFromOpenRouter(data);
        if (imgUrl) {
          return { dataUrl: imgUrl, model, label: getModelMeta(model).label };
        }
        lastErr = `${model}: 이미지 응답 없음`;
      } catch (err) {
        if (err?.code === 'CREDITS_DEPLETED' || err?.code === 'AUTH_FAILED') throw err;
        lastErr = `${model}: ${err?.message || '이미지 생성 실패'}`;
      }
    }
    throw new Error(lastErr || 'OpenRouter 고화질 실사 이미지 생성에 실패했습니다.');
  }

  window.RuahAiRouter = {
    OPENROUTER_KEY_STORAGE,
    AGENT_MODELS_STORAGE,
    TEXT_MODEL_OPTIONS,
    IMAGE_MODEL_OPTIONS,
    VIDEO_MODEL_OPTIONS,
    AGENT_PROFILES,
    DEFAULT_AGENT_MODELS,
    getOpenRouterKey,
    setOpenRouterKey,
    getAgentModels,
    getAgentModel,
    setAgentModel,
    getAgentProfile,
    routeByDifficulty,
    getModelMeta,
    getModelBadge,
    getKoreanSeasonContext,
    callOpenRouterJson,
    callOpenRouterVisionJson,
    callOpenRouterMultiVisionJson,
    callOpenRouterImage
  };
})();
