(() => {
  const SHARED_PRODUCT_KEY = 'ruah_shared_product_v1';
  const SHARED_TOPIC_KEY = 'ruah_shared_topic_v1';
  const SHORTS_DRAFT_KEY = 'ruah_shorts_draft_v1';
  const TOPIC_SHORTS_DRAFT_KEY = 'ruah_topic_shorts_draft_v1';
  const API_KEY_STORAGE = 'ruah_gemini_api_key_v1';
  const $ = selector => document.querySelector(selector);

  let toastTimer = null;
  let activeSceneIdx = 0;
  let isPlaying = false;
  let isRendering = false;
  let playRafId = null;
  let playStartTime = 0;
  let currentElapsed = 0;
  let lastSpokenScene = -1;

  const DURATION_SPLITS = {
    15: [3, 4, 5, 3],
    30: [6, 8, 9, 7],
    45: [9, 12, 14, 10]
  };

  const ROLE_META = [
    { role: '후킹', badgeClass: 'bg-light-surface-container text-light-on-surface-variant' },
    { role: '인증 소구', badgeClass: 'bg-light-surface-container text-light-on-surface-variant' },
    { role: '신선도 강조', badgeClass: 'bg-light-secondary-container text-light-on-secondary-container' },
    { role: '구매 유도', badgeClass: 'bg-light-warning-container text-light-on-warning-container' }
  ];

  const SHORTS_TOPIC_PRESETS = {
    foodspot: {
      name: '맛집 탐방',
      defaultTitle: '성수동 웨이팅 없는 한정식 맛집 추천',
      defaultNotes: '주차 가능, 정갈한 반찬, 대표 정식, 인근 카페 코스',
      defaultCta: '저장해두고 주말에 가보세요 · 프로필 링크 밥상충전소',
      roles: ['후킹·분위기', '대표 메뉴', '숨은 꿀팁·코스', '저장·유입 CTA']
    },
    travel: {
      name: '국내 여행',
      defaultTitle: '강릉 1박 2일 가족 여행 코스 총정리',
      defaultNotes: '안목해변 커피거리, 경포대, 중앙시장 먹거리, 주차 팁',
      defaultCta: '여행 저장 필수! 상세 코스는 프로필 블로그 확인',
      roles: ['후킹·절경', '핵심 코스', '현지 맛집·카페', '저장·블로그 유도']
    },
    health: {
      name: '제철·건강',
      defaultTitle: '환절기 면역력 올리는 제철 식재료 5가지',
      defaultNotes: '제철 영양, 궁합 좋은 식재료, 하루 섭취 꿀팁',
      defaultCta: '저장해두고 장볼 때 챙기세요 · 밥상충전소',
      roles: ['공감 후킹', '핵심 원리', '궁합·섭취 팁', '저장·채널 유도']
    },
    lifestyle: {
      name: '살림·주방팁',
      defaultTitle: '냉장고 식재료 2배 오래 신선하게 보관하는 법',
      defaultNotes: '소분 밀폐 팁, 칸별 온도 관리, 식비 절약 루틴',
      defaultCta: '지금 저장해두고 오늘 냉장고 정리해 보세요!',
      roles: ['공감 후킹', '핵심 비법', '응용 살림팁', '저장·팔로우 CTA']
    },
    free: {
      name: '자유 주제',
      defaultTitle: '주말 근교 나들이 & 건강한 브런치 스팟 추천',
      defaultNotes: '방문 추천 시간, 주차 팁, 포토스팟',
      defaultCta: '저장해두고 주말에 떠나보세요 · 밥상충전소 매거진',
      roles: ['시선 후킹', '핵심 포인트', '꿀팁·추천 조합', '저장·유입 CTA']
    }
  };

  function resolveSampleDataUrl(src) {
    const samples = window.RUAH_SAMPLE_IMAGES || {};
    if (/product_eggs_main\.jpg$/i.test(src || '') && samples.eggsMain) return samples.eggsMain;
    if (/product_eggs_yolk\.jpg$/i.test(src || '') && samples.eggsYolk) return samples.eggsYolk;
    return src;
  }

  function defaultProduct() {
    const samples = window.RUAH_SAMPLE_IMAGES || {};
    return {
      productName: '[난각번호 1번] 자연방사 무항생제 유정란 20구',
      productPrice: '11,900원 (27% 할인)',
      category: '계란류 · 친환경관',
      keywords: ['난각번호1번', '자연방사유정란', '밥상충전소'],
      checkpoints: [
        { title: '난각번호 1번', desc: '자연방사 사육' },
        { title: '무항생제 HACCP', desc: '엄격한 위생 관리' },
        { title: '2중 에어캡 포장', desc: '파손 안심 배송' }
      ],
      freshnessTitle: '탱글하게 살아있는 황금빛 노른자',
      freshnessBody: '깨뜨려 보면 탄력 있게 솟아오르는 노른자와 맑은 흰자를 확인할 수 있습니다.',
      images: [
        { id: 'img-1', name: '대표컷_유정란', src: samples.eggsMain || './assets/images/product_eggs_main.jpg', slot: 'hero' },
        { id: 'img-2', name: '조리컷_노른자', src: samples.eggsYolk || './assets/images/product_eggs_yolk.jpg', slot: 'freshness' }
      ],
      isLinked: false
    };
  }

  function defaultTopic(category = 'foodspot') {
    const preset = SHORTS_TOPIC_PRESETS[category] || SHORTS_TOPIC_PRESETS.foodspot;
    return {
      category,
      title: preset.defaultTitle,
      notes: preset.defaultNotes,
      cta: preset.defaultCta,
      mainKeyword: preset.defaultTitle.split(' ').slice(0, 3).join(' '),
      trendingKeywords: [],
      steps: [],
      pairings: [],
      hashtags: [preset.name.replace(/[·\s]+/g, ''), '밥상충전소매거진', '루아에프앤비', '네이버클립', '쇼츠추천'],
      images: [],
      isBlogLinked: false
    };
  }

  function loadSharedTopic() {
    try {
      const raw = JSON.parse(localStorage.getItem(SHARED_TOPIC_KEY));
      if (raw && raw.title) {
        const base = defaultTopic(raw.category || 'foodspot');
        return {
          ...base,
          category: raw.category || base.category,
          title: raw.title || base.title,
          notes: [raw.region, raw.notes].filter(Boolean).join(' · ') || base.notes,
          cta: raw.includeBrandCta === false
            ? '저장해두고 꼭 활용해 보세요 · 상세 정보는 프로필 블로그!'
            : base.cta,
          mainKeyword: raw.mainKeyword || raw.title,
          trendingKeywords: Array.isArray(raw.trendingKeywords) ? raw.trendingKeywords : [],
          steps: Array.isArray(raw.steps) ? raw.steps : [],
          pairings: Array.isArray(raw.pairings) ? raw.pairings : [],
          hashtags: Array.isArray(raw.hashtags) && raw.hashtags.length ? raw.hashtags : base.hashtags,
          images: Array.isArray(raw.images) ? raw.images : [],
          isBlogLinked: true
        };
      }
    } catch {
      // ignore
    }
    return defaultTopic('foodspot');
  }

  function loadSharedProduct() {
    try {
      const raw = JSON.parse(localStorage.getItem(SHARED_PRODUCT_KEY));
      if (raw && raw.productName) {
        const def = defaultProduct();
        const isEgg = /유정란|계란|달걀|난각/.test(raw.productName || '');
        const cleanImgs = Array.isArray(raw.images)
          ? raw.images.filter(i => isEgg || !/product_eggs_/i.test(i.src || ''))
          : [];
        return {
          ...def,
          ...raw,
          images: cleanImgs.length ? cleanImgs : def.images,
          checkpoints: Array.isArray(raw.checkpoints) && raw.checkpoints.length >= 3 ? raw.checkpoints : def.checkpoints,
          isLinked: true
        };
      }
    } catch {
      // ignore
    }
    return defaultProduct();
  }

  function buildScenes(product, totalSec) {
    const splits = DURATION_SPLITS[totalSec] || DURATION_SPLITS[15];
    const cleanName = (product.productName || '밥상충전소 추천 상품').replace(/\[[^\]]*\]/g, '').trim();
    const mainKw = (product.blogMainKeyword || cleanName).trim();
    const trendKw = Array.isArray(product.blogTrendingKeywords) && product.blogTrendingKeywords.length
      ? product.blogTrendingKeywords[0]
      : '';
    const recipeHint = (product.blogRecipeTitle || '').trim();
    const pairingHint = Array.isArray(product.blogPairings) && product.blogPairings.length
      ? product.blogPairings[0].replace(/^[①②③④\d.\s]+/, '').trim()
      : '';
    const cp = product.checkpoints || defaultProduct().checkpoints;
    const freshTitle = product.freshnessTitle || '직접 확인하는 압도적인 신선함';
    const priceText = product.productPrice ? `밥상충전소 특가 ${product.productPrice}` : '밥상충전소 자사몰에서 만나보세요';
    const imgCount = (product.images || []).length || 1;
    const altImg = imgCount > 1 ? 1 : 0;
    const thirdImg = imgCount > 2 ? 2 : altImg;

    let captions;
    if (totalSec === 45) {
      captions = [
        trendKw
          ? `요즘 인기 검색 '${trendKw}'! ${mainKw}, 이렇게 고르면 실패 없어요.`
          : `오늘 식탁 메뉴 고민 끝! ${cleanName}, 이렇게 고르면 실패 없어요.`,
        `${cp[0].title}(${cp[0].desc})부터 ${cp[1].title}까지 깐깐하게 선별했어요.`,
        pairingHint
          ? `${freshTitle}! 여기에 ${pairingHint} 조합까지 더하면 온 가족 한 끼가 2배 풍성해집니다.`
          : `${freshTitle}! 기본 양념만 살짝 더해도 아이 반찬·한 그릇 요리가 5분 만에 완성됩니다.`,
        `${cp[2].title}으로 안전 배송! 지금 ${priceText}, 프로필·고정댓글 밥상충전소 링크에서 확인하세요.`
      ];
    } else if (totalSec === 30) {
      captions = [
        trendKw
          ? `'${trendKw}' 찾고 계셨나요? ${mainKw} 핵심 비법 공개!`
          : `매일 먹는 식재료, ${cp[0].title}까지 꼼꼼히 확인하고 계신가요?`,
        `${cp[0].title} · ${cp[1].title} 인증으로 온 가족이 안심하고 먹는 ${cleanName}.`,
        recipeHint
          ? `${freshTitle}! 5단계 황금 레시피로 집에서도 실패 없이 즐겨보세요.`
          : `${freshTitle}! 받아보시면 원물 본연의 고소한 풍미 차이를 바로 느끼실 거예요.`,
        `${cp[2].title} 당일 출고 · ${priceText}! 고정댓글 밥상충전소 링크에서 바로 만나보세요.`
      ];
    } else {
      captions = [
        trendKw
          ? `${mainKw}, '${trendKw}' 고민 끝내는 선택!`
          : `오늘 식탁에 올릴 ${cleanName}, ${cp[0].title} 확인하셨나요?`,
        `${cp[0].desc} ${cp[0].title} · ${cp[1].title} 인증 완료`,
        pairingHint ? `${freshTitle} · ${pairingHint.slice(0, 22)}` : `${freshTitle}!`,
        `${priceText} · 프로필 링크 클릭!`
      ];
    }

    return splits.map((dur, idx) => ({
      role: ROLE_META[idx].role,
      badgeClass: ROLE_META[idx].badgeClass,
      duration: dur,
      caption: captions[idx],
      imgIdx: idx === 2 ? thirdImg : (idx === 1 ? altImg : 0)
    }));
  }

  function buildTopicScenes(topic, totalSec) {
    const splits = DURATION_SPLITS[totalSec] || DURATION_SPLITS[15];
    const preset = SHORTS_TOPIC_PRESETS[topic.category] || SHORTS_TOPIC_PRESETS.foodspot;
    const title = (topic.title || preset.defaultTitle).trim();
    const notes = (topic.notes || preset.defaultNotes).trim();
    const step1 = (topic.steps?.[0] || '').trim();
    const pairing1 = (topic.pairings?.[0] || '').replace(/^[①②③④\d.\s]+/, '').trim();
    const imgs = topic.images || [];
    const pickIdx = i => (imgs.length ? i % imgs.length : 0);

    let captions;
    if (totalSec === 45) {
      captions = [
        `아직도 고민 중이라면 저장 필수! ${title}, 실패 없는 핵심만 45초에 정리해 드려요.`,
        step1 ? `첫 번째 포인트! ${step1}. ${notes}까지 미리 체크하면 헛걸음 없어요.` : `핵심 포인트는 ${notes}! 알고 가면 만족도가 완전히 달라집니다.`,
        pairing1 ? `여기에 ${pairing1} 코스까지 묶어 가면 하루가 2배 더 알차고 풍성해져요.` : `현지 단골 꿀팁과 추천 조합까지 챙기면 실패 확률 제로입니다.`,
        `전체 정리와 상세 팁은 프로필 블로그에서! 지금 저장해두고 꼭 활용해 보세요.`
      ];
    } else if (totalSec === 30) {
      captions = [
        `요즘 인기 폭발 '${title}', 가기 전에 이것만 알고 가세요!`,
        step1 ? `핵심은 ${step1}! ${notes} 먼저 체크하세요.` : `${notes} — 직접 정리한 실패 없는 기준만 담았습니다.`,
        pairing1 ? `보너스 꿀팁: ${pairing1}까지 함께 즐기면 만족도 200%!` : `함께 즐기기 좋은 추천 코스까지 한 번에 챙겨 보세요.`,
        `저장해 두고 주말에 바로 써먹으세요! 자세한 글은 프로필 링크에 있어요.`
      ];
    } else {
      captions = [
        `${title}, 실패 없이 즐기는 핵심 3초 요약!`,
        step1 || `${notes}`,
        pairing1 ? `함께 추천: ${pairing1.slice(0, 24)}` : `이 조합만 알면 만족도 2배!`,
        `저장 필수! 상세 정보는 프로필 블로그 확인`
      ];
    }

    return splits.map((dur, idx) => ({
      role: preset.roles[idx] || ROLE_META[idx].role,
      badgeClass: ROLE_META[idx].badgeClass,
      duration: dur,
      caption: captions[idx],
      imgIdx: pickIdx(idx)
    }));
  }

  function buildActiveScenes() {
    if (state.sourceMode === 'topic') {
      return buildTopicScenes(state.topic, state.duration);
    }
    return buildScenes(state.product, state.duration);
  }

  function loadProductShortsState() {
    const product = loadSharedProduct();
    try {
      const saved = JSON.parse(localStorage.getItem(SHORTS_DRAFT_KEY));
      if (saved && saved.scenes && saved.linkedProductName === product.productName) {
        return {
          product,
          duration: saved.duration || 15,
          voice: saved.voice || 'female',
          scenes: saved.scenes
        };
      }
    } catch {
      // ignore
    }
    return {
      product,
      duration: 15,
      voice: 'female',
      scenes: buildScenes(product, 15)
    };
  }

  function loadTopicShortsState() {
    const sharedTopic = loadSharedTopic();
    try {
      const saved = JSON.parse(localStorage.getItem(TOPIC_SHORTS_DRAFT_KEY));
      if (saved && saved.topic && saved.scenes) {
        // Prefer fresher blog topic if transferred after saved shorts draft
        const sharedTime = sharedTopic.isBlogLinked ? (JSON.parse(localStorage.getItem(SHARED_TOPIC_KEY))?.savedAt || '') : '';
        if (!sharedTime || (saved.savedAt && saved.savedAt >= sharedTime)) {
          return {
            topic: { ...defaultTopic(saved.topic.category), ...saved.topic },
            duration: saved.duration || 15,
            voice: saved.voice || 'female',
            scenes: saved.scenes
          };
        }
      }
    } catch {
      // ignore
    }
    return {
      topic: sharedTopic,
      duration: 15,
      voice: 'female',
      scenes: buildTopicScenes(sharedTopic, 15)
    };
  }

  function createInitialState() {
    const urlParams = new URLSearchParams(window.location.search);
    const wantTopic = urlParams.get('mode') === 'topic';
    const prod = loadProductShortsState();
    const top = loadTopicShortsState();

    if (wantTopic) {
      return {
        sourceMode: 'topic',
        product: prod.product,
        topic: top.topic,
        duration: top.duration,
        voice: top.voice,
        scenes: top.scenes
      };
    }

    return {
      sourceMode: 'product',
      product: prod.product,
      topic: top.topic,
      duration: prod.duration,
      voice: prod.voice,
      scenes: prod.scenes
    };
  }

  let state = createInitialState();

  function switchShortsMode(nextMode) {
    if (nextMode !== 'product' && nextMode !== 'topic') return;
    if (state.sourceMode === nextMode) return;
    stopPlayback();
    saveShortsDraft();

    if (nextMode === 'topic') {
      const top = loadTopicShortsState();
      state.sourceMode = 'topic';
      state.topic = top.topic;
      state.duration = top.duration;
      state.voice = top.voice;
      state.scenes = top.scenes;
      activeSceneIdx = 0;
      showToast('독립 주제 숏폼 모드(맛집·여행·정보)로 전환했습니다!');
    } else {
      const prod = loadProductShortsState();
      state.sourceMode = 'product';
      state.product = prod.product;
      state.duration = prod.duration;
      state.voice = prod.voice;
      state.scenes = prod.scenes;
      activeSceneIdx = 0;
      showToast('상세페이지 연동 상품 숏폼 모드로 전환했습니다.');
    }
    renderAll();
  }

  function getActiveImages() {
    const list = state.sourceMode === 'topic'
      ? (state.topic?.images || [])
      : (state.product?.images || []);
    return list.map(im => ({ ...im, src: resolveSampleDataUrl(im.src) }));
  }

  /* ── Utilities ───────────────────────────────────────────── */
  function safeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function pad2(n) {
    return String(Math.floor(n)).padStart(2, '0');
  }

  function fmtSec(sec) {
    const s = Math.max(0, Math.round(sec));
    return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  }

  function fmtSrtTime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.round((sec - Math.floor(sec)) * 1000);
    return `${pad2(h)}:${pad2(m)}:${pad2(s)},${String(ms).padStart(3, '0')}`;
  }

  function getSceneRanges() {
    let acc = 0;
    return state.scenes.map(sc => {
      const start = acc;
      acc += sc.duration;
      return { start, end: acc };
    });
  }

  function getTotalDuration() {
    return state.scenes.reduce((sum, sc) => sum + (Number(sc.duration) || 0), 0);
  }

  function getSceneImage(scene) {
    const imgs = getActiveImages();
    return imgs[scene.imgIdx] || imgs[0] || { src: resolveSampleDataUrl('./assets/images/product_eggs_main.jpg'), name: '기본 이미지' };
  }

  function showToast(text) {
    const toast = $('#toast');
    const toastText = $('#toastText');
    if (!toast || !toastText) return;
    toastText.textContent = text;
    toast.classList.remove('hidden-toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden-toast'), 2800);
  }

  function saveShortsDraft() {
    try {
      if (state.sourceMode === 'topic') {
        localStorage.setItem(TOPIC_SHORTS_DRAFT_KEY, JSON.stringify({
          topic: state.topic,
          duration: state.duration,
          voice: state.voice,
          scenes: state.scenes,
          savedAt: new Date().toISOString()
        }));
      } else {
        localStorage.setItem(SHORTS_DRAFT_KEY, JSON.stringify({
          linkedProductName: state.product.productName,
          duration: state.duration,
          voice: state.voice,
          scenes: state.scenes
        }));
        localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify({
          ...state.product,
          shortsDuration: state.duration,
          shortsScenes: state.scenes
        }));
      }
    } catch {
      // ignore quota error
    }
  }

  /* ── Optional Gemini Shorts Script Generation (Product & Topic) ── */
  async function callGeminiShortsScript(apiKey) {
    const splits = DURATION_SPLITS[state.duration] || DURATION_SPLITS[15];
    const isTopic = state.sourceMode === 'topic';
    const preset = SHORTS_TOPIC_PRESETS[state.topic?.category] || SHORTS_TOPIC_PRESETS.foodspot;

    const prompt = isTopic
      ? [
          '당신은 한국 네이버 클립·유튜브 숏츠·인스타 릴스 전문 콘텐츠 PD입니다.',
          `목적: '${preset.name}' 주제의 유입형 숏폼 영상을 만들어 높은 조회수·저장 수·블로그/채널 유입을 이끌어내는 4컷 자막/내레이션 대본 작성.`,
          `주제 카테고리: ${preset.name}`,
          `주제/장소: ${state.topic.title}`,
          `지역/핵심 포인트: ${state.topic.notes}`,
          `블로그 연동 핵심 순서: ${(state.topic.steps || []).slice(0, 3).join(' / ')}`,
          `추천 조합/코스: ${(state.topic.pairings || []).slice(0, 2).join(' / ')}`,
          `총 길이: ${state.duration}초 (4컷: ${splits.join('초 / ')}초)`,
          '',
          '반드시 코드블록 없이 아래 순수 JSON 배열(길이 4)로만 응답하세요:',
          '["1컷 인기 검색어/호기심으로 시선 잡는 후킹 자막", "2컷 핵심 메뉴/코스/비법 자막", "3컷 숨은 꿀팁 또는 추천 조합 자막", "4컷 저장 유도 + 프로필 블로그/채널 방문 CTA 자막"]'
        ].join('\n')
      : [
          '당신은 한국 식품 브랜드 "밥상충전소(루아에프앤비)"의 네이버 클립·유튜브 숏츠·인스타 릴스 전문 PD입니다.',
          '목적: 네이버 검색·클립·숏폼 상위노출로 시선을 끌고, 밥상충전소 쇼핑몰 유입 및 구매 전환율을 극대화하는 4컷 세로형 숏츠 자막/내레이션 대본 작성.',
          `상품명: ${state.product.productName}`,
          `대표 검색 키워드: ${state.product.blogMainKeyword || state.product.productName}`,
          `인기 트렌드 키워드: ${(state.product.blogTrendingKeywords || state.product.keywords || []).join(', ')}`,
          `연동 레시피: ${state.product.blogRecipeTitle || ''}`,
          `추천 식재료 조합: ${(state.product.blogPairings || []).slice(0, 2).join(' / ')}`,
          `가격: ${state.product.productPrice || '미입력'}`,
          `핵심 포인트: ${(state.product.checkpoints || []).map(c => `${c.title}(${c.desc})`).join(', ')}`,
          `품질 특징: ${state.product.freshnessTitle || ''} - ${state.product.freshnessBody || ''}`,
          `총 길이: ${state.duration}초 (4컷: ${splits.join('초 / ')}초)`,
          '',
          '반드시 코드블록 없이 아래 순수 JSON 배열(길이 4)로만 응답하세요:',
          '["1컷 인기 검색 키워드로 시선 잡는 후킹 자막", "2컷 인증/원물 차별점 자막", "3컷 레시피·식재료 조합으로 식욕 자극 자막", "4컷 가격 혜택 + 밥상충전소 링크 클릭 구매 유도 CTA 자막"]'
        ].join('\n');

    let data = null;
    for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
          }
        );
        if (res.ok) {
          data = await res.json();
          break;
        }
      } catch {
        // try next model
      }
    }
    if (!data) throw new Error('Gemini API 호출에 실패했습니다.');

    let rawText = '';
    if (Array.isArray(data.candidates)) {
      rawText = (data.candidates[0]?.content?.parts || []).map(p => p.text || '').join('\n');
    }
    if (!rawText && Array.isArray(data.steps)) {
      for (const step of data.steps) {
        for (const c of (step.content || [])) {
          if (c.type === 'text' && c.text) rawText = c.text;
        }
      }
    }
    if (!rawText && Array.isArray(data.outputs)) {
      const textPart = [...data.outputs].reverse().find(o => o.type === 'text' && o.text) || data.outputs.find(o => o.text);
      if (textPart) rawText = textPart.text;
    }
    if (!rawText) rawText = data.output_text || '';
    const arrMatch = rawText.match(/\[[\s\S]*\]/);
    if (!arrMatch) throw new Error('대본 배열을 파싱하지 못했습니다.');
    const captions = JSON.parse(arrMatch[0]);
    if (!Array.isArray(captions) || captions.length < 4) throw new Error('4컷 대본 형식이 올바르지 않습니다.');

    const base = buildActiveScenes();
    return base.map((sc, i) => ({ ...sc, caption: String(captions[i] || sc.caption).trim() }));
  }

  /* ── Gemini 9:16 Vertical Scene Photo Generator ──────────── */
  function fitPhotoTo9x16(dataUrl) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const W = 720;
        const H = 1280;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        const scale = Math.max(W / img.width, H / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  async function callGeminiVerticalScenePhoto(apiKey, scenePrompt) {
    const fullPrompt = [
      'Photorealistic vertical 9:16 mobile short-form video still frame in Korea.',
      `Scene: ${scenePrompt}`,
      'Lighting: vibrant natural daylight, appetizing & inviting cinematic editorial composition, DSLR shallow depth of field.',
      'STRICT REQUIREMENT: Pure photograph ONLY. Do NOT include any text, Korean/English letters, numbers, logos, signs, or watermarks.'
    ].join('\n');

    const models = [
      { name: 'gemini-nano-banana-2.1', withConfig: true },
      { name: 'gemini-3.1-flash-image', withConfig: true },
      { name: 'gemini-2.5-flash-image', withConfig: false },
      { name: 'gemini-3.1-flash-image-preview', withConfig: true }
    ];

    let lastErr = '';
    for (const m of models) {
      try {
        const generationConfig = { responseModalities: ['TEXT', 'IMAGE'] };
        if (m.withConfig) generationConfig.imageConfig = { aspectRatio: '9:16' };
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${m.name}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: fullPrompt }] }], generationConfig })
          }
        );
        if (!res.ok) {
          lastErr = `${m.name}: HTTP ${res.status}`;
          continue;
        }
        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        for (const p of [...parts].reverse()) {
          const inline = p.inlineData || p.inline_data;
          if (inline && inline.data) {
            return await fitPhotoTo9x16(`data:${inline.mimeType || inline.mime_type || 'image/png'};base64,${inline.data}`);
          }
        }
      } catch (err) {
        lastErr = `${m.name}: ${err.message || '요청 실패'}`;
      }
    }
    throw new Error(lastErr || '9:16 이미지 생성 실패');
  }

  async function generateShortsVerticalPhotos() {
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    if (!apiKey) {
      showToast('AI 9:16 씬 이미지 생성을 위해 좌측 [Gemini API 키 설정]에 키를 먼저 입력해 주세요.');
      const apiBtn = document.getElementById('sidebar-api-btn');
      if (apiBtn) apiBtn.click();
      return;
    }

    const btn = $('#gen-shorts-photos-btn');
    const label = $('#gen-shorts-photos-label');
    btn.disabled = true;

    const isTopic = state.sourceMode === 'topic';
    const subject = isTopic
      ? (state.topic.title || '한국 맛집 여행')
      : (state.product.productName || '프리미엄 식품').replace(/\[[^\]]*\]/g, '').trim();

    const prompts = state.scenes.map((sc, idx) => ({
      name: `AI_씬0${idx + 1}_${sc.role}`,
      prompt: `Scene ${idx + 1} (${sc.role}) for "${subject}". Visual storytelling matching: "${sc.caption}".`
    }));

    const generated = [];
    try {
      for (let i = 0; i < prompts.length; i++) {
        label.textContent = `9:16 생성 중 (${i + 1}/4)…`;
        try {
          const src = await callGeminiVerticalScenePhoto(apiKey, prompts[i].prompt);
          generated.push({
            id: `ai-shorts-${i}-${Date.now()}`,
            name: prompts[i].name,
            src,
            slot: 'shorts'
          });
        } catch (err) {
          showToast(`AI 이미지 생성 오류: ${err.message}`);
          if (i === 0) break;
        }
      }

      if (generated.length) {
        if (isTopic) state.topic.images = generated;
        else state.product.images = generated;
        state.scenes.forEach((sc, idx) => { sc.imgIdx = idx % generated.length; });
        renderAll();
        saveShortsDraft();
        showToast(`9:16 세로형 씬 이미지 ${generated.length}장을 생성해 각 컷에 자동 배치했습니다!`);
      }
    } finally {
      btn.disabled = false;
      label.textContent = 'AI 9:16 씬 이미지 생성';
    }
  }

  /* ── TTS Preview Helper ──────────────────────────────────── */
  function stopSpeech() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function speakCaption(text) {
    if (state.voice === 'mute' || !('speechSynthesis' in window)) return;
    stopSpeech();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ko-KR';
    utter.rate = state.voice === 'male' ? 1.15 : 1.02;
    utter.pitch = state.voice === 'male' ? 0.92 : 1.08;
    window.speechSynthesis.speak(utter);
  }

  /* ── Playback Engine ─────────────────────────────────────── */
  function stopPlayback() {
    isPlaying = false;
    if (playRafId) cancelAnimationFrame(playRafId);
    playRafId = null;
    lastSpokenScene = -1;
    stopSpeech();
    $('#player-play-icon').textContent = 'play_arrow';
    $('#player-img').style.transform = 'scale(1)';
  }

  function startPlayback() {
    const total = getTotalDuration();
    if (total <= 0) return;

    isPlaying = true;
    $('#player-play-icon').textContent = 'pause';
    const ranges = getSceneRanges();
    if (currentElapsed >= total - 0.1) {
      currentElapsed = 0;
      activeSceneIdx = 0;
    }
    playStartTime = performance.now() - currentElapsed * 1000;
    lastSpokenScene = -1;

    function tick(now) {
      if (!isPlaying) return;
      const elapsed = (now - playStartTime) / 1000;
      if (elapsed >= total) {
        currentElapsed = 0;
        activeSceneIdx = 0;
        stopPlayback();
        renderPlayer(0, 0);
        highlightActiveScene();
        return;
      }

      currentElapsed = elapsed;
      const idx = ranges.findIndex(r => elapsed >= r.start && elapsed < r.end);
      const sceneIdx = idx >= 0 ? idx : state.scenes.length - 1;
      const range = ranges[sceneIdx];
      const sceneProgress = Math.min(1, Math.max(0, (elapsed - range.start) / (range.end - range.start)));

      if (sceneIdx !== activeSceneIdx) {
        activeSceneIdx = sceneIdx;
        highlightActiveScene();
      }
      if (sceneIdx !== lastSpokenScene) {
        lastSpokenScene = sceneIdx;
        speakCaption(state.scenes[sceneIdx].caption);
      }

      renderPlayer(elapsed, sceneProgress);
      playRafId = requestAnimationFrame(tick);
    }

    playRafId = requestAnimationFrame(tick);
  }

  /* ── Rendering UI ────────────────────────────────────────── */
  function renderTopSettings() {
    const isTopic = state.sourceMode === 'topic';
    const imgs = getActiveImages();
    const prodImgs = (state.product.images || []).map(im => ({ ...im, src: resolveSampleDataUrl(im.src) }));
    const thumb = prodImgs[0] || { src: resolveSampleDataUrl('./assets/images/product_eggs_main.jpg') };
    $('#shorts-thumb').src = thumb.src;
    $('#shorts-product-name').textContent = state.product.productName;
    $('#shorts-product-meta').textContent = `${state.product.productPrice || '가격 미입력'} · 에셋 ${prodImgs.length}장 추출 완료`;

    // Mode tabs & panels
    $('#shortsProductPanel').classList.toggle('hidden', isTopic);
    $('#shortsTopicPanel').classList.toggle('hidden', !isTopic);

    document.querySelectorAll('.shorts-source-tab').forEach(tab => {
      const active = tab.dataset.shortsSource === state.sourceMode;
      tab.setAttribute('aria-selected', String(active));
      tab.classList.toggle('bg-light-primary', active);
      tab.classList.toggle('text-light-on-primary', active);
      tab.classList.toggle('text-light-on-surface-variant', !active);
    });

    document.querySelectorAll('.shorts-cat-chip').forEach(chip => {
      const active = chip.dataset.shortsCat === (state.topic?.category || 'foodspot');
      chip.classList.toggle('bg-light-primary', active);
      chip.classList.toggle('text-light-on-primary', active);
      chip.classList.toggle('bg-light-surface-container-lowest', !active);
      chip.classList.toggle('text-light-on-surface-variant', !active);
      chip.classList.toggle('border', !active);
      chip.classList.toggle('border-light-outline-variant', !active);
    });

    if ($('#shorts-topic-title') && document.activeElement !== $('#shorts-topic-title')) {
      $('#shorts-topic-title').value = state.topic?.title || '';
    }
    if ($('#shorts-topic-notes') && document.activeElement !== $('#shorts-topic-notes')) {
      $('#shorts-topic-notes').value = state.topic?.notes || '';
    }
    if ($('#shorts-topic-cta') && document.activeElement !== $('#shorts-topic-cta')) {
      $('#shorts-topic-cta').value = state.topic?.cta || '';
    }

    const assetSum = $('#shorts-asset-summary');
    if (assetSum) {
      assetSum.textContent = imgs.length
        ? `사용 가능 씬 이미지 ${imgs.length}장`
        : '씬 이미지 없음 (AI 9:16 생성 또는 사진 추가 권장)';
    }

    const badge = $('#shorts-link-badge');
    if (isTopic) {
      const catName = SHORTS_TOPIC_PRESETS[state.topic?.category]?.name || '독립 주제';
      badge.textContent = `독립 주제 · ${catName}`;
      badge.className = 'inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-secondary-container text-light-on-secondary-container whitespace-nowrap font-label text-label-md';
      $('#shorts-status-text').textContent = `STEP 04 · 독립 주제(${catName})`;
    } else {
      badge.textContent = state.product.isLinked ? '상세페이지 연동됨' : '기본 샘플';
      badge.className = state.product.isLinked
        ? 'inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-success-container text-light-on-success-container whitespace-nowrap font-label text-label-md'
        : 'inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container text-light-on-surface-variant whitespace-nowrap font-label text-label-md';
      $('#shorts-status-text').textContent = 'STEP 04 · 상세페이지 연동';
    }

    $('#ai-voice').value = state.voice;
    $('#player-mute-icon').textContent = state.voice === 'mute' ? 'volume_off' : 'volume_up';
    $('#total-duration-label').textContent = `총 ${getTotalDuration().toFixed(1)}초`;

    document.querySelectorAll('.dur-chip').forEach(chip => {
      const active = Number(chip.dataset.dur) === Number(state.duration);
      chip.classList.toggle('bg-light-primary', active);
      chip.classList.toggle('text-light-on-primary', active);
      chip.classList.toggle('bg-light-surface-container-low', !active);
      chip.classList.toggle('text-light-on-surface-variant', !active);
      chip.classList.toggle('border', !active);
      chip.classList.toggle('border-light-outline-variant', !active);
    });

    if (isTopic) {
      $('#player-cta').textContent = (state.topic?.cta || '저장해두고 주말에 가보세요 · 밥상충전소').trim();
    } else {
      const cleanShortName = (state.product.productName || '').replace(/\[[^\]]*\]/g, '').trim().slice(0, 18);
      const shortPrice = (state.product.productPrice || '').split('(')[0].trim();
      $('#player-cta').textContent = `밥상충전소 · ${cleanShortName}${shortPrice ? ` ${shortPrice}` : ''}`;
    }
  }

  function renderScenes() {
    const list = $('#sceneList');
    const ranges = getSceneRanges();
    const imgs = getActiveImages();

    list.innerHTML = state.scenes.map((sc, idx) => {
      const range = ranges[idx];
      const img = getSceneImage(sc);
      const isActive = idx === activeSceneIdx;
      return `
        <div data-scene-card="${idx}" class="scene-card p-md rounded transition-colors duration-state-change flex flex-col sm:flex-row sm:items-center gap-md cursor-pointer ${isActive ? 'bg-light-surface-container border-2 border-light-primary' : 'bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary'}">
          <img src="${safeText(img.src)}" alt="씬 ${idx + 1} 썸네일" class="w-14 h-14 rounded-sm object-cover shrink-0 border border-light-outline-variant">
          <div class="flex flex-col gap-xs min-w-0 flex-1">
            <div class="flex flex-wrap items-center justify-between gap-xs">
              <div class="flex items-center gap-sm">
                <span class="font-mono text-mono-md text-light-primary tabular-nums">SCENE 0${idx + 1} · ${fmtSec(range.start)}–${fmtSec(range.end)}</span>
                <span class="px-sm py-0.5 rounded-full font-label text-label-sm ${sc.badgeClass}">${safeText(sc.role)}</span>
              </div>
              ${imgs.length > 1 ? `
                <select data-scene-img="${idx}" aria-label="씬 ${idx + 1} 이미지 선택" class="text-label-sm font-label rounded bg-light-surface-container-lowest border border-light-outline-variant py-0.5 pl-sm pr-6 text-light-on-surface-variant focus:border-light-primary focus:ring-0">
                  ${imgs.map((im, i) => `<option value="${i}" ${sc.imgIdx === i ? 'selected' : ''}>이미지 ${i + 1}: ${safeText((im.name || '').slice(0, 10))}</option>`).join('')}
                </select>` : ''}
            </div>
            <input type="text" data-scene-caption="${idx}" value="${safeText(sc.caption)}" aria-label="씬 ${idx + 1} 자막" class="w-full px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary">
          </div>
        </div>`;
    }).join('');

    list.querySelectorAll('[data-scene-card]').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') {
          activeSceneIdx = Number(card.dataset.sceneCard);
          highlightActiveScene();
          syncPlayerToActiveScene();
          return;
        }
        stopPlayback();
        activeSceneIdx = Number(card.dataset.sceneCard);
        const rangesNow = getSceneRanges();
        currentElapsed = rangesNow[activeSceneIdx].start;
        highlightActiveScene();
        syncPlayerToActiveScene();
      });
    });

    list.querySelectorAll('[data-scene-caption]').forEach(input => {
      input.addEventListener('input', () => {
        const idx = Number(input.dataset.sceneCaption);
        state.scenes[idx].caption = input.value;
        if (idx === activeSceneIdx) {
          $('#player-caption').textContent = input.value;
        }
        saveShortsDraft();
      });
    });

    list.querySelectorAll('[data-scene-img]').forEach(sel => {
      sel.addEventListener('change', () => {
        const idx = Number(sel.dataset.sceneImg);
        state.scenes[idx].imgIdx = Number(sel.value);
        renderScenes();
        syncPlayerToActiveScene();
        saveShortsDraft();
      });
    });
  }

  function highlightActiveScene() {
    document.querySelectorAll('[data-scene-card]').forEach(card => {
      const active = Number(card.dataset.sceneCard) === activeSceneIdx;
      card.classList.toggle('bg-light-surface-container', active);
      card.classList.toggle('border-2', active);
      card.classList.toggle('border-light-primary', active);
      card.classList.toggle('bg-light-surface-container-low', !active);
      card.classList.toggle('border', !active);
      card.classList.toggle('border-light-outline-variant', !active);
    });
  }

  function renderPlayer(elapsedSec, sceneProgress = 0.4) {
    const total = getTotalDuration();
    const sc = state.scenes[activeSceneIdx] || state.scenes[0];
    const img = getSceneImage(sc);

    const playerImg = $('#player-img');
    if (playerImg.dataset.currentSrc !== img.src) {
      playerImg.src = img.src;
      playerImg.dataset.currentSrc = img.src;
    }
    const scale = isPlaying ? (1 + sceneProgress * 0.08) : 1.02;
    playerImg.style.transform = `scale(${scale.toFixed(3)})`;

    $('#player-time').textContent = `${fmtSec(elapsedSec)} / ${fmtSec(total)}`;
    $('#player-scene-badge').textContent = `SCENE 0${activeSceneIdx + 1} · ${sc.role}`;
    $('#player-caption').textContent = sc.caption;

    const barsWrap = $('#playerProgressBars');
    barsWrap.innerHTML = state.scenes.map((_, idx) => {
      let pct = 0;
      if (idx < activeSceneIdx) pct = 100;
      else if (idx === activeSceneIdx) pct = isPlaying ? Math.round(sceneProgress * 100) : 100;
      return `<div class="h-1 rounded-full bg-light-inverse-on-surface/30 overflow-hidden"><div class="h-full bg-light-inverse-primary" style="width:${pct}%"></div></div>`;
    }).join('');
  }

  function syncPlayerToActiveScene() {
    const ranges = getSceneRanges();
    const mid = ranges[activeSceneIdx]
      ? Math.round((ranges[activeSceneIdx].start + ranges[activeSceneIdx].end) / 2)
      : 0;
    renderPlayer(mid, 0.5);
  }

  function renderAll() {
    renderTopSettings();
    renderScenes();
    syncPlayerToActiveScene();
  }

  /* ── Script & SRT Export ─────────────────────────────────── */
  function buildScriptText() {
    const ranges = getSceneRanges();
    const voiceLabel = $('#ai-voice').selectedOptions[0]?.textContent || '';
    const isTopic = state.sourceMode === 'topic';
    const titleName = isTopic ? state.topic.title : state.product.productName;
    const rawTags = isTopic
      ? (state.topic.hashtags || ['밥상충전소매거진', '루아에프앤비'])
      : (state.product.blogHashtags || state.product.keywords || ['밥상충전소', '루아에프앤비']);
    const tags = rawTags.map(t => `#${String(t).replace(/^#/, '')}`).join(' ');

    const lines = [
      `[숏츠 영상 대본] ${titleName}`,
      `길이: ${getTotalDuration()}초 | 보이스: ${voiceLabel}`,
      ''
    ];
    state.scenes.forEach((sc, i) => {
      lines.push(`SCENE 0${i + 1} (${fmtSec(ranges[i].start)}~${fmtSec(ranges[i].end)}) [${sc.role}]`);
      lines.push(`자막/내레이션: ${sc.caption}`);
      lines.push('');
    });
    lines.push(`하단 CTA: ${$('#player-cta').textContent}`);
    lines.push(`추천 해시태그: ${tags} #쇼츠 #릴스 #네이버클립`);
    return lines.join('\n');
  }

  function buildSrtText() {
    const ranges = getSceneRanges();
    return state.scenes.map((sc, i) => [
      String(i + 1),
      `${fmtSrtTime(ranges[i].start)} --> ${fmtSrtTime(ranges[i].end)}`,
      sc.caption,
      ''
    ].join('\n')).join('\n');
  }

  async function copyScript() {
    const text = buildScriptText();
    try {
      await navigator.clipboard.writeText(text);
      showToast('4컷 숏츠 대본과 자막을 클립보드에 복사했습니다.');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('4컷 숏츠 대본과 자막을 클립보드에 복사했습니다.');
    }
  }

  function downloadSrt() {
    const blob = new Blob([buildSrtText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (state.sourceMode === 'topic' ? state.topic.title : state.product.productName || '숏츠자막').replace(/[\\/:*?"<>|]/g, '').slice(0, 35);
    a.href = url;
    a.download = `숏츠자막_${safeName}.srt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('SRT 자막 파일을 다운로드했습니다.');
  }

  /* ── Real 9:16 Browser Video Renderer (Canvas + MediaRecorder) ── */
  function loadSafeCanvasImage(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        // Test whether drawing this image taints canvas (e.g. relative file:// image)
        try {
          const testCanvas = document.createElement('canvas');
          testCanvas.width = 2;
          testCanvas.height = 2;
          const tctx = testCanvas.getContext('2d');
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

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').split(' ');
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  async function renderShortsVideo() {
    if (isRendering) return;
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
      showToast('현재 브라우저에서는 영상 렌더링을 지원하지 않습니다. 대본·SRT 다운로드를 이용해 주세요.');
      return;
    }

    stopPlayback();
    isRendering = true;

    const btn = $('#render-video-btn');
    const btnLabel = $('#render-video-label');
    const progWrap = $('#renderProgressWrap');
    const progText = $('#renderProgressText');
    const progPct = $('#renderProgressPct');
    const progBar = $('#renderProgressBar');

    btn.disabled = true;
    btnLabel.textContent = '영상 렌더링 중…';
    progWrap.classList.remove('hidden');

    try {
      const W = 720;
      const H = 1280;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const loadedImgs = await Promise.all(state.scenes.map(sc => loadSafeCanvasImage(getSceneImage(sc).src)));
      const usedFallbackBg = loadedImgs.some(im => im === null);

      const mimeCandidates = [
        'video/mp4;codecs=avc1.42E01E',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm'
      ];
      const mimeType = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m)) || '';
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

      const stream = canvas.captureStream(24);
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 4000000 } : undefined);
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };

      const donePromise = new Promise(resolve => { recorder.onstop = resolve; });

      const ranges = getSceneRanges();
      const totalSec = getTotalDuration();
      const ctaText = $('#player-cta').textContent;

      recorder.start();
      const startMs = performance.now();

      await new Promise(resolve => {
        function drawFrame(now) {
          const elapsed = (now - startMs) / 1000;
          const clamped = Math.min(elapsed, totalSec);
          const pct = Math.min(100, Math.round((clamped / totalSec) * 100));

          progText.textContent = `9:16 HD 프레임 렌더링 중 (${fmtSec(clamped)} / ${fmtSec(totalSec)})`;
          progPct.textContent = `${pct}%`;
          progBar.style.width = `${pct}%`;

          const idx = Math.max(0, ranges.findIndex(r => clamped >= r.start && clamped < r.end));
          const sIdx = clamped >= totalSec ? state.scenes.length - 1 : idx;
          const sc = state.scenes[sIdx];
          const range = ranges[sIdx];
          const localP = Math.min(1, Math.max(0, (clamped - range.start) / (range.end - range.start)));

          // 1. Background image (cover + Ken Burns zoom) or branded sage gradient fallback
          const img = loadedImgs[sIdx];
          if (img) {
            const zoom = 1 + localP * 0.08;
            const ratio = Math.max(W / img.width, H / img.height) * zoom;
            const dw = img.width * ratio;
            const dh = img.height * ratio;
            ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
          } else {
            const bgGrad = ctx.createLinearGradient(0, 0, W, H);
            bgGrad.addColorStop(0, '#1E3521');
            bgGrad.addColorStop(0.55, '#335337');
            bgGrad.addColorStop(1, '#0F1A11');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, W, H);

            ctx.fillStyle = 'rgba(196, 234, 196, 0.14)';
            ctx.beginPath();
            ctx.arc(W * 0.5, H * 0.42, 180 + localP * 30, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ECF3EA';
            ctx.font = '700 34px "Noto Sans KR", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('밥상충전소 · 루아에프앤비', W / 2, H * 0.42);
          }

          // 2. Gradient scrim
          const scrim = ctx.createLinearGradient(0, 0, 0, H);
          scrim.addColorStop(0, 'rgba(23, 29, 24, 0.65)');
          scrim.addColorStop(0.45, 'rgba(23, 29, 24, 0.12)');
          scrim.addColorStop(1, 'rgba(23, 29, 24, 0.88)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, 0, W, H);

          // 3. Top progress bars
          const barGap = 10;
          const barW = (W - 72 - barGap * 3) / 4;
          for (let i = 0; i < 4; i++) {
            const bx = 36 + i * (barW + barGap);
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            drawRoundedRect(ctx, bx, 36, barW, 8, 4);
            ctx.fill();
            const fillRatio = i < sIdx ? 1 : (i === sIdx ? localP : 0);
            if (fillRatio > 0) {
              ctx.fillStyle = '#ABD0AC';
              drawRoundedRect(ctx, bx, 36, Math.max(8, barW * fillRatio), 8, 4);
              ctx.fill();
            }
          }

          // 4. Scene badge & timer
          ctx.fillStyle = 'rgba(43, 50, 44, 0.82)';
          drawRoundedRect(ctx, 36, 66, 220, 46, 10);
          ctx.fill();
          ctx.fillStyle = '#ECF3EA';
          ctx.font = '600 24px "Source Code Pro", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`${fmtSec(clamped)} / ${fmtSec(totalSec)}`, 56, 97);

          // 5. Bottom Caption Box
          ctx.font = '700 34px "Noto Sans KR", sans-serif';
          const lines = wrapCanvasText(ctx, sc.caption, W - 128);
          const boxH = Math.max(120, 74 + lines.length * 46);
          const boxY = H - 150 - boxH;
          ctx.fillStyle = 'rgba(23, 29, 24, 0.84)';
          drawRoundedRect(ctx, 36, boxY, W - 72, boxH, 16);
          ctx.fill();

          // Scene role tag inside caption box
          ctx.fillStyle = '#335337';
          drawRoundedRect(ctx, W / 2 - 90, boxY + 18, 180, 34, 17);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '600 18px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`SCENE 0${sIdx + 1} · ${sc.role}`, W / 2, boxY + 41);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 32px "Noto Sans KR", sans-serif';
          lines.forEach((line, li) => {
            ctx.fillText(line, W / 2, boxY + 94 + li * 44);
          });

          // 6. Bottom CTA Pill
          ctx.fillStyle = '#335337';
          drawRoundedRect(ctx, 36, H - 116, W - 72, 68, 34);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '600 26px "Noto Sans KR", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ctaText, W / 2, H - 73);

          if (elapsed < totalSec) {
            requestAnimationFrame(drawFrame);
          } else {
            resolve();
          }
        }
        requestAnimationFrame(drawFrame);
      });

      recorder.stop();
      await donePromise;

      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (state.sourceMode === 'topic' ? state.topic.title : state.product.productName || '루아숏츠').replace(/[\\/:*?"<>|]/g, '').slice(0, 32);
      a.href = url;
      a.download = `루아숏츠_${safeName}_${state.duration}초.${ext}`;
      a.click();
      URL.revokeObjectURL(url);

      showToast(
        usedFallbackBg
          ? `숏츠 영상(.${ext})을 저장했습니다. (로컬 파일 보안 정책으로 기본 배경 적용 — 직접 이미지를 추가하면 사진 포함 렌더링됩니다)`
          : `9:16 숏츠 영상(.${ext}) 렌더링과 다운로드를 완료했습니다!`
      );
    } catch (err) {
      showToast(`영상 렌더링 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      isRendering = false;
      btn.disabled = false;
      btnLabel.textContent = '숏츠 영상 렌더링';
      setTimeout(() => progWrap.classList.add('hidden'), 1500);
    }
  }

  /* ── Upload Additional Scene Images ──────────────────────── */
  function readImageAsDataUrl(file) {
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

  /* ── Event Bindings ──────────────────────────────────────── */
  function bindEvents() {
    // Mobile sidebar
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

    // Mode switcher (Product Linked vs Independent Topic)
    document.querySelectorAll('.shorts-source-tab').forEach(tab => {
      tab.addEventListener('click', () => switchShortsMode(tab.dataset.shortsSource));
    });

    // Independent Topic category chips
    document.querySelectorAll('.shorts-cat-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        stopPlayback();
        const cat = chip.dataset.shortsCat;
        const preset = SHORTS_TOPIC_PRESETS[cat] || SHORTS_TOPIC_PRESETS.foodspot;
        const prevDef = SHORTS_TOPIC_PRESETS[state.topic.category]?.defaultTitle || '';
        state.topic.category = cat;
        if (!state.topic.title.trim() || state.topic.title.trim() === prevDef) {
          state.topic.title = preset.defaultTitle;
          state.topic.notes = preset.defaultNotes;
          state.topic.cta = preset.defaultCta;
        }
        state.scenes = buildTopicScenes(state.topic, state.duration);
        activeSceneIdx = 0;
        renderAll();
        saveShortsDraft();
        showToast(`'${preset.name}' 독립 주제 숏폼 구성으로 전환했습니다.`);
      });
    });

    // Independent Topic inputs
    if ($('#shorts-topic-title')) {
      $('#shorts-topic-title').addEventListener('input', e => {
        state.topic.title = e.target.value;
        saveShortsDraft();
      });
    }
    if ($('#shorts-topic-notes')) {
      $('#shorts-topic-notes').addEventListener('input', e => {
        state.topic.notes = e.target.value;
        saveShortsDraft();
      });
    }
    if ($('#shorts-topic-cta')) {
      $('#shorts-topic-cta').addEventListener('input', e => {
        state.topic.cta = e.target.value;
        $('#player-cta').textContent = e.target.value || '저장해두고 활용해 보세요';
        saveShortsDraft();
      });
    }

    // Pull latest independent topic blog from Module 3
    if ($('#sync-topic-blog-btn')) {
      $('#sync-topic-blog-btn').addEventListener('click', () => {
        stopPlayback();
        state.topic = loadSharedTopic();
        state.scenes = buildTopicScenes(state.topic, state.duration);
        activeSceneIdx = 0;
        renderAll();
        saveShortsDraft();
        showToast(
          state.topic.isBlogLinked
            ? '3단계 네이버 블로그의 독립 주제와 사진을 숏폼으로 불러왔습니다!'
            : '저장된 블로그 독립 주제가 없어 기본 맛집 주제로 구성했습니다.'
        );
      });
    }

    // Generate 4 vertical 9:16 AI scene photos
    if ($('#gen-shorts-photos-btn')) {
      $('#gen-shorts-photos-btn').addEventListener('click', generateShortsVerticalPhotos);
    }

    // Sync latest product from Module 2 & 3
    $('#sync-shorts-btn').addEventListener('click', () => {
      stopPlayback();
      state.product = loadSharedProduct();
      state.scenes = buildScenes(state.product, state.duration);
      activeSceneIdx = 0;
      renderAll();
      saveShortsDraft();
      showToast('최신 상세페이지·블로그 데이터를 동기화해 4컷 씬을 갱신했습니다.');
    });

    // Add extra scene images (works in both Product & Independent Topic modes!)
    $('#shorts-image-input').addEventListener('change', async e => {
      const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('image/'));
      if (!files.length) return;
      const targetImages = state.sourceMode === 'topic' ? state.topic.images : state.product.images;
      for (const f of files) {
        try {
          const src = await readImageAsDataUrl(f);
          targetImages.push({
            id: `simg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: f.name.replace(/\.[^.]+$/, ''),
            src,
            slot: 'shorts'
          });
        } catch {
          // skip failed image
        }
      }
      state.scenes[activeSceneIdx].imgIdx = targetImages.length - 1;
      e.target.value = '';
      renderAll();
      saveShortsDraft();
      showToast(`씬 이미지 ${files.length}장을 추가했습니다.`);
    });

    // Duration chips
    document.querySelectorAll('.dur-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        stopPlayback();
        state.duration = Number(chip.dataset.dur);
        state.scenes = buildActiveScenes();
        currentElapsed = 0;
        renderAll();
        saveShortsDraft();
      });
    });

    // Voice selector & player mute button
    $('#ai-voice').addEventListener('change', e => {
      state.voice = e.target.value;
      if (state.voice === 'mute') stopSpeech();
      renderTopSettings();
      saveShortsDraft();
    });

    $('#player-mute-btn').addEventListener('click', () => {
      state.voice = state.voice === 'mute' ? 'female' : 'mute';
      if (state.voice === 'mute') stopSpeech();
      renderTopSettings();
      saveShortsDraft();
    });

    // Play / Pause
    $('#player-play-btn').addEventListener('click', () => {
      if (isPlaying) stopPlayback();
      else startPlayback();
    });

    // Regenerate script & scenes
    $('#regenerate-scenes-btn').addEventListener('click', async () => {
      stopPlayback();
      const btn = $('#regenerate-scenes-btn');
      const label = $('#regenerate-scenes-label');
      const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();

      btn.disabled = true;
      label.textContent = apiKey ? 'Gemini AI 숏츠 대본 생성 중…' : '4컷 대본 재구성 중…';

      try {
        if (apiKey) {
          try {
            state.scenes = await callGeminiShortsScript(apiKey);
            showToast('Gemini AI로 4컷 숏츠 대본을 새로 구성했습니다.');
          } catch (err) {
            state.scenes = buildActiveScenes();
            showToast(`AI 호출 실패로 기본 대본 엔진으로 구성했습니다. (${err.message})`);
          }
        } else {
          state.scenes = buildActiveScenes();
          showToast(`${state.duration}초 규격에 맞춰 4컷 대본을 다시 구성했습니다.`);
        }
        renderAll();
        saveShortsDraft();
      } finally {
        btn.disabled = false;
        label.textContent = '대본 · 컷 구성 다시 생성';
      }
    });

    // Header actions
    $('#copy-script-btn').addEventListener('click', copyScript);
    $('#download-srt-btn').addEventListener('click', downloadSrt);
    $('#render-video-btn').addEventListener('click', renderShortsVideo);
  }

  bindEvents();
  renderAll();
})();
