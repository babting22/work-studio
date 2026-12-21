(() => {
  const DRAFT_KEY = 'ruah_detail_draft_v3';
  const LEGACY_DRAFT_KEY = 'ruah_detail_draft_v2';
  const SHARED_PRODUCT_KEY = 'ruah_shared_product_v1';
  const API_KEY_STORAGE = 'ruah_gemini_api_key_v1';
  const $ = selector => document.querySelector(selector);

  let previewMode = 'preview'; // 'preview' | 'sections'
  let toastTimer = null;
  let isBatchGenerating = false;

  const DEFAULT_SECTION_ORDER = [
    'hero',
    'problem',
    'checkpoints',
    'freshness',
    'origin',
    'recipe',
    'reviews',
    'delivery'
  ];

  const DETAIL_WIDTH = 860;
  const ASPECT_SPECS = {
    '4:3': { w: 860, h: 645, label: '4:3 표준 상세컷 (860×645)' },
    '3:2': { w: 860, h: 573, label: '3:2 자연·와이드 (860×573)' },
    '16:9': { w: 860, h: 484, label: '16:9 배너 컷 (860×484)' },
    '1:1': { w: 860, h: 860, label: '1:1 정방형 상품컷 (860×860)' },
    '3:4': { w: 860, h: 1147, label: '3:4 세로형 화보 (860×1147)' }
  };

  const SECTION_META = {
    hero: { num: '01', name: '히어로 배너', badgeClass: 'text-light-primary', needsImage: true, defaultRatio: '4:3', photoRole: '상품 메인 화보' },
    problem: { num: '02', name: '공감 · 문제 제기', badgeClass: 'text-light-tertiary', needsImage: true, defaultRatio: '3:2', photoRole: '원재료·주방 연출' },
    checkpoints: { num: '03', name: '핵심 소구점 3가지', badgeClass: 'text-light-primary', needsImage: false, defaultRatio: '16:9', photoRole: '품질 디테일 와이드' },
    freshness: { num: '04', name: '품질 · 신선도 스토리', badgeClass: 'text-light-secondary', needsImage: true, defaultRatio: '4:3', photoRole: '초근접 질감·신선도' },
    origin: { num: '05', name: '원산지 · 생산 공정', badgeClass: 'text-light-primary', needsImage: true, defaultRatio: '3:2', photoRole: '자연·산지 풍경' },
    recipe: { num: '06', name: '추천 활용법 · 레시피', badgeClass: 'text-light-secondary', needsImage: true, defaultRatio: '4:3', photoRole: '완성 요리·레시피' },
    reviews: { num: '07', name: '구성 옵션 · 고객 리뷰', badgeClass: 'text-light-tertiary', needsImage: true, defaultRatio: '4:3', photoRole: '식탁·패키지 연출' },
    delivery: { num: '08', name: '보관 · 안심 배송 안내', badgeClass: 'text-light-primary', needsImage: true, defaultRatio: '3:2', photoRole: '보냉·안심 포장' }
  };

  const TONE_LABELS = {
    eco: '밥상충전소 기본 (친환경·신뢰)',
    premium: '프리미엄 선물',
    deal: '산지직송 특가'
  };

  function createDefaultState() {
    return {
      productBrand: '',
      productName: '[난각번호 1번] 자연방사 무항생제 유정란 20구',
      productPrice: '11,900원 (27% 할인)',
      category: '계란류 · 친환경관',
      notes: '당일 산란 선별, 무항생제 HACCP 인증, 2중 에어캡 파손 안심 포장',
      labelPhoto: '',
      labelInfo: null,
      tone: 'eco',
      images: [
        {
          id: 'img-1',
          name: '대표컷_유정란',
          src: './assets/images/product_eggs_main.jpg',
          slot: 'hero',
          analysis: '대표 상품 구도 · 자연광 내추럴 톤',
          isDefaultSample: true
        },
        {
          id: 'img-2',
          name: '조리컷_노른자',
          src: './assets/images/product_eggs_yolk.jpg',
          slot: 'freshness',
          analysis: '근접 식품컷 · 따뜻한 골드 톤',
          isDefaultSample: true
        }
      ],
      imageAnalysis: {
        summary: '첨부 이미지 2장을 분석해 대표컷은 [01 히어로], 근접 컷은 [04 품질·신선도]에 배치했습니다. 나머지 설명 섹션에 필요한 자연·레시피·배송 실사 이미지를 Gemini로 생성할 수 있습니다.',
        palette: ['#335337', '#D69A3A', '#00696B', '#EFF5ED'],
        badges: ['자연광 식품 톤', '2장 배치됨', '860px 상세 규격']
      },
      insight: {
        sourceCount: 4,
        certTitle: '국가 공인 인증 · 사육 환경',
        certBody: '난각번호 1번(자유방사 사육 기준), 무항생제 축산물, HACCP 인증 시설 선별 기준을 자동 반영했습니다.',
        keywords: ['난각번호1번', '비린내없는유정란', '에어캡안전포장', '당일산란직송'],
        sources: []
      },
      sectionOrder: [...DEFAULT_SECTION_ORDER],
      sections: {
        hero: {
          enabled: true,
          eyebrow: '산지에서 식탁까지 · 밥상충전소 선별',
          title: '오늘 낳아 내일 만나는\n자연방사 무항생제 유정란',
          subtitle: '건강한 닭이 자유롭게 뛰어놀며 낳은 난각번호 1번 유정란을 산란 당일 선별해 안전하게 보내드립니다.',
          aspectRatio: '4:3',
          imagePrompt: '따뜻한 아침 자연광이 비치는 원목 식탁 위 신선한 자연방사 유정란 바구니와 도자기 그릇, 고급 한국 식료품 화보 사진',
          generatedImage: '',
          imageMode: 'auto'
        },
        problem: {
          enabled: true,
          eyebrow: 'WHY THIS PRODUCT',
          title: '매일 먹는 계란, 혹시 이런 고민 해보셨나요?',
          pains: [
            '껍질을 깼을 때 비린내가 나고 노른자가 힘없이 퍼진다',
            '아이와 함께 먹는데 사육 환경과 항생제 여부가 늘 걱정된다',
            '택배로 주문하면 깨져서 올까 봐 망설이게 된다'
          ],
          solution: '밥상충전소는 난각번호 1번 자연방사 농장과 직접 계약해, 산란 당일 선별과 2중 완충 포장으로 세 가지 고민을 한 번에 해결했습니다.',
          aspectRatio: '3:2',
          imagePrompt: '깨끗한 주방 조리대 위 신선한 계란과 정갈한 도자기 볼, 밝은 자연광의 따뜻한 한국 가정 주방 라이프스타일 사진',
          generatedImage: '',
          imageMode: 'auto'
        },
        checkpoints: {
          enabled: true,
          eyebrow: 'CHECK POINT 3가지',
          items: [
            { icon: 'verified', color: 'primary', title: '난각번호 1번', desc: '자연방사 사육' },
            { icon: 'health_and_safety', color: 'secondary', title: '무항생제 HACCP', desc: '엄격한 위생 관리' },
            { icon: 'inventory_2', color: 'tertiary', title: '2중 에어캡 포장', desc: '파손 안심 배송' }
          ],
          aspectRatio: '16:9',
          imagePrompt: '신선한 자연방사 유정란과 초록 허브가 정갈하게 놓인 미니멀 린넨 테이블, 와이드 자연광 스튜디오 식품 사진',
          generatedImage: '',
          imageMode: 'auto'
        },
        freshness: {
          enabled: true,
          eyebrow: 'FRESHNESS STORY',
          title: '탱글하게 살아있는 황금빛 노른자',
          body: '깨뜨려 보면 탄력 있게 솟아오르는 노른자와 맑고 두툼한 흰자를 확인할 수 있습니다. 비린내가 적어 아이 반찬이나 반숙 계란장으로 드실 때 고소한 풍미 차이가 분명합니다.',
          aspectRatio: '4:3',
          imagePrompt: '하얀 도자기 볼에 갓 깨뜨린 탱글하고 봉긋하게 솟아오른 진한 황금빛 유정란 노른자와 맑은 흰자, 초근접 매크로 푸드 사진',
          generatedImage: '',
          imageMode: 'auto'
        },
        origin: {
          enabled: true,
          eyebrow: 'FARM TO TABLE PROCESS',
          title: '산지에서 식탁까지 3단계 깐깐한 선별 공정',
          steps: [
            { step: 'STEP 01', title: '자연방사 농장 당일 수거', desc: '넓은 초지에서 자란 건강한 닭이 낳은 신선한 유정란만 당일 수거합니다.' },
            { step: 'STEP 02', title: 'HACCP 자동 세척 · 검란', desc: '미세 실금과 혈반을 광학 검란기로 꼼꼼히 걸러내고 위생 세척합니다.' },
            { step: 'STEP 03', title: '콜드체인 당일 산지 출고', desc: '냉장 보관 상태를 유지한 채 전용 완충 박스에 담아 바로 발송합니다.' }
          ],
          aspectRatio: '3:2',
          imagePrompt: '맑은 아침 햇살이 비치는 한국 청정 시골 초지와 푸른 산자락 아래 자유롭게 노니는 닭들의 평화로운 자연방사 농장 풍경 사진',
          generatedImage: '',
          imageMode: 'auto'
        },
        recipe: {
          enabled: true,
          eyebrow: 'BEST RECIPE & TIP',
          title: '비린내 없어 더 맛있는 추천 활용 레시피',
          tips: [
            { title: '6분 30초 촉촉 반숙 계란장', desc: '끓는 물에 6분 30초 삶아 간장·양파·쪽파 양념에 재우면 밥도둑 반찬이 완성됩니다.' },
            { title: '아이 영양 만점 부드러운 계란찜', desc: '비린내가 적어 소금 한 꼬집과 육수만 넣어도 고소하고 폭신한 식감이 살아납니다.' },
            { title: '노른자 톡 터지는 간장계란밥', desc: '따뜻한 밥 위에 반숙 프라이와 들기름 한 스푼만 곁들여도 든든한 한 끼가 됩니다.' }
          ],
          aspectRatio: '4:3',
          imagePrompt: '윤기 흐르는 간장 반숙 계란장과 톡 터질 듯한 반숙 계란후라이가 올라간 따뜻한 한국 집밥 간장계란밥 플레이팅 사진, 자연광 푸드 스타일링',
          generatedImage: '',
          imageMode: 'auto'
        },
        reviews: {
          enabled: true,
          eyebrow: 'SPEC & REAL REVIEWS',
          title: '재구매로 증명되는 밥상충전소 고객 후기',
          rating: '4.9',
          specSummary: '구성: 20구 (대란~특란 혼합) · 원산지: 국내산 · 유통기한: 산란일로부터 21일',
          items: [
            { author: '김*연 님 · 3회 재구매', quote: '노른자가 진짜 탱글탱글해서 젓가락으로 잡아도 안 터져요. 아이가 계란후라이를 너무 잘 먹습니다.' },
            { author: '박*훈 님 · 정기 구매', quote: '포장이 2중 에어캡이라 20구 모두 깨진 것 하나 없이 안전하게 왔어요. 비린내가 전혀 없네요.' }
          ],
          aspectRatio: '4:3',
          imagePrompt: '햇살 좋은 아침 따뜻한 원목 식탁에 계란 요리와 반찬이 정갈하게 차려진 행복한 한국 가족 아침 식탁 라이프스타일 사진',
          generatedImage: '',
          imageMode: 'auto'
        },
        delivery: {
          enabled: true,
          eyebrow: 'STORAGE & DELIVERY',
          title: '보관 방법 및 파손 안심 배송 안내',
          rows: [
            { label: '원산지 · 인증', value: '국내산 · 난각번호 1번(자유방사) · 무항생제 축산물 · HACCP 인증' },
            { label: '보관 방법', value: '수령 즉시 냉장 보관(0~10℃)하시고, 산란일로부터 21일 이내 섭취를 권장합니다.' },
            { label: '안전 포장', value: '난좌 전용 완충재 + 2중 에어캡 박스로 파손 위험을 최소화해 출고합니다.' },
            { label: '출고 안내', value: '평일 오후 2시 이전 주문 시 당일 산지 직송 출고됩니다. (주말·공휴일 제외)' }
          ],
          aspectRatio: '3:2',
          imagePrompt: '깨끗한 친환경 크라프트 박스와 두툼한 완충재, 신선한 보냉 패키지가 정갈하게 담긴 프리미엄 식품 택배 언박싱 스튜디오 사진',
          generatedImage: '',
          imageMode: 'auto'
        }
      },
      updatedAt: ''
    };
  }

  /* ── Storage & Migration ─────────────────────────────────── */
  function buildCleanFallbackPrompt(key, productName) {
    const clean = String(productName || '프리미엄 식품').replace(/\[[^\]]*\]/g, '').trim();
    const isFlour = /밀가루|튀김가루|부침가루|곡물가루|쌀가루|전분|파우더/.test(clean);
    const isNoodle = /국수|소면|중면|칼국수|우동|라면|파스타/.test(clean);
    if (key === 'freshness') {
      if (isFlour) return `나무 스푼에서 도자기 그릇으로 곱게 떨어지는 ${clean}의 보송한 가루 입자와 바삭하게 튀겨진 황금빛 야채·새우튀김 단면, 초근접 매크로 푸드 사진`;
      if (isNoodle) return `채반 위에 정갈하게 담긴 ${clean}의 곱고 탱글한 면발 질감과 김이 모락모락 나는 잔치국수 초근접 매크로 푸드 사진`;
      return `${clean} 본연의 신선한 원물 질감과 깨끗한 재료 디테일을 가까이에서 담은 초근접 매크로 푸드 사진`;
    }
    if (key === 'origin') return `맑은 아침 햇살이 비치는 한국 청정 들판과 황금빛 우리밀·곡물 산지 자연 풍경 사진`;
    if (key === 'recipe') return `${clean}을(를) 활용해 정성껏 완성한 먹음직스러운 한국 가정식 요리 플레이팅 사진, 자연광 푸드 스타일링`;
    if (key === 'reviews') return `햇살 좋은 식탁에 ${clean} 요리가 정갈하게 차려진 따뜻한 한국 가족 식사 라이프스타일 사진`;
    if (key === 'delivery') return `깨끗한 친환경 크라프트 박스와 정갈한 완충 포장이 담긴 프리미엄 식품 언박싱 스튜디오 사진`;
    return `따뜻한 아침 자연광이 비치는 원목 식탁 위 ${clean} 스타일링, 고급 한국 식료품 에디토리얼 사진`;
  }

  function normalizeDraftData(raw, isLegacyV2 = false) {
    const def = createDefaultState();
    if (!raw || !raw.sections) return def;
    const isEgg = isEggProductName(raw.productName || '');
    const mergedSections = {};
    for (const key of DEFAULT_SECTION_ORDER) {
      const prev = raw.sections[key] || {};
      const rawPrompt = String(prev.imagePrompt || '').trim();
      const safePrompt = (!isEgg && (!rawPrompt || /유정란|계란|달걀|노른자|난각|닭/.test(rawPrompt)))
        ? buildCleanFallbackPrompt(key, raw.productName)
        : (rawPrompt || def.sections[key].imagePrompt);
      mergedSections[key] = {
        ...def.sections[key],
        ...prev,
        imagePrompt: safePrompt,
        aspectRatio: prev.aspectRatio || SECTION_META[key].defaultRatio,
        // Discard old v2 canvas text-card images so user gets clean photographic regeneration
        generatedImage: isLegacyV2 ? '' : (prev.generatedImage || ''),
        imageMode: isLegacyV2 ? 'auto' : (prev.imageMode || 'auto')
      };
      if (key === 'checkpoints' && mergedSections[key].eyebrow === 'CHECK POINT 03') {
        mergedSections[key].eyebrow = 'CHECK POINT 3가지';
      }
    }
    const existingOrder = Array.isArray(raw.sectionOrder) ? raw.sectionOrder.filter(k => DEFAULT_SECTION_ORDER.includes(k)) : [];
    const fullOrder = [...existingOrder, ...DEFAULT_SECTION_ORDER.filter(k => !existingOrder.includes(k))];
    const normalizedImages = Array.isArray(raw.images)
      ? raw.images.map(img => ({
          ...img,
          isDefaultSample: Boolean(img.isDefaultSample) || /product_eggs_/i.test(String(img.src || ''))
        }))
      : def.images;
    return {
      ...def,
      ...raw,
      images: normalizedImages,
      imageAnalysis: { ...def.imageAnalysis, ...(raw.imageAnalysis || {}) },
      insight: { ...def.insight, ...(raw.insight || {}) },
      sectionOrder: fullOrder,
      sections: mergedSections
    };
  }

  function loadDraft() {
    try {
      const rawV3 = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      const raw = rawV3 || JSON.parse(localStorage.getItem(LEGACY_DRAFT_KEY) || 'null');
      if (raw && raw.sections) {
        return normalizeDraftData(raw, !rawV3);
      }
    } catch {
      // ignore corrupted draft
    }
    return createDefaultState();
  }

  let state = loadDraft();

  function buildHandoffPayload() {
    const seenSrc = new Set();
    const combinedImages = [];
    const pushUniqueImage = img => {
      if (!img || !img.src || seenSrc.has(img.src)) return;
      seenSrc.add(img.src);
      combinedImages.push(img);
    };

    const userImgs = state.images.filter(i => !i.isDefaultSample || /유정란|계란/.test(state.productName));
    userImgs.forEach(pushUniqueImage);

    // Prioritize visually distinct section slots first so Shorts & Blog get diverse scenes (freshness, recipe, origin, reviews, shipping) before hero/problem composites
    const diverseOrder = ['freshness', 'recipe', 'origin', 'reviews', 'shipping', 'hero', 'problem', ...state.sectionOrder];
    const visitedKeys = new Set();
    for (const key of diverseOrder) {
      if (visitedKeys.has(key)) continue;
      visitedKeys.add(key);
      const sec = state.sections[key];
      if (sec && sec.generatedImage && combinedImages.length < 8) {
        pushUniqueImage({
          id: `gen-${key}`,
          name: `AI실사_${SECTION_META[key].name}`,
          src: sec.generatedImage,
          slot: key
        });
      }
    }
    return {
      productBrand: state.productBrand || '',
      productName: state.productName,
      productPrice: state.productPrice,
      category: state.category,
      notes: state.notes,
      labelInfo: state.labelInfo || null,
      tone: state.tone,
      keywords: state.insight.keywords,
      certSummary: state.insight.certBody,
      heroTitle: state.sections.hero.title,
      heroSubtitle: state.sections.hero.subtitle,
      checkpoints: state.sections.checkpoints.items,
      freshnessTitle: state.sections.freshness.title,
      freshnessBody: state.sections.freshness.body,
      recipeTips: state.sections.recipe.tips,
      images: combinedImages.slice(0, 8),
      savedAt: new Date().toISOString()
    };
  }

  let detailAutoSaveTimer = null;

  function scheduleDetailAutoSave() {
    clearTimeout(detailAutoSaveTimer);
    detailAutoSaveTimer = setTimeout(() => {
      detailAutoSaveTimer = null;
      saveDraft(true);
    }, 300);
  }

  function saveDraft(silent = false) {
    state.updatedAt = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    state.savedAtMs = Date.now();
    const handoff = buildHandoffPayload();

    // 1. Always persist FULL state (including all high-res AI generated & uploaded images) in IndexedDB
    let cachePromise = Promise.resolve(false);
    if (window.RuahWorkCache) {
      cachePromise = Promise.all([
        window.RuahWorkCache.saveDraft('detail', state, { productKey: state.productName }),
        window.RuahWorkCache.saveDraft('shared_product', handoff, { productKey: state.productName })
      ]).catch(() => false);
    }

    // 2. Also persist to localStorage (gracefully stripping heavy base64 images ONLY from localStorage if >5MB)
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
      localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify(handoff));
      $('#draft-status-text').textContent = `STEP 02 · 자동저장 ${state.updatedAt}`;
      if (!silent) showToast('8섹션 상세페이지 초안과 생성 이미지를 모두 저장했습니다.');
    } catch {
      try {
        const leanSections = {};
        for (const key of DEFAULT_SECTION_ORDER) {
          leanSections[key] = { ...state.sections[key], generatedImage: '' };
        }
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...state, sections: leanSections }));
        localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify({
          ...handoff,
          images: state.images.slice(0, 2)
        }));
        $('#draft-status-text').textContent = `STEP 02 · 대용량 자동저장 ${state.updatedAt}`;
        if (!silent) showToast('초안과 고화질 생성 이미지를 대용량 캐시에 안전하게 저장했습니다.');
      } catch {
        if (!silent) showToast('초안과 이미지를 대용량 브라우저 캐시에 유지 중입니다.');
      }
    }
    return cachePromise;
  }

  async function hydrateDetailFromWorkCache() {
    if (!window.RuahWorkCache) return;
    try {
      const cached = await window.RuahWorkCache.loadDraft('detail');
      if (!cached || !cached.data || !cached.data.sections) return;
      const cachedState = normalizeDraftData(cached.data, false);
      const localMs = Number(state.savedAtMs) || 0;
      const cacheMs = Number(cached.data.savedAtMs || cached.updatedAt) || 0;
      const sameProduct = String(cachedState.productName || '').trim() === String(state.productName || '').trim();

      let changed = false;
      if (sameProduct) {
        if (cacheMs > localMs) {
          state = cachedState;
          changed = true;
        } else {
          // Restore any high-res generatedImage or uploaded images that localStorage/cloud-sync stripped
          for (const key of DEFAULT_SECTION_ORDER) {
            if (!state.sections[key]?.generatedImage && cachedState.sections[key]?.generatedImage) {
              state.sections[key].generatedImage = cachedState.sections[key].generatedImage;
              changed = true;
            }
          }
          if (Array.isArray(cachedState.images) && cachedState.images.length > (state.images || []).length) {
            state.images = cachedState.images;
            changed = true;
          }
        }
      } else if (cacheMs > localMs) {
        state = cachedState;
        changed = true;
      }

      if (changed) {
        renderAll();
        const statusEl = $('#draft-status-text');
        if (statusEl) statusEl.textContent = `STEP 02 · 작업 복원됨 (${state.updatedAt || '자동저장'})`;
      }
    } catch {
      // ignore IndexedDB errors
    }
  }

  /* ── Formatting & Utilities ──────────────────────────────── */
  function safeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function nl2br(value) {
    return safeText(value).replace(/\n/g, '<br>');
  }

  function formatKoreanProseHtml(value) {
    const normalized = String(value ?? '').trim();
    if (!normalized) return '';
    // Break gently after Korean sentence endings (., !, ?) when followed by another sentence
    const withBreaks = normalized.replace(/([.!?])\s+(?=[가-힣A-Za-z0-9(\["'])/g, '$1\n');
    return safeText(withBreaks).replace(/\n/g, '<br>');
  }

  function showToast(text) {
    const toast = $('#toast');
    const toastText = $('#toastText');
    if (!toast || !toastText) return;
    toastText.textContent = text;
    toast.classList.remove('hidden-toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden-toast'), 3400);
  }

  function showGenError(message) {
    const banner = $('#image-gen-error-banner');
    const textEl = $('#image-gen-error-text');
    if (!banner || !textEl) return;
    textEl.textContent = message;
    banner.classList.remove('hidden');
  }

  function hideGenError() {
    const banner = $('#image-gen-error-banner');
    if (banner) banner.classList.add('hidden');
  }

  const DEFAULT_SAMPLE_NOTES = '당일 산란 선별, 무항생제 HACCP 인증, 2중 에어캡 파손 안심 포장';
  const DEFAULT_SAMPLE_CATEGORY = '계란류 · 친환경관';

  function isEggProductName(name) {
    return /유정란|계란|달걀|난각|구운란|훈제란/.test(String(name || ''));
  }

  function inferCategoryFromProductName(name) {
    const text = String(name || '').toLowerCase();
    if (!text.trim()) return '가공식품관';
    if (isEggProductName(text)) return '계란류 · 친환경관';
    if (/국수|소면|중면|칼국수|우동|라면|파스타|냉면|막국수|쫄면|당면|쌀국수|떡국|떡볶이|가래떡|인절미|만두|밀키트|간편식|죽|스프|카레/.test(text)) {
      return '간편식관';
    }
    if (/밀가루|백밀가루|통밀가루|박력분|중력분|강력분|부침가루|튀김가루|핫케이크가루|쌀가루|찹쌀가루|미숫가루|곡물가루|오트밀|귀리|현미|잡곡|베이킹/.test(text)) {
      return '곡물·가루·베이킹관';
    }
    if (/한우|한돈|소고기|돼지고기|삼겹|목살|불고기|갈비|닭|오리|고등어|연어|새우|갈치|오징어|전복|멸치|미역|다시마|김|수산|생선/.test(text)) {
      return '정육·수산관';
    }
    if (/사과|배|딸기|귤|감귤|토마토|고구마|감자|양파|마늘|땅콩|채소|과일|버섯|나물|쌀|배추|무|당근|브로콜리/.test(text)) {
      return '농산물관 · 산지직송';
    }
    return '가공식품관';
  }

  function clearAllSectionGeneratedImages() {
    for (const key of DEFAULT_SECTION_ORDER) {
      if (state.sections && state.sections[key]) {
        state.sections[key].generatedImage = '';
        state.sections[key].imageMode = 'auto';
      }
    }
  }

  function sanitizeStaleContextForNewProduct() {
    const isEgg = isEggProductName(state.productName);
    let cleaned = false;

    if (!isEgg) {
      // 1. Remove leftover default egg sample images immediately
      const beforeLen = state.images.length;
      state.images = state.images.filter(img => !img.isDefaultSample && !/product_eggs_/i.test(String(img.src || '')));
      if (state.images.length !== beforeLen) cleaned = true;

      // 2. Auto-correct mismatched category when product name clearly belongs to another category
      const inferredCat = inferCategoryFromProductName(state.productName);
      if (state.category === DEFAULT_SAMPLE_CATEGORY || (inferredCat !== '가공식품관' && state.category !== inferredCat)) {
        state.category = inferredCat;
        cleaned = true;
      }

      // 3. Clear leftover default egg sample notes (or obvious egg-only sample phrases)
      const trimmedNotes = (state.notes || '').trim();
      if (
        trimmedNotes === DEFAULT_SAMPLE_NOTES ||
        (/당일\s*산란/.test(trimmedNotes) && !isEgg)
      ) {
        state.notes = '';
        cleaned = true;
      }
    }

    // Always clear previous product's AI-generated section images & old insights before rebuilding
    clearAllSectionGeneratedImages();
    state.insight = {
      sourceCount: 0,
      certTitle: '새 상품 정보 분석 중…',
      certBody: '',
      keywords: [],
      sources: []
    };
    return cleaned;
  }

  function getRelevantUploadedImages() {
    const isEggProduct = isEggProductName(state.productName);
    return state.images.filter(img => !img.isDefaultSample || isEggProduct);
  }

  function resolveSectionImage(secKey) {
    const sec = state.sections[secKey];
    if (!sec || sec.imageMode === 'none') return null;

    const spec = ASPECT_SPECS[sec.aspectRatio || SECTION_META[secKey].defaultRatio] || ASPECT_SPECS['4:3'];

    if (sec.imageMode === 'generated' && sec.generatedImage) {
      return {
        src: sec.generatedImage,
        source: 'generated',
        label: `AI 실사 · ${sec.aspectRatio || SECTION_META[secKey].defaultRatio} (${spec.w}×${spec.h})`
      };
    }

    const relevant = getRelevantUploadedImages();
    const assigned = relevant.find(img => img.slot === secKey);
    if (assigned) {
      return { src: assigned.src, source: 'uploaded', label: `첨부 · ${assigned.name}` };
    }

    if (sec.generatedImage) {
      return {
        src: sec.generatedImage,
        source: 'generated',
        label: `AI 실사 · ${sec.aspectRatio || SECTION_META[secKey].defaultRatio} (${spec.w}×${spec.h})`
      };
    }

    if (secKey === 'hero' && relevant[0]) {
      return { src: relevant[0].src, source: 'uploaded', label: `첨부 · ${relevant[0].name}` };
    }
    if (secKey === 'freshness' && relevant[1]) {
      return { src: relevant[1].src, source: 'uploaded', label: `첨부 · ${relevant[1].name}` };
    }
    return null;
  }

  function extractBase64Parts(src) {
    const match = String(src || '').match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) return null;
    return { mimeType: match[1], data: match[2] };
  }

  /* ── Gemini Response Parsers (Supports steps, outputs, generateContent, Imagen) ── */
  function extractTextAndSourcesFromGemini(data) {
    let rawText = '';
    const sources = [];

    // 1. New Interactions API `steps` format (Api-Revision: 2026-05-20)
    if (Array.isArray(data.steps)) {
      for (const step of data.steps) {
        const items = Array.isArray(step.content) ? step.content : [];
        for (const item of items) {
          if (item.type === 'text' && item.text) rawText = item.text;
          if (Array.isArray(item.annotations)) {
            for (const ann of item.annotations) {
              if (ann.source?.url) sources.push({ title: ann.source.title || ann.source.url, url: ann.source.url });
            }
          }
        }
        if (step.type === 'google_search_result' && Array.isArray(step.result)) {
          for (const r of step.result) {
            if (r.url) sources.push({ title: r.title || r.url, url: r.url });
          }
        }
      }
    }

    // 2. Legacy Interactions API `outputs` format
    if (!rawText && Array.isArray(data.outputs)) {
      const textPart = [...data.outputs].reverse().find(o => o.type === 'text' && o.text) || data.outputs.find(o => o.text);
      if (textPart) rawText = textPart.text;
      for (const out of data.outputs) {
        if (Array.isArray(out.annotations)) {
          for (const ann of out.annotations) {
            if (ann.source?.url) sources.push({ title: ann.source.title || ann.source.url, url: ann.source.url });
          }
        }
      }
    }

    // 3. Classic `generateContent` candidates format
    if (!rawText && Array.isArray(data.candidates)) {
      const parts = data.candidates[0]?.content?.parts || [];
      rawText = parts.map(p => p.text || '').join('\n').trim();
      const chunks = data.candidates[0]?.groundingMetadata?.groundingChunks || [];
      for (const ch of chunks) {
        if (ch.web?.uri) sources.push({ title: ch.web.title || ch.web.uri, url: ch.web.uri });
      }
    }

    if (!rawText && data.output_text) rawText = data.output_text;

    const uniqueSources = [...new Map(sources.map(s => [s.url, s])).values()].slice(0, 5);
    return { rawText, sources: uniqueSources };
  }

  function extractImageFromGemini(data) {
    // 1. Direct convenience field
    if (data?.output_image?.data) {
      return { data: data.output_image.data, mimeType: data.output_image.mime_type || 'image/png' };
    }

    // 2. Interactions API `steps` format (Api-Revision: 2026-05-20)
    if (Array.isArray(data?.steps)) {
      for (const step of [...data.steps].reverse()) {
        if (step.type === 'image' && step.data) {
          return { data: step.data, mimeType: step.mime_type || 'image/png' };
        }
        const items = Array.isArray(step.content) ? step.content : [];
        for (const c of [...items].reverse()) {
          if (c.type === 'image' && c.data) {
            return { data: c.data, mimeType: c.mime_type || 'image/png' };
          }
        }
      }
    }

    // 3. Interactions API `outputs` format
    if (Array.isArray(data?.outputs)) {
      const found = [...data.outputs].reverse().find(o => o.type === 'image' && o.data);
      if (found) return { data: found.data, mimeType: found.mime_type || 'image/png' };
    }

    // 4. `generateContent` candidates format
    if (Array.isArray(data?.candidates)) {
      for (const cand of data.candidates) {
        const parts = cand?.content?.parts || [];
        for (const p of [...parts].reverse()) {
          const inline = p.inlineData || p.inline_data;
          if (inline && inline.data) {
            return { data: inline.data, mimeType: inline.mimeType || inline.mime_type || 'image/png' };
          }
        }
      }
    }

    // 5. Imagen `predict` format
    if (Array.isArray(data?.predictions) && data.predictions[0]?.bytesBase64Encoded) {
      return {
        data: data.predictions[0].bytesBase64Encoded,
        mimeType: data.predictions[0].mimeType || 'image/png'
      };
    }

    return null;
  }

  /* ── Fit Generated Photo to Exact 860px Detail-Page Spec ─── */
  function fitPhotoToDetailSpec(dataUrl, aspectRatio) {
    const spec = ASPECT_SPECS[aspectRatio] || ASPECT_SPECS['4:3'];
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const targetW = spec.w;
        const targetH = spec.h;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');

        // Center-crop cover cleanly to exact 860px detail-page spec without stretching
        const scale = Math.max(targetW / img.width, targetH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  /* ── Real Photorealistic Gemini Image Generation (Multi-Path) ── */
  async function callGeminiPhotoGen(apiKey, sectionPrompt, aspectRatio, customRefSrc = null, customFullPrompt = null, secKey = '') {
    const cleanName = (state.productName || '프리미엄 한국 식품').replace(/\[[^\]]*\]/g, '').trim();
    const isEgg = isEggProductName(cleanName);
    const cleanedScenePrompt = (!isEgg && (!sectionPrompt || /유정란|계란|달걀|노른자|난각|양계|닭/.test(sectionPrompt)))
      ? buildCleanFallbackPrompt('freshness', cleanName)
      : sectionPrompt;

    // Prefer user-uploaded real product photo (hero first!) over auto-picked/AI images
    let refB64 = customRefSrc ? extractBase64Parts(customRefSrc) : null;
    if (!refB64 && !customFullPrompt) {
      const relevantUploaded = getRelevantUploadedImages();
      const nonSample = relevantUploaded.filter(i => !i.isDefaultSample);
      const userUploaded = nonSample.filter(i => !/^(자동선별_|AI실사_|AI_씬)/.test(String(i.name || '')));
      const refPhoto =
        userUploaded.find(i => i.slot === 'hero') ||
        userUploaded[0] ||
        nonSample.find(i => i.slot === 'hero') ||
        nonSample[0] ||
        relevantUploaded[0] ||
        null;
      refB64 = refPhoto ? extractBase64Parts(refPhoto.originalSrc || refPhoto.src) : null;
    }

    const isPackagingSlot = secKey === 'delivery' || secKey === 'hero' || secKey === 'gift';
    // HARD LOCK: Never invent a fake product package when NO real product reference photo exists!
    if ((secKey === 'hero' || secKey === 'gift') && !refB64 && !customFullPrompt) {
      throw new Error('실제 상품 이미지가 없어 가짜 상품 패키지 이미지를 새로 생성할 수 없습니다. 실제 상품 사진을 먼저 첨부해 주세요.');
    }

    const antiFakePackageRule = isPackagingSlot
      ? (refB64
          ? 'STRICT REAL-PRODUCT COMPOSITING FIDELITY: Composite and preserve the EXACT real product pouch/box/bottle from the attached reference photo 100% identically (exact silhouette, colors, graphic layout, and authentic appearance). NEVER redesign, invent, or hallucinate a different package design. Any outer kraft shipping box or ice pack MUST be completely plain and UNBRANDED with ZERO printed logos or text.'
          : 'NO FAKE PACKAGING RULE: Show ONLY plain unbranded eco-friendly brown kraft shipping box, honeycomb paper cushion, and clean cold gel pack with NO product pouch inside. NEVER invent, draw, or hallucinate any branded product pouch, bag, or label with text.')
      : 'PURE FOOD & INGREDIENTS ONLY — NO FAKE PACKAGING RULE: Show ONLY freshly cooked dishes plated on clean Korean ceramic tableware and fresh raw ingredients. NEVER draw or invent any commercial product pouch, plastic bag, jar, label, or branded cardboard box.';

    const subjectFocus = `STRICT SUBJECT FOCUS: Depict ONLY "${cleanName}" itself, its authentic raw texture/ingredients, and finished dishes made directly with "${cleanName}". Keep the entire visual focus 100% faithful to "${cleanName}".`;
    const fullPrompt = customFullPrompt || [
      `Photorealistic high-resolution commercial food photography for a Korean premium grocery product detail page (${cleanName}).`,
      `Scene description: ${cleanedScenePrompt}`,
      'Lighting: soft natural daylight, warm appetizing color tones, clean Korean culinary editorial styling, shallow depth of field, shot on professional DSLR camera.',
      subjectFocus,
      antiFakePackageRule,
      isPackagingSlot && refB64
        ? 'STRICT REQUIREMENT: Pure photograph ONLY. Do NOT add any extra captions, watermarks, UI boxes, arrows, infographic banners, or printed text on the outer shipping box.'
        : 'STRICT REQUIREMENT: Pure photograph ONLY. Do NOT include any text, Korean/English letters, numbers, captions, watermarks, labels, UI boxes, arrows, or infographic banners anywhere in the image.'
    ].filter(Boolean).join('\n');

    async function tryGenerateContentImage(model, includeImageConfig) {
      const parts = [{ text: fullPrompt }];
      if (refB64) parts.push({ inlineData: { mimeType: refB64.mimeType, data: refB64.data } });
      const genConfig = { responseModalities: ['TEXT', 'IMAGE'] };
      if (includeImageConfig) genConfig.imageConfig = { aspectRatio };

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: genConfig
          })
        }
      );
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        let shortMsg = body.slice(0, 140);
        try { shortMsg = JSON.parse(body)?.error?.message || shortMsg; } catch {}
        throw new Error(`HTTP ${res.status} (${shortMsg.slice(0, 120)})`);
      }
      const img = extractImageFromGemini(await res.json());
      if (!img) throw new Error('응답에 이미지 파트 없음');
      return img;
    }

    const attempts = [
      // 1. CORS-safe generateContent — Nano Banana 2.1
      { label: 'gemini-nano-banana-2.1', run: () => tryGenerateContentImage('gemini-nano-banana-2.1', true) },
      // 2. CORS-safe generateContent — Gemini 3.1 Flash Image (stable)
      { label: 'gemini-3.1-flash-image', run: () => tryGenerateContentImage('gemini-3.1-flash-image', true) },
      // 3. CORS-safe generateContent — Gemini 2.5 Flash Image
      { label: 'gemini-2.5-flash-image', run: () => tryGenerateContentImage('gemini-2.5-flash-image', false) },
      // 4. CORS-safe generateContent — Gemini 3.1 Flash Image Preview
      { label: 'gemini-3.1-flash-image-preview', run: () => tryGenerateContentImage('gemini-3.1-flash-image-preview', true) },
      // 5. Interactions API — Nano Banana 2.1
      {
        label: 'interactions/gemini-nano-banana-2.1',
        run: async () => {
          const inputParts = [{ type: 'text', text: fullPrompt }];
          if (refB64) inputParts.push({ type: 'image', data: refB64.data, mime_type: refB64.mimeType });
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Api-Revision': '2026-05-20'
              },
              body: JSON.stringify({
                model: 'gemini-nano-banana-2.1',
                input: inputParts,
                response_format: {
                  type: 'image',
                  mime_type: 'image/jpeg',
                  aspect_ratio: aspectRatio,
                  image_size: '1K'
                }
              })
            }
          );
          if (!res.ok) {
            const body = await res.text().catch(() => '');
            let shortMsg = body.slice(0, 120);
            try { shortMsg = JSON.parse(body)?.error?.message || shortMsg; } catch {}
            throw new Error(`HTTP ${res.status} (${shortMsg.slice(0, 120)})`);
          }
          const img = extractImageFromGemini(await res.json());
          if (!img) throw new Error('응답에 이미지 파트 없음');
          return img;
        }
      },
      // 6. CORS-safe Imagen 4 fallback
      {
        label: 'imagen-4.0-generate-001',
        run: async () => {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-generate-001:predict?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                instances: [{ prompt: fullPrompt }],
                parameters: {
                  sampleCount: 1,
                  aspectRatio: ['1:1', '3:4', '4:3', '9:16', '16:9'].includes(aspectRatio) ? aspectRatio : '4:3'
                }
              })
            }
          );
          if (!res.ok) {
            const body = await res.text().catch(() => '');
            let shortMsg = body.slice(0, 120);
            try { shortMsg = JSON.parse(body)?.error?.message || shortMsg; } catch {}
            throw new Error(`HTTP ${res.status} (${shortMsg.slice(0, 120)})`);
          }
          const img = extractImageFromGemini(await res.json());
          if (!img) throw new Error('응답에 이미지 파트 없음');
          return img;
        }
      }
    ];

    const errorDetails = [];
    for (const attempt of attempts) {
      try {
        const img = await attempt.run();
        const rawUrl = `data:${img.mimeType};base64,${img.data}`;
        return await fitPhotoToDetailSpec(rawUrl, aspectRatio);
      } catch (err) {
        errorDetails.push(`[${attempt.label}] ${err.message}`);
        if (/HTTP 402|prepayment credits are depleted/i.test(err.message || '')) {
          const e = new Error('Google AI Studio 선불 크레딧 잔액이 소진되었습니다(HTTP 402).');
          e.code = 'CREDITS_DEPLETED';
          throw e;
        }
      }
    }

    const joined = errorDetails.join(' / ');
    if (errorDetails.some(msg => /HTTP 402|prepayment credits are depleted/i.test(msg))) {
      const e = new Error('Google AI Studio 선불 크레딧 잔액이 소진되었습니다(HTTP 402).');
      e.code = 'CREDITS_DEPLETED';
      throw e;
    }
    const all429 = errorDetails.every(msg => /HTTP 429|quota/i.test(msg));
    if (all429) {
      const e = new Error(`모든 이미지 모델에서 할당량 초과(HTTP 429)가 반환되었습니다. 상세: ${joined}`);
      e.code = 'QUOTA_EXCEEDED';
      throw e;
    }
    throw new Error(`이미지 생성 호출 실패 — ${joined}`);
  }

  /* ── High-Grade OpenAI Studio Photo Generator (gpt-image-2.5 / gpt-image-2) ── */
  const OPENAI_KEY_STORAGE = 'ruah_openai_api_key_v1';

  function translateDetailSubjectToEnglish(productName, category) {
    const src = `${productName || ''} ${category || ''}`.trim();
    const dict = [
      [/유정란|계란|달걀|난각/, 'fresh organic brown farm eggs'],
      [/한우|소고기|갈비살|등심|안심|채끝|불고기/, 'premium korean hanwoo beef steak'],
      [/삼겹살|목살|항정살|돼지고기|한돈|돈까스/, 'fresh korean pork belly meat'],
      [/닭갈비|닭가슴살|닭볶음탕|삼계탕|백숙|닭/, 'fresh korean chicken dish'],
      [/장어|풍천장어/, 'grilled korean freshwater eel'],
      [/전복/, 'fresh korean abalone seafood'],
      [/연어/, 'fresh atlantic salmon fillet'],
      [/고등어|갈치|조기|굴비|생선/, 'fresh grilled korean fish'],
      [/새우|꽃게|대게|홍게|오징어|낙지|문어|주꾸미/, 'fresh korean seafood'],
      [/김치|배추김치|총각김치|깍두기|열무/, 'traditional homemade korean kimchi'],
      [/사과|부사|홍로/, 'fresh crisp red apples'],
      [/딸기/, 'fresh ripe red strawberries'],
      [/감귤|귤|한라봉|천혜향|레드향|오렌지/, 'fresh jeju tangerines citrus'],
      [/배\b|나주배|신고배/, 'fresh golden asian pears'],
      [/복숭아|천도복숭아/, 'fresh ripe peaches'],
      [/포도|샤인머스캣|거봉/, 'fresh green shine muscat grapes'],
      [/수박|참외|멜론|토마토|방울토마토/, 'fresh ripe summer fruits'],
      [/고구마|꿀고구마/, 'roasted sweet potatoes'],
      [/감자|양파|마늘|대파|채소|샐러드|쌈채소/, 'fresh organic farm vegetables'],
      [/쌀|현미|잡곡|오곡|귀리/, 'fresh korean white rice grains'],
      [/만두|교자/, 'steamed korean mandu dumplings'],
      [/떡갈비|함박|동그랑땡/, 'grilled korean tteokgalbi beef patties'],
      [/콩기름|대두유|식용유/, 'organic golden cold-pressed soybean cooking oil'],
      [/올리브유|올리브오일/, 'extra virgin organic olive oil'],
      [/아보카도유|아보카도오일/, 'pure organic avocado cooking oil'],
      [/포도씨유|카놀라유|해바라기유|유채유|현미유|코코넛오일|오일/, 'pure organic culinary cooking oil'],
      [/국밥|설렁탕|갈비탕|곰탕|육개장|미역국|된장찌개|김치찌개|밀키트/, 'warm traditional korean soup stew in ceramic bowl'],
      [/두부|순두부|메주|청국장|콩나물|검은콩|서리태|백태|콩국수/, 'fresh soft tofu and organic soybeans'],
      [/땅콩|알땅콩|생땅콩|피땅콩/, 'fresh raw red-skin shelled Korean peanuts'],
      [/견과|아몬드|호두|캐슈넛/, 'roasted mixed nuts almonds walnuts'],
      [/황금매실.*식초|매실.*식초/, 'organic Korean golden plum fermented vinegar with fresh ripe yellow plums'],
      [/사과식초|현미식초|감식초|발효식초|식초/, 'traditional Korean organic fermented fruit vinegar with fresh natural ingredients'],
      [/황금매실|매실청|매실/, 'fresh ripe Korean golden plums and natural plum extract'],
      [/유자|유자청|레몬청|생강청|청\b/, 'fresh Korean yuzu citrus and natural fruit syrup'],
      [/꿀|벌꿀|아카시아꿀|밤꿀|야생화꿀/, 'golden natural Korean wildflower honey'],
      [/커피|원두|드립백|콜드브루|라떼/, 'artisan roasted coffee beans cup'],
      [/차\b|녹차|보리차|도라지|홍삼|인삼|배도라지/, 'warm traditional korean herbal tea'],
      [/김\b|조미김|돌김|미역|다시마|멸치|건어물/, 'korean roasted seaweed dried seafood'],
      [/참기름|들기름|간장|된장|고추장|소스|양념/, 'traditional korean artisan sesame oil sauce'],
      [/빵|식빵|베이커리|크루아상|케이크|쿠키|떡|인절미|약과/, 'fresh artisan bakery bread dessert'],
      [/치즈|요거트|우유|버터/, 'fresh organic dairy milk yogurt cheese']
    ];
    for (const [re, eng] of dict) {
      if (re.test(src)) return eng;
    }
    return 'fresh premium korean farm food ingredients';
  }

  function detectOriginVisualContext(productName, extraText = '') {
    const combined = `${productName || ''} ${extraText || ''}`;
    const isTraditionalKoreanFerment = /된장|고추장|간장|청국장|메주|두부|순두부|김치|젓갈|막걸리|전통장|전통식초/.test(combined);
    const noKoreanTraditionalProps = 'STRICTLY FORBIDDEN: Korean hanok tiled-roof houses, Korean stone mills (맷돌), Korean earthenware crocks (항아리/장독대), tofu blocks, or unrelated traditional Asian village props.';

    if (/프랑스|france|french/i.test(combined)) {
      return {
        isImported: true,
        regionLabel: '프랑스',
        originPrompt: `Expansive sunlit organic agricultural fields in the French countryside (rolling green European organic farmland in golden morning light with clean modern European countryside landscape in the far distance). ${noKoreanTraditionalProps}`
      };
    }
    if (/이탈리아|스페인|그리스|포르투갈|지중해|italy|spain|greece/i.test(combined)) {
      return {
        isImported: true,
        regionLabel: '유럽 지중해',
        originPrompt: `Sun-drenched Mediterranean European organic farmland and rolling countryside hills under warm golden sunlight. ${noKoreanTraditionalProps}`
      };
    }
    if (/유럽|독일|스위스|네덜란드|덴마크|영국|오스트리아|벨기에|노르웨이|폴란드|europe|eu\b|organic/i.test(combined) && !/국내산|국산|우리농촌|한국|제주|강화|해남|나주|청송|의성|영광/.test(combined) && /유럽|독일|스위스|네덜란드|덴마크|영국|오스트리아|벨기에|노르웨이|폴란드|europe/i.test(combined)) {
      return {
        isImported: true,
        regionLabel: '유럽',
        originPrompt: `Clean sunlit European organic farmland and modern eco-friendly European countryside landscape in bright morning daylight. ${noKoreanTraditionalProps}`
      };
    }
    if (/미국|캐나다|호주|뉴질랜드|칠레|페루|브라질|아르헨티나|멕시코|usa|canada|australia|new zealand/i.test(combined)) {
      return {
        isImported: true,
        regionLabel: '해외 청정 산지',
        originPrompt: `Wide sunlit sustainable organic agricultural fields and clean modern countryside landscape under crisp natural daylight. ${noKoreanTraditionalProps}`
      };
    }
    if (/일본|북해도|홋카이도|japan/i.test(combined)) {
      return {
        isImported: true,
        regionLabel: '일본',
        originPrompt: `Clean sunlit Japanese countryside organic farm landscape in gentle morning light. ${noKoreanTraditionalProps}`
      };
    }
    return {
      isImported: false,
      regionLabel: '한국',
      originPrompt: isTraditionalKoreanFerment
        ? 'Serene scenic Korean countryside farm and sunlit green mountains in golden morning light representing clean authentic local origin.'
        : 'Serene scenic Korean countryside farm fields and sunlit green mountains in golden morning light representing clean local origin. Strictly NO stone mill (맷돌) or clay crocks (항아리) unless directly relevant to the product.'
    };
  }

  function isCookingOilOrPantryIngredient(productName, category = '') {
    const src = `${productName || ''} ${category || ''}`;
    return /콩기름|대두유|식용유|올리브유|올리브오일|아보카도유|아보카도오일|포도씨유|카놀라유|해바라기유|유채유|현미유|코코넛오일|오일|부침가루|튀김가루|밀가루/.test(src);
  }

  function buildHighGradeSectionEnglishPrompt(secKey, productName, category, koreanPrompt) {
    const subj = translateDetailSubjectToEnglish(productName, category);
    const originCtx = detectOriginVisualContext(
      productName,
      `${state.productBrand || ''} ${state.notes || ''} ${state.sections?.origin?.title || ''} ${state.sections?.origin?.body || ''} ${koreanPrompt || ''}`
    );
    const isCookingOil = isCookingOilOrPantryIngredient(productName, category);
    const stylePrefix = originCtx.isImported
      ? 'High-end modern commercial food magazine editorial photography (clean contemporary kitchen & European organic aesthetic), shot on 50mm DSLR lens, crisp authentic texture, natural window daylight.'
      : 'High-end Korean commercial food magazine editorial photography, shot on 50mm DSLR lens, crisp authentic texture, natural window daylight.';
    const extraCleanRules = isCookingOil
      ? ' COOKING OIL REALISM RULES: A cooking oil bottle belongs ONLY on a clean kitchen prep counter or beside a stovetop/cutting board — NEVER standing upright in the middle of a dining table next to rice bowls, soup, and people eating with chopsticks! NEVER put raw dry soybeans in eating bowls, NEVER show tofu blocks unless the recipe is specifically pan-fried tofu, and NEVER show a Korean stone mill (맷돌) or clay jar (항아리).'
      : '';
    const baseStyle = `${stylePrefix}${extraCleanRules} STRICT PHYSICS & CLEANLINESS RULES: Every bottle, cup, pitcher, bowl, and utensil MUST rest solidly flat on the surface (ZERO floating objects, ZERO self-pouring bottles or pitchers in mid-air without a visible human hand holding them). ZERO unrelated English-labeled jars, ZERO generic blank bottles, ZERO added text overlays, ZERO watermarks.`;

    const roleMap = isCookingOil
      ? {
          hero: `Hero studio culinary photography of ${subj} resting neatly on a bright clean modern stone or light oak kitchen counter with subtle culinary prep accents and soft natural morning sunlight.`,
          problem: `Bright clean modern home kitchen prep counter beside a stovetop showing fresh seasonal vegetables and cooking ingredients prepped on a wooden cutting board with ${subj} neatly placed on the kitchen counter.`,
          checkpoints: `Editorial macro close-up quality showcase of ${subj} highlighting pure golden translucent oil clarity in a clean modern kitchen setting on minimalist light stone surface.`,
          freshness: `Ultra-detailed appetizing studio macro close-up of pure glistening golden ${subj} in a small clear glass prep bowl or gently drizzled by a visible human hand holding the bottle into a clean skillet.`,
          origin: `${originCtx.originPrompt} Clean modern organic raw ingredient harvest ambiance. STRICTLY ZERO product bottles, ZERO jars, ZERO text labels anywhere in the landscape.`,
          recipe: `Mouthwatering modern home kitchen cooking scene: golden crispy pan-fried vegetables, jeon, or home-cooked dish sizzling neatly in a clean frying pan on a sunlit kitchen counter, with ${subj} standing neatly in the kitchen prep zone beside the cutting board.`,
          reviews: `Warm bright sunlit modern home kitchen island and dining spread showcasing freshly pan-cooked golden crispy dishes (crispy savory jeon, golden pan-seared tofu, sautéed seasonal vegetables) beautifully plated on handmade ceramic plates ready to enjoy. STRICTLY ZERO oil bottles, ZERO jars, ZERO product packaging anywhere in the frame — focus 100% on the delicious finished dishes.`,
          delivery: `Clean neat eco-friendly kraft insulated protective parcel box with corrugated bottle cushioning beside ${subj} on a bright clean kitchen counter.`
        }
      : {
          hero: `Hero studio food photography of ${subj} arranged neatly on a warm natural oak wooden table with handmade stoneware and soft morning sunlight.`,
          problem: `Warm authentic home kitchen counter showing ${subj} neatly arranged beside a wooden cutting board, fresh whole ingredients, and stoneware bowls in bright natural morning daylight.`,
          checkpoints: `Editorial macro close-up quality showcase of ${subj}, crisp fresh natural detail on clean minimalist light stone surface.`,
          freshness: `Ultra-detailed appetizing macro close-up highlighting peak freshness, pure clarity, and natural glistening texture of ${subj}.`,
          origin: `${originCtx.originPrompt} Clean authentic origin showcase. STRICTLY ZERO product bottles, ZERO jars, ZERO text labels anywhere in the landscape.`,
          recipe: `Mouthwatering freshly prepared home dish or refreshing drink made with ${subj} served neatly on a warm oak dining table with ceramic stoneware and subtle garnishes.`,
          reviews: `Warm inviting family dining table spread featuring freshly prepared dishes and drinks with ${subj} in a cozy sunlit home dining room.`,
          delivery: `Clean neat eco-friendly kraft insulated fresh food parcel box with protective paper cushioning beside ${subj} on a bright clean wooden kitchen table.`
        };
    const roleCue = roleMap[secKey] || roleMap.hero;
    const sanitizedKoHint = originCtx.isImported
      ? String(koreanPrompt || '').replace(/한국\s*농촌|한옥|장독대|항아리|맷돌/g, '청정 유기농 산지').slice(0, 140)
      : String(koreanPrompt || '').slice(0, 140);
    const extraHint = sanitizedKoHint ? ` Scene context: ${sanitizedKoHint}.` : '';
    return `${roleCue}${extraHint} ${baseStyle}`;
  }

  async function callOpenAiPhotoGen(openaiKey, prompt, aspectRatio = '4:3', secKey = 'hero') {
    const engPrompt = buildHighGradeSectionEnglishPrompt(secKey, state.productName, state.category, prompt);
    const models = ['gpt-image-2.5-flare', 'gpt-image-2', 'gpt-image-1'];
    let lastErr = '';
    for (const model of models) {
      const res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${openaiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          prompt: engPrompt,
          size: '1536x1024',
          quality: 'medium'
        })
      });
      const txt = await res.text().catch(() => '');
      if (!res.ok) {
        let msg = `HTTP ${res.status}`;
        try { msg = `HTTP ${res.status} (${JSON.parse(txt)?.error?.message?.slice(0, 120) || ''})`; } catch {}
        lastErr = `${model}: ${msg}`;
        if (res.status === 429 && /no credits remaining|insufficient_quota|billing/i.test(txt)) {
          const e = new Error('OpenAI API 크레딧 잔액이 소진되었습니다 (https://platform.openai.com/settings/organization/billing/overview 에서 충전 필요).');
          e.code = 'CREDITS_DEPLETED';
          throw e;
        }
        if (res.status === 401) {
          const e = new Error('OpenAI API 키가 올바르지 않습니다. 좌측 [AI API 키 설정]에서 다시 확인해 주세요.');
          e.code = 'AUTH_FAILED';
          throw e;
        }
        continue;
      }
      const data = JSON.parse(txt);
      const b64 = data?.data?.[0]?.b64_json;
      if (b64) {
        const rawUrl = `data:image/png;base64,${b64}`;
        return await fitPhotoToDetailSpec(rawUrl, aspectRatio);
      }
    }
    throw new Error(lastErr || 'OpenAI 고화질 이미지 생성 실패');
  }

  /* ── Border/Letterbox Detection, Auto-Trim, Cutout (누끼) & Background Composite ── */
  function detectAndTrimBorders(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        try {
          const sampleScale = Math.min(1, 360 / Math.max(w, h));
          const sw = Math.max(20, Math.round(w * sampleScale));
          const sh = Math.max(20, Math.round(h * sampleScale));
          const c = document.createElement('canvas');
          c.width = sw;
          c.height = sh;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, sw, sh);
          const data = ctx.getImageData(0, 0, sw, sh).data;

          const isDarkOrFlatCol = x => {
            let darkCount = 0;
            let flatCount = 0;
            const r0 = data[x * 4], g0 = data[x * 4 + 1], b0 = data[x * 4 + 2];
            for (let y = 0; y < sh; y++) {
              const i = (y * sw + x) * 4;
              const r = data[i], g = data[i + 1], b = data[i + 2];
              if (r < 30 && g < 30 && b < 30) darkCount++;
              if (Math.abs(r - r0) + Math.abs(g - g0) + Math.abs(b - b0) < 18) flatCount++;
            }
            const isNearBlack = (r0 < 30 && g0 < 30 && b0 < 30) || (r0 > 248 && g0 > 248 && b0 > 248);
            return darkCount / sh > 0.88 || (isNearBlack && flatCount / sh > 0.96);
          };

          const isDarkOrFlatRow = y => {
            let darkCount = 0;
            let flatCount = 0;
            const r0 = data[y * sw * 4], g0 = data[y * sw * 4 + 1], b0 = data[y * sw * 4 + 2];
            for (let x = 0; x < sw; x++) {
              const i = (y * sw + x) * 4;
              const r = data[i], g = data[i + 1], b = data[i + 2];
              if (r < 30 && g < 30 && b < 30) darkCount++;
              if (Math.abs(r - r0) + Math.abs(g - g0) + Math.abs(b - b0) < 18) flatCount++;
            }
            const isNearBlack = (r0 < 30 && g0 < 30 && b0 < 30) || (r0 > 248 && g0 > 248 && b0 > 248);
            return darkCount / sw > 0.88 || (isNearBlack && flatCount / sw > 0.96);
          };

          const maxTrimX = Math.floor(sw * 0.38);
          const maxTrimY = Math.floor(sh * 0.38);
          let left = 0, right = sw - 1, top = 0, bottom = sh - 1;

          while (left < maxTrimX && isDarkOrFlatCol(left)) left++;
          while (right > sw - 1 - maxTrimX && isDarkOrFlatCol(right)) right--;
          while (top < maxTrimY && isDarkOrFlatRow(top)) top++;
          while (bottom > sh - 1 - maxTrimY && isDarkOrFlatRow(bottom)) bottom--;

          const trimRatioX = (left + (sw - 1 - right)) / sw;
          const trimRatioY = (top + (sh - 1 - bottom)) / sh;
          const hasBorders = trimRatioX > 0.03 || trimRatioY > 0.03;

          if (!hasBorders) {
            resolve({ hasBorders: false, trimmedDataUrl: src, origW: w, origH: h, trimW: w, trimH: h });
            return;
          }

          const sx = Math.round(left / sampleScale);
          const sy = Math.round(top / sampleScale);
          const cropW = Math.max(40, Math.round((right - left + 1) / sampleScale));
          const cropH = Math.max(40, Math.round((bottom - top + 1) / sampleScale));

          const out = document.createElement('canvas');
          out.width = cropW;
          out.height = cropH;
          out.getContext('2d').drawImage(img, sx, sy, cropW, cropH, 0, 0, cropW, cropH);
          resolve({
            hasBorders: true,
            trimmedDataUrl: out.toDataURL('image/jpeg', 0.9),
            origW: w,
            origH: h,
            trimW: cropW,
            trimH: cropH
          });
        } catch {
          resolve({ hasBorders: false, trimmedDataUrl: src, origW: w, origH: h, trimW: w, trimH: h });
        }
      };
      img.onerror = () => resolve({ hasBorders: false, trimmedDataUrl: src, origW: 0, origH: 0, trimW: 0, trimH: 0 });
      img.src = src;
    });
  }

  function renderLocalCutoutStudioComposite(trimmedSrc, aspectRatio, palette) {
    const spec = ASPECT_SPECS[aspectRatio] || ASPECT_SPECS['4:3'];
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('이미지 로드 실패'));
      img.onload = () => {
        const W = spec.w;
        const H = spec.h;

        // 1. Create cutout canvas with edge-seeded flood-fill background removal (누끼)
        const cw = Math.min(720, img.naturalWidth || img.width);
        const ch = Math.round(((img.naturalHeight || img.height) / Math.max(1, img.naturalWidth || img.width)) * cw);
        const cutCanvas = document.createElement('canvas');
        cutCanvas.width = cw;
        cutCanvas.height = ch;
        const cctx = cutCanvas.getContext('2d');
        cctx.drawImage(img, 0, 0, cw, ch);

        try {
          const imgData = cctx.getImageData(0, 0, cw, ch);
          const d = imgData.data;

          // Sample average outer edge background color (top-left, top-right, top-center)
          const samples = [
            0,
            (cw - 1) * 4,
            Math.floor(cw / 2) * 4,
            Math.floor(ch * 0.25) * cw * 4,
            (Math.floor(ch * 0.25) * cw + cw - 1) * 4
          ];
          let bgR = 0, bgG = 0, bgB = 0;
          for (const idx of samples) { bgR += d[idx]; bgG += d[idx + 1]; bgB += d[idx + 2]; }
          bgR /= samples.length; bgG /= samples.length; bgB /= samples.length;

          // BFS flood-fill from image border for clean exterior background removal
          const visited = new Uint8Array(cw * ch);
          const alphaMask = new Uint8Array(cw * ch).fill(255);
          const queue = new Int32Array(cw * ch);
          let head = 0, tail = 0;

          const tol = 46;
          const isBgPixel = pIdx => {
            const o = pIdx * 4;
            const dist = Math.hypot(d[o] - bgR, d[o + 1] - bgG, d[o + 2] - bgB);
            return dist < tol;
          };

          for (let x = 0; x < cw; x++) {
            const topI = x;
            const botI = (ch - 1) * cw + x;
            if (!visited[topI] && isBgPixel(topI)) { visited[topI] = 1; queue[tail++] = topI; }
            if (!visited[botI] && isBgPixel(botI)) { visited[botI] = 1; queue[tail++] = botI; }
          }
          for (let y = 0; y < ch; y++) {
            const lI = y * cw;
            const rI = y * cw + (cw - 1);
            if (!visited[lI] && isBgPixel(lI)) { visited[lI] = 1; queue[tail++] = lI; }
            if (!visited[rI] && isBgPixel(rI)) { visited[rI] = 1; queue[tail++] = rI; }
          }

          while (head < tail) {
            const p = queue[head++];
            alphaMask[p] = 0;
            const px = p % cw;
            const py = (p - px) / cw;
            const neighbors = [];
            if (px > 0) neighbors.push(p - 1);
            if (px < cw - 1) neighbors.push(p + 1);
            if (py > 0) neighbors.push(p - cw);
            if (py < ch - 1) neighbors.push(p + cw);
            for (const n of neighbors) {
              if (!visited[n] && isBgPixel(n)) {
                visited[n] = 1;
                queue[tail++] = n;
              }
            }
          }

          // Soften edge alpha (1px feather)
          for (let y = 1; y < ch - 1; y++) {
            for (let x = 1; x < cw - 1; x++) {
              const p = y * cw + x;
              if (alphaMask[p] === 255) {
                const bgNeighbors =
                  (alphaMask[p - 1] === 0 ? 1 : 0) +
                  (alphaMask[p + 1] === 0 ? 1 : 0) +
                  (alphaMask[p - cw] === 0 ? 1 : 0) +
                  (alphaMask[p + cw] === 0 ? 1 : 0);
                if (bgNeighbors >= 2) d[p * 4 + 3] = 140;
              } else {
                d[p * 4 + 3] = 0;
              }
            }
          }
          cctx.putImageData(imgData, 0, 0);
        } catch {
          // If tainted, keep full trimmed photo cleanly
        }

        // 2. Paint harmonious warm studio food backdrop matching Ruah F&B aesthetic
        const out = document.createElement('canvas');
        out.width = W;
        out.height = H;
        const ctx = out.getContext('2d');

        // Upper soft warm sunlit studio wall
        const wallGrad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
        wallGrad.addColorStop(0, '#F5F2EB');
        wallGrad.addColorStop(1, '#E8E3D8');
        ctx.fillStyle = wallGrad;
        ctx.fillRect(0, 0, W, H * 0.72);

        // Soft warm daylight glow
        const glow = ctx.createRadialGradient(W * 0.25, H * 0.15, 20, W * 0.35, H * 0.35, W * 0.75);
        glow.addColorStop(0, 'rgba(255, 252, 244, 0.78)');
        glow.addColorStop(1, 'rgba(255, 252, 244, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        // Lower warm wooden/linen tabletop surface
        const tableY = Math.round(H * 0.68);
        const tableGrad = ctx.createLinearGradient(0, tableY, 0, H);
        tableGrad.addColorStop(0, '#DDD2C0');
        tableGrad.addColorStop(0.18, '#D2C3AC');
        tableGrad.addColorStop(1, '#BFA98D');
        ctx.fillStyle = tableGrad;
        ctx.fillRect(0, tableY, W, H - tableY);

        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(0, tableY, W, 2);

        // 3. Place product cutout nicely centered with natural studio contact shadow
        const padX = W * 0.12;
        const padY = H * 0.08;
        const availW = W - padX * 2;
        const availH = H - padY * 2;
        const fitScale = Math.min(availW / cw, availH / ch);
        const dw = Math.round(cw * fitScale);
        const dh = Math.round(ch * fitScale);
        const dx = Math.round((W - dw) / 2);
        const dy = Math.round((H - dh) / 2 + H * 0.02);

        // Contact shadow beneath product
        ctx.save();
        const shGrad = ctx.createRadialGradient(W / 2, dy + dh - 8, dw * 0.08, W / 2, dy + dh - 8, dw * 0.48);
        shGrad.addColorStop(0, 'rgba(42, 34, 24, 0.32)');
        shGrad.addColorStop(0.6, 'rgba(42, 34, 24, 0.12)');
        shGrad.addColorStop(1, 'rgba(42, 34, 24, 0)');
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(W / 2, dy + dh - 8, dw * 0.46, Math.max(16, dh * 0.06), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Draw product cutout with gentle drop shadow
        ctx.save();
        ctx.shadowColor = 'rgba(35, 28, 20, 0.16)';
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 10;
        ctx.drawImage(cutCanvas, dx, dy, dw, dh);
        ctx.restore();

        resolve(out.toDataURL('image/jpeg', 0.88));
      };
      img.src = trimmedSrc;
    });
  }

  async function composeUploadedProductImage(imgObj, silent = false) {
    if (!imgObj) return false;
    const secKey = imgObj.slot && SECTION_META[imgObj.slot] ? imgObj.slot : 'hero';
    const aspectRatio = state.sections[secKey]?.aspectRatio || SECTION_META[secKey].defaultRatio || '4:3';
    const spec = ASPECT_SPECS[aspectRatio] || ASPECT_SPECS['4:3'];
    const cleanName = (state.productName || '프리미엄 한국 식품').replace(/\[[^\]]*\]/g, '').trim();

    if (!imgObj.originalSrc) imgObj.originalSrc = imgObj.src;

    // Step 1: Trim black bars / screenshot letterbox margins from the original photo
    const trimInfo = await detectAndTrimBorders(imgObj.originalSrc);
    const trimmedSrc = trimInfo.trimmedDataUrl;
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();

    hideGenError();
    let resultUrl = '';
    let usedAiStudio = false;
    let aiModelLabel = '';

    // 1순위: OpenRouter 상세 디자인 에이전트(Nano Banana 2.1 / OpenAI Image 2) Image-to-Image 자연 스튜디오 실사 합성!
    // 실제 제품 형태·라벨·한글 표기를 그대로 유지하면서 어색한 누끼 사각형 테두리를 완전히 없애고
    // 고급 한국 식품 상세페이지 화보 배경(자연광·원목 테이블·관련 원재료 소품)에 자연스럽게 합성합니다.
    if (orKey && window.RuahAiRouter?.callOpenRouterImage) {
      try {
        const nameLower = `${cleanName} ${state.category || ''}`.toLowerCase();
        let propsHint = 'warm sunlit natural oak wood Korean kitchen table, artisan ceramic bowls, soft morning window sunlight, natural linen cloth, gentle contact shadows';
        if (/식초|매실|청|액기스|즙|음료|차|꿀|오일|기름|참기름|들기름|간장/.test(nameLower)) {
          propsHint = 'warm sunlit natural oak wood Korean kitchen table, fresh matching whole ripe fruits/ingredients with leaves resting naturally beside the bottle, a small clear glass cup and handmade ceramic dish resting flat on the wooden table, soft morning sunlight through sheer window curtains';
        } else if (/땅콩|견과|아몬드|호두|잣|밤|고구마|감자/.test(nameLower)) {
          propsHint = 'warm rustic wooden table with handmade Korean stoneware bowls filled with fresh roasted nuts/produce, woven linen cloth, golden afternoon sunlit kitchen';
        } else if (/과일|사과|배|귤|딸기|포도|복숭아|참외|수박|블루베리|토마토/.test(nameLower)) {
          propsHint = 'bright sunlit Korean orchard wooden table, fresh whole and sliced seasonal fruit with morning dew droplets and green leaves, rustic linen napkin';
        } else if (/김치|반찬|장아찌|젓갈|된장|고추장|두부|나물|채소/.test(nameLower)) {
          propsHint = 'warm modern Korean dining table with traditional buncheong ceramic side dishes, natural stoneware bowls, wooden chopsticks, sunlit clean kitchen';
        } else if (/고기|한우|돼지|삼겹|닭|계란|유정란|달걀|수산|생선|전복|새우|오징어|미역|김/.test(nameLower)) {
          propsHint = 'clean premium culinary marble and walnut wood kitchen counter, fresh herbs and natural cooking ingredients, soft editorial food studio daylight';
        }
        const compositePrompt = [
          `Create a high-end commercial Korean food e-commerce hero studio photograph featuring the exact product shown in the reference image ("${cleanName}").`,
          'CRITICAL FIDELITY & PHYSICS RULES:',
          '- Preserve the exact product bottle/package shape, cap, color, illustration, and Korean label design from the reference photo faithfully and naturally.',
          '- Completely remove any white background, rectangular box edge, gray studio border, or flat cutout frame from the input photo.',
          `- Seamlessly place the real product onto a ${propsHint}.`,
          '- STRICT PHYSICAL REALISM: Every bottle, glass, pitcher, bowl, and prop MUST rest solidly and naturally flat on the wooden table surface. NEVER show floating objects or liquid pouring from a floating pitcher/bottle without a visible human hand holding it.',
          '- Natural realistic lighting, authentic contact shadow on the table surface, shallow depth of field (f/2.0), crisp commercial photography, editorial Korean food brand aesthetic.',
          '- Strictly NO added promotional text, NO unrelated English-labeled jars, NO badges, NO watermarks, NO collage frames.'
        ].join('\n');

        const orImg = await window.RuahAiRouter.callOpenRouterImage('detail_designer', {
          prompt: compositePrompt,
          aspectRatio,
          referenceImageDataUrl: trimmedSrc
        });
        resultUrl = await fitPhotoToDetailSpec(orImg.dataUrl, aspectRatio);
        usedAiStudio = true;
        aiModelLabel = orImg.label || 'Nano Banana 2.1';
      } catch (err) {
        console.warn('[composeUploadedProductImage] OpenRouter AI studio composite fallback:', err?.message);
      }
    }

    // Fallback: API 키가 없거나 일시 오류일 때만 로컬 누끼·배경 보정 사용
    if (!resultUrl) {
      resultUrl = await renderLocalCutoutStudioComposite(trimmedSrc, aspectRatio, state.imageAnalysis.palette);
    }

    imgObj.src = resultUrl;
    imgObj.isComposited = true;
    imgObj.needsFit = false;
    imgObj.fitReason = '';
    imgObj.analysis = usedAiStudio
      ? `AI 실사 배경 합성 (${aiModelLabel} · ${spec.w}×${spec.h})`
      : `누끼·배경 보정 (${spec.w}×${spec.h})`;

    if (state.sections[secKey]) {
      state.sections[secKey].imageMode = 'auto';
    }

    renderImages();
    renderPreview();
    renderSectionEditor();
    renderInsights();
    saveDraft(true);

    if (!silent) {
      showToast(
        usedAiStudio
          ? `"${imgObj.name}" 실제 상품에 ${aiModelLabel} 고화질 AI 스튜디오 배경 합성을 완료했습니다 (${spec.w}×${spec.h})!`
          : `"${imgObj.name}" 여백 제거·누끼 추출 및 스튜디오 배경 합성을 완료했습니다 (${spec.w}×${spec.h}).`
      );
    }
    return true;
  }

  /* ── Client-Side Attached Image Analyzer ─────────────────── */
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function suggestSlotFromFilename(name, index, usedSlots) {
    const lower = String(name || '').toLowerCase();
    const rules = [
      { slot: 'hero', re: /대표|메인|썸네일|hero|main|cover/ },
      { slot: 'freshness', re: /단면|노른자|신선|속|질감|클로즈|yolk|fresh|detail/ },
      { slot: 'recipe', re: /요리|조리|레시피|플레이팅|반찬|식탁|떡국|recipe|cook|dish/ },
      { slot: 'origin', re: /산지|농장|밭|들판|자연|생산|공정|선별|인증|farm|origin|haccp/ },
      { slot: 'delivery', re: /포장|박스|택배|에어캡|보관|배송|box|pack|delivery/ },
      { slot: 'reviews', re: /후기|리뷰|구성|패키지|옵션|review|set/ },
      { slot: 'problem', re: /비교|고민|전후|before|compare/ }
    ];
    for (const r of rules) {
      if (r.re.test(lower) && !usedSlots.has(r.slot)) return r.slot;
    }
    const fallbackOrder = ['hero', 'freshness', 'recipe', 'origin', 'delivery', 'reviews', 'problem', 'checkpoints'];
    return fallbackOrder.find(s => !usedSlots.has(s)) || fallbackOrder[index % fallbackOrder.length];
  }

  function inspectSingleImage(imgObj) {
    return new Promise(async resolve => {
      const borderCheck = await detectAndTrimBorders(imgObj.src);
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const ratio = w / Math.max(1, h);
        const orient = ratio > 1.2 ? '가로형 와이드' : (ratio < 0.85 ? '세로형' : '정방형');
        let hex = '#335337';
        let mood = '자연광 식품 톤';
        try {
          const c = document.createElement('canvas');
          c.width = 24; c.height = 24;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 24, 24);
          const pixels = ctx.getImageData(0, 0, 24, 24).data;
          let r = 0, g = 0, b = 0, count = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; count++;
          }
          r /= count; g /= count; b /= count;
          hex = rgbToHex(r, g, b);
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          if (r > b + 28 && g > b + 12) mood = '따뜻한 식욕 자극 톤';
          else if (g > r + 10 && g > b + 10) mood = '신선한 친환경 그린 톤';
          else if (luma > 185) mood = '밝은 스튜디오 톤';
          else if (luma < 85) mood = '깊은 프리미엄 톤';
          else mood = '균형 잡힌 내추럴 톤';
        } catch {
          if (/노른자|요리|조리|yolk/.test(imgObj.name)) {
            hex = '#D69A3A'; mood = '따뜻한 골드 식품 톤';
          } else {
            hex = '#4A6B4D'; mood = '자연광 친환경 톤';
          }
        }
        resolve({ hex, mood, orient, width: w, height: h, ratio, hasBorders: borderCheck.hasBorders });
      };
      img.onerror = () => resolve({ hex: '#335337', mood: '내추럴 식품 톤', orient: '표준 구도', width: 0, height: 0, ratio: 1.33, hasBorders: false });
      img.src = imgObj.src;
    });
  }

  async function analyzeAttachedImages(autoAssignSlots = false) {
    const relevant = getRelevantUploadedImages();
    if (!relevant.length) {
      state.imageAnalysis = {
        summary: '현재 상품에 맞는 첨부 이미지가 없습니다. 상품 사진을 올리거나, 우측에서 Gemini로 860px 규격 상품·레시피·자연 실사 이미지를 바로 생성하세요.',
        palette: ['#335337', '#00696B', '#A34818', '#EFF5ED'],
        badges: ['실사 생성 준비', '860px 상세 규격']
      };
      return;
    }

    const usedSlots = new Set();
    const palettes = [];
    const moods = new Set();
    let mismatchCount = 0;

    for (let i = 0; i < relevant.length; i++) {
      const item = relevant[i];
      const info = await inspectSingleImage(item);
      if (item.source === 'serper_auto' || /^자동선별_/.test(String(item.name || ''))) {
        item.slot = 'hero';
      } else if (autoAssignSlots || !item.slot || !SECTION_META[item.slot]) {
        item.slot = suggestSlotFromFilename(item.name, i, usedSlots);
      }
      usedSlots.add(item.slot);

      const targetRatioKey = state.sections[item.slot]?.aspectRatio || SECTION_META[item.slot]?.defaultRatio || '4:3';
      const targetSpec = ASPECT_SPECS[targetRatioKey] || ASPECT_SPECS['4:3'];
      const targetRatio = targetSpec.w / targetSpec.h;
      const ratioDiff = Math.abs(info.ratio - targetRatio) / targetRatio;

      if (!item.isComposited && (info.hasBorders || ratioDiff > 0.12)) {
        item.needsFit = true;
        item.fitReason = info.hasBorders ? '여백·테두리 감지' : `규격 불일치 (${targetRatioKey} 권장)`;
        mismatchCount++;
      } else {
        item.needsFit = false;
        item.fitReason = '';
      }

      if (!item.isComposited) {
        item.analysis = `${info.orient} · ${info.mood}`;
      }
      palettes.push(info.hex);
      moods.add(info.mood);
    }

    const assignedNames = [...usedSlots]
      .filter(s => SECTION_META[s])
      .map(s => `[${SECTION_META[s].num} ${SECTION_META[s].name}]`);
    const missingCount = DEFAULT_SECTION_ORDER.filter(k => SECTION_META[k].needsImage && !resolveSectionImage(k)).length;

    state.imageAnalysis = {
      summary: `첨부 이미지 ${relevant.length}장 분석 완료(${[...moods].slice(0, 2).join(', ')}). ${assignedNames.join(' · ')}에 배치되었으며${mismatchCount > 0 ? `, 규격/여백 보정이 필요한 ${mismatchCount}장은 [누끼·배경 합성]으로 상품에 어울리는 배경과 자연스럽게 합칠 수 있습니다.` : missingCount > 0 ? `, 부족한 ${missingCount}개 섹션의 상품·레시피·자연 실사 이미지를 자동 생성할 수 있습니다.` : ', 모든 주요 섹션에 860px 규격 이미지가 준비되었습니다.'}`,
      palette: [...new Set([...palettes, '#335337', '#00696B', '#EFF5ED'])].slice(0, 4),
      badges: [
        [...moods][0] || '내추럴 식품 톤',
        mismatchCount > 0 ? `규격·여백 보정 권장 ${mismatchCount}장` : `${relevant.length}장 규격 적합`,
        '860px 상세 규격'
      ]
    };
  }

  /* ── Smart 8-Section Builder (Pure Photorealistic Prompts!) ─ */
  function buildSmart8Sections(clearPreviousGenerated = false) {
    const rawName = (state.productName || '').trim() || '밥상충전소 추천 상품';
    const cleanName = rawName.replace(/\[[^\]]*\]/g, '').trim() || rawName;
    const bracketMatch = rawName.match(/\[([^\]]+)\]/);
    const badgeHighlight = bracketMatch ? bracketMatch[1].trim() : '';
    const notes = (state.notes || '').trim();
    const category = state.category || '계란류 · 친환경관';
    const tone = state.tone || 'eco';

    const tonePresets = {
      eco: {
        eyebrow: '산지에서 식탁까지 · 밥상충전소 선별',
        titlePrefix: '매일의 식탁을 채우는 정직한 선택',
        subSuffix: '원재료부터 포장까지 깐깐하게 선별해 가장 신선한 상태로 보내드립니다.'
      },
      premium: {
        eyebrow: 'PREMIUM GIFT · 밥상충전소 큐레이션',
        titlePrefix: '소중한 분께 전하는 품격 있는 미식',
        subSuffix: '엄선된 상위 등급 원물과 정갈한 패키징으로 선물하기 좋은 구성을 완성했습니다.'
      },
      deal: {
        eyebrow: '산지직송 특가 · 한정 수량 혜택',
        titlePrefix: '유통 거품 없이 산지에서 바로 만나는',
        subSuffix: '중간 마진을 줄여 합리적인 가격과 최상의 신선도를 동시에 챙겼습니다.'
      }
    };
    const preset = tonePresets[tone] || tonePresets.eco;
    const nameOnly = `${rawName} ${notes}`.toLowerCase();
    const isEgg = isEggProductName(rawName);
    const effectiveCategory = !isEgg && category === DEFAULT_SAMPLE_CATEGORY
      ? inferCategoryFromProductName(rawName)
      : category;

    // Derive clean product-specific fallback keywords from the actual product name
    const nameTokens = cleanName
      .replace(/\d+(?:\.\d+)?\s*(g|kg|ml|l|구|팩|봉|개입|입|세트|박스)/gi, ' ')
      .split(/[\s,·/|]+/)
      .map(s => s.trim())
      .filter(s => s.length >= 2 && s.length <= 12);
    const shortProduct = nameTokens.slice(-2).join('') || cleanName.replace(/\s+/g, '').slice(0, 12);

    const originMeta = detectOriginVisualContext(cleanName, `${state.productBrand || ''} ${notes}`);
    const isOilItem = isCookingOilOrPantryIngredient(cleanName, category);
    // Pure Photographic Prompts (Product / Ingredients / Nature / Recipe / Table / Packaging)
    let photoPrompts = {
      hero: `따뜻한 자연광이 드는 밝은 주방 조리대 위 정갈하게 놓인 ${cleanName} 대표 상품 실물 화보 사진, 고급 프리미엄 식료품 스튜디오 촬영`,
      problem: isOilItem
        ? `깨끗하고 현대적인 가정 주방 조리대 위 신선한 채소·요리 재료와 프라이팬 옆에 정갈하게 준비된 ${cleanName} 조리 준비 자연광 사진`
        : `깨끗하고 정돈된 가정 주방 원목 조리대 위 신선한 ${cleanName} 원재료가 준비된 밝은 자연광 라이프스타일 사진`,
      checkpoints: isOilItem
        ? `맑고 투명한 황금빛 ${cleanName}의 깨끗한 오일 질감과 세련된 주방 조리대 자연광 클로즈업 화보 사진`
        : `신선한 ${cleanName}과 깨끗한 천연 원재료, 린넨 매트가 조화롭게 놓인 와이드 자연광 푸드 화보 사진`,
      freshness: isOilItem
        ? `햇살 아래 맑고 깨끗하게 빛나는 황금빛 ${cleanName}의 순수한 질감과 투명함을 보여주는 초근접 매크로 스튜디오 사진`
        : `${cleanName} 본연의 신선한 색감과 고운 입자·단면 질감이 생생하게 보이는 초근접 매크로 푸드 사진, 부드러운 자연광`,
      origin: originMeta.isImported
        ? `${cleanName}의 원재료가 자라는 맑은 아침 햇살 아래 넓게 펼쳐진 ${originMeta.regionLabel} 청정 유기농 농장 들녘 풍경 사진 (한옥·맷돌·항아리 제외)`
        : `${cleanName}의 원재료가 자라는 맑은 아침 햇살과 안개가 낀 청정 한국 농촌 들녘과 푸른 자연 산지 풍경 사진`,
      recipe: isOilItem
        ? `밝은 가정 주방 가스레인지·조리대 위 프라이팬에서 노릇하고 바삭하게 구워지는 부침·볶음 요리와 조리대 옆 ${cleanName} 자연광 홈쿡 사진`
        : `${cleanName}을 활용해 정성스럽게 요리한 먹음직스러운 집밥·홈쿡 완성 요리 플레이팅 사진, 도자기 그릇과 원목 식탁`,
      reviews: isOilItem
        ? `햇살 좋은 현대적 주방 아일랜드 위 노릇하고 바삭하게 완성된 전·볶음·구이 집밥 요리 플레이팅 사진 (오일 병·패키지 전혀 넣지 말고 완성 요리만 촬영)`
        : `온 가족이 함께 즐기는 밝고 따뜻한 가정 식탁 위에 차려진 ${cleanName} 활용 요리와 정갈한 상차림 라이프스타일 사진`,
      delivery: `깨끗한 친환경 택배 박스 안에 병 전용 완충재와 깔끔한 패키지로 정갈하게 포장된 ${cleanName} 안심 배송 연출 스튜디오 사진`
    };

    let certTitle = `${cleanName} 원산지 · 품질 안전 기준`;
    let certBody = `${cleanName}의 원재료 원산지 표시, 위생 제조 기준, 안전 보관·포장 포인트를 8개 상세 섹션에 구조화했습니다.`;
    let keywords = [
      shortProduct,
      ...nameTokens.slice(0, 2).map(t => `${t}추천`),
      '밥상충전소',
      '친환경먹거리',
      '안심배송'
    ].filter((v, i, a) => v && a.indexOf(v) === i);
    let pains = [
      `시중에서 고른 ${cleanName}, 원재료와 신선도가 매번 들쭉날쭉해 아쉽다`,
      '원산지와 제조·위생 인증이 투명한지 확인하기 어렵다',
      '온라인 주문 시 배송 중 파손되거나 신선도가 떨어질까 걱정된다'
    ];
    let solution = `밥상충전소는 산지 직거래와 3단계 품질 검수, 전용 안전 포장으로 ${cleanName} 본연의 신선함을 식탁까지 그대로 지켜냅니다.`;
    let checkpoints = [
      { icon: 'verified', color: 'primary', title: badgeHighlight || '엄선된 국내 원물', desc: '깐깐한 품질 선별' },
      { icon: 'health_and_safety', color: 'secondary', title: 'HACCP 위생 관리', desc: '안전한 제조 환경' },
      { icon: 'inventory_2', color: 'tertiary', title: '신선 안전 포장', desc: '산지 직송 배송' }
    ];
    let freshnessTitle = `한 입에 느껴지는 ${cleanName} 본연의 깊은 맛`;
    let freshnessBody = notes
      ? `${notes} 기준에 맞춰 선별한 상품입니다. 원물 고유의 풍미와 식감을 살려 온 가족이 부담 없이 즐길 수 있습니다.`
      : `원물 본연의 신선한 풍미와 식감을 그대로 살렸습니다. 일상 반찬부터 아이 간식, 홈쿡 요리까지 다양하게 활용해 보세요.`;
    let originSteps = [
      { step: 'STEP 01', title: '산지 원물 당일 선별', desc: '최적의 수확·생산 시점에 맞춰 상위 등급 원물만 엄선합니다.' },
      { step: 'STEP 02', title: 'HACCP 위생 품질 검수', desc: '외관·신선도·규격 검사를 거쳐 기준을 통과한 제품만 선별합니다.' },
      { step: 'STEP 03', title: '전용 포장 당일 출고', desc: '신선도를 지키는 전용 완충·밀봉 포장으로 안전하게 발송합니다.' }
    ];
    let recipeTips = [
      { title: `${cleanName} 본연의 맛 살리기`, desc: '과한 양념 없이 기본 조리만으로도 원물 고유의 고소하고 깔끔한 풍미를 느낄 수 있습니다.' },
      { title: '바쁜 평일 5분 집밥 메뉴', desc: '간단한 채소나 기본 육수를 곁들이면 온 가족이 좋아하는 든든한 한 끼가 완성됩니다.' },
      { title: '소분 보관으로 끝까지 신선하게', desc: '1회 분량씩 밀봉 보관하면 마지막까지 처음 받아본 신선한 풍미를 유지할 수 있습니다.' }
    ];
    let reviews = [
      { author: '김*연 님 · 3회 재구매', quote: `${cleanName} 퀄리티가 확실히 달라요. 포장도 꼼꼼해서 매번 믿고 주문합니다.` },
      { author: '이*준 님 · 가족 추천', quote: '원재료가 깨끗해서 아이와 함께 안심하고 먹고 있어요. 재구매 의사 100%입니다.' }
    ];
    let deliveryRows = [
      { label: '원산지 · 인증', value: `${cleanName} 엄선 원물 · 위생 관리 기준 준수` },
      { label: '보관 방법', value: '수령 후 상품 라벨의 보관 기준에 맞춰 서늘하고 건조한 곳(또는 냉장)에 밀봉 보관해 주세요.' },
      { label: '안전 포장', value: '제품 특성에 맞춘 전용 완충재와 꼼꼼한 포장으로 파손 걱정 없이 안전하게 배송합니다.' },
      { label: '출고 안내', value: '평일 오후 2시 이전 결제 건은 당일 순차 출고됩니다. (주말·공휴일 제외)' }
    ];

    // 1. Noodles (국수·우리밀국수·소면·칼국수·우동·파스타) — MUST check BEFORE flour!
    if (/국수|소면|중면|칼국수|우동|라면|파스타|냉면|막국수|쫄면|당면|쌀국수/.test(nameOnly)) {
      certTitle = '유기농 국산 원물 · 저온 숙성 제면 기준';
      certBody = `${cleanName}은 엄선한 원물로 정성껏 숙성·건조해 끓여도 쉽게 불지 않고 쫄깃하고 부드러운 면발 식감을 살린 건강 건면입니다.`;
      keywords = [shortProduct, '우리밀국수추천', '유기농소면', '안불어나는국수', '잔치국수레시피', '비빔국수황금레시피'].filter((v, i, a) => v && a.indexOf(v) === i);
      pains = [
        '일반 소면은 삶고 나서 금방 붇고 뚝뚝 끊어져 식감이 아쉽다',
        '아이와 자주 먹는 국수인데 수입 밀가루나 불필요한 첨가물이 걱정된다',
        '국수 특유의 텁텁한 밀가루 냄새 때문에 먹고 나면 속이 더부룩하다'
      ];
      solution = `밥상충전소가 선별한 ${cleanName}은 깐깐하게 고른 원물과 정직한 제면 공정으로 마지막 한 젓가락까지 탱글하고 속이 편안한 면 요리를 완성합니다.`;
      checkpoints = [
        { icon: 'eco', color: 'primary', title: '유기농 · 국산 원물', desc: '첨가물 없는 정직한 재료' },
        { icon: 'ramen_dining', color: 'secondary', title: '쉽게 불지 않는 찰진 면발', desc: '부드럽고 쫄깃한 식감' },
        { icon: 'inventory_2', color: 'tertiary', title: '파손 방지 안심 포장', desc: '부러짐 최소화 안전 배송' }
      ];
      freshnessTitle = '끝까지 퍼지지 않고 매끄럽게 넘어가는 쫄깃한 면발';
      freshnessBody = '정성껏 반죽하고 천천히 숙성·건조해 면발에 탄력이 살아 있습니다. 끓는 물에 3~4분만 삶아 찬물에 헹구면 텁텁함 없이 구수하고 깔끔한 국수 본연의 풍미를 느낄 수 있습니다.';
      originSteps = [
        { step: 'STEP 01', title: '유기농 국산 원곡 엄선', desc: '청정 자연에서 자란 건강한 원재료만 깐깐하게 선별합니다.' },
        { step: 'STEP 02', title: '저온 숙성 · 정밀 제면', desc: '반죽을 충분히 숙성해 쫄깃한 탄력과 부드러운 목넘김을 살립니다.' },
        { step: 'STEP 03', title: '건조 검수 · 파손 안심 포장', desc: '부러짐 없이 온전한 상태로 받아보실 수 있도록 완충 포장해 출고합니다.' }
      ];
      recipeTips = [
        { title: '구수한 멸치다시마 잔치국수', desc: '끓는 물에 3분 30초 삶아 찬물에 헹군 뒤 진한 멸치 육수에 애호박·김가루·양념장을 올려 즐겨보세요.' },
        { title: '새콤달콤 아삭한 골뱅이·야채 비빔국수', desc: '탱글하게 삶은 면발에 오이·상추와 고추장 양념, 참기름을 버무리면 입맛 살리는 별미가 완성됩니다.' },
        { title: '고소하고 든든한 들기름 막국수·콩국수', desc: '간장 1큰술과 들기름 2큰술, 구운 김가루만 곁들여도 아이부터 어른까지 좋아하는 5분 건강 한 끼가 됩니다.' }
      ];
      reviews = [
        { author: '김*서 님 · 3회 재구매', quote: '국수가 진짜 쫄깃하고 끝까지 잘 안 불어요! 먹고 나도 속이 편해서 아이랑 자주 끓여 먹습니다.' },
        { author: '이*현 님 · 가족 추천', quote: '우리밀 특유의 구수한 향이 살아있고 들기름 국수로 먹으니 정말 깔끔하고 맛있네요. 부러짐 없이 잘 왔어요.' }
      ];
      deliveryRows = [
        { label: '원재료 · 인증', value: `${cleanName} · 엄선 원물 · HACCP 위생 제면` },
        { label: '보관 방법', value: '직사광선과 습기를 피해 서늘하고 통풍이 잘되는 실온에 밀봉 보관해 주세요.' },
        { label: '안전 포장', value: '면 부러짐을 최소화하는 전용 완충재와 단단한 박스로 안전하게 출고합니다.' },
        { label: '출고 안내', value: '평일 오후 2시 이전 주문 시 당일 순차 출고됩니다. (주말·공휴일 제외)' }
      ];
      photoPrompts = {
        hero: `따뜻한 아침 자연광이 비치는 원목 식탁 위 깔끔한 도자기 접시에 가지런히 놓인 ${cleanName} 건면 다발과 황금빛 밀 이삭, 고급 한국 식료품 화보 사진`,
        problem: `깨끗한 한국 가정 주방 원목 조리대 위 끓는 냄비 옆에 준비된 가지런한 ${cleanName} 국수 면발과 채반, 밝은 자연광 홈쿡 라이프스타일 사진`,
        checkpoints: `가지런히 묶인 고운 미색 ${cleanName} 건면과 황금빛 밀 이삭, 깨끗한 린넨 천이 어우러진 와이드 스튜디오 식품 사진`,
        freshness: `방금 삶아 찬물에 헹궈 윤기가 좌르르 흐르는 탱글하고 매끄러운 ${cleanName} 삶은 국수 면발 초근접 매크로 푸드 사진, 부드러운 자연광`,
        origin: `맑은 햇살과 바람 아래 황금빛으로 익어가는 청정 한국 유기농 밀밭과 푸른 산자락 자연 풍경 사진`,
        recipe: `도자기 그릇에 김이 모락모락 나는 따뜻한 멸치 잔치국수 한 그릇, 노란 계란 지단과 애호박 볶음, 구운 김가루, 썬 대파 고명이 올라간 먹음직스러운 한국 집밥 요리 플레이팅 사진`,
        reviews: `햇살 좋은 주말 점심 따뜻한 한국 가정 원목 식탁에 잔치국수와 새콤달콤 비빔국수, 정갈한 반찬이 차려진 행복한 가족 식사 풍경 사진`,
        delivery: `깨끗한 친환경 크라프트 택배 박스 안에 완충재로 꼼꼼히 감싸 부러짐 없이 정갈하게 담긴 프리미엄 건면 국수 패키지 언박싱 스튜디오 사진`
      };
    } else if (/밀가루|백밀가루|통밀가루|박력분|중력분|강력분|부침가루|튀김가루|핫케이크가루|쌀가루|찹쌀가루|미숫가루|곡물가루/.test(nameOnly)) {
      certTitle = '유기농 · 무표백 위생 제분 기준';
      certBody = `${cleanName}은 표백제와 불필요한 첨가물을 넣지 않고 정직하게 제분한 밀가루로, 고운 입자와 담백한 곡물 풍미가 살아 있어 아이 간식·홈베이킹·한식 요리에 안심하고 사용할 수 있습니다.`;
      keywords = ['유기농밀가루', '무표백백밀가루', '국산우리밀', '홈베이킹밀가루', '수제비칼국수', '아이간식재료'];
      pains = [
        '시판 일반 밀가루는 표백제나 방부제, 수입 농약 잔류가 늘 신경 쓰인다',
        '반죽이 뭉치거나 텁텁해 전·수제비·베이킹 식감이 깔끔하게 살지 않는다',
        '아이와 함께 먹을 빵이나 팬케이크를 만들 때 믿을 수 있는 원재료를 찾기 어렵다'
      ];
      solution = `밥상충전소가 선별한 ${cleanName}은 화학 표백 없이 곱게 빻아 뭉침 없이 부드럽게 풀리고, 구웠을 때 고소하고 담백한 밀 본연의 풍미가 살아납니다.`;
      checkpoints = [
        { icon: 'eco', color: 'primary', title: '유기농 · 무표백 원물', desc: '첨가물 없는 정직한 원재료' },
        { icon: 'grain', color: 'secondary', title: '고운 입자 · 찰진 반죽', desc: '한식·베이킹 다용도 활용' },
        { icon: 'inventory_2', color: 'tertiary', title: '습기 차단 안심 포장', desc: '신선함 유지 위생 패키징' }
      ];
      freshnessTitle = '체로 친 듯 곱고 부드러운 입자, 담백한 곡물의 고소함';
      freshnessBody = '불필요한 화학 표백 과정을 거치지 않아 자연스러운 미색을 띠며, 입자가 곱고 균일해 반죽할 때 쉽게 뭉치지 않습니다. 수제비·칼국수부터 팬케이크·쿠키까지 쫀득하고 깔끔한 식감을 완성해 줍니다.';
      originSteps = [
        { step: 'STEP 01', title: '유기농 밀 원곡 엄선', desc: '건강한 토양에서 햇살과 바람을 맞고 자란 깨끗한 유기농 밀 원곡만 선별합니다.' },
        { step: 'STEP 02', title: '저온 정밀 제분 · 이물 선별', desc: '밀 본연의 영양과 구수한 향이 손실되지 않도록 위생 시설에서 곱게 제분합니다.' },
        { step: 'STEP 03', title: '밀봉 위생 포장 · 신속 출고', desc: '습기와 냄새 유입을 막는 밀봉 패키지에 담아 파손 완충 포장으로 발송합니다.' }
      ];
      recipeTips = [
        { title: '겉바속촉 해물파전 · 야채전', desc: '찬물과 1:1 비율로 가볍게 풀어 쪽파·오징어·새우를 넣고 부치면 텁텁함 없이 바삭고소한 전이 완성됩니다.' },
        { title: '쫄깃하고 구수한 손수제비 · 칼국수', desc: '소금 한 꼬집과 미지근한 물로 반죽해 30분 숙성하면 멸치 육수에 끓였을 때 쫀득하고 속이 편안한 한 끼가 됩니다.' },
        { title: '아이 영양 간식 부드러운 팬케이크 · 쿠키', desc: '우유와 버터를 살짝 섞어 약불에서 노릇하게 구우면 자극 없이 담백한 홈베이킹 간식이 뚝딱 완성됩니다.' }
      ];
      reviews = [
        { author: '박*지 님 · 3회 재구매', quote: '입자가 정말 곱고 반죽이 부드럽게 잘 풀려요! 아이랑 주말마다 팬케이크랑 수제비 해 먹는데 속이 훨씬 편해요.' },
        { author: '윤*영 님 · 홈베이킹 추천', quote: '유기농 백밀가루라 믿고 쓰는데 부침개 부치면 바삭함이 다르고 밀가루 특유의 텁텁한 냄새가 전혀 없어요.' }
      ];
      deliveryRows = [
        { label: '원재료 · 인증', value: `${cleanName} · 유기농 원물 · 무표백 위생 제분` },
        { label: '보관 방법', value: '직사광선과 습기를 피해 서늘한 곳에 밀봉 보관하세요. 개봉 후 지퍼백에 담아 냉장·냉동 보관하면 더욱 신선합니다.' },
        { label: '안전 포장', value: '포장 터짐을 방지하는 전용 완충재와 단단한 박스로 안전하게 출고합니다.' },
        { label: '출고 안내', value: '평일 오후 2시 이전 주문 시 당일 순차 출고됩니다. (주말·공휴일 제외)' }
      ];
      photoPrompts = {
        hero: `따뜻한 아침 자연광이 비치는 원목 식탁 위 도자기 그릇에 소복이 담긴 고운 하얀 ${cleanName}과 나무 스푼, 옆에 놓인 황금빛 밀 이삭, 고급 한국 식료품 화보 사진`,
        problem: `깨끗하고 정돈된 한국 가정 주방 원목 조리대 위 체에 곱게 내려지는 유기농 밀가루와 나무 반죽 볼, 밝은 자연광 홈쿡 라이프스타일 사진`,
        checkpoints: `고운 유기농 백밀가루, 황금빛 밀 이삭, 깨끗한 린넨 천과 나무 계량스푼이 조화롭게 놓인 와이드 스튜디오 식품 사진`,
        freshness: `나무 스푼 위로 사르르 쏟아지는 눈처럼 곱고 부드러운 미색 유기농 백밀가루 입자의 초근접 매크로 푸드 사진, 따뜻한 자연광`,
        origin: `맑은 햇살과 바람 아래 황금빛으로 출렁이는 청정 유기농 밀밭과 푸른 산자락이 어우러진 평화로운 자연 농장 풍경 사진`,
        recipe: `따뜻한 원목 식탁 위 뚝배기에 김이 모락모락 나는 쫄깃한 손수제비와 바삭하게 부친 노릇한 해물파전, 부드러운 홈베이킹 팬케이크가 정갈하게 차려진 한국 집밥 요리 플레이팅 사진`,
        reviews: `햇살 좋은 주말 오후 따뜻한 한국 가정 원목 식탁에서 가족이 함께 즐기는 홈베이킹 팬케이크와 따뜻한 수제비 한 상 라이프스타일 사진`,
        delivery: `깨끗한 친환경 크라프트 택배 박스 안에 종이 완충재로 꼼꼼하게 감싸 정갈하게 담긴 프리미엄 곡물·밀가루 패키지 언박싱 스튜디오 사진`
      };
    } else if (/떡볶이|라볶이|떡찌니/.test(nameOnly)) {
      certTitle = '국내산 쌀떡 · HACCP 위생 제조';
      certBody = '국내산 쫄깃한 쌀떡과 정직한 원물 특제 소스, HACCP 인증 시설의 위생 기준과 10분 초간단 조리 포인트를 상세페이지에 자동 반영했습니다.';
      keywords = ['국내산쌀떡볶이', '떡볶이밀키트', '아이간식추천', 'HACCP인증'];
      pains = [
        '시판 떡볶이는 너무 맵고 자극적이어서 아이와 함께 먹기 부담스럽다',
        '끓이면 떡이 금세 퍼지거나 소스가 겉돌아 밍밍해진다',
        '매번 재료 손질하고 양념 비율 맞추기 번거롭다'
      ];
      solution = `밥상충전소가 선별한 ${cleanName}은 쫄깃한 국내산 쌀떡과 깊은 감칠맛의 특제 소스를 담아 물만 붓고 10분 만에 온 가족이 즐기는 건강한 한 그릇을 완성합니다.`;
      checkpoints = [
        { icon: 'eco', color: 'primary', title: '국내산 쫄깃 쌀떡', desc: '퍼지지 않는 탱글한 식감' },
        { icon: 'health_and_safety', color: 'secondary', title: 'HACCP 안심 제조', desc: '온 가족 믿고 먹는 원재료' },
        { icon: 'inventory_2', color: 'tertiary', title: '10분 초간단 밀키트', desc: '물만 부어 실패 없는 조리' }
      ];
      freshnessTitle = '소스가 쏙 배어 쫄깃하고 깊은 감칠맛';
      freshnessBody = '쫄깃한 국내산 쌀떡에 원물 풍미가 살아 있는 특제 소스가 고르게 배어들어, 자극적이지 않으면서도 마지막 한 점까지 자꾸 손이 가는 맛입니다.';
      originSteps = [
        { step: 'STEP 01', title: '엄선된 국내산 원재료 선별', desc: '신선한 국내산 쌀과 정직한 원물 재료를 깐깐하게 선별합니다.' },
        { step: 'STEP 02', title: '황금 비율 특제 소스 배합', desc: '과도한 자극은 줄이고 깊은 감칠맛을 살린 특제 소스로 완성합니다.' },
        { step: 'STEP 03', title: 'HACCP 위생 포장 안심 출고', desc: '위생 인증 시설에서 깔끔하게 밀봉해 안전하게 배송합니다.' }
      ];
      recipeTips = [
        { title: '10분 만에 끝내는 기본 떡볶이', desc: '팬에 물과 소스, 헹군 쌀떡을 넣고 중불에서 5분간 저어가며 졸이면 쫄깃한 한 그릇이 완성됩니다.' },
        { title: '우유·치즈 듬뿍 부드러운 로제 스타일', desc: '거의 다 익었을 때 우유 3큰술과 모짜렐라 치즈를 올리면 아이들이 열광하는 부드러운 별미가 됩니다.' },
        { title: '어묵·삶은 달걀·김말이 분식 한 상', desc: '어묵과 삶은 계란을 더하고 바삭한 튀김을 소스에 찍어 먹으면 집에서도 푸짐한 분식 한 상이 차려집니다.' }
      ];
      reviews = [
        { author: '정*미 님 · 4회 재구매', quote: '맵기만 한 떡볶이가 아니라 원물 감칠맛이 살아있어서 아이도 정말 잘 먹어요! 떡이 끝까지 쫄깃해요.' },
        { author: '최*우 님 · 가족 추천', quote: '물만 넣고 10분이면 뚝딱이라 주말 간식으로 최고예요. 치즈 올려 먹으니 전문점 맛 그대로네요.' }
      ];
      photoPrompts = {
        hero: `따뜻한 자연광이 비치는 원목 식탁 위 도자기 그릇에 김이 모락모락 나는 윤기 흐르는 먹음직스러운 ${cleanName} 떡볶이 요리, 고급 한국 식료품 화보 사진`,
        problem: `깨끗한 현대식 한국 주방 원목 조리대 위 냄비에서 맛있게 끓고 있는 쫄깃한 쌀떡볶이와 신선한 재료들, 밝은 자연광 라이프스타일 사진`,
        checkpoints: `윤기 나는 쫄깃한 쌀떡볶이와 신선한 원재료, 깨끗한 도자기 그릇이 어우러진 와이드 스튜디오 푸드 사진`,
        freshness: `특제 소스가 윤기 있게 코팅된 쫄깃하고 탱글한 쌀떡 한 점을 젓가락으로 들어 올린 초근접 매크로 푸드 사진, 부드러운 자연광`,
        origin: `맑은 햇살 아래 탐스럽게 익은 신선한 국내산 농산물 원재료와 깨끗한 한국 주방 조리 테이블 자연광 사진`,
        recipe: `도자기 팬에 김이 모락모락 나는 ${cleanName} 떡볶이 위에 녹아내리는 모짜렐라 치즈와 삶은 계란, 송송 썬 대파가 올라간 맛있는 한국 집밥 요리 사진`,
        reviews: `따뜻한 햇살이 드는 한국 가정 원목 식탁 위에 정갈하게 차려진 떡볶이와 튀김, 가족이 함께 즐기는 행복한 간식 풍경 사진`,
        delivery: `깔끔한 친환경 무지 크라프트 택배 박스 안에 종이 완충재와 보냉팩으로 정성껏 포장된 신선 식품 배송 언박싱 스튜디오 사진`
      };
    } else if (/떡국|가래떡|햅쌀|쌀떡/.test(nameOnly)) {
      certTitle = '유기농 국내산 햅쌀 · HACCP 위생 제조';
      certBody = '유기농 국내산 햅쌀 100%, 냉장숙성 공법, HACCP 인증 제조 시설의 위생 기준과 쫄깃한 식감 포인트를 상세페이지에 반영했습니다.';
      keywords = ['유기농떡국떡', '국산햅쌀떡', '냉장숙성쫄깃함', 'HACCP인증'];
      pains = [
        '끓이기만 하면 떡이 쉽게 퍼지거나 뚝뚝 끊어져 식감이 아쉽다',
        '아이와 함께 먹는데 수입쌀이나 불필요한 첨가물이 들어갔을까 걱정된다',
        '냉동 보관했다가 해동하면 갈라지고 퍽퍽해진다'
      ];
      solution = `밥상충전소가 선별한 ${cleanName}은 유기농 국내산 햅쌀을 냉장숙성해 끓여도 쉽게 퍼지지 않고 쫀득한 식감이 마지막 한 점까지 살아 있습니다.`;
      checkpoints = [
        { icon: 'eco', color: 'primary', title: '유기농 국내산 햅쌀', desc: '정직한 국내산 원재료' },
        { icon: 'health_and_safety', color: 'secondary', title: 'HACCP 냉장숙성', desc: '쉽게 퍼지지 않는 쫄깃함' },
        { icon: 'inventory_2', color: 'tertiary', title: '신선 안전 포장', desc: '깔끔한 위생 패키징' }
      ];
      freshnessTitle = '끓여도 퍼지지 않는 쫀득하고 매끈한 햅쌀 식감';
      freshnessBody = '갓 도정한 유기농 햅쌀을 곱게 빻아 냉장숙성 공정을 거쳤습니다. 국물에 오래 끓여도 쫄깃한 탄력이 살아 있고 씹을수록 은은한 쌀 본연의 단맛이 퍼집니다.';
      originSteps = [
        { step: 'STEP 01', title: '국내산 유기농 햅쌀 엄선', desc: '맑은 물과 햇살 아래 자란 국내산 유기농 햅쌀만 선별해 도정합니다.' },
        { step: 'STEP 02', title: '전통 찜 · 냉장숙성 절단', desc: '고온 스팀으로 쪄낸 뒤 저온 냉장숙성해 갈라짐 없이 매끈하게 썰어냅니다.' },
        { step: 'STEP 03', title: 'HACCP 위생 포장 출고', desc: '위생 관리 시설에서 신선하게 밀봉해 파손 안심 포장으로 발송합니다.' }
      ];
      recipeTips = [
        { title: '진한 사골 떡국 한 그릇', desc: '찬물에 5분만 살짝 헹군 뒤 끓는 사골 육수에 넣어 3분간 끓이고 지단과 김가루를 올려보세요.' },
        { title: '달콤 짭조름 궁중 떡볶이', desc: '불고기 양념과 버섯·파프리카를 함께 볶으면 아이들도 좋아하는 영양 간식이 완성됩니다.' },
        { title: '바삭 쫀득 떡국떡 구이', desc: '팬에 들기름을 살짝 둘러 노릇하게 구운 뒤 조청이나 꿀을 찍어 먹으면 별미 간식이 됩니다.' }
      ];
      reviews = [
        { author: '정*미 님 · 4회 재구매', quote: '떡국 끓였는데 끝까지 퍼지지 않고 정말 쫀득해요! 유기농 햅쌀이라 아이에게 안심하고 먹입니다.' },
        { author: '최*우 님 · 가족 추천', quote: '잡내 없이 구수한 쌀 향이 살아있고 떡이 서로 붙지 않아 요리하기 편해요. 포장도 깔끔합니다.' }
      ];
      photoPrompts = {
        hero: `따뜻한 아침 자연광이 비치는 원목 식탁 위 도자기 그릇에 정갈하게 담긴 하얗고 윤기 흐르는 어슷 썬 유기농 한국 떡국떡과 옆에 놓인 신선한 벼 이삭, 고급 한국 식료품 화보 사진`,
        problem: `깨끗한 현대식 한국 주방 원목 조리대 위 채반에 담겨 물에 깨끗이 씻은 하얀 떡국떡과 도자기 그릇들, 밝은 자연광 라이프스타일 사진`,
        checkpoints: `윤기 흐르는 하얀 한국 떡국떡 조각들과 황금빛 벼 이삭, 깨끗한 흰 린넨 천이 어우러진 와이드 스튜디오 식품 사진`,
        freshness: `매끈하고 쫀득해 보이는 도톰한 어슷 썬 하얀 유기농 떡국떡의 윤기 나는 표면과 단면 질감 초근접 매크로 푸드 사진, 부드러운 자연광`,
        origin: `맑은 가을 아침 햇살과 산안개 아래 황금빛으로 익어가는 한국 청정 친환경 유기농 벼 들녘과 푸른 산자락 자연 풍경 사진`,
        recipe: `도자기 뚝배기에 김이 모락모락 나는 뽀얀 사골 떡국 한 그릇, 노란 계란 지단과 다진 소고기, 구운 김가루, 썬 대파 고명이 올라간 맛있는 한국 집밥 요리 사진`,
        reviews: `따뜻한 햇살이 드는 한국 가정 원목 식탁 위에 정갈하게 차려진 떡국과 김치 반찬, 숟가락이 놓인 행복한 가족 식사 풍경 사진`,
        delivery: `깔끔한 친환경 택배 박스 안에 보냉 아이스팩과 완충재로 정성껏 포장된 신선 식품 냉장 배송 언박싱 스튜디오 사진`
      };
    } else if (isEgg) {
      certTitle = '국가 공인 인증 · 사육 환경';
      certBody = `${badgeHighlight ? `${badgeHighlight}, ` : ''}자유방사 사육 기준, 무항생제 축산물 및 HACCP 인증 시설 선별 기준을 자동 반영했습니다.`;
      keywords = ['난각번호1번', '비린내없는유정란', '에어캡안전포장', '당일산란직송'];
      pains = [
        '껍질을 깼을 때 비린내가 나고 노른자가 힘없이 퍼진다',
        '아이와 함께 먹는데 사육 환경과 항생제 여부가 늘 걱정된다',
        '택배로 주문하면 깨져서 올까 봐 망설이게 된다'
      ];
      solution = '밥상충전소는 난각번호 1번 자연방사 농장과 직접 계약해, 산란 당일 선별과 2중 완충 포장으로 세 가지 고민을 한 번에 해결했습니다.';
      checkpoints = [
        { icon: 'verified', color: 'primary', title: badgeHighlight || '난각번호 1번', desc: '자연방사 사육' },
        { icon: 'health_and_safety', color: 'secondary', title: '무항생제 HACCP', desc: '엄격한 위생 관리' },
        { icon: 'inventory_2', color: 'tertiary', title: '2중 에어캡 포장', desc: '파손 안심 배송' }
      ];
      freshnessTitle = '탱글하게 살아있는 황금빛 노른자';
      freshnessBody = '깨뜨려 보면 탄력 있게 솟아오르는 노른자와 맑고 두툼한 흰자를 확인할 수 있습니다. 비린내가 적어 아이 반찬이나 반숙 계란장으로 드실 때 고소한 풍미 차이가 분명합니다.';
      photoPrompts = {
        hero: '따뜻한 자연광이 드는 원목 식탁 위 린넨과 함께 정갈하게 담긴 갈색 자연방사 유정란 바구니, 고급 한국 식료품 화보 사진',
        problem: '밝은 주방 조리대 위 신선한 계란과 깔끔한 유리 볼이 준비된 따뜻한 한국 가정 주방 라이프스타일 사진',
        checkpoints: '신선한 자연방사 유정란과 초록 허브 잎이 조화롭게 배치된 밝은 자연광 와이드 식품 사진',
        freshness: '하얀 도자기 볼에 갓 깨뜨린 봉긋하게 솟아오른 진한 황금빛 노른자와 맑은 흰자 초근접 매크로 푸드 사진',
        origin: '맑은 아침 햇살이 비치는 한국 청정 시골 초지와 푸른 산 아래 자유롭게 노니는 닭들의 평화로운 자연방사 농장 풍경 사진',
        recipe: '윤기 흐르는 간장 반숙 계란장과 반숙 계란후라이가 올라간 따뜻한 한국 집밥 간장계란밥 플레이팅 사진',
        reviews: '햇살 좋은 아침 원목 식탁에 계란 요리와 정갈한 반찬이 차려진 따뜻한 한국 가족 식탁 라이프스타일 사진',
        delivery: '친환경 크라프트 박스와 두툼한 완충재, 에어캡으로 안전하게 감싼 계란 택배 패키지 스튜디오 사진'
      };
    } else if (effectiveCategory.includes('농산물') || /땅콩|고구마|사과|나주배|신고배|백미|현미|잡곡|채소|과일|버섯|감자|마늘/.test(nameOnly)) {
      certTitle = '산지 직송 · 농산물 선별 기준';
      certBody = '국내 산지 수확 시기, 당도·크기 선별 기준, GAP/친환경 농산물 관리 기준을 바탕으로 8단계 설득 구조를 정리했습니다.';
      keywords = [shortProduct, '국내산산지직송', '제철신선원물', '밥상충전소선별', '고소한원물맛'].filter((v, i, a) => v && a.indexOf(v) === i);
      photoPrompts.origin = `${cleanName}이 자라는 햇살 좋은 한국 청정 농촌 밭과 푸른 산자락, 갓 수확한 신선한 농산물 산지 자연 풍경 사진`;
      photoPrompts.recipe = `갓 손질하고 조리해 먹음직스럽게 담아낸 ${cleanName} 건강 간식 및 한식 요리 플레이팅 사진, 자연광 우드 테이블`;
    }

    if (notes) {
      const noteTokens = notes.split(/[,/·]/).map(s => s.trim().replace(/\s+/g, '')).filter(s => s.length >= 2 && s.length <= 12);
      for (const token of noteTokens.slice(0, 2)) {
        if (!keywords.includes(token)) keywords.push(token);
      }
    }

    // Inject verified back-of-package OCR facts & brand/manufacturer when available
    const brandStr = (state.productBrand || state.labelInfo?.brand || '').trim();
    if (brandStr && !keywords.includes(brandStr.replace(/\s+/g, ''))) {
      keywords.unshift(brandStr.replace(/\s+/g, ''));
    }
    if (state.labelInfo) {
      const li = state.labelInfo;
      if (li.ingredients || li.certifications || li.manufacturer) {
        certTitle = `${brandStr ? `${brandStr} · ` : ''}${li.certifications || '패키지 표시사항 검증'}`;
        certBody = [
          li.manufacturer ? `제조원: ${li.manufacturer}` : '',
          li.ingredients ? `원재료: ${li.ingredients}` : '',
          li.certifications ? `인증: ${li.certifications}` : ''
        ].filter(Boolean).join(' · ') || certBody;
      }
      const verifiedRows = [];
      if (li.manufacturer || brandStr) {
        verifiedRows.push({ label: '제조사 · 브랜드', value: [brandStr, li.manufacturer].filter(Boolean).join(' / ') });
      }
      if (li.ingredients) {
        verifiedRows.push({ label: '원재료 · 함량', value: li.ingredients });
      }
      if (li.storage) {
        verifiedRows.push({ label: '보관 · 소비기한', value: li.storage });
      }
      if (verifiedRows.length) {
        deliveryRows = [
          ...verifiedRows,
          { label: '출고 안내', value: '평일 오후 2시 이전 결제 건은 당일 순차 출고됩니다. (주말·공휴일 제외)' }
        ].slice(0, 4);
      }
    }

    const prevSections = state.sections || {};
    const keepGen = key => (clearPreviousGenerated ? '' : ((prevSections[key] && prevSections[key].generatedImage) || ''));
    const keepRatio = key => (prevSections[key] && prevSections[key].aspectRatio) || SECTION_META[key].defaultRatio;

    return {
      insight: {
        sourceCount: 4,
        certTitle,
        certBody,
        keywords: keywords.slice(0, 6),
        sources: []
      },
      sections: {
        hero: {
          enabled: true,
          eyebrow: preset.eyebrow,
          title: `${preset.titlePrefix}\n${cleanName}`,
          subtitle: notes ? `${notes}. ${preset.subSuffix}` : `${cleanName}, ${preset.subSuffix}`,
          aspectRatio: keepRatio('hero'),
          imagePrompt: photoPrompts.hero,
          generatedImage: keepGen('hero'),
          imageMode: 'auto'
        },
        problem: {
          enabled: true,
          eyebrow: 'WHY THIS PRODUCT',
          title: `${cleanName}, 혹시 이런 고민 해보셨나요?`,
          pains,
          solution,
          aspectRatio: keepRatio('problem'),
          imagePrompt: photoPrompts.problem,
          generatedImage: keepGen('problem'),
          imageMode: 'auto'
        },
        checkpoints: {
          enabled: true,
          eyebrow: 'CHECK POINT 3가지',
          items: checkpoints,
          aspectRatio: keepRatio('checkpoints'),
          imagePrompt: photoPrompts.checkpoints,
          generatedImage: keepGen('checkpoints'),
          imageMode: 'auto'
        },
        freshness: {
          enabled: true,
          eyebrow: 'FRESHNESS STORY',
          title: freshnessTitle,
          body: freshnessBody,
          aspectRatio: keepRatio('freshness'),
          imagePrompt: photoPrompts.freshness,
          generatedImage: keepGen('freshness'),
          imageMode: 'auto'
        },
        origin: {
          enabled: true,
          eyebrow: 'FARM TO TABLE PROCESS',
          title: '산지에서 식탁까지 3단계 깐깐한 선별 공정',
          steps: originSteps,
          aspectRatio: keepRatio('origin'),
          imagePrompt: photoPrompts.origin,
          generatedImage: keepGen('origin'),
          imageMode: 'auto'
        },
        recipe: {
          enabled: true,
          eyebrow: 'BEST RECIPE & TIP',
          title: `${cleanName} 더 맛있게 즐기는 추천 활용법`,
          tips: recipeTips,
          aspectRatio: keepRatio('recipe'),
          imagePrompt: photoPrompts.recipe,
          generatedImage: keepGen('recipe'),
          imageMode: 'auto'
        },
        reviews: {
          enabled: true,
          eyebrow: 'SPEC & REAL REVIEWS',
          title: '재구매로 증명되는 밥상충전소 고객 후기',
          rating: '4.9',
          specSummary: `상품명: ${cleanName}${state.productPrice ? ` · 가격: ${state.productPrice}` : ''} · 카테고리: ${effectiveCategory}`,
          items: reviews,
          aspectRatio: keepRatio('reviews'),
          imagePrompt: photoPrompts.reviews,
          generatedImage: keepGen('reviews'),
          imageMode: 'auto'
        },
        delivery: {
          enabled: true,
          eyebrow: 'STORAGE & DELIVERY',
          title: '보관 방법 및 안심 배송 안내',
          rows: deliveryRows,
          aspectRatio: keepRatio('delivery'),
          imagePrompt: photoPrompts.delivery,
          generatedImage: keepGen('delivery'),
          imageMode: 'auto'
        }
      }
    };
  }

  /* ── Back-of-Package Label OCR (Gemini Vision Factual Extractor) ── */
  async function extractLabelInfoWithGemini(apiKey) {
    if (!state.labelPhoto) return null;
    const b64 = extractBase64Parts(state.labelPhoto);
    if (!b64) return null;

    const ocrPrompt = [
      '첨부된 한국 식품 패키지 뒷면(식품위생법 한글표시사항·원재료명·영양정보·보관방법·제조원) 사진을 꼼꼼히 읽고 사실 그대로만 한국어 JSON으로 추출하세요.',
      '사진에 보이지 않는 내용은 추측하지 말고 빈 문자열("")로 두세요.',
      '반드시 순수 JSON으로만 응답하세요:',
      '{',
      '  "brand": "브랜드명 또는 유통전문판매원",',
      '  "manufacturer": "제조원(생산자) 및 소재지",',
      '  "ingredients": "원재료명 및 함량 (예: 유기농 국산 밀 98%, 국내산 천일염 2%)",',
      '  "certifications": "유기가공식품, HACCP, 무농약 등 표시된 인증",',
      '  "netWeight": "내용량 (예: 400g)",',
      '  "storage": "보관방법 및 유통기한/소비기한 안내",',
      '  "cooking": "포장지에 적힌 조리방법/섭취방법 요약",',
      '  "summary": "뒷면 표시사항 핵심 요약 1~2문장"',
      '}'
    ].join('\n');

    let lastErr = '';
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    if (orKey && window.RuahAiRouter?.callOpenRouterVisionJson) {
      try {
        const orRes = await window.RuahAiRouter.callOpenRouterVisionJson('researcher', {
          prompt: ocrPrompt,
          imageDataUrl: state.labelPhoto,
          temperature: 0.1,
          maxTokens: 1600
        });
        const parsed = orRes.parsed || {};
        state.labelInfo = {
          brand: String(parsed.brand || '').trim(),
          manufacturer: String(parsed.manufacturer || '').trim(),
          ingredients: String(parsed.ingredients || '').trim(),
          certifications: String(parsed.certifications || '').trim(),
          netWeight: String(parsed.netWeight || '').trim(),
          storage: String(parsed.storage || '').trim(),
          cooking: String(parsed.cooking || '').trim(),
          summary: String(parsed.summary || '').trim()
        };
        if (!state.productBrand.trim() && (state.labelInfo.brand || state.labelInfo.manufacturer)) {
          state.productBrand = state.labelInfo.brand || state.labelInfo.manufacturer.split(/[,(]/)[0].trim();
        }
        return state.labelInfo;
      } catch (orErr) {
        lastErr = `OpenRouter OCR: ${orErr.message}`;
      }
    }
    if (!apiKey) throw new Error(`뒷면 표시사항 읽기 실패 (${lastErr || 'API 키 없음'})`);
    const ocrModels = [
      { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
      { name: 'gemini-3.6-flash', thinkingLevel: 'minimal' },
      { name: 'gemini-4-hydrogen', thinkingLevel: 'low' }
    ];
    for (const m of ocrModels) {
      const model = m.name;
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [
                  { text: ocrPrompt },
                  { inlineData: { mimeType: b64.mimeType, data: b64.data } }
                ]
              }],
              generationConfig: {
                responseMimeType: 'application/json',
                thinkingConfig: { thinkingLevel: m.thinkingLevel }
              }
            })
          }
        );
        if (!res.ok) {
          lastErr = `${model} HTTP ${res.status}`;
          continue;
        }
        const data = await res.json();
        const { rawText } = extractTextAndSourcesFromGemini(data);
        const stripped = String(rawText || '').replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
        const first = stripped.indexOf('{');
        const last = stripped.lastIndexOf('}');
        if (first < 0 || last <= first) continue;
        const parsed = JSON.parse(stripped.slice(first, last + 1));
        state.labelInfo = {
          brand: String(parsed.brand || '').trim(),
          manufacturer: String(parsed.manufacturer || '').trim(),
          ingredients: String(parsed.ingredients || '').trim(),
          certifications: String(parsed.certifications || '').trim(),
          netWeight: String(parsed.netWeight || '').trim(),
          storage: String(parsed.storage || '').trim(),
          cooking: String(parsed.cooking || '').trim(),
          summary: String(parsed.summary || '').trim()
        };
        if (!state.productBrand.trim() && (state.labelInfo.brand || state.labelInfo.manufacturer)) {
          state.productBrand = state.labelInfo.brand || state.labelInfo.manufacturer.split(/[,(]/)[0].trim();
        }
        return state.labelInfo;
      } catch (err) {
        lastErr = `${model}: ${err.message}`;
      }
    }
    throw new Error(`뒷면 표시사항 읽기 실패 (${lastErr})`);
  }

  /* ── Gemini Multimodal Vision + Web Search (8 Sections) ─── */
  async function callGeminiMultimodal8Sections(apiKey) {
    const cleanName = (state.productName || '').trim();
    const brandName = (state.productBrand || state.labelInfo?.brand || '').trim();
    const searchQueryTitle = brandName && !cleanName.includes(brandName)
      ? `${brandName} ${cleanName}`
      : cleanName;
    const isEgg = isEggProductName(cleanName);

    const labelFactsBlock = state.labelInfo
      ? [
          '',
          '=== 패키지 뒷면 표시사항에서 직접 추출한 실제 팩트 (절대 임의로 바꾸지 말고 그대로 반영!) ===',
          state.labelInfo.brand ? `- 브랜드/판매원: ${state.labelInfo.brand}` : '',
          state.labelInfo.manufacturer ? `- 제조원: ${state.labelInfo.manufacturer}` : '',
          state.labelInfo.ingredients ? `- 원재료명 및 함량: ${state.labelInfo.ingredients}` : '',
          state.labelInfo.certifications ? `- 인증 사항: ${state.labelInfo.certifications}` : '',
          state.labelInfo.netWeight ? `- 내용량: ${state.labelInfo.netWeight}` : '',
          state.labelInfo.storage ? `- 보관·소비기한: ${state.labelInfo.storage}` : '',
          state.labelInfo.cooking ? `- 포장지 조리법: ${state.labelInfo.cooking}` : ''
        ].filter(Boolean).join('\n')
      : '';

    const promptText = [
      '당신은 친환경 식품 자사몰 "밥상충전소"의 수석 상세페이지 기획자입니다. 모든 카피에 법인명이나 회사명은 사용하지 말고 브랜드명 "밥상충전소"만 사용하세요.',
      `첨부된 상품 사진(앞면 패키지 및 뒷면 원재료 표시사항 포함)과 아래 제공된 상품 정보를 정밀 분석해 "${searchQueryTitle}"의 8단계 고전환 상세페이지 구조와 각 섹션용 순수 실사 사진 프롬프트를 한국어 JSON으로 작성하세요.`,
      `브랜드 / 제조사: ${brandName || '미입력 (첨부된 사진에 적힌 내용만 사용, 안 보이면 추정 금지)'}`,
      `상품명: ${cleanName}`,
      `가격: ${state.productPrice || '미입력'}`,
      `카테고리: ${state.category}`,
      `추가 메모: ${state.notes || '없음'}`,
      `카피 톤앤매너: ${TONE_LABELS[state.tone] || state.tone}`,
      labelFactsBlock,
      '',
      '절대 규칙:',
      `1. 모든 문구·인증 정보·관심 키워드·레시피·고객 후기·배송 보관 안내·imagePrompt는 반드시 현재 상품("${searchQueryTitle}")과 첨부된 사진의 사실에만 100% 맞춰 새로 작성하세요.`,
      isEgg ? '' : '2. 현재 상품은 계란/유정란/축산물이 아닙니다. 관련 없는 품목(계란·유정란·밀가루 반죽 등) 언급을 절대 혼입하지 마세요.',
      '3. 뒷면 표시사항 팩트가 주어진 경우 원재료 함량·제조원·보관방법·조리법을 delivery.rows와 certBody에 사실 그대로 정확히 반영하세요.',
      '4. [허위 제조사·착유소·공장명 창작 절대 금지] 상품명·브랜드·추가 메모·첨부된 패키지 사진(앞면/뒷면 표시사항)에 실제로 적혀 있지 않은 특정 회사명·외국 착유소명·농장명·공장명(예: 임의 추정 해외 브랜드/착유소명)을 절대 지어내거나 사전 지식에서 추측해 적지 마세요! 확인되지 않은 고유명사 대신 "유기농 인증 원물 선별", "위생 착유·정제 공정", "엄격한 품질 검수"처럼 검증 가능한 표현만 사용하세요.',
      '5. keywords 배열에는 네이버/구글에서 소비자가 이 상품을 찾을 때 실제로 많이 검색하는 핵심 구매·활용 키워드 6개를 # 없이 넣으세요.',
      '6. 모든 imagePrompt는 인포그래픽/텍스트 카드가 아니라 순수 실사 사진(상품 화보, 원재료 클로즈업, 실제 원산지 국가에 맞는 청정 자연·산지 풍경, 완성 요리 레시피 플레이팅, 안전한 패키지 사진) 묘사로 작성하세요. 해외 산지(프랑스·유럽 등)에 한옥·맷돌·항아리를 넣지 말고, 식용유/콩기름은 식탁 위 병 배치 대신 주방 조리대 또는 완성 요리 중심으로 묘사하세요.',
      '',
      '반드시 마크다운 코드블록 없이 아래 순수 JSON 스키마로만 응답하세요:',
      '{',
      '  "imageAnalysisSummary": "첨부 이미지에서 확인한 상품 특징과 시각 기획 전략 요약 1~2문장",',
      '  "certTitle": "현재 상품의 핵심 인증/원산지/제조 특징 요약 제목",',
      '  "certBody": "웹서치 및 패키지 표시사항 분석으로 확인한 현재 상품의 원재료·인증·품질 요약 1~2문장",',
      '  "keywords": ["핵심키워드1", "핵심키워드2", "핵심키워드3", "핵심키워드4", "핵심키워드5", "핵심키워드6"],',
      '  "hero": {"eyebrow": "...", "title": "2줄(\\n 포함) 헤드라인", "subtitle": "...", "imagePrompt": "상품 메인 실사 화보 묘사"},',
      '  "problem": {"title": "...", "pains": ["고민1", "고민2", "고민3"], "solution": "...", "imagePrompt": "주방·원재료 실사 사진 묘사"},',
      '  "checkpoints": {"items": [{"icon": "verified", "title": "...", "desc": "..."}, {"icon": "health_and_safety", "title": "...", "desc": "..."}, {"icon": "inventory_2", "title": "...", "desc": "..."}], "imagePrompt": "품질 디테일 와이드 사진 묘사"},',
      '  "freshness": {"title": "...", "body": "...", "imagePrompt": "현재 상품 원물의 초근접 질감·입자·신선도 매크로 사진 묘사"},',
      '  "origin": {"title": "...", "steps": [{"step": "STEP 01", "title": "...", "desc": "..."}, {"step": "STEP 02", "title": "...", "desc": "..."}, {"step": "STEP 03", "title": "...", "desc": "..."}], "imagePrompt": "현재 상품 원재료와 어울리는 청정 자연·산지 풍경 사진 묘사"},',
      '  "recipe": {"title": "...", "tips": [{"title": "...", "desc": "..."}, {"title": "...", "desc": "..."}, {"title": "...", "desc": "..."}], "imagePrompt": "현재 상품으로 만든 완성 요리 레시피 플레이팅 실사 사진 묘사"},',
      '  "reviews": {"title": "...", "rating": "4.9", "specSummary": "...", "items": [{"author": "...", "quote": "..."}, {"author": "...", "quote": "..."}], "imagePrompt": "현재 상품 요리가 차려진 따뜻한 가족 식탁 라이프스타일 사진 묘사"},',
      '  "delivery": {"title": "...", "rows": [{"label": "제조사 · 원재료", "value": "..."}, {"label": "보관 방법", "value": "..."}, {"label": "안전 포장", "value": "..."}, {"label": "출고 안내", "value": "..."}], "imagePrompt": "친환경 완충·보관 패키지 실사 사진 묘사"}',
      '}'
    ].filter(Boolean).join('\n');

    const relevant = getRelevantUploadedImages().filter(i => !i.isDefaultSample);
    const inlineImages = relevant.slice(0, 2).map(img => extractBase64Parts(img.src)).filter(Boolean);
    if (state.labelPhoto) {
      const labelB64 = extractBase64Parts(state.labelPhoto);
      if (labelB64) inlineImages.push(labelB64);
    }

    function parseAiJsonSafely(rawText) {
      const stripped = String(rawText || '').replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
      const firstBrace = stripped.indexOf('{');
      const lastBrace = stripped.lastIndexOf('}');
      if (firstBrace < 0 || lastBrace <= firstBrace) {
        throw new Error('AI 응답에서 JSON 구조를 찾지 못했습니다.');
      }
      const candidate = stripped.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(candidate);
      } catch {
        // Repair common LLM JSON hiccups (trailing commas, stray control characters)
        const repaired = candidate
          .replace(/,\s*([}\]])/g, '$1')
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
        return JSON.parse(repaired);
      }
    }

    async function tryGenerateContentText(model, useSearch, forceJsonMime = false) {
      const parts = [{ text: promptText }];
      for (const b64 of inlineImages) {
        parts.push({ inlineData: { mimeType: b64.mimeType, data: b64.data } });
      }
      const body = { contents: [{ parts }] };
      const generationConfig = {
        thinkingConfig: { thinkingLevel: model === 'gemini-4-hydrogen' ? 'low' : 'minimal' }
      };
      if (forceJsonMime && !useSearch) {
        generationConfig.responseMimeType = 'application/json';
      }
      body.generationConfig = generationConfig;
      if (useSearch) body.tools = [{ googleSearch: {} }];
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        }
      );
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`${model}${useSearch ? '+search' : ''} HTTP ${res.status}: ${errBody.slice(0, 100)}`);
      }
      return await res.json();
    }

    let data = null;
    let parsedJson = null;
    let parsedSources = [];
    const errors = [];

    // 0. OpenRouter Unified Multi-Agent Router (detail_writer -> Vision with real product/label photos so it never hallucinates manufacturers!)
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const visionImageUrls = [
      ...relevant.slice(0, 2).map(img => img.originalSrc || img.src),
      ...(state.labelPhoto ? [state.labelPhoto] : [])
    ].filter(u => u && /^data:image\//i.test(u));

    if (orKey && (window.RuahAiRouter?.callOpenRouterMultiVisionJson || window.RuahAiRouter?.callOpenRouterJson)) {
      try {
        const sysPrompt = '당신은 한국 식품 전문 브랜드 "밥상충전소"의 수석 상세페이지 카피라이터입니다. 첨부된 실제 상품 사진과 입력 팩트에 없는 제조사명·착유소명·공장명을 절대 추측하거나 지어내지 말고, 요청된 순수 JSON 스키마만 정확히 반환하세요.';
        const orRes = (visionImageUrls.length > 0 && window.RuahAiRouter.callOpenRouterMultiVisionJson)
          ? await window.RuahAiRouter.callOpenRouterMultiVisionJson('detail_writer', {
              systemPrompt: sysPrompt,
              userText: promptText,
              imageUrls: visionImageUrls,
              temperature: 0.3,
              maxTokens: 4096
            })
          : await window.RuahAiRouter.callOpenRouterJson('detail_writer', {
              systemPrompt: sysPrompt,
              userPrompt: promptText,
              temperature: 0.3,
              maxTokens: 4096
            });
        if (orRes?.parsed && (orRes.parsed.hero || orRes.parsed.keywords || orRes.parsed.certBody)) {
          data = { openrouter: true, model: orRes.model };
          parsedJson = orRes.parsed;
        }
      } catch (orErr) {
        errors.push(`OpenRouter(${window.RuahAiRouter.getAgentModel('detail_writer')}): ${orErr.message}`);
      }
    }

    const textAttempts = (!parsedJson && apiKey) ? [
      // 1. Ultra-fast current GA Gemini models (minimal thinking) with LIVE Google Search Grounding + Vision
      { label: 'gemini-3.5-flash-lite+search', run: () => tryGenerateContentText('gemini-3.5-flash-lite', true, false) },
      { label: 'gemini-3.6-flash+search', run: () => tryGenerateContentText('gemini-3.6-flash', true, false) },
      { label: 'gemini-4-hydrogen+search', run: () => tryGenerateContentText('gemini-4-hydrogen', true, false) },
      // 2. Fallback to strict JSON mode + Vision if search grounding fails on key/tier
      { label: 'gemini-3.5-flash-lite(json)', run: () => tryGenerateContentText('gemini-3.5-flash-lite', false, true) },
      { label: 'gemini-3.6-flash(json)', run: () => tryGenerateContentText('gemini-3.6-flash', false, true) },
      { label: 'gemini-4-hydrogen(json)', run: () => tryGenerateContentText('gemini-4-hydrogen', false, true) }
    ] : [];

    for (const att of textAttempts) {
      try {
        const candidateData = await att.run();
        const { rawText, sources } = extractTextAndSourcesFromGemini(candidateData);
        const obj = parseAiJsonSafely(rawText);
        if (obj && (obj.hero || obj.keywords || obj.certBody)) {
          data = candidateData;
          parsedJson = obj;
          parsedSources = sources;
          break;
        }
        errors.push(`${att.label}: 필수 필드 누락`);
      } catch (err) {
        errors.push(`${att.label}: ${err.message}`);
      }
    }

    if (!data || !parsedJson) {
      throw new Error(`Gemini 웹서치 호출 실패 (${errors.slice(0, 3).join(' / ')})`);
    }

    const p = parsedJson;
    const sources = parsedSources;

    const fallback = buildSmart8Sections(true);
    const colors = ['primary', 'secondary', 'tertiary'];

    if (p.imageAnalysisSummary) state.imageAnalysis.summary = p.imageAnalysisSummary;

    return {
      insight: {
        sourceCount: sources.length || 4,
        certTitle: p.certTitle || fallback.insight.certTitle,
        certBody: p.certBody || fallback.insight.certBody,
        keywords: (Array.isArray(p.keywords) && p.keywords.length ? p.keywords : fallback.insight.keywords).map(k => String(k).replace(/^#/, '').trim()).filter(Boolean).slice(0, 6),
        sources
      },
      sections: {
        hero: { ...fallback.sections.hero, ...(p.hero || {}), generatedImage: '', imageMode: 'auto', enabled: true },
        problem: { ...fallback.sections.problem, ...(p.problem || {}), generatedImage: '', imageMode: 'auto', enabled: true },
        checkpoints: {
          ...fallback.sections.checkpoints,
          ...(p.checkpoints || {}),
          items: (Array.isArray(p.checkpoints?.items) && p.checkpoints.items.length
            ? p.checkpoints.items.slice(0, 3)
            : fallback.sections.checkpoints.items).map((it, idx) => ({
              icon: it.icon || ['verified', 'health_and_safety', 'inventory_2'][idx],
              color: colors[idx % 3],
              title: it.title || '',
              desc: it.desc || ''
            })),
          generatedImage: '',
          imageMode: 'auto',
          enabled: true
        },
        freshness: { ...fallback.sections.freshness, ...(p.freshness || {}), generatedImage: '', imageMode: 'auto', enabled: true },
        origin: {
          ...fallback.sections.origin,
          ...(p.origin || {}),
          steps: Array.isArray(p.origin?.steps) && p.origin.steps.length ? p.origin.steps.slice(0, 3) : fallback.sections.origin.steps,
          generatedImage: '',
          imageMode: 'auto',
          enabled: true
        },
        recipe: {
          ...fallback.sections.recipe,
          ...(p.recipe || {}),
          tips: Array.isArray(p.recipe?.tips) && p.recipe.tips.length ? p.recipe.tips.slice(0, 3) : fallback.sections.recipe.tips,
          generatedImage: '',
          imageMode: 'auto',
          enabled: true
        },
        reviews: {
          ...fallback.sections.reviews,
          ...(p.reviews || {}),
          items: Array.isArray(p.reviews?.items) && p.reviews.items.length ? p.reviews.items.slice(0, 3) : fallback.sections.reviews.items,
          generatedImage: '',
          imageMode: 'auto',
          enabled: true
        },
        delivery: {
          ...fallback.sections.delivery,
          ...(p.delivery || {}),
          rows: Array.isArray(p.delivery?.rows) && p.delivery.rows.length ? p.delivery.rows.slice(0, 4) : fallback.sections.delivery.rows,
          generatedImage: '',
          imageMode: 'auto',
          enabled: true
        }
      }
    };
  }

  /* ── Section Photo Generation Actions (High-Grade Gemini + OpenAI Only! Zero Low-Grade Junk) ── */
  let _geminiCreditsDepletedSession = false;

  async function generateImageForSection(secKey, silent = false, opts = {}) {
    const sec = state.sections[secKey];
    if (!sec) return false;

    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    const openaiKey = (localStorage.getItem(OPENAI_KEY_STORAGE) || '').trim();
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    if (!orKey && !apiKey && !openaiKey) {
      const msg = '고화질 실사 이미지를 생성하려면 좌측 하단 [AI API 키 설정]에서 OpenRouter(추천) · Gemini · OpenAI API 키를 입력해 주세요. (하급 무료 이미지는 자동 삽입하지 않습니다)';
      showGenError(msg);
      if (!silent) {
        showToast(msg);
        const sidebarBtn = document.getElementById('sidebar-api-btn');
        if (sidebarBtn) sidebarBtn.click();
      }
      return false;
    }

    hideGenError();
    const aspectRatio = sec.aspectRatio || SECTION_META[secKey].defaultRatio || '4:3';
    const prompt = (sec.imagePrompt || '').trim() || `${state.productName} ${SECTION_META[secKey].photoRole} 실사 사진`;

    let dataUrl = '';
    let usedOpenAi = false;
    let providerLabel = 'Gemini AI';
    let geminiErrMsg = '';

    // 1순위: OpenRouter 통합 이미지 라우터 (detail_designer -> Nano Banana 2.1 / OpenAI Image 2)
    // 순수 산지 자연풍경(origin)을 제외한 모든 섹션(hero/problem/checkpoints/freshness/recipe/reviews/delivery)에
    // 실제 첨부 상품 사진을 레퍼런스로 전달해 라벨 없는 가짜 병 대신 실제 상품이 자연스럽게 등장하도록 일관성 확보!
    if (orKey && window.RuahAiRouter?.callOpenRouterImage) {
      try {
        const isOilProd = isCookingOilOrPantryIngredient(state.productName, state.category);
        const productFeaturedSlots = isOilProd
          ? new Set(['hero', 'problem', 'checkpoints', 'freshness', 'recipe', 'delivery'])
          : new Set(['hero', 'problem', 'checkpoints', 'freshness', 'recipe', 'reviews', 'delivery']);
        const refImgObj = productFeaturedSlots.has(secKey)
          ? (state.images || []).find(im => im && !im.isDefaultSample && (im.originalSrc || im.src))
          : null;
        const refDataUrl = refImgObj ? (refImgObj.originalSrc || refImgObj.src) : '';
        const baseEngPrompt = buildHighGradeSectionEnglishPrompt(secKey, state.productName, state.category, prompt);
        const engPrompt = refDataUrl
          ? [
              baseEngPrompt,
              'MANDATORY REAL PRODUCT CONSISTENCY:',
              '- Whenever a bottle, jar, or product package appears in this scene, you MUST depict the EXACT real product from the attached reference photo (preserving its exact shape, cap, color, illustration, and Korean label faithfully).',
              '- NEVER replace it with a blank unlabeled generic bottle or an unrelated English-labeled jar.',
              '- Place the real product naturally resting flat on the table/counter alongside the scene ingredients/dish with realistic daylight and contact shadows.',
              '- Remove any white box or cutout edge from the reference photo. STRICTLY NO floating objects or mid-air pouring without a visible human hand holding the vessel.'
            ].join('\n')
          : baseEngPrompt;
        const orImg = await window.RuahAiRouter.callOpenRouterImage('detail_designer', {
          prompt: engPrompt,
          aspectRatio,
          referenceImageDataUrl: refDataUrl
        });
        dataUrl = await fitPhotoToDetailSpec(orImg.dataUrl, aspectRatio);
        providerLabel = `OpenRouter · ${orImg.label}`;
      } catch (orErr) {
        geminiErrMsg = `OpenRouter(${window.RuahAiRouter.getAgentModel('detail_designer')}): ${orErr.message}`;
      }
    }

    // 2순위: 직접 Gemini API 키
    if (!dataUrl && apiKey && !opts.skipGemini && !_geminiCreditsDepletedSession) {
      try {
        dataUrl = await callGeminiPhotoGen(apiKey, prompt, aspectRatio, null, null, secKey);
      } catch (err) {
        geminiErrMsg = err?.message || 'Gemini 이미지 생성 실패';
        if (err?.code === 'CREDITS_DEPLETED' || /HTTP 402|prepayment credits/i.test(geminiErrMsg)) {
          _geminiCreditsDepletedSession = true;
        }
      }
    }

    if (!dataUrl && openaiKey) {
      try {
        dataUrl = await callOpenAiPhotoGen(openaiKey, prompt, aspectRatio, secKey);
        usedOpenAi = true;
        providerLabel = 'OpenAI 고화질 실사(gpt-image-2.5)';
      } catch (oaiErr) {
        const combined = geminiErrMsg
          ? `Gemini 크레딧 소진 → OpenAI 자동 전환 시도 실패: ${oaiErr.message}`
          : oaiErr.message;
        showGenError(`[${SECTION_META[secKey].num} ${SECTION_META[secKey].name}] ${combined} (품질 보호를 위해 하급 무료 이미지는 삽입하지 않았습니다.)`);
        if (!silent) showToast(`고화질 실사 생성 실패: ${combined}`);
        renderPreview();
        renderSectionEditor();
        return false;
      }
    }

    if (!dataUrl) {
      const msg = `${geminiErrMsg || 'Gemini 크레딧이 소진되었습니다.'} 좌측 [AI API 키 설정]에서 OpenAI API 키를 등록하거나 Google AI Studio / OpenAI 크레딧을 충전해 주세요. (품질 보호를 위해 하급 무료 이미지는 삽입하지 않았습니다.)`;
      showGenError(`[${SECTION_META[secKey].num} ${SECTION_META[secKey].name}] ${msg}`);
      if (!silent) showToast(msg);
      renderPreview();
      renderSectionEditor();
      return false;
    }

    sec.generatedImage = dataUrl;
    sec.imageMode = 'generated';
    renderPreview();
    renderSectionEditor();
    renderInsights();
    saveDraft(true);
    if (!silent) {
      const spec = ASPECT_SPECS[aspectRatio] || ASPECT_SPECS['4:3'];
      showToast(`[${SECTION_META[secKey].num} ${SECTION_META[secKey].name}] ${providerLabel}로 ${spec.w}×${spec.h} 고화질 실사 이미지를 생성했습니다!`);
    }
    return { ok: true, usedOpenAi, providerLabel };
  }

  async function generateAllMissingSectionImages() {
    if (isBatchGenerating) return;

    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    const openaiKey = (localStorage.getItem(OPENAI_KEY_STORAGE) || '').trim();
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    if (!orKey && !apiKey && !openaiKey) {
      const msg = '고화질 실사 이미지를 생성하려면 좌측 하단 [AI API 키 설정]에서 OpenRouter(추천) · Gemini · OpenAI API 키를 먼저 저장해 주세요.';
      showGenError(msg);
      showToast(msg);
      const sidebarBtn = document.getElementById('sidebar-api-btn');
      if (sidebarBtn) sidebarBtn.click();
      return;
    }

    hideGenError();

    // First, check attached images that need cutout + background compositing (mismatched aspect ratio / black borders)
    await analyzeAttachedImages(false);
    const mismatchUploaded = getRelevantUploadedImages().filter(img => !img.isDefaultSample && img.needsFit);

    const missing = state.sectionOrder.filter(key => {
      const sec = state.sections[key];
      return sec && sec.enabled && SECTION_META[key].needsImage && !resolveSectionImage(key);
    });

    const userUploadedSlots = new Set(
      getRelevantUploadedImages()
        .filter(img => !img.isDefaultSample && !/^(자동선별_|AI실사_|AI_씬)/.test(String(img.name || '')) && img.slot)
        .map(img => img.slot)
    );

    const targets = missing.length || mismatchUploaded.length
      ? missing
      : state.sectionOrder.filter(key => state.sections[key]?.enabled && SECTION_META[key].needsImage && !userUploadedSlots.has(key));

    const totalWork = mismatchUploaded.length + targets.length;
    isBatchGenerating = true;
    const btn = $('#generate-all-images-btn');
    const label = $('#generate-all-images-label');
    btn.disabled = true;

    let okCount = 0;
    let failCount = 0;
    let openAiCount = 0;
    let stepNum = 0;
    let skipGemini = _geminiCreditsDepletedSession;

    try {
      for (const imgObj of mismatchUploaded) {
        stepNum++;
        label.textContent = `누끼·배경 합성 중 (${stepNum}/${totalWork})…`;
        const ok = await composeUploadedProductImage(imgObj, true);
        if (ok) okCount++;
        else failCount++;
      }

      for (let i = 0; i < targets.length; i++) {
        stepNum++;
        const key = targets[i];
        label.textContent = skipGemini
          ? `OpenAI 고화질 실사 생성 중 (${stepNum}/${totalWork})…`
          : `고화질 실사 생성 중 (${stepNum}/${totalWork})…`;
        const res = await generateImageForSection(key, true, { skipGemini });
        if (res && res.ok) {
          okCount++;
          if (res.usedOpenAi) {
            openAiCount++;
            skipGemini = true;
          }
        } else {
          failCount++;
          if (i === 0) break;
        }
      }
      await analyzeAttachedImages(false);
      renderInsights();
      if (okCount > 0 && failCount === 0) {
        showToast(
          openAiCount > 0
            ? `✨ OpenAI 고화질 실사(gpt-image-2.5)로 ${okCount}개 섹션의 860px 실사 이미지를 모두 생성했습니다!`
            : `${okCount}개 섹션의 860px 규격 실사 이미지를 모두 생성했습니다.`
        );
      } else if (okCount > 0) {
        showToast(`${okCount}개 생성 완료 · ${failCount}개 실패 (상단 안내 배너 확인)`);
      } else {
        showToast('API 크레딧이 부족해 고화질 실사 생성을 중단했습니다. 상단 안내를 확인해 주세요.');
      }
    } finally {
      isBatchGenerating = false;
      btn.disabled = false;
      label.textContent = '실사 이미지 일괄 생성';
    }
  }

  /* ── Image Upload & Compression ──────────────────────────── */
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('이미지 읽기 실패'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(reader.result);
        img.onload = () => {
          const maxW = 1080;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleImageFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/'));
    if (!files.length) {
      showToast('이미지 파일(.jpg, .png, .webp)만 업로드할 수 있습니다.');
      return;
    }

    // Automatically remove built-in default egg samples when the user uploads their own real photos
    if (state.images.length && state.images.every(i => i.isDefaultSample)) {
      state.images = [];
    }

    const usedSlots = new Set(state.images.map(i => i.slot));
    const newlyAdded = [];
    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      try {
        const dataUrl = await compressImage(file);
        const cleanName = file.name.replace(/\.[^.]+$/, '');
        const slot = suggestSlotFromFilename(cleanName, state.images.length, usedSlots);
        usedSlots.add(slot);
        const newImg = {
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          src: dataUrl,
          originalSrc: dataUrl,
          slot,
          analysis: '분석 중…',
          isDefaultSample: false,
          isComposited: false,
          needsFit: false,
          fitReason: ''
        };
        state.images.push(newImg);
        newlyAdded.push(newImg);
      } catch {
        showToast(`${file.name} 이미지를 불러오지 못했습니다.`);
      }
    }

    await analyzeAttachedImages(false);
    renderAll();

    // Auto-run cutout + background compositing for newly uploaded images with mismatched aspect ratio or dark borders
    const autoFixTargets = newlyAdded.filter(img => img.needsFit);
    if (autoFixTargets.length) {
      showToast(`규격·여백 불일치 사진 ${autoFixTargets.length}장을 감지해 자동으로 누끼·배경 합성을 진행합니다…`);
      for (const imgObj of autoFixTargets) {
        await composeUploadedProductImage(imgObj, true);
      }
      await analyzeAttachedImages(false);
      renderAll();
      saveDraft(true);
      showToast(`상품 사진 ${autoFixTargets.length}장의 여백을 제거하고 상세페이지 규격에 맞춰 누끼·배경 합성을 완료했습니다.`);
    } else {
      saveDraft(true);
      showToast(`상품 이미지 ${files.length}장을 분석해 적합한 섹션에 자동 배치했습니다.`);
    }
  }

  /* ── Rendering ───────────────────────────────────────────── */
  function renderLabelPhoto() {
    const emptyHint = $('#label-empty-hint');
    const previewWrap = $('#label-photo-preview-wrap');
    const thumb = $('#label-photo-thumb');
    const statusEl = $('#label-photo-status');
    const summaryEl = $('#label-ocr-summary');
    const ocrBtn = $('#label-ocr-btn');

    const hasPhoto = Boolean(state.labelPhoto);
    if (emptyHint) emptyHint.classList.toggle('hidden', hasPhoto);
    if (previewWrap) previewWrap.classList.toggle('hidden', !hasPhoto);
    if (ocrBtn) ocrBtn.classList.toggle('hidden', !hasPhoto);
    if (!hasPhoto) return;

    if (thumb) thumb.src = state.labelPhoto;
    if (state.labelInfo) {
      const li = state.labelInfo;
      if (statusEl) statusEl.textContent = `표시사항 AI 추출 완료${li.brand ? ` · ${li.brand}` : ''}`;
      if (summaryEl) {
        const parts = [
          li.ingredients ? `원재료: ${li.ingredients}` : '',
          li.certifications ? `인증: ${li.certifications}` : '',
          li.storage ? `보관: ${li.storage}` : ''
        ].filter(Boolean);
        summaryEl.textContent = parts.join(' / ') || li.summary || '표시사항 텍스트를 추출했습니다.';
      }
    } else {
      if (statusEl) statusEl.textContent = '뒷면 표시사항 사진 등록됨 (상세페이지 노출 안 됨)';
      if (summaryEl) summaryEl.textContent = '[표시사항 AI 읽기] 또는 [이미지 분석 + 8섹션 자동 구성]을 누르면 원재료·제조사·보관법을 자동 추출합니다.';
    }
  }

  function syncInputs() {
    if ($('#product-brand')) $('#product-brand').value = state.productBrand || '';
    $('#product-name').value = state.productName;
    $('#product-price').value = state.productPrice;
    $('#product-category').value = state.category;
    $('#product-notes').value = state.notes || '';
    renderLabelPhoto();

    const hasInput = Boolean(state.productName.trim());
    const badge = $('#input-status-badge');
    badge.textContent = hasInput ? '입력 완료' : '상품명 필요';
    badge.className = hasInput
      ? 'px-md py-xs rounded-full bg-light-success-container text-light-on-success-container font-label text-label-md'
      : 'px-md py-xs rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-md';

    document.querySelectorAll('.tone-chip').forEach(chip => {
      const active = chip.dataset.tone === state.tone;
      chip.classList.toggle('bg-light-primary', active);
      chip.classList.toggle('text-light-on-primary', active);
      chip.classList.toggle('bg-light-surface-container-low', !active);
      chip.classList.toggle('text-light-on-surface-variant', !active);
      chip.classList.toggle('border', !active);
      chip.classList.toggle('border-light-outline-variant', !active);
    });

    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const savedKey = localStorage.getItem(API_KEY_STORAGE) || '';
    const oaiKey = localStorage.getItem(OPENAI_KEY_STORAGE) || '';
    $('#gemini-api-key').value = savedKey;
    const pill = $('#api-status-pill');
    const hasAnyKey = Boolean(orKey || savedKey || oaiKey);
    pill.textContent = orKey
      ? 'OpenRouter 분산 활성'
      : savedKey
        ? 'Gemini 실사 생성 활성'
        : oaiKey
          ? 'OpenAI 실사 생성 활성'
          : 'API 키 필요';
    pill.className = hasAnyKey
      ? 'px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm'
      : 'px-sm py-0.5 rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-sm';
  }

  function renderImages() {
    $('#image-count-label').textContent = `등록된 상품 이미지 (${state.images.length}장)`;
    const clearBtn = $('#clear-images-btn');
    if (clearBtn) clearBtn.classList.toggle('hidden', state.images.length === 0);
    const list = $('#imageList');

    if (!state.images.length) {
      list.innerHTML = `<div class="sm:col-span-2 py-md text-center font-body text-body-md text-light-on-surface-variant">등록된 상품 사진이 없습니다. (사진 없이도 Gemini로 전 섹션 실사 이미지를 생성할 수 있습니다)</div>`;
      return;
    }

    const slotOptions = DEFAULT_SECTION_ORDER.map(k => ({ value: k, label: `${SECTION_META[k].num} ${SECTION_META[k].name}` }));

    list.innerHTML = state.images.map(img => `
      <div class="p-sm rounded bg-light-surface-container-lowest border ${img.needsFit ? 'border-light-tertiary' : 'border-light-outline-variant'} flex flex-col gap-xs min-w-0">
        <div class="flex items-center gap-sm min-w-0">
          <img src="${safeText(img.src)}" alt="${safeText(img.name)}" class="w-12 h-12 rounded-sm object-cover shrink-0 border border-light-outline-variant">
          <div class="flex flex-col gap-0.5 min-w-0 flex-1">
            <span class="font-label text-label-md text-light-on-surface truncate" title="${safeText(img.name)}">${safeText(img.name)}${img.isDefaultSample ? ' (샘플)' : ''}</span>
            <select data-img-slot="${img.id}" aria-label="이미지 배치 섹션" class="text-label-sm font-label border-0 bg-transparent p-0 pr-5 ${SECTION_META[img.slot]?.badgeClass || 'text-light-primary'} focus:ring-0 cursor-pointer">
              ${slotOptions.map(opt => `<option value="${opt.value}" ${img.slot === opt.value ? 'selected' : ''}>${opt.label}</option>`).join('')}
            </select>
            <span class="font-label text-label-sm ${img.needsFit ? 'text-light-tertiary' : img.isComposited ? 'text-light-success' : 'text-light-on-surface-variant'} truncate">
              ${safeText(img.needsFit ? img.fitReason : (img.analysis || ''))}
            </span>
          </div>
          <button type="button" data-img-remove="${img.id}" aria-label="이미지 삭제" class="text-light-on-surface-variant hover:text-light-error p-xs shrink-0">
            <span class="material-symbols-outlined text-title-md" aria-hidden="true">close</span>
          </button>
        </div>
        ${!img.isDefaultSample ? `
          <div class="flex flex-wrap items-center gap-xs pt-xs border-t border-light-outline-variant/60">
            <button type="button" data-img-compose="${img.id}" class="flex-1 inline-flex items-center justify-center gap-xs px-sm py-xs rounded ${img.needsFit ? 'bg-light-tertiary text-light-on-tertiary hover:opacity-90' : 'bg-light-surface-container-low text-light-primary border border-light-outline-variant hover:bg-light-surface-container'} font-label text-label-sm transition-colors duration-state-change">
              <span class="material-symbols-outlined text-label-lg" aria-hidden="true">auto_fix_high</span>
              <span>${img.isComposited ? '배경 다시 합성' : '누끼·배경 합성'}</span>
            </button>
            ${img.isComposited && img.originalSrc ? `
              <button type="button" data-img-restore="${img.id}" class="px-sm py-xs rounded bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:text-light-on-surface font-label text-label-sm shrink-0">
                원본
              </button>` : ''}
          </div>` : ''}
      </div>`).join('');

    list.querySelectorAll('[data-img-slot]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const target = state.images.find(i => i.id === sel.dataset.imgSlot);
        if (target) {
          target.slot = sel.value;
          if (state.sections[sel.value]) state.sections[sel.value].imageMode = 'auto';
          await analyzeAttachedImages(false);
          renderImages();
          renderPreview();
          renderSectionEditor();
          renderInsights();
          saveDraft(true);
        }
      });
    });

    list.querySelectorAll('[data-img-compose]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const target = state.images.find(i => i.id === btn.dataset.imgCompose);
        if (!target) return;
        btn.disabled = true;
        btn.innerHTML = '<span>합성 중…</span>';
        await composeUploadedProductImage(target, false);
      });
    });

    list.querySelectorAll('[data-img-restore]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const target = state.images.find(i => i.id === btn.dataset.imgRestore);
        if (!target || !target.originalSrc) return;
        target.src = target.originalSrc;
        target.isComposited = false;
        await analyzeAttachedImages(false);
        renderAll();
        saveDraft(true);
        showToast(`"${target.name}" 원본 이미지로 복원했습니다.`);
      });
    });

    list.querySelectorAll('[data-img-remove]').forEach(btn => {
      btn.addEventListener('click', async () => {
        state.images = state.images.filter(i => i.id !== btn.dataset.imgRemove);
        await analyzeAttachedImages(false);
        renderAll();
        saveDraft(true);
      });
    });
  }

  function renderInsights() {
    const imgCount = getRelevantUploadedImages().length;
    const genCount = DEFAULT_SECTION_ORDER.filter(k => Boolean(state.sections[k]?.generatedImage)).length;
    $('#insight-source-count').textContent = `첨부 ${imgCount}장 · AI실사 ${genCount}장`;

    $('#image-analysis-summary').textContent = state.imageAnalysis.summary;
    $('#paletteSwatches').innerHTML = (state.imageAnalysis.palette || []).map(hex => `
      <span class="w-4 h-4 rounded-full border border-light-outline-variant" title="${safeText(hex)}" style="background:${safeText(hex)}"></span>
    `).join('');

    $('#image-analysis-badges').innerHTML = (state.imageAnalysis.badges || []).map(b => `
      <span class="px-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">${safeText(b)}</span>
    `).join('');

    $('#insight-cert-title').textContent = state.insight.certTitle;
    $('#insight-cert-body').textContent = state.insight.certBody;

    $('#insight-sources').innerHTML = (state.insight.sources || []).map(src => `
      <a href="${safeText(src.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-xs px-sm py-0.5 rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-secondary hover:border-light-secondary truncate max-w-[200px]">
        <span class="material-symbols-outlined text-label-md" aria-hidden="true">open_in_new</span>
        <span class="truncate">${safeText(src.title)}</span>
      </a>`).join('');

    const chipsEl = $('#keywordChips');
    chipsEl.innerHTML = (state.insight.keywords || []).map((kw, idx) => `
      <span class="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-md">
        #${safeText(kw)}
        <button type="button" data-remove-kw="${idx}" aria-label="키워드 삭제" class="hover:opacity-70 leading-none">×</button>
      </span>`).join('');

    chipsEl.querySelectorAll('[data-remove-kw]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.insight.keywords.splice(Number(btn.dataset.removeKw), 1);
        renderInsights();
        renderPreview();
        saveDraft(true);
      });
    });

    const readyImgCount = state.sectionOrder.filter(k => state.sections[k]?.enabled && Boolean(resolveSectionImage(k))).length;
    const totalEnabled = state.sectionOrder.filter(k => state.sections[k]?.enabled).length;
    $('#section-image-status').textContent = `상세페이지 860px 규격 · 활성 섹션 ${totalEnabled}개 중 ${readyImgCount}개 섹션에 이미지 배치됨`;
  }

  function renderSectionVisualSlot(secKey) {
    const resolved = resolveSectionImage(secKey);
    const ratio = state.sections[secKey]?.aspectRatio || SECTION_META[secKey].defaultRatio;
    const spec = ASPECT_SPECS[ratio] || ASPECT_SPECS['4:3'];

    if (resolved) {
      const assignedUpload = resolved.source === 'uploaded'
        ? getRelevantUploadedImages().find(i => i.src === resolved.src && !i.isDefaultSample)
        : null;
      return `
        <div class="relative group w-full">
          <img src="${safeText(resolved.src)}" alt="${safeText(SECTION_META[secKey].name)}" class="w-full h-auto block rounded-md border border-light-outline-variant">
          <div class="absolute top-sm right-sm flex flex-wrap items-center justify-end gap-xs opacity-95">
            <span class="px-sm py-0.5 rounded-full bg-light-inverse-surface/80 text-light-inverse-on-surface font-label text-label-sm">${safeText(resolved.label)}</span>
            ${assignedUpload ? `
              <button type="button" data-quick-compose="${assignedUpload.id}" class="inline-flex items-center gap-xs px-sm py-0.5 rounded-full ${assignedUpload.needsFit ? 'bg-light-tertiary text-light-on-tertiary' : 'bg-light-secondary text-light-on-secondary'} hover:opacity-90 font-label text-label-sm shadow-sm">
                <span class="material-symbols-outlined text-label-md" aria-hidden="true">auto_fix_high</span>
                ${assignedUpload.isComposited ? '배경 재합성' : '누끼·배경 합성'}
              </button>` : ''}
            <button type="button" data-quick-gen="${secKey}" class="inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm shadow-sm">
              <span class="material-symbols-outlined text-label-md" aria-hidden="true">photo_camera</span>
              실사 재생성
            </button>
          </div>
        </div>`;
    }

    if (!SECTION_META[secKey].needsImage) return '';

    return `
      <div class="p-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low/60 flex flex-col sm:flex-row sm:items-center justify-between gap-sm">
        <div class="flex items-start sm:items-center gap-sm min-w-0">
          <span class="material-symbols-outlined text-light-secondary text-title-lg shrink-0" aria-hidden="true">photo_camera</span>
          <div class="flex flex-col min-w-0">
            <span class="font-label text-label-sm text-light-primary">${SECTION_META[secKey].photoRole} · ${spec.label}</span>
            <span class="font-body text-label-md text-light-on-surface-variant truncate">${safeText(state.sections[secKey].imagePrompt || '')}</span>
          </div>
        </div>
        <button type="button" data-quick-gen="${secKey}" class="inline-flex items-center justify-center gap-xs px-md py-xs rounded bg-light-secondary text-light-on-secondary hover:opacity-90 font-label text-label-md shrink-0">
          <span class="material-symbols-outlined text-body-lg" aria-hidden="true">auto_awesome</span>
          실사 이미지 생성
        </button>
      </div>`;
  }

  function renderPreview() {
    const canvas = $('#previewCanvas');
    const colorMap = {
      primary: 'text-light-primary',
      secondary: 'text-light-secondary',
      tertiary: 'text-light-tertiary'
    };

    const blockRenderers = {
      hero: () => {
        const b = state.sections.hero;
        if (!b.enabled) return '';
        return `
          <div class="bg-light-surface-container-low px-xl py-2xl text-center flex flex-col items-center gap-lg">
            <span class="px-lg py-sm rounded-full bg-light-primary text-light-on-primary font-label text-[14px] leading-tight">${safeText(b.eyebrow)}</span>
            <h3 class="font-headline text-[28px] sm:text-[34px] font-bold leading-[1.35] tracking-tight text-light-on-surface text-balance">${nl2br(b.title)}</h3>
            <p class="font-body text-[16px] sm:text-[18px] leading-[1.72] text-light-on-surface-variant text-pretty max-w-xl">${formatKoreanProseHtml(b.subtitle)}</p>
            ${state.productPrice ? `
              <div class="inline-flex items-center gap-sm px-xl py-sm rounded-full bg-light-surface-container-lowest border border-light-outline-variant">
                <span class="font-label text-[15px] text-light-on-surface-variant">${safeText(state.category)}</span>
                <span class="font-label text-[17px] font-bold text-light-tertiary tabular-nums">${safeText(state.productPrice)}</span>
              </div>` : ''}
            <div class="w-full pt-sm">${renderSectionVisualSlot('hero')}</div>
          </div>`;
      },
      problem: () => {
        const b = state.sections.problem;
        if (!b.enabled) return '';
        return `
          <div class="px-xl py-2xl border-t border-light-outline-variant flex flex-col gap-lg">
            <div class="flex flex-col gap-sm text-center">
              <span class="font-label text-[14px] font-bold tracking-wide text-light-tertiary">${safeText(b.eyebrow)}</span>
              <h4 class="font-headline text-[23px] sm:text-[26px] font-bold leading-[1.38] text-light-on-surface">${safeText(b.title)}</h4>
            </div>
            <div class="flex flex-col gap-sm">
              ${(b.pains || []).map(pain => `
                <div class="p-lg rounded bg-light-surface-container-low border border-light-outline-variant flex items-start gap-md">
                  <span class="material-symbols-outlined text-light-tertiary text-[22px] shrink-0 mt-0.5" aria-hidden="true">error_outline</span>
                  <span class="font-body text-[16px] sm:text-[17px] leading-[1.65] text-light-on-surface">${safeText(pain)}</span>
                </div>`).join('')}
            </div>
            <div class="p-lg rounded bg-light-primary text-light-on-primary font-body text-[16px] sm:text-[17px] leading-[1.72]">
              ${formatKoreanProseHtml(b.solution)}
            </div>
            ${renderSectionVisualSlot('problem')}
          </div>`;
      },
      checkpoints: () => {
        const b = state.sections.checkpoints;
        if (!b.enabled) return '';
        return `
          <div class="px-xl py-2xl border-t border-light-outline-variant flex flex-col gap-lg">
            <span class="font-label text-[14px] font-bold tracking-wide text-light-primary text-center">${safeText(b.eyebrow)}</span>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-md">
              ${(b.items || []).map(item => `
                <div class="p-lg rounded bg-light-surface-container-low text-center flex flex-col items-center gap-sm">
                  <span class="material-symbols-outlined ${colorMap[item.color] || 'text-light-primary'} text-[28px]" aria-hidden="true">${safeText(item.icon || 'verified')}</span>
                  <span class="font-label text-[17px] font-bold leading-[1.38] text-light-on-surface">${safeText(item.title)}</span>
                  <span class="font-body text-[15px] leading-[1.6] text-light-on-surface-variant">${safeText(item.desc)}</span>
                </div>`).join('')}
            </div>
            ${renderSectionVisualSlot('checkpoints')}
          </div>`;
      },
      freshness: () => {
        const b = state.sections.freshness;
        if (!b.enabled) return '';
        return `
          <div class="px-xl py-2xl border-t border-light-outline-variant flex flex-col gap-lg">
            <div class="flex flex-col gap-sm">
              <span class="font-label text-[14px] font-bold tracking-wide text-light-secondary">${safeText(b.eyebrow)}</span>
              <h4 class="font-headline text-[23px] sm:text-[26px] font-bold leading-[1.38] text-light-on-surface">${safeText(b.title)}</h4>
              <p class="font-body text-[16px] sm:text-[17px] leading-[1.75] text-light-on-surface-variant text-pretty">${formatKoreanProseHtml(b.body)}</p>
            </div>
            ${renderSectionVisualSlot('freshness')}
            ${state.insight.keywords && state.insight.keywords.length ? `
              <div class="flex flex-wrap gap-sm pt-xs">
                ${state.insight.keywords.map(k => `<span class="px-md py-xs rounded-full bg-light-surface-container text-light-primary font-label text-[14px]">#${safeText(k)}</span>`).join('')}
              </div>` : ''}
          </div>`;
      },
      origin: () => {
        const b = state.sections.origin;
        if (!b.enabled) return '';
        return `
          <div class="px-xl py-2xl border-t border-light-outline-variant bg-light-surface-container-low/40 flex flex-col gap-lg">
            <div class="flex flex-col gap-sm">
              <span class="font-label text-[14px] font-bold tracking-wide text-light-primary">${safeText(b.eyebrow)}</span>
              <h4 class="font-headline text-[23px] sm:text-[26px] font-bold leading-[1.38] text-light-on-surface">${safeText(b.title)}</h4>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-md">
              ${(b.steps || []).map(st => `
                <div class="p-lg rounded bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-sm">
                  <span class="font-mono text-[13px] font-semibold text-light-secondary">${safeText(st.step)}</span>
                  <span class="font-label text-[17px] font-bold leading-[1.4] text-light-on-surface">${safeText(st.title)}</span>
                  <p class="font-body text-[15px] leading-[1.65] text-light-on-surface-variant">${safeText(st.desc)}</p>
                </div>`).join('')}
            </div>
            ${renderSectionVisualSlot('origin')}
          </div>`;
      },
      recipe: () => {
        const b = state.sections.recipe;
        if (!b.enabled) return '';
        return `
          <div class="px-xl py-2xl border-t border-light-outline-variant flex flex-col gap-lg">
            <div class="flex flex-col gap-sm">
              <span class="font-label text-[14px] font-bold tracking-wide text-light-secondary">${safeText(b.eyebrow)}</span>
              <h4 class="font-headline text-[23px] sm:text-[26px] font-bold leading-[1.38] text-light-on-surface">${safeText(b.title)}</h4>
            </div>
            <div class="flex flex-col gap-sm">
              ${(b.tips || []).map((tip, idx) => `
                <div class="p-lg rounded bg-light-surface-container-low border border-light-outline-variant flex items-start gap-md">
                  <span class="w-8 h-8 rounded-full bg-light-secondary text-light-on-secondary font-mono text-[14px] font-bold flex items-center justify-center shrink-0 mt-0.5">0${idx + 1}</span>
                  <div class="flex flex-col gap-xs min-w-0">
                    <span class="font-label text-[17px] font-bold leading-[1.4] text-light-on-surface">${safeText(tip.title)}</span>
                    <span class="font-body text-[16px] leading-[1.68] text-light-on-surface-variant">${formatKoreanProseHtml(tip.desc)}</span>
                  </div>
                </div>`).join('')}
            </div>
            ${renderSectionVisualSlot('recipe')}
          </div>`;
      },
      reviews: () => {
        const b = state.sections.reviews;
        if (!b.enabled) return '';
        return `
          <div class="px-xl py-2xl border-t border-light-outline-variant bg-light-surface-container-low/40 flex flex-col gap-lg">
            <div class="flex flex-wrap items-center justify-between gap-sm">
              <div class="flex flex-col gap-sm">
                <span class="font-label text-[14px] font-bold tracking-wide text-light-tertiary">${safeText(b.eyebrow)}</span>
                <h4 class="font-headline text-[23px] sm:text-[26px] font-bold leading-[1.38] text-light-on-surface">${safeText(b.title)}</h4>
              </div>
              <span class="px-lg py-xs rounded-full bg-light-warning-container text-light-on-warning-container font-mono text-[15px] font-bold tabular-nums">★ ${safeText(b.rating || '4.9')} / 5.0</span>
            </div>
            <div class="p-lg rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-[15px] sm:text-[16px] leading-[1.6] text-light-primary">
              ${safeText(b.specSummary)}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-md">
              ${(b.items || []).map(rv => `
                <div class="p-lg rounded bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-sm">
                  <span class="font-label text-[14px] font-bold text-light-secondary">${safeText(rv.author)}</span>
                  <p class="font-body text-[16px] leading-[1.7] text-light-on-surface">“${formatKoreanProseHtml(rv.quote)}”</p>
                </div>`).join('')}
            </div>
            ${renderSectionVisualSlot('reviews')}
          </div>`;
      },
      delivery: () => {
        const b = state.sections.delivery;
        if (!b.enabled) return '';
        return `
          <div class="px-xl py-2xl border-t border-light-outline-variant bg-light-surface-container-low/60 flex flex-col gap-lg">
            <div class="flex flex-col gap-sm">
              <span class="font-label text-[14px] font-bold tracking-wide text-light-primary">${safeText(b.eyebrow)}</span>
              <h4 class="font-headline text-[22px] sm:text-[25px] font-bold leading-[1.38] text-light-on-surface">${safeText(b.title)}</h4>
            </div>
            ${renderSectionVisualSlot('delivery')}
            <div class="flex flex-col divide-y divide-light-outline-variant border border-light-outline-variant rounded bg-light-surface-container-lowest">
              ${(b.rows || []).map(row => `
                <div class="p-lg flex flex-col sm:flex-row sm:items-start gap-xs sm:gap-lg">
                  <span class="font-label text-[15px] font-bold text-light-primary sm:w-32 shrink-0">${safeText(row.label)}</span>
                  <span class="font-body text-[15px] sm:text-[16px] leading-[1.68] text-light-on-surface-variant flex-1">${safeText(row.value)}</span>
                </div>`).join('')}
            </div>
          </div>`;
      }
    };

    const html = state.sectionOrder.map(key => (blockRenderers[key] ? blockRenderers[key]() : '')).join('');
    canvas.innerHTML = html || `<div class="p-2xl text-center font-body text-body-md text-light-on-surface-variant">표시 중인 섹션이 없습니다.</div>`;

    canvas.querySelectorAll('[data-quick-gen]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.quickGen;
        btn.disabled = true;
        btn.textContent = '실사 생성 중…';
        await generateImageForSection(key, false);
      });
    });

    canvas.querySelectorAll('[data-quick-compose]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const target = state.images.find(i => i.id === btn.dataset.quickCompose);
        if (!target) return;
        btn.disabled = true;
        btn.textContent = '누끼·배경 합성 중…';
        await composeUploadedProductImage(target, false);
      });
    });
  }

  function renderSectionEditor() {
    const wrap = $('#sectionEditorWrap');
    const activeCount = state.sectionOrder.filter(k => state.sections[k]?.enabled).length;
    const secTab = document.querySelector('[data-preview-mode="sections"]');
    if (secTab) secTab.textContent = `섹션 구조 (${activeCount}/${state.sectionOrder.length})`;

    wrap.innerHTML = state.sectionOrder.map((key, idx) => {
      const sec = state.sections[key];
      const meta = SECTION_META[key];
      const resolvedImg = resolveSectionImage(key);
      const ratio = sec.aspectRatio || meta.defaultRatio;
      let fieldsHtml = '';

      if (key === 'hero') {
        fieldsHtml = `
          <div class="grid grid-cols-1 gap-sm">
            <input type="text" data-sec="hero" data-field="eyebrow" value="${safeText(sec.eyebrow)}" placeholder="상단 배지" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md">
            <textarea rows="2" data-sec="hero" data-field="title" placeholder="메인 헤드라인" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">${safeText(sec.title)}</textarea>
            <textarea rows="2" data-sec="hero" data-field="subtitle" placeholder="서브 카피" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">${safeText(sec.subtitle)}</textarea>
          </div>`;
      } else if (key === 'problem') {
        fieldsHtml = `
          <div class="flex flex-col gap-sm">
            <input type="text" data-sec="problem" data-field="title" value="${safeText(sec.title)}" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg">
            ${(sec.pains || []).map((p, i) => `
              <input type="text" data-sec="problem" data-arr="pains" data-idx="${i}" value="${safeText(p)}" placeholder="고객 고민 ${i + 1}" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">`).join('')}
            <textarea rows="2" data-sec="problem" data-field="solution" placeholder="해결 제안" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">${safeText(sec.solution)}</textarea>
          </div>`;
      } else if (key === 'checkpoints') {
        fieldsHtml = `
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-sm">
            ${(sec.items || []).map((item, i) => `
              <div class="p-sm rounded bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-xs">
                <span class="font-mono text-label-sm text-light-on-surface-variant">POINT 0${i + 1}</span>
                <input type="text" data-sec="checkpoints" data-arr="items" data-idx="${i}" data-field="title" value="${safeText(item.title)}" class="w-full px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant font-label text-label-md">
                <input type="text" data-sec="checkpoints" data-arr="items" data-idx="${i}" data-field="desc" value="${safeText(item.desc)}" class="w-full px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-label-md">
              </div>`).join('')}
          </div>`;
      } else if (key === 'freshness') {
        fieldsHtml = `
          <div class="grid grid-cols-1 gap-sm">
            <input type="text" data-sec="freshness" data-field="title" value="${safeText(sec.title)}" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg">
            <textarea rows="3" data-sec="freshness" data-field="body" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">${safeText(sec.body)}</textarea>
          </div>`;
      } else if (key === 'origin') {
        fieldsHtml = `
          <div class="flex flex-col gap-sm">
            <input type="text" data-sec="origin" data-field="title" value="${safeText(sec.title)}" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg">
            ${(sec.steps || []).map((st, i) => `
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-xs">
                <input type="text" data-sec="origin" data-arr="steps" data-idx="${i}" data-field="title" value="${safeText(st.title)}" class="px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md">
                <input type="text" data-sec="origin" data-arr="steps" data-idx="${i}" data-field="desc" value="${safeText(st.desc)}" class="sm:col-span-2 px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">
              </div>`).join('')}
          </div>`;
      } else if (key === 'recipe') {
        fieldsHtml = `
          <div class="flex flex-col gap-sm">
            <input type="text" data-sec="recipe" data-field="title" value="${safeText(sec.title)}" class="w-full px-md py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-lg">
            ${(sec.tips || []).map((tip, i) => `
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-xs">
                <input type="text" data-sec="recipe" data-arr="tips" data-idx="${i}" data-field="title" value="${safeText(tip.title)}" class="px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md">
                <input type="text" data-sec="recipe" data-arr="tips" data-idx="${i}" data-field="desc" value="${safeText(tip.desc)}" class="sm:col-span-2 px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">
              </div>`).join('')}
          </div>`;
      } else if (key === 'reviews') {
        fieldsHtml = `
          <div class="flex flex-col gap-sm">
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-xs">
              <input type="text" data-sec="reviews" data-field="title" value="${safeText(sec.title)}" class="sm:col-span-3 px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md">
              <input type="text" data-sec="reviews" data-field="rating" value="${safeText(sec.rating)}" placeholder="평점" class="px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-mono text-mono-md">
            </div>
            <input type="text" data-sec="reviews" data-field="specSummary" value="${safeText(sec.specSummary)}" placeholder="상품 구성·규격 요약" class="w-full px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">
            ${(sec.items || []).map((rv, i) => `
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-xs">
                <input type="text" data-sec="reviews" data-arr="items" data-idx="${i}" data-field="author" value="${safeText(rv.author)}" class="px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md">
                <input type="text" data-sec="reviews" data-arr="items" data-idx="${i}" data-field="quote" value="${safeText(rv.quote)}" class="sm:col-span-2 px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">
              </div>`).join('')}
          </div>`;
      } else if (key === 'delivery') {
        fieldsHtml = `
          <div class="flex flex-col gap-sm">
            ${(sec.rows || []).map((row, i) => `
              <div class="grid grid-cols-1 sm:grid-cols-4 gap-xs">
                <input type="text" data-sec="delivery" data-arr="rows" data-idx="${i}" data-field="label" value="${safeText(row.label)}" class="px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-md">
                <input type="text" data-sec="delivery" data-arr="rows" data-idx="${i}" data-field="value" value="${safeText(row.value)}" class="sm:col-span-3 px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md">
              </div>`).join('')}
          </div>`;
      }

      return `
        <article class="p-lg rounded-md border ${sec.enabled ? 'border-light-outline-variant bg-light-surface-container-low' : 'border-dashed border-light-outline-variant bg-light-surface-container-lowest opacity-70'} flex flex-col gap-md">
          <header class="flex items-center justify-between gap-sm">
            <div class="flex items-center gap-sm">
              <span class="px-sm py-0.5 rounded bg-light-surface-container text-light-primary font-mono text-label-sm">0${idx + 1}</span>
              <h3 class="font-title text-title-md text-light-on-surface">${meta.name}</h3>
            </div>
            <div class="flex items-center gap-xs">
              <button type="button" data-move-sec="${key}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="위로 이동" class="w-8 h-8 inline-flex items-center justify-center rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary disabled:opacity-40">
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_upward</span>
              </button>
              <button type="button" data-move-sec="${key}" data-dir="1" ${idx === state.sectionOrder.length - 1 ? 'disabled' : ''} aria-label="아래로 이동" class="w-8 h-8 inline-flex items-center justify-center rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary disabled:opacity-40">
                <span class="material-symbols-outlined text-title-md" aria-hidden="true">arrow_downward</span>
              </button>
              <label class="inline-flex items-center gap-xs ml-sm cursor-pointer font-label text-label-md text-light-on-surface-variant">
                <input type="checkbox" data-toggle-sec="${key}" ${sec.enabled ? 'checked' : ''} class="rounded border-light-outline-variant text-light-primary focus:ring-light-primary">
                표시
              </label>
            </div>
          </header>

          ${fieldsHtml}

          <!-- Per-Section Real Photo Generation Control Bar -->
          <div class="p-sm rounded bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-sm">
            <div class="flex flex-wrap items-center justify-between gap-sm">
              <div class="flex items-center gap-sm min-w-0">
                ${resolvedImg
                  ? `<img src="${safeText(resolvedImg.src)}" alt="섹션 이미지" class="w-14 h-10 rounded-sm object-cover border border-light-outline-variant shrink-0">`
                  : `<div class="w-14 h-10 rounded-sm bg-light-surface-container flex items-center justify-center text-light-on-surface-variant shrink-0"><span class="material-symbols-outlined text-title-md" aria-hidden="true">photo_camera</span></div>`}
                <div class="flex flex-col min-w-0">
                  <span class="font-label text-label-sm text-light-on-surface">${meta.photoRole} (텍스트 없는 순수 실사)</span>
                  <span class="font-label text-label-sm ${resolvedImg ? 'text-light-secondary' : 'text-light-on-surface-variant'} truncate">${resolvedImg ? safeText(resolvedImg.label) : '미생성 — 아래 프롬프트로 실사 사진 생성'}</span>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-xs shrink-0">
                <select data-sec-ratio="${key}" aria-label="상세페이지 이미지 규격" class="text-label-sm font-label rounded bg-light-surface-container-low border border-light-outline-variant py-xs pl-sm pr-6 text-light-on-surface focus:border-light-primary focus:ring-0">
                  ${Object.entries(ASPECT_SPECS).map(([rk, rv]) => `<option value="${rk}" ${ratio === rk ? 'selected' : ''}>${rv.label}</option>`).join('')}
                </select>
                <button type="button" data-gen-sec-img="${key}" class="inline-flex items-center gap-xs px-sm py-xs rounded bg-light-secondary text-light-on-secondary hover:opacity-90 font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-lg" aria-hidden="true">photo_camera</span>
                  실사 생성
                </button>
                ${resolvedImg ? `<button type="button" data-hide-sec-img="${key}" class="px-sm py-xs rounded bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant hover:text-light-error font-label text-label-sm">숨김</button>` : ''}
              </div>
            </div>
            <input type="text" data-sec="${key}" data-field="imagePrompt" value="${safeText(sec.imagePrompt || '')}" placeholder="생성할 실사 사진 장면 묘사 (예: 사골 떡국 완성 요리, 청정 들녘 자연 풍경 등)" class="w-full px-sm py-xs rounded bg-light-surface-container-low border border-light-outline-variant font-body text-label-md text-light-on-surface-variant focus:border-light-primary focus:ring-0">
          </div>
        </article>`;
    }).join('');

    wrap.querySelectorAll('[data-sec]').forEach(el => {
      el.addEventListener('input', () => {
        const secKey = el.dataset.sec;
        const arrName = el.dataset.arr;
        const field = el.dataset.field;
        const idx = el.dataset.idx !== undefined ? Number(el.dataset.idx) : null;
        if (arrName && idx !== null) {
          if (field) state.sections[secKey][arrName][idx][field] = el.value;
          else state.sections[secKey][arrName][idx] = el.value;
        } else if (field) {
          state.sections[secKey][field] = el.value;
        }
        renderPreview();
      });
    });

    wrap.querySelectorAll('[data-sec-ratio]').forEach(sel => {
      sel.addEventListener('change', () => {
        state.sections[sel.dataset.secRatio].aspectRatio = sel.value;
        renderPreview();
        saveDraft(true);
      });
    });

    wrap.querySelectorAll('[data-toggle-sec]').forEach(cb => {
      cb.addEventListener('change', () => {
        state.sections[cb.dataset.toggleSec].enabled = cb.checked;
        renderSectionEditor();
        renderPreview();
        renderInsights();
        saveDraft(true);
      });
    });

    wrap.querySelectorAll('[data-move-sec]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.moveSec;
        const dir = Number(btn.dataset.dir);
        const i = state.sectionOrder.indexOf(key);
        const target = i + dir;
        if (target < 0 || target >= state.sectionOrder.length) return;
        [state.sectionOrder[i], state.sectionOrder[target]] = [state.sectionOrder[target], state.sectionOrder[i]];
        renderSectionEditor();
        renderPreview();
        saveDraft(true);
      });
    });

    wrap.querySelectorAll('[data-gen-sec-img]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const key = btn.dataset.genSecImg;
        btn.disabled = true;
        btn.textContent = '실사 생성 중…';
        await generateImageForSection(key, false);
      });
    });

    wrap.querySelectorAll('[data-hide-sec-img]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.hideSecImg;
        state.sections[key].imageMode = 'none';
        renderSectionEditor();
        renderPreview();
        renderInsights();
        saveDraft(true);
      });
    });
  }

  function syncPreviewModeUI() {
    const isPreview = previewMode === 'preview';
    $('#previewCanvasWrap').classList.toggle('hidden', !isPreview);
    $('#sectionEditorWrap').classList.toggle('hidden', isPreview);

    document.querySelectorAll('.preview-tab').forEach(tab => {
      const match = tab.dataset.previewMode === previewMode;
      tab.setAttribute('aria-selected', String(match));
      tab.classList.toggle('bg-light-surface-container-lowest', match);
      tab.classList.toggle('text-light-primary', match);
      tab.classList.toggle('border', match);
      tab.classList.toggle('border-light-outline-variant', match);
      tab.classList.toggle('text-light-on-surface-variant', !match);
    });
  }

  function renderAll() {
    syncInputs();
    renderImages();
    renderInsights();
    renderPreview();
    renderSectionEditor();
    syncPreviewModeUI();
  }

  /* ── Standalone 860px 8-Section E-Commerce HTML Export ───── */
  function generateStandaloneDetailHtml() {
    const parts = [];
    for (const key of state.sectionOrder) {
      const b = state.sections[key];
      if (!b || !b.enabled) continue;
      const img = resolveSectionImage(key);
      const imgTag = img
        ? `<img src="${safeText(img.src)}" alt="${safeText(SECTION_META[key].name)}" style="width:100%;height:auto;border-radius:12px;border:1px solid #C2C8BF;display:block;margin-top:18px;">`
        : '';

      if (key === 'hero') {
        parts.push(`
  <section style="background:#EFF5ED;padding:52px 32px;text-align:center;">
    <span style="display:inline-block;padding:8px 18px;border-radius:999px;background:#335337;color:#FFFFFF;font-size:15px;font-weight:700;">${safeText(b.eyebrow)}</span>
    <h1 style="margin:20px 0 14px;font-size:36px;line-height:1.35;color:#171D18;font-weight:700;text-wrap:balance;">${nl2br(b.title)}</h1>
    <p style="margin:0 auto 24px;max-width:640px;font-size:19px;line-height:1.75;color:#424841;text-wrap:pretty;">${formatKoreanProseHtml(b.subtitle)}</p>
    ${state.productPrice ? `<div style="display:inline-block;padding:10px 22px;border-radius:999px;background:#FFFFFF;border:1px solid #C2C8BF;font-size:18px;font-weight:700;color:#833200;margin-bottom:10px;">${safeText(state.productPrice)}</div>` : ''}
    ${imgTag}
  </section>`);
      } else if (key === 'problem') {
        const painHtml = (b.pains || []).map(p => `<div style="padding:16px 20px;background:#EFF5ED;border-radius:10px;margin-bottom:10px;font-size:18px;line-height:1.65;color:#171D18;">• ${safeText(p)}</div>`).join('');
        parts.push(`
  <section style="padding:48px 32px;border-top:1px solid #E3EAE1;background:#FFFFFF;">
    <div style="text-align:center;font-size:15px;font-weight:700;color:#833200;margin-bottom:8px;">${safeText(b.eyebrow)}</div>
    <h2 style="text-align:center;margin:0 0 22px;font-size:28px;line-height:1.38;color:#171D18;font-weight:700;text-wrap:balance;">${safeText(b.title)}</h2>
    ${painHtml}
    <div style="padding:20px 22px;border-radius:12px;background:#335337;color:#FFFFFF;font-size:18px;line-height:1.75;margin-top:14px;">${formatKoreanProseHtml(b.solution)}</div>
    ${imgTag}
  </section>`);
      } else if (key === 'checkpoints') {
        const cards = (b.items || []).map(item => `
      <div style="flex:1;min-width:200px;background:#EFF5ED;border-radius:12px;padding:24px 18px;text-align:center;">
        <div style="font-size:19px;font-weight:700;color:#171D18;margin-bottom:8px;line-height:1.4;">${safeText(item.title)}</div>
        <div style="font-size:16px;color:#424841;line-height:1.6;">${safeText(item.desc)}</div>
      </div>`).join('');
        parts.push(`
  <section style="padding:48px 32px;border-top:1px solid #E3EAE1;background:#FFFFFF;">
    <div style="text-align:center;font-size:15px;font-weight:700;letter-spacing:0.8px;color:#335337;margin-bottom:22px;">${safeText(b.eyebrow)}</div>
    <div style="display:flex;flex-wrap:wrap;gap:14px;">${cards}</div>
    ${imgTag}
  </section>`);
      } else if (key === 'freshness') {
        const kwHtml = (state.insight.keywords || []).map(k => `<span style="display:inline-block;padding:6px 14px;border-radius:999px;background:#E9F0E7;color:#335337;font-size:15px;font-weight:600;">#${safeText(k)}</span>`).join(' ');
        parts.push(`
  <section style="padding:48px 32px;border-top:1px solid #E3EAE1;background:#FFFFFF;">
    <div style="font-size:15px;font-weight:700;color:#00696B;margin-bottom:8px;">${safeText(b.eyebrow)}</div>
    <h2 style="margin:0 0 14px;font-size:28px;line-height:1.38;color:#171D18;font-weight:700;text-wrap:balance;">${safeText(b.title)}</h2>
    <p style="margin:0;font-size:18px;line-height:1.8;color:#424841;text-wrap:pretty;">${formatKoreanProseHtml(b.body)}</p>
    ${imgTag}
    ${kwHtml ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:18px;">${kwHtml}</div>` : ''}
  </section>`);
      } else if (key === 'origin') {
        const stepsHtml = (b.steps || []).map(st => `
      <div style="flex:1;min-width:200px;background:#FFFFFF;border:1px solid #C2C8BF;border-radius:12px;padding:20px;">
        <div style="font-size:14px;font-weight:700;color:#00696B;margin-bottom:8px;">${safeText(st.step)}</div>
        <div style="font-size:18px;font-weight:700;color:#171D18;margin-bottom:8px;line-height:1.4;">${safeText(st.title)}</div>
        <div style="font-size:16px;line-height:1.68;color:#424841;">${safeText(st.desc)}</div>
      </div>`).join('');
        parts.push(`
  <section style="padding:48px 32px;border-top:1px solid #E3EAE1;background:#F5FBF2;">
    <div style="font-size:15px;font-weight:700;color:#335337;margin-bottom:8px;">${safeText(b.eyebrow)}</div>
    <h2 style="margin:0 0 20px;font-size:27px;line-height:1.38;color:#171D18;font-weight:700;text-wrap:balance;">${safeText(b.title)}</h2>
    <div style="display:flex;flex-wrap:wrap;gap:14px;">${stepsHtml}</div>
    ${imgTag}
  </section>`);
      } else if (key === 'recipe') {
        const tipsHtml = (b.tips || []).map((t, idx) => `
      <div style="padding:18px 20px;border-radius:12px;background:#EFF5ED;margin-bottom:12px;">
        <div style="font-size:19px;font-weight:700;color:#171D18;margin-bottom:6px;line-height:1.4;">0${idx + 1}. ${safeText(t.title)}</div>
        <div style="font-size:17px;line-height:1.72;color:#424841;">${formatKoreanProseHtml(t.desc)}</div>
      </div>`).join('');
        parts.push(`
  <section style="padding:48px 32px;border-top:1px solid #E3EAE1;background:#FFFFFF;">
    <div style="font-size:15px;font-weight:700;color:#00696B;margin-bottom:8px;">${safeText(b.eyebrow)}</div>
    <h2 style="margin:0 0 20px;font-size:27px;line-height:1.38;color:#171D18;font-weight:700;text-wrap:balance;">${safeText(b.title)}</h2>
    ${tipsHtml}
    ${imgTag}
  </section>`);
      } else if (key === 'reviews') {
        const rvHtml = (b.items || []).map(rv => `
      <div style="flex:1;min-width:240px;padding:20px;background:#FFFFFF;border:1px solid #C2C8BF;border-radius:12px;">
        <div style="font-size:15px;font-weight:700;color:#00696B;margin-bottom:8px;">${safeText(rv.author)}</div>
        <div style="font-size:17px;line-height:1.72;color:#171D18;">“${formatKoreanProseHtml(rv.quote)}”</div>
      </div>`).join('');
        parts.push(`
  <section style="padding:48px 32px;border-top:1px solid #E3EAE1;background:#F5FBF2;">
    <div style="font-size:15px;font-weight:700;color:#833200;margin-bottom:8px;">${safeText(b.eyebrow)} · ★ ${safeText(b.rating || '4.9')}</div>
    <h2 style="margin:0 0 16px;font-size:27px;line-height:1.38;color:#171D18;font-weight:700;text-wrap:balance;">${safeText(b.title)}</h2>
    <div style="padding:16px 18px;border-radius:10px;background:#FFFFFF;border:1px solid #C2C8BF;font-size:16px;font-weight:600;color:#335337;margin-bottom:14px;line-height:1.6;">${safeText(b.specSummary)}</div>
    <div style="display:flex;flex-wrap:wrap;gap:14px;">${rvHtml}</div>
    ${imgTag}
  </section>`);
      } else if (key === 'delivery') {
        const rowsHtml = (b.rows || []).map(r => `
        <tr>
          <th style="width:155px;padding:16px 18px;text-align:left;background:#EFF5ED;color:#335337;font-size:16px;font-weight:700;border-bottom:1px solid #E3EAE1;vertical-align:top;">${safeText(r.label)}</th>
          <td style="padding:16px 18px;color:#424841;font-size:16px;line-height:1.7;border-bottom:1px solid #E3EAE1;">${safeText(r.value)}</td>
        </tr>`).join('');
        parts.push(`
  <section style="padding:48px 32px;border-top:1px solid #E3EAE1;background:#F5FBF2;">
    <div style="font-size:15px;font-weight:700;color:#335337;margin-bottom:8px;">${safeText(b.eyebrow)}</div>
    <h2 style="margin:0 0 18px;font-size:25px;line-height:1.38;color:#171D18;font-weight:700;text-wrap:balance;">${safeText(b.title)}</h2>
    ${imgTag}
    <table style="width:100%;border-collapse:collapse;background:#FFFFFF;border:1px solid #C2C8BF;margin-top:20px;">${rowsHtml}</table>
  </section>`);
      }
    }

    return `<!-- 밥상충전소 860px 8섹션 상품 상세페이지 -->
<div style="max-width:${DETAIL_WIDTH}px;margin:0 auto;font-family:'Noto Sans KR',Apple SD Gothic Neo,sans-serif;word-break:keep-all;overflow-wrap:break-word;border:1px solid #C2C8BF;border-radius:12px;overflow:hidden;background:#FFFFFF;">${parts.join('\n')}
</div>`;
  }

  async function copyHtmlToClipboard() {
    const html = generateStandaloneDetailHtml();
    try {
      await navigator.clipboard.writeText(html);
      showToast('자사몰 붙여넣기용 860px 상세페이지 HTML을 복사했습니다.');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = html;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('자사몰 붙여넣기용 860px 상세페이지 HTML을 복사했습니다.');
    }
  }

  /* ── 860px Full Detail-Page PNG Renderer & Downloader ────── */
  function loadCanvasSafeImage(src) {
    return new Promise(resolve => {
      if (!src) return resolve(null);
      const img = new Image();
      img.onload = () => {
        try {
          const tc = document.createElement('canvas');
          tc.width = 2; tc.height = 2;
          const tctx = tc.getContext('2d');
          tctx.drawImage(img, 0, 0, 2, 2);
          tctx.getImageData(0, 0, 1, 1);
          resolve(img);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function wrapParagraph(ctx, text, maxW, options = {}) {
    const { balanced = false, breakSentences = false } = options;
    let source = String(text || '').trim();
    if (!source) return [''];

    // Naturally break multi-sentence Korean prose after sentence endings
    if (breakSentences) {
      source = source.replace(/([.!?])\s+(?=[가-힣A-Za-z0-9(\["'])/g, '$1\n');
    }

    const wrapSingleLineKeepAll = (lineText, limitW) => {
      const words = lineText.trim().split(/\s+/).filter(Boolean);
      if (!words.length) return [''];
      const out = [];
      let cur = '';

      for (const word of words) {
        const candidate = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(candidate).width <= limitW) {
          cur = candidate;
        } else {
          if (cur) out.push(cur);
          // Only break inside a single word if that word alone exceeds limitW
          if (ctx.measureText(word).width > limitW) {
            let chunk = '';
            for (const ch of Array.from(word)) {
              if (ctx.measureText(chunk + ch).width > limitW && chunk) {
                out.push(chunk);
                chunk = ch;
              } else {
                chunk += ch;
              }
            }
            cur = chunk;
          } else {
            cur = word;
          }
        }
      }
      if (cur) out.push(cur);
      return out;
    };

    const allLines = [];
    for (const para of source.split('\n')) {
      const trimmed = para.trim();
      if (!trimmed) continue;

      const greedy = wrapSingleLineKeepAll(trimmed, maxW);
      if (greedy.length <= 1) {
        allLines.push(...greedy);
        continue;
      }

      // Smart orphan-word & balanced line-break optimization for Korean copy
      const lastLineW = ctx.measureText(greedy[greedy.length - 1]).width;
      const shouldBalance = balanced || (greedy.length >= 2 && lastLineW < maxW * 0.34);

      if (shouldBalance && greedy.length <= 4) {
        const fullW = ctx.measureText(trimmed).width;
        const targetLines = greedy.length;
        let best = greedy;
        for (const factor of [1.04, 1.09, 1.15, 1.22]) {
          const targetW = Math.min(maxW, Math.max(maxW * 0.52, (fullW / targetLines) * factor));
          const trial = wrapSingleLineKeepAll(trimmed, targetW);
          if (trial.length === targetLines) {
            best = trial;
            break;
          }
        }
        allLines.push(...best);
      } else {
        allLines.push(...greedy);
      }
    }
    return allLines.length ? allLines : [''];
  }

  function renderDetailToCanvas(ctx, W, sectionImages, measureOnly) {
    const PAD = 40;
    const CW = W - PAD * 2;
    let y = 0;

    function fillRectIf(x, ry, w, h, color) {
      if (measureOnly) return;
      ctx.fillStyle = color;
      ctx.fillRect(x, ry, w, h);
    }

    function drawDivider() {
      if (y > 0) fillRectIf(0, y, W, 1, '#E3EAE1');
    }

    function drawPhoto(img, topGap = 24) {
      if (!img) return;
      y += topGap;
      const drawW = CW;
      const drawH = Math.round((img.height / Math.max(1, img.width)) * drawW);
      if (!measureOnly) {
        ctx.save();
        drawRoundedRectPath(ctx, PAD, y, drawW, drawH, 14);
        ctx.clip();
        ctx.drawImage(img, PAD, y, drawW, drawH);
        ctx.restore();
        ctx.strokeStyle = '#C2C8BF';
        ctx.lineWidth = 1;
        drawRoundedRectPath(ctx, PAD, y, drawW, drawH, 14);
        ctx.stroke();
      }
      y += drawH;
    }

    function drawCenteredPill(text, bgColor, fgColor, borderColor = '', fontSize = 17) {
      ctx.font = `700 ${fontSize}px "Noto Sans KR", sans-serif`;
      const tw = ctx.measureText(text).width;
      const pw = Math.min(CW, tw + 42);
      const ph = fontSize + 24;
      const px = (W - pw) / 2;
      if (!measureOnly) {
        ctx.fillStyle = bgColor;
        drawRoundedRectPath(ctx, px, y, pw, ph, ph / 2);
        ctx.fill();
        if (borderColor) {
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.fillStyle = fgColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, W / 2, y + ph / 2 + 1);
      }
      y += ph;
    }

    function drawLines(lines, x, startY, lineH, color, align = 'left') {
      if (!measureOnly) {
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'top';
        lines.forEach((ln, idx) => ctx.fillText(ln, x, startY + idx * lineH));
      }
      return lines.length * lineH;
    }

    for (const key of state.sectionOrder) {
      const b = state.sections[key];
      if (!b || !b.enabled) continue;
      const img = sectionImages[key] || null;
      const startY = y;

      if (key === 'hero') {
        if (!measureOnly) fillRectIf(0, startY, W, 1, '#EFF5ED');
        y += 56;
        drawCenteredPill(b.eyebrow || '', '#335337', '#FFFFFF', '', 17);
        y += 24;

        ctx.font = '700 40px "Noto Sans KR", sans-serif';
        const titleLines = wrapParagraph(ctx, b.title, CW - 20, { balanced: true });
        y += drawLines(titleLines, W / 2, y, 54, '#171D18', 'center');
        y += 18;

        ctx.font = '400 21px "Noto Sans KR", sans-serif';
        const subLines = wrapParagraph(ctx, b.subtitle, CW - 60, { balanced: true, breakSentences: true });
        y += drawLines(subLines, W / 2, y, 34, '#424841', 'center');

        if (state.productPrice) {
          y += 24;
          const priceLabel = `${state.category}   ${state.productPrice}`;
          drawCenteredPill(priceLabel, '#FFFFFF', '#833200', '#C2C8BF', 19);
        }
        drawPhoto(img, 28);
        y += 56;
      } else if (key === 'problem') {
        drawDivider();
        y += 56;
        ctx.font = '700 16px "Noto Sans KR", sans-serif';
        y += drawLines([b.eyebrow || 'WHY THIS PRODUCT'], W / 2, y, 24, '#833200', 'center');
        y += 8;

        ctx.font = '700 31px "Noto Sans KR", sans-serif';
        const tLines = wrapParagraph(ctx, b.title, CW, { balanced: true });
        y += drawLines(tLines, W / 2, y, 43, '#171D18', 'center');
        y += 26;

        for (const pain of (b.pains || [])) {
          ctx.font = '500 20px "Noto Sans KR", sans-serif';
          const pLines = wrapParagraph(ctx, pain, CW - 92);
          const boxH = Math.max(66, pLines.length * 31 + 32);
          if (!measureOnly) {
            ctx.fillStyle = '#EFF5ED';
            drawRoundedRectPath(ctx, PAD, y, CW, boxH, 12);
            ctx.fill();
            ctx.strokeStyle = '#C2C8BF';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = '#FFDCC3';
            drawRoundedRectPath(ctx, PAD + 20, y + (boxH - 34) / 2, 34, 34, 17);
            ctx.fill();
            ctx.fillStyle = '#833200';
            ctx.font = '700 19px "Noto Sans KR", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('!', PAD + 37, y + boxH / 2 + 1);

            ctx.font = '500 20px "Noto Sans KR", sans-serif';
            drawLines(pLines, PAD + 70, y + (boxH - pLines.length * 31) / 2 + 3, 31, '#171D18', 'left');
          }
          y += boxH + 14;
        }

        y += 8;
        ctx.font = '500 20px "Noto Sans KR", sans-serif';
        const solLines = wrapParagraph(ctx, b.solution, CW - 52, { breakSentences: true });
        const solH = solLines.length * 33 + 42;
        if (!measureOnly) {
          ctx.fillStyle = '#335337';
          drawRoundedRectPath(ctx, PAD, y, CW, solH, 14);
          ctx.fill();
          drawLines(solLines, PAD + 26, y + 22, 33, '#FFFFFF', 'left');
        }
        y += solH;
        drawPhoto(img, 24);
        y += 56;
      } else if (key === 'checkpoints') {
        drawDivider();
        y += 56;
        ctx.font = '700 16px "Noto Sans KR", sans-serif';
        y += drawLines([b.eyebrow || 'CHECK POINT 3가지'], W / 2, y, 24, '#335337', 'center');
        y += 24;

        const items = (b.items || []).slice(0, 3);
        const gap = 16;
        const cardW = (CW - gap * 2) / 3;
        const accentColors = ['#335337', '#00696B', '#833200'];
        let maxCardH = 168;

        const cardLayouts = items.map(it => {
          ctx.font = '700 20px "Noto Sans KR", sans-serif';
          const tl = wrapParagraph(ctx, it.title, cardW - 26, { balanced: true });
          ctx.font = '400 17px "Noto Sans KR", sans-serif';
          const dl = wrapParagraph(ctx, it.desc, cardW - 26, { balanced: true });
          const h = 84 + tl.length * 28 + dl.length * 26 + 26;
          if (h > maxCardH) maxCardH = h;
          return { tl, dl };
        });

        items.forEach((_, idx) => {
          const cx = PAD + idx * (cardW + gap);
          if (!measureOnly) {
            ctx.fillStyle = '#EFF5ED';
            drawRoundedRectPath(ctx, cx, y, cardW, maxCardH, 14);
            ctx.fill();

            ctx.fillStyle = accentColors[idx % 3];
            drawRoundedRectPath(ctx, cx + cardW / 2 - 21, y + 24, 42, 42, 21);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '700 18px "Noto Sans KR", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`0${idx + 1}`, cx + cardW / 2, y + 46);

            ctx.font = '700 20px "Noto Sans KR", sans-serif';
            const th = drawLines(cardLayouts[idx].tl, cx + cardW / 2, y + 80, 28, '#171D18', 'center');
            ctx.font = '400 17px "Noto Sans KR", sans-serif';
            drawLines(cardLayouts[idx].dl, cx + cardW / 2, y + 80 + th + 8, 26, '#424841', 'center');
          }
        });
        y += maxCardH;
        drawPhoto(img, 24);
        y += 56;
      } else if (key === 'freshness') {
        drawDivider();
        y += 56;
        ctx.font = '700 16px "Noto Sans KR", sans-serif';
        y += drawLines([b.eyebrow || 'FRESHNESS STORY'], PAD, y, 24, '#00696B', 'left');
        y += 8;

        ctx.font = '700 31px "Noto Sans KR", sans-serif';
        const tLines = wrapParagraph(ctx, b.title, CW, { balanced: true });
        y += drawLines(tLines, PAD, y, 43, '#171D18', 'left');
        y += 16;

        ctx.font = '400 21px "Noto Sans KR", sans-serif';
        const bodyLines = wrapParagraph(ctx, b.body, CW, { breakSentences: true });
        y += drawLines(bodyLines, PAD, y, 35, '#424841', 'left');

        drawPhoto(img, 24);

        const kws = state.insight.keywords || [];
        if (kws.length) {
          y += 22;
          let kx = PAD;
          let ky = y;
          ctx.font = '600 16px "Noto Sans KR", sans-serif';
          for (const k of kws) {
            const label = `#${k}`;
            const kwW = ctx.measureText(label).width + 30;
            if (kx + kwW > PAD + CW) {
              kx = PAD;
              ky += 44;
            }
            if (!measureOnly) {
              ctx.fillStyle = '#E9F0E7';
              drawRoundedRectPath(ctx, kx, ky, kwW, 36, 18);
              ctx.fill();
              ctx.fillStyle = '#335337';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(label, kx + kwW / 2, ky + 19);
            }
            kx += kwW + 10;
          }
          y = ky + 36;
        }
        y += 56;
      } else if (key === 'origin') {
        drawDivider();
        y += 56;
        ctx.font = '700 16px "Noto Sans KR", sans-serif';
        y += drawLines([b.eyebrow || 'FARM TO TABLE PROCESS'], PAD, y, 24, '#335337', 'left');
        y += 8;

        ctx.font = '700 30px "Noto Sans KR", sans-serif';
        y += drawLines(wrapParagraph(ctx, b.title, CW, { balanced: true }), PAD, y, 42, '#171D18', 'left');
        y += 24;

        const steps = (b.steps || []).slice(0, 3);
        const gap = 16;
        const cardW = (CW - gap * 2) / 3;
        let maxH = 180;
        const stepLayouts = steps.map(st => {
          ctx.font = '700 20px "Noto Sans KR", sans-serif';
          const tl = wrapParagraph(ctx, st.title, cardW - 36, { balanced: true });
          ctx.font = '400 17px "Noto Sans KR", sans-serif';
          const dl = wrapParagraph(ctx, st.desc, cardW - 36);
          const h = 58 + tl.length * 28 + dl.length * 27 + 28;
          if (h > maxH) maxH = h;
          return { tl, dl };
        });

        steps.forEach((st, idx) => {
          const sx = PAD + idx * (cardW + gap);
          if (!measureOnly) {
            ctx.fillStyle = '#FFFFFF';
            drawRoundedRectPath(ctx, sx, y, cardW, maxH, 14);
            ctx.fill();
            ctx.strokeStyle = '#C2C8BF';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.font = '700 15px "Source Code Pro", monospace';
            drawLines([st.step || `STEP 0${idx + 1}`], sx + 18, y + 22, 22, '#00696B', 'left');

            ctx.font = '700 20px "Noto Sans KR", sans-serif';
            const th = drawLines(stepLayouts[idx].tl, sx + 18, y + 50, 28, '#171D18', 'left');
            ctx.font = '400 17px "Noto Sans KR", sans-serif';
            drawLines(stepLayouts[idx].dl, sx + 18, y + 50 + th + 10, 27, '#424841', 'left');
          }
        });
        y += maxH;
        drawPhoto(img, 24);
        y += 56;
      } else if (key === 'recipe') {
        drawDivider();
        y += 56;
        ctx.font = '700 16px "Noto Sans KR", sans-serif';
        y += drawLines([b.eyebrow || 'BEST RECIPE & TIP'], PAD, y, 24, '#00696B', 'left');
        y += 8;

        ctx.font = '700 30px "Noto Sans KR", sans-serif';
        y += drawLines(wrapParagraph(ctx, b.title, CW, { balanced: true }), PAD, y, 42, '#171D18', 'left');
        y += 24;

        (b.tips || []).forEach((tip, idx) => {
          ctx.font = '700 21px "Noto Sans KR", sans-serif';
          const tl = wrapParagraph(ctx, tip.title, CW - 98);
          ctx.font = '400 19px "Noto Sans KR", sans-serif';
          const dl = wrapParagraph(ctx, tip.desc, CW - 98, { breakSentences: true });
          const boxH = tl.length * 30 + dl.length * 30 + 44;

          if (!measureOnly) {
            ctx.fillStyle = '#EFF5ED';
            drawRoundedRectPath(ctx, PAD, y, CW, boxH, 14);
            ctx.fill();
            ctx.strokeStyle = '#C2C8BF';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = '#00696B';
            drawRoundedRectPath(ctx, PAD + 22, y + 22, 40, 40, 20);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '700 16px "Source Code Pro", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`0${idx + 1}`, PAD + 42, y + 43);

            ctx.font = '700 21px "Noto Sans KR", sans-serif';
            const th = drawLines(tl, PAD + 76, y + 20, 30, '#171D18', 'left');
            ctx.font = '400 19px "Noto Sans KR", sans-serif';
            drawLines(dl, PAD + 76, y + 20 + th + 6, 30, '#424841', 'left');
          }
          y += boxH + 14;
        });
        drawPhoto(img, 18);
        y += 56;
      } else if (key === 'reviews') {
        drawDivider();
        y += 56;
        ctx.font = '700 16px "Noto Sans KR", sans-serif';
        y += drawLines([`${b.eyebrow || 'SPEC & REAL REVIEWS'}   ★ ${b.rating || '4.9'} / 5.0`], PAD, y, 24, '#833200', 'left');
        y += 8;

        ctx.font = '700 30px "Noto Sans KR", sans-serif';
        y += drawLines(wrapParagraph(ctx, b.title, CW, { balanced: true }), PAD, y, 42, '#171D18', 'left');
        y += 18;

        ctx.font = '600 18px "Noto Sans KR", sans-serif';
        const specLines = wrapParagraph(ctx, b.specSummary, CW - 40);
        const specH = specLines.length * 28 + 30;
        if (!measureOnly) {
          ctx.fillStyle = '#FFFFFF';
          drawRoundedRectPath(ctx, PAD, y, CW, specH, 12);
          ctx.fill();
          ctx.strokeStyle = '#C2C8BF';
          ctx.lineWidth = 1;
          ctx.stroke();
          drawLines(specLines, PAD + 20, y + 16, 28, '#335337', 'left');
        }
        y += specH + 18;

        const rvs = (b.items || []).slice(0, 2);
        const gap = 16;
        const cardW = rvs.length > 1 ? (CW - gap) / 2 : CW;
        let maxRvH = 140;
        const rvLayouts = rvs.map(rv => {
          ctx.font = '400 19px "Noto Sans KR", sans-serif';
          const ql = wrapParagraph(ctx, `“${rv.quote}”`, cardW - 40, { breakSentences: true });
          const h = 56 + ql.length * 30 + 26;
          if (h > maxRvH) maxRvH = h;
          return ql;
        });

        rvs.forEach((rv, idx) => {
          const rx = PAD + idx * (cardW + gap);
          if (!measureOnly) {
            ctx.fillStyle = '#FFFFFF';
            drawRoundedRectPath(ctx, rx, y, cardW, maxRvH, 14);
            ctx.fill();
            ctx.strokeStyle = '#C2C8BF';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.font = '700 16px "Noto Sans KR", sans-serif';
            drawLines([rv.author || '실구매 고객님'], rx + 20, y + 22, 24, '#00696B', 'left');
            ctx.font = '400 19px "Noto Sans KR", sans-serif';
            drawLines(rvLayouts[idx], rx + 20, y + 52, 30, '#171D18', 'left');
          }
        });
        y += maxRvH;
        drawPhoto(img, 24);
        y += 56;
      } else if (key === 'delivery') {
        drawDivider();
        y += 56;
        ctx.font = '700 16px "Noto Sans KR", sans-serif';
        y += drawLines([b.eyebrow || 'STORAGE & DELIVERY'], PAD, y, 24, '#335337', 'left');
        y += 8;

        ctx.font = '700 28px "Noto Sans KR", sans-serif';
        y += drawLines(wrapParagraph(ctx, b.title, CW, { balanced: true }), PAD, y, 40, '#171D18', 'left');

        drawPhoto(img, 22);
        y += 22;

        const rows = b.rows || [];
        const labelColW = 190;
        const valColW = CW - labelColW - 40;
        const rowMetrics = rows.map(r => {
          ctx.font = '400 18px "Noto Sans KR", sans-serif';
          const vl = wrapParagraph(ctx, r.value, valColW);
          return { vl, h: Math.max(60, vl.length * 29 + 30) };
        });
        const totalTableH = rowMetrics.reduce((s, m) => s + m.h, 0);

        if (!measureOnly) {
          ctx.fillStyle = '#FFFFFF';
          drawRoundedRectPath(ctx, PAD, y, CW, totalTableH, 12);
          ctx.fill();
          ctx.strokeStyle = '#C2C8BF';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        let ry = y;
        rows.forEach((r, idx) => {
          const rh = rowMetrics[idx].h;
          if (!measureOnly) {
            ctx.fillStyle = '#EFF5ED';
            ctx.fillRect(PAD + 1, ry + 1, labelColW - 1, rh - 1);
            if (idx > 0) {
              ctx.fillStyle = '#E3EAE1';
              ctx.fillRect(PAD, ry, CW, 1);
            }
            ctx.font = '700 17px "Noto Sans KR", sans-serif';
            drawLines([r.label], PAD + 18, ry + 18, 24, '#335337', 'left');
            ctx.font = '400 18px "Noto Sans KR", sans-serif';
            drawLines(rowMetrics[idx].vl, PAD + labelColW + 20, ry + 16, 29, '#424841', 'left');
          }
          ry += rh;
        });

        y += totalTableH + 56;
      }

      if (measureOnly) {
        sectionImages.__bands.push({ key, y: startY, h: y - startY });
      }
    }

    return y;
  }

  async function downloadDetailPng() {
    const btn = $('#download-png-btn');
    const label = $('#download-png-label');
    btn.disabled = true;
    label.textContent = 'PNG 생성 중…';

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      // Preload all active section images safely
      const sectionImages = { __bands: [] };
      let skippedRelativeSample = false;

      for (const key of state.sectionOrder) {
        const b = state.sections[key];
        if (!b || !b.enabled) continue;
        const resolved = resolveSectionImage(key);
        if (resolved && resolved.src) {
          const loaded = await loadCanvasSafeImage(resolved.src);
          if (loaded) sectionImages[key] = loaded;
          else skippedRelativeSample = true;
        }
      }

      const W = DETAIL_WIDTH; // 860px standard Korean e-commerce detail width
      const measureCanvas = document.createElement('canvas');
      measureCanvas.width = W;
      measureCanvas.height = 100;
      const mCtx = measureCanvas.getContext('2d');
      const totalH = Math.max(400, Math.ceil(renderDetailToCanvas(mCtx, W, sectionImages, true)));

      const outCanvas = document.createElement('canvas');
      outCanvas.width = W;
      outCanvas.height = totalH;
      const ctx = outCanvas.getContext('2d');

      // Paint full white base + section tonal bands first
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, totalH);
      const bandColors = {
        hero: '#EFF5ED',
        problem: '#FFFFFF',
        checkpoints: '#FFFFFF',
        freshness: '#FFFFFF',
        origin: '#F5FBF2',
        recipe: '#FFFFFF',
        reviews: '#F5FBF2',
        delivery: '#EFF5ED'
      };
      for (const band of sectionImages.__bands) {
        ctx.fillStyle = bandColors[band.key] || '#FFFFFF';
        ctx.fillRect(0, band.y, W, band.h);
      }

      // Draw full detail page content
      renderDetailToCanvas(ctx, W, sectionImages, false);

      const blob = await new Promise((resolve, reject) => {
        outCanvas.toBlob(b => (b ? resolve(b) : reject(new Error('PNG 인코딩에 실패했습니다.'))), 'image/png');
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeFile = (state.productName || '상세페이지').replace(/[\\/:*?"<>|]/g, '').slice(0, 40);
      const pngFileName = `상세페이지_${safeFile}_860px.png`;
      a.href = url;
      a.download = pngFileName;
      a.click();
      URL.revokeObjectURL(url);

      showToast(
        skippedRelativeSample
          ? `상세페이지 PNG(${W}×${totalH}px)를 저장했습니다. (기본 샘플 사진은 브라우저 로컬 보안 정책으로 제외되며, 직접 업로드·생성한 사진은 모두 포함됩니다)`
          : `상세페이지 PNG(${W}×${totalH}px) 파일을 다운로드했습니다.`
      );

      // Auto-archive snapshot to Firestore permanent DB + Google Drive (non-blocking)
      if (window.RuahArchiveHub && typeof window.RuahArchiveHub.archiveCurrentWork === 'function') {
        window.RuahArchiveHub.archiveCurrentWork({
          kind: 'detail',
          title: state.productName || '상세페이지',
          brand: state.productBrand || '',
          category: state.category || '',
          summary: `8섹션 상세페이지 PNG(${W}×${totalH}px) 완성 · ${(state.sections?.hero?.title || '').replace(/\n/g, ' ')}`.slice(0, 180),
          tags: state.insight?.keywords || [],
          payloadObj: { detail_draft: state, shared_product: buildHandoffPayload() },
          fileBlob: blob,
          fileName: pngFileName,
          mimeType: 'image/png',
          folderName: state.productName || '상세페이지'
        }).then(() => {
          if (window.RuahWorkCache) window.RuahWorkCache.markCompleted('detail', state.productName);
        }).catch(() => {});
      }
    } catch (err) {
      showToast(`PNG 저장 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      btn.disabled = false;
      label.textContent = 'PNG 저장';
    }
  }

  /* ── Autonomous Sharpest Product Image Fetch + Auto Cutout & Background Composite ── */
  function getRuahWorkerConfig() {
    const cfg = window.RUAH_CLOUD_CONFIG || {};
    const workerUrl = String(localStorage.getItem('ruah_telegram_worker_url_v1') || cfg.TELEGRAM_WORKER_URL || '')
      .trim()
      .replace(/\/+$/, '');
    const secret = String(cfg.ACCESS_PIN || 'ruah2026').trim();
    return { workerUrl, secret };
  }

  function resizeDataUrlIfNeeded(dataUrl, maxW = 1200) {
    return new Promise(resolve => {
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h || w <= maxW) {
          resolve(dataUrl);
          return;
        }
        const scale = maxW / w;
        const c = document.createElement('canvas');
        c.width = Math.round(w * scale);
        c.height = Math.round(h * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.88));
      };
      img.src = dataUrl;
    });
  }

  function showSerperSetupGuideModal() {
    let overlay = document.getElementById('serper-setup-modal');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'serper-setup-modal';
      overlay.className = 'fixed inset-0 z-50 bg-light-inverse-surface/50 backdrop-blur-[2px] flex items-center justify-center p-md';
      overlay.innerHTML = `
        <div class="w-full max-w-lg bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-xl shadow-xl flex flex-col gap-md">
          <div class="flex items-start justify-between gap-sm">
            <div>
              <h2 class="font-title text-title-md text-light-on-surface">구글 이미지 자동수집 키 1회 설정 (무료 2,500회)</h2>
              <p class="font-label text-label-sm text-light-on-surface-variant mt-0.5">신용카드 등록 없이 구글 로그인만으로 30초 만에 발급됩니다.</p>
            </div>
            <button type="button" id="serper-guide-close" class="w-8 h-8 inline-flex items-center justify-center rounded hover:bg-light-surface-container-low">
              <span class="material-symbols-outlined text-title-md">close</span>
            </button>
          </div>
          <ol class="list-decimal pl-5 flex flex-col gap-xs font-body text-body-sm text-light-on-surface leading-relaxed">
            <li><a href="https://serper.dev" target="_blank" rel="noopener" class="text-light-primary underline font-bold">serper.dev</a> 접속 → 구글 계정으로 로그인 (카드 등록 불필요 · 무료 2,500회 제공)</li>
            <li>좌측 <b>API Key</b> 메뉴에서 키 복사</li>
            <li>Cloudflare Workers(<code>ruah-telegram-bot</code>) → <b>Settings → Variables and Secrets → Add</b>에 변수명 <code>SERPER_API_KEY</code> 로 붙여넣고 저장</li>
          </ol>
          <p class="p-sm rounded bg-light-surface-container-low font-label text-label-sm text-light-on-surface-variant">
            💡 키 설정 전에도 웹에서 상품 사진 우클릭 → <b>이미지 복사</b> 후 이 화면에서 <b>Ctrl + V</b>를 누르면 바로 첨부됩니다!
          </p>
          <div class="flex justify-end">
            <button type="button" id="serper-guide-ok" class="px-lg py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md">확인</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      const close = () => overlay.classList.add('hidden');
      overlay.querySelector('#serper-guide-close').addEventListener('click', close);
      overlay.querySelector('#serper-guide-ok').addEventListener('click', close);
      overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    }
    overlay.classList.remove('hidden');
  }

  let isAutoFetchingImage = false;

  async function autoFetchAndComposeProductImage(silent = false) {
    if (isAutoFetchingImage) return false;
    const query = [state.productBrand, state.productName]
      .filter(Boolean)
      .join(' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!query) {
      if (!silent) showToast('먼저 상품명을 입력해 주세요.');
      return false;
    }

    const { workerUrl, secret } = getRuahWorkerConfig();
    if (!workerUrl) {
      if (!silent) showToast('Cloudflare Worker 주소가 설정되지 않았습니다.');
      return false;
    }

    isAutoFetchingImage = true;
    const btn = $('#auto-fetch-compose-btn');
    const lbl = $('#auto-fetch-compose-label');
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = '선명한 이미지 선별 중…';

    try {
      const res = await fetch(`${workerUrl}/api/auto-product-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Studio-Secret': secret },
        body: JSON.stringify({ query, secret })
      });
      const data = await res.json();
      if (!data.ok || !data.best?.dataUrl) {
        const missingKey = /SERPER_API_KEY/i.test(data.error || '');
        if (!silent) {
          if (missingKey) showSerperSetupGuideModal();
          else showToast(`자동 이미지 수집 실패: ${data.error || '결과 없음'}`);
        }
        return false;
      }

      if (!isEggProductName(state.productName)) {
        state.images = (state.images || []).filter(i => !i.isDefaultSample);
      }

      const compactUrl = await resizeDataUrlIfNeeded(data.best.dataUrl, 1200);
      const cleanTitle = (state.productName || query).replace(/\[[^\]]*\]/g, '').trim().slice(0, 18);
      const imgObj = {
        id: `auto-${Date.now().toString(36)}`,
        name: `자동선별_${cleanTitle}`,
        src: compactUrl,
        originalSrc: compactUrl,
        slot: 'hero',
        source: 'serper_auto',
        needsAutoCompose: false,
        isDefaultSample: false
      };
      // Place sharpest auto-selected product image at slot 0 (hero)
      state.images = [imgObj, ...(state.images || []).filter(x => x.source !== 'serper_auto')];
      renderImages();

      if (lbl) lbl.textContent = 'AI 누끼·배경합성 중…';
      if (!silent) showToast(`가장 선명한 상품 이미지(${data.best.width || '?'}×${data.best.height || '?'})를 선별했습니다. 자동 누끼·배경합성을 진행합니다…`);

      await composeUploadedProductImage(imgObj, true);
      await analyzeAttachedImages(false);
      renderAll();
      saveDraft(true);

      if (!silent) {
        showToast(`"${cleanTitle}" 최상 화질 이미지 자동 선별 + 누끼·배경합성을 완료했습니다!`);
      }
      return true;
    } catch (err) {
      if (!silent) showToast(`자동 수집 오류: ${err.message}`);
      return false;
    } finally {
      isAutoFetchingImage = false;
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = '자동 이미지·배경합성';
    }
  }

  async function runPendingAutoCompose() {
    const pending = (state.images || []).filter(img => img && img.needsAutoCompose && !img.isComposited && img.src);
    if (!pending.length) return;
    const lbl = $('#auto-fetch-compose-label');
    if (lbl) lbl.textContent = '자동 누끼·배경합성 중…';
    try {
      for (const imgObj of pending) {
        imgObj.needsAutoCompose = false;
        await composeUploadedProductImage(imgObj, true);
      }
      await analyzeAttachedImages(false);
      renderAll();
      saveDraft(true);
      showToast('오케스트레이터가 선별한 상품 이미지에 자동 누끼·배경합성을 완료했습니다!');
    } catch {
      // keep raw image if composite fails
    } finally {
      if (lbl) lbl.textContent = '자동 이미지·배경합성';
    }
  }

  /* ── Events ──────────────────────────────────────────────── */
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

    if ($('#product-brand')) {
      $('#product-brand').addEventListener('input', e => {
        state.productBrand = e.target.value;
        scheduleDetailAutoSave();
      });
    }

    $('#product-name').addEventListener('input', e => {
      state.productName = e.target.value;
      if (state.productName.trim() && !isEggProductName(state.productName)) {
        if (state.category === DEFAULT_SAMPLE_CATEGORY) {
          state.category = inferCategoryFromProductName(state.productName);
        }
        if ((state.notes || '').trim() === DEFAULT_SAMPLE_NOTES) {
          state.notes = '';
        }
      }
      syncInputs();
      scheduleDetailAutoSave();
    });
    $('#product-price').addEventListener('input', e => {
      state.productPrice = e.target.value;
      renderPreview();
      scheduleDetailAutoSave();
    });
    $('#product-category').addEventListener('change', e => {
      state.category = e.target.value;
      renderPreview();
      saveDraft(true);
    });
    $('#product-notes').addEventListener('input', e => {
      state.notes = e.target.value;
      scheduleDetailAutoSave();
    });

    // Back-of-package label photo upload, drag-and-drop & Gemini OCR
    async function handleLabelPhotoFile(file) {
      if (!file || !file.type.startsWith('image/')) {
        showToast('이미지 파일(.jpg, .png, .webp)만 올릴 수 있습니다.');
        return;
      }
      try {
        state.labelPhoto = await compressImage(file);
        state.labelInfo = null;
        renderLabelPhoto();
        saveDraft(true);

        const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
        const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
        if (orKey || apiKey) {
          const ocrBtn = $('#label-ocr-btn');
          const ocrLabel = $('#label-ocr-label');
          if (ocrBtn) ocrBtn.disabled = true;
          if (ocrLabel) ocrLabel.textContent = '표시사항 읽는 중…';
          try {
            await extractLabelInfoWithGemini(apiKey);
            syncInputs();
            saveDraft(true);
            showToast('뒷면 원재료·제조사·보관법 표시사항을 AI가 정확히 읽었습니다!');
          } catch (err) {
            showToast(`뒷면 사진은 등록되었으나 자동 읽기 오류: ${err.message}`);
          } finally {
            if (ocrBtn) ocrBtn.disabled = false;
            if (ocrLabel) ocrLabel.textContent = '표시사항 AI 읽기';
          }
        } else {
          showToast('뒷면 표시사항 사진을 등록했습니다. Gemini API 키를 연결하면 글자를 자동으로 읽어 반영합니다.');
        }
      } catch {
        showToast('뒷면 사진을 불러오지 못했습니다.');
      }
    }

    if ($('#label-photo-input')) {
      $('#label-photo-input').addEventListener('change', async e => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) await handleLabelPhotoFile(f);
      });
    }

    if ($('#label-ocr-btn')) {
      $('#label-ocr-btn').addEventListener('click', async () => {
        const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
        const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
        if (!orKey && !apiKey) {
          showToast('표시사항 AI 읽기를 위해 좌측 [AI API 키 설정]에서 OpenRouter 또는 Gemini 키를 입력해 주세요.');
          document.getElementById('sidebar-api-btn')?.click();
          return;
        }
        const btn = $('#label-ocr-btn');
        const lbl = $('#label-ocr-label');
        btn.disabled = true;
        lbl.textContent = '읽는 중…';
        try {
          await extractLabelInfoWithGemini(apiKey);
          syncInputs();
          saveDraft(true);
          showToast('뒷면 표시사항(원재료·제조사·인증·보관법)을 추출했습니다!');
        } catch (err) {
          showToast(`표시사항 읽기 실패: ${err.message}`);
        } finally {
          btn.disabled = false;
          lbl.textContent = '표시사항 AI 읽기';
        }
      });
    }

    if ($('#label-remove-btn')) {
      $('#label-remove-btn').addEventListener('click', () => {
        state.labelPhoto = '';
        state.labelInfo = null;
        renderLabelPhoto();
        saveDraft(true);
        showToast('뒷면 표시사항 사진을 삭제했습니다.');
      });
    }

    const labelZone = $('#labelDropZone');
    if (labelZone) {
      let lDrag = 0;
      const hasFilesEv = ev => Array.from(ev.dataTransfer?.types || []).includes('Files');
      labelZone.addEventListener('dragenter', ev => { if (!hasFilesEv(ev)) return; ev.preventDefault(); lDrag++; labelZone.classList.add('dragover'); });
      labelZone.addEventListener('dragover', ev => { if (!hasFilesEv(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; labelZone.classList.add('dragover'); });
      labelZone.addEventListener('dragleave', ev => { if (!hasFilesEv(ev)) return; ev.preventDefault(); lDrag = Math.max(0, lDrag - 1); if (lDrag === 0) labelZone.classList.remove('dragover'); });
      labelZone.addEventListener('drop', async ev => {
        if (!hasFilesEv(ev)) return;
        ev.preventDefault();
        lDrag = 0;
        labelZone.classList.remove('dragover');
        const f = ev.dataTransfer?.files?.[0];
        if (f) await handleLabelPhotoFile(f);
      });
    }

    // Reset all fields, old images & old generated sections for a fresh new product
    const resetNewBtn = $('#reset-new-product-btn');
    if (resetNewBtn) {
      resetNewBtn.addEventListener('click', () => {
        hideGenError();
        state.productBrand = '';
        state.productName = '';
        state.productPrice = '';
        state.category = '가공식품관';
        state.notes = '';
        state.images = [];
        state.labelPhoto = '';
        state.labelInfo = null;
        state.imageAnalysis = {
          summary: '새 상품명과 상품 사진을 입력한 뒤 [이미지 분석 + 8섹션 자동 구성]을 눌러주세요.',
          palette: ['#335337', '#00696B', '#A34818', '#EFF5ED'],
          badges: ['새 상품 대기', '860px 상세 규격']
        };
        const fresh = buildSmart8Sections(true);
        state.insight = {
          sourceCount: 0,
          certTitle: '새 상품 입력 대기 중',
          certBody: '상품명과 사진을 넣고 [이미지 분석 + 8섹션 자동 구성]을 누르면 새 상품 기준으로 웹서치와 관심 키워드를 수집합니다.',
          keywords: [],
          sources: []
        };
        state.sections = fresh.sections;
        renderAll();
        saveDraft(true);
        $('#product-name').focus();
        showToast('기존 상품 데이터를 모두 비웠습니다. 새 상품명과 사진을 입력해 주세요.');
      });
    }

    // Clear all attached images
    $('#clear-images-btn').addEventListener('click', async () => {
      state.images = [];
      await analyzeAttachedImages(false);
      renderAll();
      saveDraft(true);
      showToast('등록된 상품 이미지를 비웠습니다.');
    });

    $('#close-gen-error-btn').addEventListener('click', hideGenError);

    // Tone chips
    document.querySelectorAll('.tone-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        state.tone = chip.dataset.tone;
        const generated = buildSmart8Sections(false);
        state.sections.hero.eyebrow = generated.sections.hero.eyebrow;
        state.sections.hero.title = generated.sections.hero.title;
        state.sections.hero.subtitle = generated.sections.hero.subtitle;
        renderAll();
        saveDraft(true);
      });
    });

    // Optional Gemini API Key
    $('#save-api-key-btn').addEventListener('click', () => {
      const key = $('#gemini-api-key').value.trim();
      if (key) {
        localStorage.setItem(API_KEY_STORAGE, key);
        showToast('Gemini API 키를 저장했습니다. 이제 실사 상품·레시피·자연 이미지를 생성할 수 있습니다.');
      } else {
        localStorage.removeItem(API_KEY_STORAGE);
        showToast('API 키를 제거했습니다.');
      }
      syncInputs();
      window.dispatchEvent(new CustomEvent('ruah:apikey-changed'));
    });

    window.addEventListener('ruah:apikey-changed', syncInputs);

    // Explicit image analysis button
    $('#analyze-images-btn').addEventListener('click', async () => {
      await analyzeAttachedImages(true);
      renderAll();
      saveDraft(true);
      showToast('첨부 이미지의 색감과 구도를 분석해 8개 섹션에 최적 배치했습니다.');
    });

    // Main 8-section compose button — ALWAYS clears stale/previous product data before searching & building
    $('#regenerate-btn').addEventListener('click', async () => {
      if (!state.productName.trim()) {
        showToast('먼저 상품명을 입력해 주세요.');
        $('#product-name').focus();
        return;
      }

      hideGenError();
      const btn = $('#regenerate-btn');
      const label = $('#regenerate-label');
      const orKeyTop = window.RuahAiRouter?.getOpenRouterKey() || '';
      const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();

      // Clear previous product's AI images, old keywords, old insights, and stale egg defaults
      sanitizeStaleContextForNewProduct();
      syncInputs();

      btn.disabled = true;
      label.textContent = orKeyTop
        ? 'OpenRouter 분산 에이전트 · 실사 배경합성 + 8섹션 구성 중…'
        : apiKey
          ? '기존 초기화 · Gemini 웹서치 · 8섹션 구성 중…'
          : '기존 초기화 · 이미지 분석 · 8섹션 구성 중…';

      try {
        // Step-0 Mandatory Real Product Photo Gate (prevents wasting Gemini tokens when no matching product image exists!)
        const hasRealPhoto = (state.images || []).some(img => !img.isDefaultSample && img.src);
        if (!hasRealPhoto) {
          label.textContent = '실제 상품 이미지 웹서치·배경합성 중…';
          const fetchedOk = await autoFetchAndComposeProductImage(true);
          const hasPhotoNow = (state.images || []).some(img => !img.isDefaultSample && img.src);
          if (!fetchedOk || !hasPhotoNow) {
            const warnMsg = `"${state.productName}"의 일치하는 실제 상품 이미지를 웹에서 찾지 못해 토큰 낭비를 막기 위해 상세페이지 생성을 중단했습니다. 상품 사진을 직접 올려주시거나 정확한 상품명(브랜드 포함)으로 다시 시도해 주세요.`;
            showGenError(`📸 [상품 이미지 미발견 · 작업 중단] ${warnMsg}`);
            showToast('⚠️ 일치하는 실제 상품 이미지를 찾지 못해 중단했습니다 (텔레그램 알림 발송)');
            // Notify CEO via Telegram immediately
            try {
              const { workerUrl, secret } = getRuahWorkerConfig();
              if (workerUrl) {
                fetch(`${workerUrl}/api/notify`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', 'X-Studio-Secret': secret },
                  body: JSON.stringify({
                    secret,
                    type: 'detail',
                    actor: '🛍️ 상세페이지 에이전트 (이미지 사전 검증)',
                    title: `📸 [상품 이미지 미발견 · 작업 자동 중단] ${state.productName}`,
                    detail: [
                      '웹 검색에서 상품명과 일치하는 실제 상품 이미지를 찾지 못했습니다.',
                      '• 조치: 가짜 이미지 생성 및 AI 토큰 낭비를 막기 위해 상세·블로그·숏츠 제작을 시작 전 자동 중단했습니다.',
                      '• 해결 방법: 이 텔레그램 채팅방에 실제 상품 사진을 직접 전송하시거나, 정확한 상품명(제조사·브랜드 포함)으로 다시 지시해 주세요!'
                    ].join('\n'),
                    pageUrl: window.location.href
                  })
                }).catch(() => {});
              }
            } catch { /* non-fatal */ }
            return;
          }
        }

        await analyzeAttachedImages(true);

        // If back-of-package label photo is attached and not yet OCR'd, extract factual ingredients/manufacturer first!
        if ((orKeyTop || apiKey) && state.labelPhoto && !state.labelInfo) {
          label.textContent = '뒷면 표시사항 OCR 읽는 중…';
          try {
            await extractLabelInfoWithGemini(apiKey);
            syncInputs();
          } catch {
            // continue even if OCR fails (label photo is still sent inline to multimodal call)
          }
          label.textContent = orKeyTop ? '상세 작성 에이전트(Claude) 8섹션 구성 중…' : 'Gemini 웹서치 · 8섹션 구성 중…';
        }

        let generated;
        const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
        if (orKey || apiKey) {
          try {
            generated = await callGeminiMultimodal8Sections(apiKey);
            const writerLabel = orKey ? `상세 작성 에이전트(${window.RuahAiRouter.getModelMeta(window.RuahAiRouter.getAgentModel('detail_writer')).label})` : 'Gemini 웹서치';
            showToast(`"${state.productName}" 기준으로 ${writerLabel} 8섹션 구성을 완료했습니다. 이제 [실사 이미지 일괄 생성]을 눌러보세요.`);
          } catch (err) {
            generated = buildSmart8Sections(true);
            showGenError(`8섹션 AI 작성 호출 실패 (상품 맞춤 내장 템플릿으로 구성됨): ${err.message}`);
            showToast('AI 호출 오류로 새 상품 맞춤 기본 8섹션 템플릿을 구성했습니다.');
          }
        } else {
          generated = buildSmart8Sections(true);
          showToast(`"${state.productName}" 기준으로 기존 데이터를 초기화하고 8개 상세페이지 섹션을 새로 구성했습니다.`);
        }

        state.insight = generated.insight;
        state.sections = generated.sections;
        renderAll();
        saveDraft(true);
      } catch (outerErr) {
        console.error('[detail-builder regenerate error]', outerErr);
        showGenError(`8섹션 구성 중 오류가 발생했습니다: ${outerErr?.message || outerErr}`);
        showToast('8섹션 구성 중 오류가 발생했습니다. 상단 안내를 확인해 주세요.');
      } finally {
        btn.disabled = false;
        label.textContent = '이미지 분석 + 8섹션 자동 구성';
      }
    });

    // Batch generate real photos
    $('#generate-all-images-btn').addEventListener('click', generateAllMissingSectionImages);

    // Keyword add form
    $('#keywordForm').addEventListener('submit', e => {
      e.preventDefault();
      const input = $('#keywordInput');
      const kw = input.value.trim().replace(/^#/, '');
      if (!kw) return;
      if (!state.insight.keywords.includes(kw)) state.insight.keywords.push(kw);
      input.value = '';
      renderInsights();
      renderPreview();
      saveDraft(true);
    });

    // Preview vs Sections tabs
    document.querySelectorAll('.preview-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        previewMode = tab.dataset.previewMode;
        syncPreviewModeUI();
      });
    });

    // Top action buttons
    $('#save-draft-btn').addEventListener('click', () => saveDraft(false));
    $('#copy-html-btn').addEventListener('click', copyHtmlToClipboard);
    $('#download-png-btn').addEventListener('click', downloadDetailPng);

    // Pipeline handoff buttons (flush IndexedDB full images before navigating)
    $('#handoff-blog-btn').addEventListener('click', async () => {
      await saveDraft(true);
      window.location.href = './blog-generator.html';
    });
    $('#handoff-shorts-btn').addEventListener('click', async () => {
      await saveDraft(true);
      window.location.href = './shorts-generator.html';
    });

    window.addEventListener('pagehide', () => {
      if (detailAutoSaveTimer) {
        clearTimeout(detailAutoSaveTimer);
        detailAutoSaveTimer = null;
        saveDraft(true);
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && detailAutoSaveTimer) {
        clearTimeout(detailAutoSaveTimer);
        detailAutoSaveTimer = null;
        saveDraft(true);
      }
    });

    // Autonomous sharpest product image fetch + cutout/background compositing
    if ($('#auto-fetch-compose-btn')) {
      $('#auto-fetch-compose-btn').addEventListener('click', () => autoFetchAndComposeProductImage(false));
    }

    // Ctrl+V clipboard image paste support anywhere outside text inputs
    window.addEventListener('paste', async e => {
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || document.activeElement?.isContentEditable) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgFiles = items
        .filter(it => it.type && it.type.startsWith('image/'))
        .map(it => it.getAsFile())
        .filter(Boolean);
      if (!imgFiles.length) return;
      e.preventDefault();
      await handleImageFiles(imgFiles);
      const latest = state.images?.[state.images.length - 1];
      if (latest && !latest.isComposited) {
        showToast('붙여넣은 상품 사진에 자동 누끼·배경합성을 진행합니다…');
        await composeUploadedProductImage(latest, false);
        saveDraft(true);
      }
    });

    // Image file input & Drag & Drop
    $('#image-file-input').addEventListener('change', async e => {
      try {
        await handleImageFiles(e.target.files);
      } finally {
        e.target.value = '';
      }
    });

    const dropZone = $('#imageDropZone');
    let dragDepth = 0;
    const hasFiles = event => Array.from(event.dataTransfer?.types || []).includes('Files');

    window.addEventListener('dragover', event => { if (hasFiles(event)) event.preventDefault(); });
    window.addEventListener('drop', event => { if (hasFiles(event)) event.preventDefault(); });

    dropZone.addEventListener('dragenter', event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth++;
      dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragover', event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      dropZone.classList.add('dragover');
    });
    dropZone.addEventListener('dragleave', event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropZone.classList.remove('dragover');
    });
    dropZone.addEventListener('drop', async event => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepth = 0;
      dropZone.classList.remove('dragover');
      await handleImageFiles(event.dataTransfer.files);
    });
  }

  bindEvents();
  renderAll();
  // Restore full high-res generated/uploaded images & edits from IndexedDB work cache, auto-compose Telegram-fetched product image, then analyze
  hydrateDetailFromWorkCache()
    .then(() => runPendingAutoCompose())
    .then(() => analyzeAttachedImages(false))
    .then(() => {
      renderImages();
      renderPreview();
      renderInsights();
    });
})();
