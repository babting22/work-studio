(() => {
  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }
  function resetScrollToTop() {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }
  resetScrollToTop();
  window.addEventListener('beforeunload', () => {
    window.scrollTo(0, 0);
  });
  window.addEventListener('pageshow', resetScrollToTop);
  window.addEventListener('load', () => {
    resetScrollToTop();
    requestAnimationFrame(resetScrollToTop);
    setTimeout(resetScrollToTop, 120);
  });

  const SHARED_PRODUCT_KEY = 'ruah_shared_product_v1';
  const SHARED_TOPIC_KEY = 'ruah_shared_topic_v1';
  const BLOG_DRAFT_KEY = 'ruah_blog_draft_v2';
  const TOPIC_BLOG_DRAFT_KEY = 'ruah_topic_blog_draft_v1';
  const API_KEY_STORAGE = 'ruah_gemini_api_key_v1';
  const $ = selector => document.querySelector(selector);

  let viewMode = 'smart'; // 'smart' | 'text'
  let toastTimer = null;
  let extConnected = false;
  const pendingExtRequests = new Map();

  const STYLE_LABELS = {
    review: '육아·주부 후기형 (해요체)',
    recipe: '레시피·정보형',
    story: '산지직송 스토리'
  };

  const NAVER_CATEGORY_BY_TOPIC = {
    travel: '국내여행',
    foodspot: '맛집탐방',
    health: '제철건강',
    lifestyle: '살림/주방',
    free: '유용한 정보'
  };

  function getDefaultNaverCategory(mode = state?.sourceMode, topicCat = state?.topic?.category) {
    if (mode !== 'topic') return '유용한 정보';
    return NAVER_CATEGORY_BY_TOPIC[topicCat] || '유용한 정보';
  }

  function getActiveNaverCategory() {
    if (state?.naverCategoryOverride) return state.naverCategoryOverride;
    return getDefaultNaverCategory(state?.sourceMode, state?.topic?.category);
  }

  const TOPIC_CATEGORY_META = {
    foodspot: {
      name: '맛집 탐방',
      defaultTitle: '성수동 점심 웨이팅 없는 한정식 맛집 추천',
      defaultRegion: '서울 성수동 · 직장인/가족',
      defaultNotes: '주차 가능, 룸 예약, 정갈한 반찬, 인근 카페 동선',
      sec3Eyebrow: 'BEST MENU & VISIT GUIDE',
      sec3ListTitle: '방문 전 체크리스트',
      stepPrefix: 'POINT',
      sec4Eyebrow: '함께 즐기면 만족도 2배 코스 노하우',
      sec4Heading: '4. 함께 들르면 좋은 인근 카페·곁들임 추천 코스',
      sec4CardTitle: '함께 들르면 만족도 2배! 인근 코스·곁들임 추천',
      sec4ChipLabel: '함께 추천:',
      sec5Heading: '5. 주차 · 웨이팅 · 예약 꿀팁 & 자주 묻는 질문(FAQ)',
      sec5CardEyebrow: '주차 · 웨이팅 · FAQ · 밥상충전소 매거진',
      sec5CardTitle: '방문 전 꼭 확인! 주차·예약 팁 & FAQ',
      card3File: '03-스튜디오카드_맛집가이드.png',
      card4File: '04-스튜디오카드_인근코스조합.png',
      card5File: '05-스튜디오카드_이용팁FAQ.png'
    },
    travel: {
      name: '국내 여행',
      defaultTitle: '강화도 1박 2일 가족 여행 코스 & 현지인 맛집 총정리',
      defaultRegion: '인천 강화도 · 가족/커플',
      defaultNotes: '대표 명소, 현지인 맛집, 뷰 좋은 카페, 주차·동선 꿀팁',
      sec3Eyebrow: 'TIME-TABLE 추천 여행 코스',
      sec3ListTitle: '여행 전 필수 준비물 · 체크',
      stepPrefix: 'COURSE',
      sec4Eyebrow: '여행이 2배 더 풍성해지는 현지 조합 노하우',
      sec4Heading: '4. 코스 근처 현지인 맛집 · 감성 카페 · 포토스팟 조합',
      sec4CardTitle: '여행이 2배 더 풍성해지는 맛집·카페 조합',
      sec4ChipLabel: '추천 스팟:',
      sec5Heading: '5. 이동 · 주차 · 숙소 꿀팁 & 자주 묻는 질문(FAQ)',
      sec5CardEyebrow: '이동 · 주차 · FAQ · 밥상충전소 트래블',
      sec5CardTitle: '출발 전 필독! 이동·주차 꿀팁 & FAQ',
      card3File: '03-스튜디오카드_여행코스.png',
      card4File: '04-스튜디오카드_맛집카페조합.png',
      card5File: '05-스튜디오카드_여행팁FAQ.png'
    },
    health: {
      name: '제철·건강',
      defaultTitle: '환절기 면역력 높이는 제철 식재료 5가지와 건강한 섭취법',
      defaultRegion: '온 가족 · 3050 주부/건강관리',
      defaultNotes: '제철 영양 성분, 궁합 좋은 식재료, 하루 권장 섭취 팁',
      sec3Eyebrow: 'STEP-BY-STEP 제철 건강 가이드',
      sec3ListTitle: '핵심 체크 항목',
      stepPrefix: 'STEP',
      sec4Eyebrow: '함께 먹으면 흡수율 2배 식재료 궁합',
      sec4Heading: '4. 같이 먹으면 효과가 2배가 되는 식재료 궁합 조합',
      sec4CardTitle: '같이 먹으면 효과 2배! 식재료 궁합 조합',
      sec4ChipLabel: '궁합 식재료:',
      sec5Heading: '5. 신선 보관법 · 섭취 주의사항 & 자주 묻는 질문(FAQ)',
      sec5CardEyebrow: '보관 · 섭취 주의사항 · 밥상충전소 건강노트',
      sec5CardTitle: '알아두면 좋은 보관·섭취 팁 & FAQ',
      card3File: '03-스튜디오카드_건강가이드.png',
      card4File: '04-스튜디오카드_식재료궁합.png',
      card5File: '05-스튜디오카드_보관섭취FAQ.png'
    },
    lifestyle: {
      name: '살림·주방팁',
      defaultTitle: '냉장고 식재료 2배 오래 신선하게 보관하는 주방 정리 노하우',
      defaultRegion: '주부 · 1인가구 · 살림 초보',
      defaultNotes: '소분 밀폐 팁, 냉장실 칸별 온도, 식비 절약 루틴',
      sec3Eyebrow: 'STEP-BY-STEP 실전 살림 노하우',
      sec3ListTitle: '준비하면 좋은 아이템',
      stepPrefix: 'STEP',
      sec4Eyebrow: '생활 효율을 2배 높이는 응용 조합 팁',
      sec4Heading: '4. 함께 실천하면 시간·식비를 아끼는 응용 살림 조합',
      sec4CardTitle: '함께 실천하면 효과 2배! 응용 살림 노하우',
      sec4ChipLabel: '활용 아이템:',
      sec5Heading: '5. 실패 줄이는 주의사항 & 자주 묻는 질문(FAQ)',
      sec5CardEyebrow: '실전 살림 팁 · FAQ · 밥상충전소 리빙',
      sec5CardTitle: '놓치기 쉬운 실전 꿀팁 & FAQ',
      card3File: '03-스튜디오카드_살림가이드.png',
      card4File: '04-스튜디오카드_응용살림조합.png',
      card5File: '05-스튜디오카드_실전팁FAQ.png'
    },
    free: {
      name: '자유 주제',
      defaultTitle: '주말에 가기 좋은 근교 나들이 & 건강한 브런치 스팟 추천',
      defaultRegion: '수도권 근교 · 주말 나들이',
      defaultNotes: '방문 시간대 추천, 주차 정보, 가성비 체크포인트',
      sec3Eyebrow: 'STEP-BY-STEP 핵심 가이드',
      sec3ListTitle: '미리 확인하면 좋은 포인트',
      stepPrefix: 'STEP',
      sec4Eyebrow: '더 풍성하게 즐기는 추천 조합 노하우',
      sec4Heading: '4. 함께 즐기면 만족도가 2배 높아지는 추천 조합',
      sec4CardTitle: '함께 즐기면 만족도 2배! 추천 조합 노하우',
      sec4ChipLabel: '추천 포인트:',
      sec5Heading: '5. 실전 이용 꿀팁 & 자주 묻는 질문(FAQ)',
      sec5CardEyebrow: '핵심 꿀팁 · FAQ · 밥상충전소 매거진',
      sec5CardTitle: '알아두면 유용한 핵심 팁 & FAQ',
      card3File: '03-스튜디오카드_핵심가이드.png',
      card4File: '04-스튜디오카드_추천조합.png',
      card5File: '05-스튜디오카드_핵심팁FAQ.png'
    }
  };

  function getActiveLabels() {
    if (state.sourceMode === 'topic') {
      return TOPIC_CATEGORY_META[state.topic?.category] || TOPIC_CATEGORY_META.foodspot;
    }
    const kind = detectCategoryKind(state.product || {});
    if (kind === 'snack') {
      return {
        name: '상품 연동 · 간식',
        sec3Eyebrow: 'STEP-BY-STEP 맛있게 즐기는 꿀팁',
        sec3ListTitle: '준비물 · 추천 토핑',
        stepPrefix: 'STEP',
        sec4Eyebrow: '2배 맛있게 즐기는 간식 페어링 노하우',
        sec4Heading: '4. 음료·토핑을 더해 2배 더 맛있게 즐기는 조합',
        sec4CardTitle: '음료·토핑과 함께 2배 맛있게 즐기는 조합',
        sec4ChipLabel: '함께 곁들일 조합:',
        sec5Heading: '5. 바삭함을 지키는 보관법 & 자주 묻는 질문(FAQ)',
        sec5CardEyebrow: '보관 노하우 & 자주 묻는 질문 · 밥상충전소',
        sec5CardTitle: '바삭함을 끝까지 지키는 보관법 & FAQ',
        card3File: '03-스튜디오카드_간식꿀팁.png',
        card4File: '04-스튜디오카드_페어링조합.png',
        card5File: '05-스튜디오카드_보관법FAQ.png'
      };
    }
    if (kind === 'drink') {
      return {
        name: '상품 연동 · 음료',
        sec3Eyebrow: 'STEP-BY-STEP 홈카페 즐기기',
        sec3ListTitle: '준비물 · 홈카페 재료',
        stepPrefix: 'STEP',
        sec4Eyebrow: '기분 따라 즐기는 홈카페 응용 조합',
        sec4Heading: '4. 탄산수·간식과 함께 2배 더 맛있게 즐기는 조합',
        sec4CardTitle: '홈카페처럼 2배 더 맛있게 즐기는 조합',
        sec4ChipLabel: '어울리는 조합:',
        sec5Heading: '5. 신선도를 지키는 보관법 & 자주 묻는 질문(FAQ)',
        sec5CardEyebrow: '보관 노하우 & 자주 묻는 질문 · 밥상충전소',
        sec5CardTitle: '신선도를 끝까지 지키는 보관법 & FAQ',
        card3File: '03-스튜디오카드_홈카페가이드.png',
        card4File: '04-스튜디오카드_응용조합.png',
        card5File: '05-스튜디오카드_보관법FAQ.png'
      };
    }
    return {
      name: '상품 연동',
      sec3Eyebrow: 'STEP-BY-STEP 황금 레시피',
      sec3ListTitle: '준비 재료',
      stepPrefix: 'STEP',
      sec4Eyebrow: '풍성하게 먹는 식재료 조합 노하우',
      sec4Heading: '4. 다른 식재료를 추가해 2배 더 맛있게 즐기는 법',
      sec4CardTitle: '다른 식재료를 추가해 2배 더 맛있게 즐기는 법',
      sec4ChipLabel: '추가 식재료:',
      sec5Heading: '5. 신선도를 지키는 보관법 & 자주 묻는 질문(FAQ)',
      sec5CardEyebrow: '보관 노하우 & 자주 묻는 질문 · 밥상충전소',
      sec5CardTitle: '신선도를 끝까지 지키는 보관법 & FAQ',
      card3File: '03-스튜디오카드_황금레시피.png',
      card4File: '04-스튜디오카드_식재료조합.png',
      card5File: '05-스튜디오카드_보관법FAQ.png'
    };
  }

  function defaultTopicState(category = 'foodspot') {
    const meta = TOPIC_CATEGORY_META[category] || TOPIC_CATEGORY_META.foodspot;
    return {
      category,
      title: meta.defaultTitle,
      region: meta.defaultRegion,
      notes: meta.defaultNotes,
      includeBrandCta: true,
      images: []
    };
  }

  function deriveTopicMainKeyword(topic) {
    const raw = (topic?.title || '').trim();
    if (!raw) return TOPIC_CATEGORY_META[topic?.category]?.name || '추천 가이드';
    const cleaned = raw
      .replace(/웨이팅\s*없는|실패\s*없는|총정리|추천|모음|꿀팁|가이드|방법/g, ' ')
      .replace(/[&·,/!?]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = cleaned.split(' ').filter(Boolean);
    return words.slice(0, 3).join(' ') || raw.split(/\s+/).slice(0, 3).join(' ');
  }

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
      notes: '당일 산란 선별, 무항생제 HACCP 인증, 2중 에어캡 파손 안심 포장',
      keywords: ['자연방사계란', '무항생제유정란', '아이반찬계란'],
      certSummary: '난각번호 1번(자유방사 사육 기준), 무항생제 축산물, HACCP 인증 시설 선별 기준을 충족했습니다.',
      heroTitle: '오늘 낳아 내일 만나는 자연방사 무항생제 유정란',
      heroSubtitle: '건강한 닭이 자유롭게 뛰어놀며 낳은 난각번호 1번 유정란을 산란 당일 선별해 안전하게 보내드립니다.',
      checkpoints: [
        { title: '난각번호 1번', desc: '자연방사 사육' },
        { title: '무항생제 HACCP', desc: '엄격한 위생 관리' },
        { title: '2중 에어캡 포장', desc: '파손 안심 배송' }
      ],
      freshnessTitle: '탱글하게 살아있는 황금빛 노른자',
      freshnessBody: '깨뜨려 보면 탄력 있게 솟아오르는 노른자와 맑은 흰자를 확인할 수 있습니다. 비린내가 적어 아이 반찬이나 반숙 계란장으로 좋습니다.',
      images: [
        { id: 'img-1', name: '대표컷_유정란', src: samples.eggsMain || './assets/images/product_eggs_main.jpg', slot: 'hero' },
        { id: 'img-2', name: '조리컷_노른자', src: samples.eggsYolk || './assets/images/product_eggs_yolk.jpg', slot: 'freshness' }
      ],
      isLinked: false
    };
  }

  function loadSharedProduct() {
    try {
      const raw = JSON.parse(localStorage.getItem(SHARED_PRODUCT_KEY));
      if (raw && raw.productName) {
        const isEgg = /유정란|계란|달걀|난각/.test(raw.productName || '');
        const base = isEgg
          ? defaultProduct()
          : {
              ...defaultProduct(),
              certSummary: '엄선된 국내산 원물과 HACCP 위생 관리 기준을 충족해 온 가족이 안심하고 드실 수 있습니다.',
              freshnessTitle: '직접 확인하는 원물 본연의 신선함과 식감',
              freshnessBody: `${raw.productName} 특유의 신선한 풍미와 식감이 살아 있어 온 가족 식탁에 올리기 좋습니다.`,
              keywords: [],
              images: []
            };
        const merged = { ...base, ...raw, isLinked: true };
        if (!isEgg && Array.isArray(merged.images)) {
          merged.images = merged.images.filter(i => !/product_eggs_/i.test(i.src || ''));
        }
        return merged;
      }
    } catch {
      // ignore
    }
    return defaultProduct();
  }

  function stripPackAndSymbols(raw) {
    return String(raw || '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\d+(?:\.\d+)?\s*(?:구|kg|g|ml|l|팩|봉|개입|개|입|병|캔|박스|포|통|매|묶음|세트|set)(?:\s*[*×xX+/,]\s*\d+(?:\.\d+)?\s*(?:구|kg|g|ml|l|팩|봉|개입|개|입|병|캔|박스|포|통|매|묶음|세트|set)?)*?/gi, ' ')
      .replace(/\d+(?:\.\d+)?\s*(?:구|kg|g|ml|l|팩|봉|개입|개|입|병|캔|박스|포|통|매|묶음|세트|set)/gi, ' ')
      .replace(/[*×+/,·•|~!@#$%^&=_\\]+/g, ' ')
      .replace(/\b[xX]\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function deriveMainKeyword(product) {
    const raw = product.productName || '';
    const clean = stripPackAndSymbols(raw);
    const bracket = raw.match(/\[([^\]]+)\]/);
    if (bracket && /난각번호|무항생제|유기농|국내산|친환경/.test(bracket[1]) && clean) {
      const words = clean.split(' ').filter(Boolean);
      const tail = words.slice(-1)[0] || '';
      if (!bracket[1].includes(tail)) {
        return `${bracket[1].trim()} ${tail}`.trim();
      }
    }
    const words = clean.split(' ').filter(Boolean);
    if (words.length >= 2) return words.slice(-2).join(' ');
    return words[0] || '밥상충전소 추천 상품';
  }

  function formatTodayDot() {
    const d = new Date();
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }

  function detectCategoryKind(product) {
    const nameText = `${product.productName || ''}`.toLowerCase();
    const fullText = `${product.productName || ''} ${product.notes || ''}`.toLowerCase();
    // Specific dish/product categories FIRST (avoid single-char collisions like 차돌박이->차, 김치->김, 떡볶이->떡!)
    if (/떡볶이|라볶이|로제떡|짜장떡|토마토떡|국물떡볶이|떡찌니/.test(nameText)) return 'tteokbokki';
    if (/떡국|가래떡|인절미|현미떡|오색떡|송편|백설기|절편|꿀떡|시루떡|방앗간떡/.test(nameText)) return 'ricecake';
    if (/유정란|계란|달걀|난각|구운란|훈제란/.test(nameText)) return 'egg';
    if (/땅콩|알땅콩|생땅콩|피땅콩|햇땅콩|볶음땅콩/.test(nameText)) return 'peanut';
    if (/견과|아몬드|호두|캐슈넛|마카다미아|피스타치오|브라질너트|잣|해바라기씨|호박씨|피칸/.test(nameText)) return 'nuts';
    if (/김치|배추김치|총각김치|깍두기|열무김치|파김치|겉절이|묵은지|동치미/.test(nameText)) return 'kimchi';
    if (/사과|딸기|귤|감귤|천혜향|한라봉|레드향|나주배|신고배|복숭아|포도|샤인머스캣|수박|참외|멜론|블루베리|방울토마토|대추토마토|토마토|자두|체리|망고|키위|과일/.test(nameText)) return 'fruit';
    if (/고구마|감자|옥수수|단호박|밤\b|알밤|군밤|햇밤/.test(nameText)) return 'rootveg';
    if (/팝콘|과자|스낵|쿠키|비스킷|크래커|감자칩|고구마칩|강정|부각|누룽지|초콜릿|젤리|사탕|카라멜|마시멜로|그래놀라|시리얼|식빵|카스테라|케이크|디저트|약과|한과/.test(nameText)) return 'snack';
    if (/주스|쥬스|음료|에이드|식혜|수정과|과일청|녹차|홍차|보리차|유자차|대추차|생강차|도라지차|허브티|밀크티|아이스티|커피|원두|라떼|코코아|탄산수|생수|사과즙|배즙|양배추즙|석류즙|포도즙|엑기스/.test(nameText)) return 'drink';
    if (/국수|소면|중면|칼국수|우동|라면|파스타|스파게티|냉면|막국수|쫄면|당면|쌀국수|건면|생면|메밀면/.test(nameText)) return 'noodle';
    if (/밀가루|백밀가루|통밀가루|박력분|중력분|강력분|부침가루|튀김가루|핫케이크가루|쌀가루|찹쌀가루|미숫가루|곡물가루/.test(nameText)) return 'flour';
    if (/두부|순두부|콩물|두유|청국장|된장|서리태|검은콩|병아리콩|백태/.test(nameText)) return 'tofu';
    if (/한우|한돈|소고기|돼지고기|삼겹|목살|항정살|불고기|갈비|닭가슴살|닭다리|닭볶음|삼계탕|훈제오리|오리고기|차돌박이|차돌/.test(nameText)) return 'meat';
    if (/조미김|돌김|재래김|구운김|김자반|김밥김|미역|다시마|멸치|건어물|황태/.test(nameText)) return 'seaweed';
    if (/고등어|연어|새우|갈치|오징어|전복|장어|수산|생선|꽃게|대게|바지락|낙지|쭈꾸미|문어|조기|굴비/.test(nameText)) return 'seafood';
    if (/양배추|채소|샐러드|나물|버섯|마늘|양파|시금치|브로콜리|파프리카|오이|당근/.test(nameText)) return 'produce';
    // Fallback check against fullText (productName + notes)
    if (/땅콩|알땅콩|생땅콩|피땅콩/.test(fullText)) return 'peanut';
    if (/견과|아몬드|호두|캐슈넛/.test(fullText)) return 'nuts';
    if (/김치|겉절이|묵은지/.test(fullText)) return 'kimchi';
    if (/사과|딸기|감귤|한라봉|포도|복숭아|수박|과일/.test(fullText)) return 'fruit';
    if (/고구마|감자|옥수수|단호박/.test(fullText)) return 'rootveg';
    if (/떡볶이|라볶이|떡찌니/.test(fullText)) return 'tteokbokki';
    if (/떡국|가래떡/.test(fullText)) return 'ricecake';
    if (/유정란|계란|달걀|난각/.test(fullText)) return 'egg';
    if (/국수|소면|칼국수|우동|냉면|막국수/.test(fullText)) return 'noodle';
    if (/밀가루|백밀가루|통밀가루|부침가루/.test(fullText)) return 'flour';
    if (/팝콘|과자|스낵|쿠키|강정|부각/.test(fullText)) return 'snack';
    if (/주스|음료|식혜|수정과|과일청|허브티|사과즙|배즙/.test(fullText)) return 'drink';
    return 'general';
  }

  /* ── Built-in Naver Trend Keywords, Step-by-Step Recipe & Pairings ── */
  function buildBuiltInTrendIntel(product, mainKeyword) {
    const kind = detectCategoryKind(product);
    const kw = (mainKeyword || '').replace(/[*×]+/g, '').replace(/\s+/g, ' ').trim() || deriveMainKeyword(product);
    const cleanName = (product.productName || kw).replace(/\[[^\]]*\]/g, '').trim();
    const ingredientName = stripPackAndSymbols(cleanName) || cleanName;

    const db = {
      snack: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '원재료·첨가물 유무', '아이 간식 적합성', '바삭하게 먹는 꿀팁', '눅눅해지지 않는 보관법', '홈시네마·음료 조합'을 가장 많이 찾아봅니다. 솔직한 식감 후기와 간편한 토핑·응용 팁을 담으면 구매 전환율이 크게 올라갑니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '아이 건강한 간식', intent: '타겟 검색', selected: true },
          { keyword: `${kw} 맛있게 먹는법`, intent: '활용 팁', selected: true },
          { keyword: '무첨가 간식 추천', intent: '신뢰 탐색', selected: true },
          { keyword: `${kw} 보관법`, intent: '보관 팁', selected: true },
          { keyword: '홈시네마 간식', intent: '상황 검색', selected: true },
          { keyword: '온가족 주전부리', intent: '타겟 검색', selected: false }
        ],
        recipe: {
          title: `바삭함과 고소함을 2배 살리는 '${kw}' 맛있게 즐기는 5단계 가이드`,
          meta: '준비 2분 · 아이 간식 · 홈시네마 · 캠핑 주전부리 기준',
          ingredients: [
            `${ingredientName} 1봉`,
            '선택 토핑: 무염 버터 약간, 시나몬 파우더, 파마산 치즈 또는 메이플시럽',
            '함께 곁들일 음료: 우유, 두유, 아이스 아메리카노 또는 탄산수',
            '소분용 작은 볼 및 밀폐 클립(또는 지퍼백)'
          ],
          steps: [
            {
              title: '개봉 전 가볍게 흔들어 고소한 풍미 고르게 섞기',
              desc: `봉지를 열기 전 2~3번 가볍게 흔들어 주면 바닥에 가라앉은 고소한 풍미가 골고루 퍼집니다. 개봉 직후 본연의 깔끔하고 바삭한 맛을 먼저 그대로 한 입 즐겨보세요.`
            },
            {
              title: '먹을 만큼만 볼에 덜어 마지막까지 바삭함 유지하기',
              desc: `봉지째 오래 열어두면 공기 중 습기로 식감이 금세 눅눅해질 수 있어요. 한 번에 먹을 분량만 그릇에 덜어내고 남은 봉지는 바로 집게나 지퍼백으로 밀봉하는 것이 핵심입니다.`
            },
            {
              title: '갓 만든 듯 따뜻·바삭하게 즐기는 15초 워밍 팁',
              desc: `좀 더 따뜻하고 고소한 향을 느끼고 싶다면 내열 그릇에 담아 전자레인지에 10~15초만 살짝 데우거나, 에어프라이어 150~160℃에서 1~2분만 돌려보세요. 갓 튀겨낸 듯한 바삭함과 고소한 향이 확 살아납니다.`
            },
            {
              title: '취향별 홈시네마 토핑으로 2가지 맛 변신하기',
              desc: `어른 간식이나 영화 볼 때는 파마산 치즈 가루나 후추를 살짝 뿌려 짭조름하게, 달콤한 디저트로는 녹인 버터 몇 방울과 시나몬·꿀을 아주 살짝만 곁들여 보세요. 한 봉지로 전혀 다른 매력을 즐길 수 있어요.`
            },
            {
              title: '어울리는 음료·디저트와 함께 근사한 간식 타임 완성',
              desc: `아이는 따뜻한 우유나 유기농 주스, 어른은 아메리카노·탄산수와 함께 곁들이면 입안이 깔끔하게 정리되어 끝까지 질리지 않고 맛있게 드실 수 있습니다.`
            }
          ],
          proTip: `개봉 후 약간 눅눅해졌다면 버리지 마세요! 에어프라이어 160℃에서 1분 30초~2분만 돌려 한 김 식히면 처음 열었을 때처럼 바삭한 식감이 그대로 되살아납니다.`
        },
        pairings: [
          {
            name: `① 우유·아이스 아메리카노와 즐기는 홈카페 & 홈시네마 세트`,
            extraIngredients: ['우유 또는 두유', '아이스 아메리카노', '탄산수'],
            howTo: `주말 저녁 가족과 영화 한 편 보거나 오후 나른한 시간에 ${ingredientName}을 작은 볼에 담고 시원한 음료를 곁들여 보세요. 자극적이지 않고 담백해 아이부터 어른까지 부담 없이 즐기기 좋습니다.`
          },
          {
            name: `② 바닐라 아이스크림·그릭요거트 위 바삭한 크런치 토핑`,
            extraIngredients: ['바닐라 아이스크림 또는 그릭요거트', '제철 과일', '꿀 약간'],
            howTo: `부드러운 아이스크림이나 그릭요거트 위에 ${ingredientName}을 한 줌 얹어 드셔보세요. 시원하고 부드러운 식감과 바삭·고소한 식감이 어우러져 카페 부럽지 않은 근사한 디저트 볼이 완성됩니다.`
          },
          {
            name: `③ 구운 견과류·건과일·치즈 큐브 파티 & 캠핑 핑거푸드 믹스`,
            extraIngredients: ['구운 아몬드·호두', '크랜베리·건포도', '큐브 치즈'],
            howTo: `나들이나 캠핑 갈 때 지퍼백에 ${ingredientName}과 구운 견과류, 건과일을 함께 섞어 담아 보세요. 고소함과 은은한 단맛, 영양까지 한 번에 챙기는 든든한 트레일 믹스 간식이 됩니다.`
          }
        ],
        storageTip: `직사광선과 습기를 피해 서늘한 실온에 보관하시고, 개봉 후 남은 양은 공기를 최대한 뺀 뒤 밀폐용기나 지퍼백에 넣어 두시면 바삭한 식감을 오래 유지할 수 있습니다.`,
        faqs: [
          {
            q: `${kw}, 어린 아이 간식으로 먹여도 괜찮을까요?`,
            a: '자극적인 인공 향료나 불필요한 첨가물 부담을 줄이고 원물 본연의 고소함을 살려 아이 간식으로 인기가 높습니다. 다만 어린 유아의 경우 보호자 지도 아래 천천히 씹어 먹도록 도와주세요.'
          },
          {
            q: '먹다 남아서 조금 눅눅해졌을 때 바삭하게 되살릴 수 있나요?',
            a: '네! 에어프라이어 160℃에서 약 1분 30초~2분 정도 돌린 뒤 1분만 식혀 주시면 수분이 날아가 처음 개봉했을 때의 바삭한 식감이 살아납니다.'
          }
        ]
      },
      drink: {
        summary: `네이버 검색 기준 '${kw}' 검색자는 '원재료 함량과 당도', '시원하게/따뜻하게 맛있게 마시는 비율', '홈카페 응용 레시피', '개봉 후 냉장 보관 기간'을 가장 궁금해합니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: `${kw} 맛있게 먹는법`, intent: '활용 팁', selected: true },
          { keyword: '홈카페 레시피', intent: '응용 검색', selected: true },
          { keyword: '건강한 음료 추천', intent: '타겟 검색', selected: true },
          { keyword: `${kw} 보관법`, intent: '보관 팁', selected: true }
        ],
        recipe: {
          title: `카페 부럽지 않은 '${kw}' 홈카페 5단계 즐기기`,
          meta: '준비 2분 · 아이스/핫 겸용 · 온 가족 데일리 음료',
          ingredients: [`${ingredientName} 적당량`, '얼음 한 컵', '탄산수 또는 우유(응용 시)', '레몬 슬라이스·민트 잎(선택)'],
          steps: [
            { title: '마시기 전 가볍게 흔들어 원물 침전물 고르게 섞기', desc: '자연 원재료가 들어간 음료는 바닥에 가라앉을 수 있으므로 개봉 전 3~4회 가볍게 흔들어 주세요.' },
            { title: '차가운 유리컵에 얼음을 넉넉히 채우기', desc: '얼음을 컵의 70% 정도 채우면 마지막 한 모금까지 시원하고 깔끔한 풍미가 유지됩니다.' },
            { title: '원액 그대로 첫 잔 즐기며 본연의 풍미 확인하기', desc: '먼저 별도 첨가 없이 그대로 따라 원재료 본연의 깔끔한 맛과 향을 느껴보세요.' },
            { title: '탄산수 또는 우유로 1:1 홈카페 에이드·라떼 만들기', desc: '청량함을 원하면 탄산수를, 부드러운 디저트 음료를 원하면 우유·오트밀크를 더해 색다르게 즐길 수 있습니다.' },
            { title: '과일 가니쉬나 허브로 기분 좋은 마무리', desc: '레몬 조각이나 제철 과일을 살짝 띄우면 손님 초대용 홈카페 메뉴로도 손색없습니다.' }
          ],
          proTip: '개봉 후에는 반드시 냉장 보관하시고 2~3일 내에 드실 때 가장 향긋하고 신선합니다.'
        },
        pairings: [
          { name: '① 탄산수 + 얼음 청량 스파클링 에이드', extraIngredients: ['플레인 탄산수', '얼음', '레몬 슬라이스'], howTo: '식사 후 입가심이나 오후 리프레시용으로 탄산수를 1:1로 섞어 드시면 상큼하고 개운합니다.' },
          { name: '② 브런치 빵·담백한 스낵과 함께하는 티타임 세트', extraIngredients: ['사워도우·식빵', '견과류·팝콘 스낵'], howTo: '담백한 베이커리나 고소한 간식과 함께 곁들이면 균형 잡힌 간식 한 상이 완성됩니다.' },
          { name: '③ 따뜻하게 데워 즐기는 저녁 힐링 티', extraIngredients: ['따뜻한 물', '꿀 소량(선택)'], howTo: '쌀쌀한 날에는 머그컵에 따뜻하게 데워 드시면 은은한 향이 퍼지며 편안하게 하루를 마무리할 수 있습니다.' }
        ],
        storageTip: '개봉 전에는 서늘한 곳에, 개봉 후에는 꼭 뚜껑을 닫아 냉장 보관하며 가급적 빠른 시일 내에 드시는 것을 추천합니다.',
        faqs: [
          { q: `${kw}, 아이나 임산부가 마셔도 괜찮을까요?`, a: '원재료와 성분표를 꼼꼼히 선별한 제품으로 가족 모두가 부담 없이 즐기기 좋습니다. 카페인·당류 민감 여부에 따라 라벨 표시사항을 함께 확인해 주세요.' },
          { q: '얼려서 슬러시나 아이스큐브로 활용해도 되나요?', a: '네! 얼음 트레이에 얼려 두었다가 탄산수나 물에 띄워 드시면 끝까지 밍밍해지지 않고 시원하게 즐기실 수 있습니다.' }
        ]
      },
      tteokbokki: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '떡볶이 맛있게 끓이는법', '떡이 안 퍼지고 양념이 쏙 배는 비법', '아이·가족 맞춤 토핑 조합', '밀키트 보관법'을 집중 탐색합니다. 5단계 조리법과 추가 토핑 조합을 풍부하게 담으면 검색 노출과 자사몰 전환율이 크게 올라갑니다.`,
        hotKeywords: [
          { keyword: `${kw} 맛있게 끓이는법`, intent: '레시피 검색', selected: true },
          { keyword: '떡볶이 밀키트 추천', intent: '구매 비교', selected: true },
          { keyword: '쌀떡볶이 안퍼지게', intent: '조리 노하우', selected: true },
          { keyword: '아이 간식 떡볶이', intent: '육아·가족', selected: true },
          { keyword: '떡볶이 토핑 추천', intent: '응용 레시피', selected: true },
          { keyword: '로제 떡볶이 만들기', intent: '응용 레시피', selected: true },
          { keyword: '주말 간편식 밀키트', intent: '간편식·야식', selected: true },
          { keyword: '떡볶이 치즈 볶음밥', intent: '응용 레시피', selected: false },
          { keyword: '자취 간편 야식 추천', intent: '간편식·야식', selected: false }
        ],
        recipe: {
          title: `양념이 쏙 배어 쫄깃한 '${ingredientName}' 실패 없는 5단계 황금레시피`,
          meta: '2인분 기준 · 조리시간 약 8~10분 · 난이도 초간단',
          ingredients: [
            `${ingredientName} 1팩`,
            '물 150~200ml (취향에 따라 농도 조절)',
            '대파 1/2대, 사각어묵 2장 (선택)',
            '삶은 계란 2알, 모짜렐라 치즈 한 줌 (선택)',
            '우유 3큰술 또는 생크림 (부드러운 로제 스타일 변형 시)'
          ],
          steps: [
            {
              title: '쌀떡 가볍게 헹궈 물기 빼기',
              desc: '동봉된 떡은 흐르는 찬물에 가볍게 한 번 헹궈 겉면의 전분을 살짝 씻어낸 뒤 체에 밭쳐 물기를 빼주세요. 이렇게 하면 끓일 때 소스가 과하게 텁텁해지지 않고 쫄깃한 식감이 살아납니다.'
            },
            {
              title: '팬에 물과 특제 소스 먼저 풀어 끓이기',
              desc: '넓은 팬이나 냄비에 물 150~200ml와 동봉된 특제 소스를 넣고 중센 불에서 골고루 풀어줍니다. 소스가 보글보글 끓기 시작할 때 재료를 넣어야 양념이 떡에 고르게 배어들어요.'
            },
            {
              title: '떡과 어묵·채소 넣고 중불에서 4~5분 끓이기',
              desc: '물기를 뺀 떡과 취향에 맞게 썬 어묵·대파를 넣고 바닥에 눌어붙지 않도록 주걱으로 부드럽게 저어가며 끓입니다. 떡이 말랑하고 탱글하게 익을 때까지 약 4~5분간 조리해 주세요.'
            },
            {
              title: '약중불에서 소스 농도 맞추며 졸이기',
              desc: '소스가 걸쭉하게 윤기가 돌기 시작하면 불을 살짝 줄이고 1~2분 더 졸여 감칠맛을 떡 속까지 쏙 배게 만듭니다. 국물 떡볶이 스타일을 원하시면 물을 2~3큰술 더 보충해 주세요.'
            },
            {
              title: '치즈·삶은 계란 올려 먹음직스럽게 완성',
              desc: '불을 끄기 1분 전 모짜렐라 치즈를 듬뿍 올려 뚜껑을 살짝 덮어 녹여주세요. 그릇에 담아 삶은 계란과 송송 썬 대파·파슬리를 곁들이면 전문점 못지않은 한 그릇이 완성됩니다.'
            }
          ],
          proTip: '조리 중 소스가 너무 졸아들면 물을 2큰술씩 나눠 추가하세요. 아이와 함께 먹거나 부드러운 풍미를 원할 때는 마지막에 우유나 생크림을 2~3큰술 넣으면 근사한 로제 떡볶이로 변신합니다!'
        },
        pairings: [
          {
            name: '① 모짜렐라 치즈 + 우유 3큰술 부드러운 로제 떡볶이',
            extraIngredients: ['모짜렐라 치즈 한 줌', '우유 3큰술(또는 생크림)', '파슬리 가루'],
            howTo: '떡볶이가 거의 다 익었을 때 우유 3큰술과 모짜렐라 치즈를 듬뿍 올려 1분만 약불에서 녹여주세요. 자극적이지 않고 고소해 아이들 간식으로 반응이 폭발적입니다.'
          },
          {
            name: '② 사각어묵 + 삶은 계란 + 김말이 분식집 완전체 한 상',
            extraIngredients: ['사각어묵 2장', '삶은 계란 2알', '에어프라이어 김말이·군만두'],
            howTo: '에어프라이어에 바삭하게 구운 김말이나 군만두를 진한 떡볶이 소스에 콕 찍어 드세요. 집에서도 분식집 인기 세트를 10분 만에 푸짐하게 즐길 수 있습니다.'
          },
          {
            name: '③ 라면사리·납작당면 추가 쫄깃 푸짐 라볶이',
            extraIngredients: ['라면사리 1/2개 또는 불린 납작당면', '물 50ml 추가', '대파'],
            howTo: '물을 50ml 더 붓고 끓이다가 마지막 2분 전에 라면사리나 불린 납작당면을 넣어 졸이면 한 끼 식사로도 든든한 푸짐한 라볶이가 완성됩니다.'
          },
          {
            name: '④ 남은 소스에 밥 + 김가루 + 참기름 치즈 볶음밥',
            extraIngredients: ['공깃밥 1공기', '구운 김가루 듬뿍', '참기름 1큰술', '모짜렐라 치즈'],
            howTo: '떡을 다 건져 먹은 뒤 남은 진한 소스에 밥과 김가루, 참기름을 넣고 볶아 치즈를 올리면 마지막 한 숟갈까지 완벽한 마무리가 됩니다.'
          }
        ],
        storageTip: '수령 후 제품 표기 기준(냉장/냉동/실온)에 맞춰 직사광선을 피해 보관하시고, 개봉 후에는 한 번에 조리해 드시는 것이 가장 쫄깃하고 신선합니다.',
        faqs: [
          { q: `${kw}, 매운 걸 못 먹는 아이도 함께 먹을 수 있나요?`, a: '자극적인 매운맛을 줄이고 원재료 본연의 감칠맛을 살려 아이부터 어른까지 부담 없이 즐기기 좋습니다. 우유나 치즈를 살짝 더하면 더욱 부드럽게 드실 수 있어요.' },
          { q: '떡이 딱딱해지거나 퍼지지 않고 맛있게 끓이는 팁이 있나요?', a: '조리 전 찬물에 떡을 가볍게 한 번 헹궈낸 뒤 끓는 소스에 4~5분간만 중불로 조리하시면 겉은 윤기 있고 속은 쫄깃한 식감을 유지할 수 있습니다.' }
        ]
      },
      ricecake: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 단순 상품 스펙보다 '떡이 안 퍼지게 끓이는 법', '황금 레시피', '아이 간식 활용법', '냉동 보관법'을 함께 탐색하는 경향이 강합니다. 조리 순서와 추가 식재료 조합을 본문에 충실히 담으면 체류시간과 자사몰 전환율이 크게 높아집니다.`,
        hotKeywords: [
          { keyword: '떡국 맛있게 끓이는법', intent: '레시피 검색', selected: true },
          { keyword: '떡국떡 안퍼지게', intent: '조리 노하우', selected: true },
          { keyword: '유기농 떡국떡 추천', intent: '구매 비교', selected: true },
          { keyword: '사골 떡국 황금레시피', intent: '레시피 검색', selected: true },
          { keyword: '소고기 떡국 레시피', intent: '레시피 검색', selected: true },
          { keyword: '떡국떡 보관법', intent: '보관·손질', selected: true },
          { keyword: '떡국떡 간식 만들기', intent: '아이·간식', selected: true },
          { keyword: '떡만둣국 끓이는법', intent: '응용 레시피', selected: false },
          { keyword: '아이 반찬 추천', intent: '육아·가족', selected: false }
        ],
        recipe: {
          title: `떡이 퍼지지 않고 쫀득한 '${ingredientName}' 소고기 떡국 황금레시피`,
          meta: '2인분 기준 · 조리시간 약 15분 · 난이도 초간단',
          ingredients: [
            `${ingredientName} 300g (약 2인분)`,
            '소고기 양지 또는 국거리 120g',
            '물 또는 사골·멸치다시마 육수 1L',
            '계란 2알, 대파 1/2대, 김가루 약간',
            '국간장 1.5큰술, 참치액(또는 멸치액젓) 1큰술, 다진 마늘 0.5큰술, 참기름 1큰술, 후추 약간'
          ],
          steps: [
            {
              title: '떡국떡 찬물에 10분 가볍게 불리기',
              desc: '냉장 보관했던 떡국떡은 흐르는 물에 1~2번 헹군 뒤 찬물에 10분만 담가두세요. 뜨거운 물에 바로 넣지 않고 찬물에 살짝 불려야 겉면이 갈라지거나 국물이 탁해지지 않고 쫀득한 식감이 살아납니다.'
            },
            {
              title: '소고기와 다진 마늘을 참기름에 달달 볶기',
              desc: '냄비에 참기름 1큰술을 두르고 중약불에서 소고기 국거리와 다진 마늘 0.5큰술, 국간장 0.5큰술을 넣어 핏기가 사라질 때까지 2분 정도 볶아 깊은 감칠맛을 먼저 끌어올립니다.'
            },
            {
              title: '육수 붓고 팔팔 끓이며 밑간 맞추기',
              desc: '준비한 물이나 멸치·사골 육수 1L를 붓고 센 불에서 끓어오르면 떠오르는 거품을 살짝 걷어냅니다. 국간장 1큰술과 참치액 1큰술로 깔끔하게 간을 맞춰 주세요.'
            },
            {
              title: '떡국떡 넣고 둥둥 떠오른 뒤 딱 1~2분만 끓이기',
              desc: '물기를 뺀 떡국떡을 끓는 육수에 넣고 바닥에 눌어붙지 않게 한두 번 저어줍니다. 떡이 수면 위로 둥둥 떠오르기 시작하면 1분 30초~2분만 더 끓여야 퍼지지 않고 찰진 식감을 지킬 수 있어요.'
            },
            {
              title: '어슷 썬 대파·달걀물·김가루 올려 마무리',
              desc: '송송 썬 대파를 넣고 풀어둔 달걀물을 가장자리에 얇게 두른 뒤 젓지 말고 20초 기다립니다. 불을 끄고 그릇에 담아 구운 김가루와 참기름 몇 방울, 후추를 살짝 톡톡 뿌려 완성하세요.'
            }
          ],
          proTip: '떡국떡은 오래 끓일수록 전분이 빠져 국물이 걸쭉해집니다. 불려둔 떡을 넣고 둥둥 떠오른 시점에서 2분 이내로 불을 끄는 것이 쫀득함을 유지하는 핵심 비법입니다!'
        },
        pairings: [
          {
            name: '① 왕만두 + 들기름 + 대파를 더한 진국 떡만둣국',
            extraIngredients: ['냉동 왕만두 4~5알', '들기름 1큰술', '대파 듬뿍', '후추'],
            howTo: '육수가 끓을 때 냉동 만두를 먼저 넣어 3분간 익힌 뒤, 불려둔 떡국떡을 나중에 넣으면 만두와 떡이 딱 알맞게 동시에 익습니다. 마무리로 들기름을 한 바퀴 두르면 고소함이 배가되어 한 그릇 보양식이 완성돼요.'
          },
          {
            name: '② 어묵 + 양배추 + 간장으로 만드는 아이용 궁중 떡볶이',
            extraIngredients: ['사각어묵 2장', '양배추 한 줌', '양파 1/2개', '간장 2큰술', '올리고당 1.5큰술', '물 150ml'],
            howTo: '얇은 떡국떡은 양념이 빠르게 배어 매운 걸 못 먹는 아이들 간식으로 최고예요. 채소와 어묵을 볶다 간장·올리고당·물을 넣고 불린 떡국떡을 넣어 3분만 졸이면 쫄깃하고 달짝지근한 궁중 떡볶이가 뚝딱 완성됩니다.'
          },
          {
            name: '③ 묵은지 + 참치 + 반숙 계란을 올린 얼큰 김치떡국',
            extraIngredients: ['잘 익은 묵은지 1컵', '참치캔 1개(또는 대패삼겹)', '고춧가루 0.5큰술', '김가루'],
            howTo: '담백한 국물이 살짝 질릴 때 강추하는 해장·별미 조합입니다. 참기름에 묵은지와 고춧가루를 먼저 볶아 육수를 붓고 떡국떡과 참치를 넣어 끓이면 칼칼하고 개운한 별미 떡국이 됩니다.'
          },
          {
            name: '④ 무염버터 + 꿀 + 치즈로 굽는 에어프라이어 겉바속촉 떡구이',
            extraIngredients: ['무염버터 15g', '꿀 또는 조청 1.5큰술', '모짜렐라 치즈', '아몬드 슬라이스'],
            howTo: '물기를 닦은 떡국떡에 녹인 버터를 얇게 버무려 에어프라이어 180도에서 7~8분 구워주세요. 겉은 과자처럼 바삭하고 속은 말랑하게 부풀어 오를 때 꿀과 치즈, 견과류를 곁들이면 훌륭한 홈카페 간식이 됩니다.'
          }
        ],
        storageTip: '수령 직후 바로 드실 분량(3~5일 이내)은 밀봉해 냉장 보관하시고, 남은 떡은 1인분(150g)씩 지퍼백에 납작하게 소분해 냉동 보관하세요. 냉동 떡을 끓일 때는 별도 해동 없이 찬물에 15~20분 담갔다가 조리하시면 처음처럼 쫀득합니다.',
        faqs: [
          {
            q: '냉동 보관한 떡국떡은 해동해서 끓여야 하나요?',
            a: '실온에서 오래 해동하면 떡이 갈라지기 쉽습니다. 먹기 15~20분 전에 찬물에 담가 자연스럽게 풀린 뒤 끓는 육수에 넣으시면 갈라짐 없이 탱글하게 즐길 수 있어요.'
          },
          {
            q: '아이 이유식이나 유아식 간식으로 활용해도 괜찮을까요?',
            a: '국내산 원물과 HACCP 위생 공정으로 만든 제품이라 소금·간장 간을 줄인 채수 떡국이나 버터 떡구이로 아이 반찬·간식에 활용하기 좋습니다. 어린아이는 떡을 가위로 작게 잘라 주세요.'
          }
        ]
      },
      egg: {
        summary: `네이버 데이터랩·블로그 검색 기준으로 '${kw}' 키워드는 '반숙 계란 삶는 시간', '마약 계란장 황금레시피', '난각번호 확인법', '아이 반찬 계란요리'와 함께 검색되는 비율이 높습니다. 정확한 삶는 시간과 곁들임 식재료 조합을 넣으면 저장·공유와 구매 유입이 모두 올라갑니다.`,
        hotKeywords: [
          { keyword: '난각번호 1번 계란 추천', intent: '구매 비교', selected: true },
          { keyword: '반숙 계란 삶는 시간', intent: '조리 노하우', selected: true },
          { keyword: '마약 계란장 황금레시피', intent: '레시피 검색', selected: true },
          { keyword: '아이 반찬 계란요리', intent: '육아·가족', selected: true },
          { keyword: '자연방사 유정란 차이', intent: '정보 탐색', selected: true },
          { keyword: '계란 신선하게 보관법', intent: '보관·손질', selected: true },
          { keyword: '몽글몽글 계란찜 레시피', intent: '레시피 검색', selected: true },
          { keyword: '간장계란밥 맛있게', intent: '응용 레시피', selected: false },
          { keyword: '무항생제 유정란', intent: '구매 비교', selected: false }
        ],
        recipe: {
          title: `비린내 제로! 촉촉한 '${ingredientName}' 반숙 마약 계란장 황금레시피`,
          meta: '계란 10알 기준 · 조리시간 약 15분 (숙성 6시간) · 난이도 쉬움',
          ingredients: [
            `${ingredientName} 10알`,
            '양파 1/2개, 대파 1/2대, 청양고추 1개, 홍고추 1/2개 (아이용은 고추 생략)',
            '진간장 200ml, 생수 200ml, 올리고당(또는 설탕) 4큰술, 맛술 2큰술, 통깨 2큰술',
            '삶을 때: 굵은 소금 1큰술, 식초 1큰술'
          ],
          steps: [
            {
              title: '냉장 계란 실온에 20분 꺼내두기',
              desc: '차가운 계란을 뜨거운 물에 바로 넣으면 온도 차로 껍질이 깨지기 쉽습니다. 조리 20분 전에 미리 실온에 두어 냉기를 빼주세요.'
            },
            {
              title: '끓는 물에 소금·식초 넣고 정확히 6분 30초 삶기',
              desc: '계란이 잠길 만큼 물을 끓인 뒤 소금 1큰술과 식초 1큰술을 넣고, 숟가락으로 계란을 조심스레 넣습니다. 처음 1분간 한 방향으로 살살 굴려주면 노른자가 정중앙에 예쁘게 잡히며, 6분 30초 삶으면 완벽한 촉촉 반숙이 됩니다.'
            },
            {
              title: '얼음물에 5분 급속 냉각 후 매끈하게 껍질 까기',
              desc: '삶아진 계란을 곧바로 얼음물에 5분 이상 담가 잔열을 멈춰주세요. 물속에서 껍질을 톡톡 깨서 까면 흰자가 뜯기지 않고 매끈하게 벗겨집니다.'
            },
            {
              title: '채소 다지고 황금 비율 간장 양념장 만들기',
              desc: '양파·대파·고추를 잘게 다져 밀폐용기에 넣고, 진간장 200ml · 생수 200ml · 올리고당 4큰술 · 맛술 2큰술 · 통깨 2큰술을 잘 섞어 양념장을 완성합니다.'
            },
            {
              title: '반숙란 담가 냉장 6시간 이상 숙성 후 즐기기',
              desc: '껍질 깐 반숙란을 양념장에 푹 잠기게 넣어 냉장고에서 6시간(하룻밤) 숙성하면 쫀득하고 짭조름한 마약 계란장이 완성됩니다. 따끈한 밥 위에 참기름 몇 방울 둘러 비벼 드세요.'
            }
          ],
          proTip: '반숙은 6분 30초, 촉촉한 중숙은 7분 30초, 완전 완숙은 10분이 기준입니다. 신선한 유정란일수록 노른자 탄력이 살아 있어 반숙으로 먹었을 때 고소함이 극대화됩니다!'
        },
        pairings: [
          {
            name: '① 아보카도 + 명란 + 김가루 프리미엄 간장계란밥',
            extraIngredients: ['잘 익은 아보카도 1/2개', '저염 백명란 1큰술', '참기름', '조미김'],
            howTo: '따끈한 갓 지은 밥 위에 반숙 계란장과 슬라이스한 아보카도, 명란을 얹고 계란장 간장 1큰술과 참기름을 둘러보세요. 카페 브런치 못지않은 든든한 5분 한 그릇이 완성됩니다.'
          },
          {
            name: '② 칵테일새우 + 부추 + 새우젓 뚝배기 몽글 계란찜',
            extraIngredients: ['칵테일새우 6~7마리', '송송 썬 부추', '새우젓 0.5큰술', '다시마 육수'],
            howTo: '계란 4알에 육수를 1:1 비율로 섞고 새우젓으로 간한 뒤 뚝배기에서 약불로 저어가며 익히세요. 80% 익었을 때 다진 새우와 부추를 올려 뚜껑을 덮어 2분 뜸 들이면 식당 부럽지 않은 폭탄 계란찜이 됩니다.'
          },
          {
            name: '③ 완숙 토마토 + 대파 + 굴소스 중화풍 토달볶',
            extraIngredients: ['완숙 토마토 2개', '대파 1/2대', '굴소스 1큰술', '소금·후추 약간'],
            howTo: '소금 간한 계란을 먼저 몽글하게 스크램블해 덜어두고, 파기름에 큼직하게 썬 토마토와 굴소스를 센 불에서 1분 볶다 계란을 합쳐 가볍게 섞어주세요. 다이어트와 아이 반찬 모두에 인기 만점입니다.'
          },
          {
            name: '④ 시금치 + 방울토마토 + 모짜렐라 오븐 프리타타',
            extraIngredients: ['데친 시금치 한 줌', '방울토마토 6알', '우유 3큰술', '모짜렐라 치즈'],
            howTo: '계란 3알에 우유를 섞어 소금 간한 뒤 팬에 채소와 치즈를 넣고 약불에서 뚜껑 덮어 6분만 구우면 주말 브런치용 근사한 오믈렛 프리타타가 완성됩니다.'
          }
        ],
        storageTip: '계란은 온도 변화가 큰 냉장고 문 쪽보다 안쪽 선반에 보관하는 것이 좋습니다. 뾰족한 부분이 아래로 가도록 세워 보관하고, 세척하지 않은 상태로 두었다가 조리 직전에 가볍게 헹궈 사용하세요.',
        faqs: [
          {
            q: '유정란은 실온 보관해도 되나요, 냉장 보관해야 하나요?',
            a: '유정란은 신선도 유지를 위해 수령 즉시 0~5℃ 냉장고 안쪽 선반에 보관하시는 것이 가장 좋습니다. 둥근 쪽(기실)이 위로 향하게 두면 수분 증발이 줄어 오래 신선합니다.'
          },
          {
            q: '계란 노른자에 작은 점(혈반)이나 하얀 끈(알끈)이 보이는데 먹어도 되나요?',
            a: '알끈은 노른자를 중앙에 고정해 주는 신선한 계란의 자연스러운 단백질 성분이며, 간혹 보이는 작은 혈반 역시 자연 산란 과정에서 생길 수 있어 해당 부분만 살짝 덜어내고 안심하고 드셔도 됩니다.'
          }
        ]
      },
      meat: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '잡내 없이 굽는법', '황금 양념 레시피', '어울리는 곁들임 채소', '냉동·해동 팁'을 집중적으로 찾습니다. 굽기 순서와 곁들임 식재료 노하우를 구체적으로 담으면 높은 체류시간과 구매 전환으로 이어집니다.`,
        hotKeywords: [
          { keyword: `${kw} 맛있게 굽는법`, intent: '레시피 검색', selected: true },
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '고기 잡내 없애는법', intent: '조리 노하우', selected: true },
          { keyword: '집밥 메인요리 레시피', intent: '레시피 검색', selected: true },
          { keyword: '고기 해동 보관법', intent: '보관·손질', selected: true },
          { keyword: '아이 반찬 고기요리', intent: '육아·가족', selected: true },
          { keyword: '손님초대 요리 추천', intent: '응용 레시피', selected: false }
        ],
        recipe: {
          title: `육즙 가득! 실패 없는 '${ingredientName}' 메인 한 접시 황금레시피`,
          meta: '2~3인분 기준 · 조리시간 약 15분 · 난이도 쉬움',
          ingredients: [
            `${ingredientName} 300~400g`,
            '양파 1/2개, 대파 1대, 통마늘 6알, 새송이버섯 1개',
            '소금·후추 약간, 식용유 1큰술, 참기름 0.5큰술',
            '곁들임: 쌈채소, 와사비 또는 쌈장·간장소스'
          ],
          steps: [
            {
              title: '키친타월로 핏물 꼼꼼히 제거하기',
              desc: '조리 전 키친타월로 표면의 핏물과 수분을 가볍게 눌러 닦아내야 잡내가 없고 팬에 올렸을 때 겉면이 노릇하게 시어링됩니다.'
            },
            {
              title: '밑간 후 5분간 실온 휴지하기',
              desc: '소금과 후추를 가볍게 뿌리고 식용유를 살짝 발라 5분 정도 두면 속까지 온도가 균일해져 겉만 타고 속이 덜 익는 실수를 줄일 수 있어요.'
            },
            {
              title: '충분히 달군 팬에 강중불로 겉면 시어링',
              desc: '팬이 충분히 예열되었을 때 고기를 올리고 자주 뒤집지 마세요. 한쪽 면에 노릇한 갈색빛(마이야르)이 올라올 때 뒤집어야 육즙이 빠지지 않습니다.'
            },
            {
              title: '통마늘·버섯·대파 함께 구워 풍미 더하기',
              desc: '고기가 70% 정도 익었을 때 편 썬 마늘과 버섯, 큼직하게 썬 대파를 빈 공간에 함께 구워 고기 기름의 고소한 향을 입혀 주세요.'
            },
            {
              title: '2분 레스팅 후 먹기 좋게 썰어 플레이팅',
              desc: '불을 끄고 1~2분 레스팅하면 육즙이 고기 전체에 안정적으로 퍼집니다. 접시에 담고 와사비나 쌈채소를 곁들여 따뜻할 때 즐기세요.'
            }
          ],
          proTip: '팬에 고기를 한꺼번에 너무 많이 올리면 온도가 떨어져 굽기보다 삶아지기 쉽습니다. 팬 면적의 70%만 채워 나누어 구우면 식당처럼 바삭하고 촉촉하게 구워집니다!'
        },
        pairings: [
          {
            name: '① 부추 + 양파 + 참소스 상큼한 고기 곁들임 무침',
            extraIngredients: ['부추 한 줌', '채 썬 양파 1/2개', '간장 2큰술', '식초 1.5큰술', '고춧가루 1큰술'],
            howTo: '찬물에 5분 담가 매운기를 뺀 양파와 부추를 간장·식초·고춧가루·설탕 약간에 가볍게 버무려 곁들이면 느끼함은 싹 잡고 감칠맛이 폭발합니다.'
          },
          {
            name: '② 숙주 + 청경채 + 굴소스 5분 철판 볶음 덮밥',
            extraIngredients: ['숙주나물 한 줌', '청경채 2포기', '굴소스 1큰술', '다진 마늘'],
            howTo: '구워둔 고기에 센 불에서 숙주와 청경채, 굴소스 1큰술을 넣고 1분만 재빨리 볶아 따끈한 밥 위에 올리면 아삭한 식감이 살아있는 일품 덮밥이 됩니다.'
          },
          {
            name: '③ 명이나물 + 생와사비 + 구운 꽈리고추 홈파티 플레이트',
            extraIngredients: ['명이나물 장아찌', '생와사비', '꽈리고추 한 줌', '구운 소금'],
            howTo: '꽈리고추를 고기 팬에 1분간 노릇하게 구워 명이나물·생와사비와 함께 차려내면 집에서도 고급 다이닝 부럽지 않은 근사한 한 상이 완성됩니다.'
          }
        ],
        storageTip: '냉장 보관 시 2~3일 이내 섭취를 권장하며, 장기 보관할 경우 공기를 최대한 뺀 지퍼백이나 랩으로 1회분씩 밀봉해 냉동 보관하세요. 해동은 먹기 하루 전 냉장실 저온 해동이 육즙 손실이 가장 적습니다.',
        faqs: [
          {
            q: '해동할 때 전자레인지나 뜨거운 물을 써도 되나요?',
            a: '급속 해동은 육즙이 빠져 식감이 퍽퍽해질 수 있어요. 먹기 전날 밤 냉장실로 옮겨 천천히 해동하는 것이 가장 부드럽고 맛있습니다.'
          },
          {
            q: '남은 고기는 어떻게 활용하면 좋을까요?',
            a: '다음 날 김치찌개, 된장찌개, 카레 또는 채소 볶음밥 재료로 작게 썰어 넣으면 별도 육수 없이도 깊고 진한 맛을 낼 수 있습니다.'
          }
        ]
      },
      flour: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '유기농·우리밀 밀가루 차이', '쫄깃한 수제비·칼국수 반죽 비율', '바삭한 부침개 비법', '아이 간식 홈베이킹', '개봉 후 밀가루 보관법'을 함께 탐색합니다. 정확한 물·가루 비율과 활용 요리를 함께 담으면 저장 수와 구매 전환율이 크게 올라갑니다.`,
        hotKeywords: [
          { keyword: '유기농 밀가루 추천', intent: '구매 비교', selected: true },
          { keyword: '우리밀 백밀가루 차이', intent: '정보 탐색', selected: true },
          { keyword: '수제비 반죽 황금비율', intent: '레시피 검색', selected: true },
          { keyword: '바삭한 부침개 만들기', intent: '레시피 검색', selected: true },
          { keyword: '아이 간식 팬케이크', intent: '육아·가족', selected: true },
          { keyword: '밀가루 보관법 냉동', intent: '보관·손질', selected: true },
          { keyword: '무표백 밀가루', intent: '구매 비교', selected: true },
          { keyword: '홈베이킹 간단 레시피', intent: '응용 레시피', selected: false }
        ],
        recipe: {
          title: `텁텁함 없이 쫄깃·구수한 '${ingredientName}' 감자 손수제비 황금레시피`,
          meta: '2~3인분 기준 · 조리시간 약 25분 (반죽 숙성 30분) · 난이도 쉬움',
          ingredients: [
            `${ingredientName} 2컵 (약 220g)`,
            '미지근한 물 110ml, 소금 0.5작은술, 식용유 1작은술',
            '멸치·다시마 육수 1.2L, 감자 1개, 애호박 1/3개, 양파 1/2개, 대파 1/2대',
            '국간장 1.5큰술, 참치액(또는 멸치액젓) 1큰술, 다진 마늘 0.5큰술, 후추·김가루 약간'
          ],
          steps: [
            {
              title: '물·소금·식용유 황금 비율로 찰지게 반죽하기',
              desc: `큰 볼에 ${ingredientName} 2컵과 소금 0.5작은술을 먼저 섞은 뒤 미지근한 물 110ml와 식용유 1작은술을 나누어 부으며 5분간 치대주세요. 식용유를 살짝 넣으면 반죽이 손에 덜 묻고 삶았을 때 훨씬 쫄깃합니다.`
            },
            {
              title: '비닐봉지에 넣어 냉장 30분 숙성하기',
              desc: '동그랗게 뭉친 반죽을 밀폐용기나 위생팩에 담아 냉장고에서 30분 이상 숙성합니다. 숙성 과정을 거쳐야 반죽이 얇고 매끈하게 뜯어지며 쫀득한 식감이 살아납니다.'
            },
            {
              title: '감자·양파 넣고 멸치다시마 육수 팔팔 끓이기',
              desc: '육수 1.2L에 한입 크기로 썬 감자와 양파를 먼저 넣고 센 불에서 5분간 끓입니다. 감자가 반쯤 익을 때 국간장 1.5큰술과 참치액 1큰술, 다진 마늘로 감칠맛을 맞춰 주세요.'
            },
            {
              title: '반죽을 얇게 쭉쭉 늘려 끓는 육수에 뜯어 넣기',
              desc: '손에 물이나 육수를 살짝 묻혀가며 숙성된 반죽을 얇게 펴서 끓는 국물에 뜯어 넣습니다. 반죽이 모두 수면 위로 떠오른 뒤 2분 더 끓이면 속까지 완벽하게 익습니다.'
            },
            {
              title: '애호박·대파 넣고 1분 끓여 김가루 올려 마무리',
              desc: '채 썬 애호박과 어슷 썬 대파를 넣어 1분만 더 끓인 뒤 불을 끄고 후추와 구운 김가루를 올려 완성하세요. 국물이 탁하지 않고 구수하고 깔끔한 맛이 일품입니다.'
            }
          ],
          proTip: '밀가루와 물의 무게 비율은 약 2:1(밀가루 200g : 물 100ml)이 가장 이상적입니다. 냉장 30분 숙성만 지켜도 전문점처럼 얇고 쫄깃한 손수제비를 만들 수 있어요!'
        },
        pairings: [
          {
            name: '① 오징어 + 새우 + 쪽파 겉바속촉 해물파전',
            extraIngredients: ['쪽파 한 줌', '오징어·새우 150g', '찬물(또는 탄산수) 1컵', '달걀 1알'],
            howTo: `${ingredientName} 1컵에 아주 차가운 물 1컵을 가볍게 섞어 묽은 반죽을 만든 뒤, 넉넉한 기름을 두른 팬에 쪽파와 해물을 올려 중강불에서 노릇하게 지져보세요. 밀가루 특유의 텁텁함 없이 바삭한 전이 완성됩니다.`
          },
          {
            name: '② 우유 + 바나나 + 무염버터 아이용 노오븐 팬케이크',
            extraIngredients: ['우유 120ml', '잘 익은 바나나 1개', '무염버터 15g', '메이플시럽 또는 꿀'],
            howTo: '으깬 바나나와 우유, 밀가루를 섞어 약불에서 천천히 구우면 설탕을 많이 넣지 않아도 달콤하고 촉촉한 아이 주말 간식이 완성됩니다.'
          },
          {
            name: '③ 바지락 + 애호박 + 청양고추 시원한 손칼국수',
            extraIngredients: ['해감한 바지락 300g', '애호박 1/3개', '다진 마늘', '청양고추 1개'],
            howTo: '숙성한 수제비 반죽을 밀대로 얇게 밀어 덧가루를 뿌린 뒤 돌돌 말아 썰면 쫄깃한 생면 칼국수가 됩니다. 바지락 육수에 끓이면 비 오는 날 최고의 별미가 돼요.'
          },
          {
            name: '④ 고구마 + 깻잎 + 당근 바삭한 홈메이드 야채튀김',
            extraIngredients: ['채 썬 고구마·당근·양파', '얼음물 1컵', '소금 한 꼬집'],
            howTo: '밀가루에 얼음물을 살짝만 저어 멍울이 약간 남은 상태로 채소에 입혀 튀기면 분식집 못지않게 바삭하고 가벼운 수제 튀김이 완성됩니다.'
          }
        ],
        storageTip: '밀가루는 주변 냄새와 습기를 쉽게 흡수하므로 개봉 후에는 지퍼백이나 밀폐용기에 공기를 최대한 빼서 담아 냉장 또는 냉동 보관하시는 것이 가장 신선하고 벌레 걱정 없이 오래 보관하는 비결입니다.',
        faqs: [
          {
            q: '유기농 백밀가루는 일반 밀가루와 어떤 점이 다른가요?',
            a: '화학 표백제나 불필요한 첨가물을 사용하지 않고 정직하게 제분해 자연스러운 미색을 띠며, 구웠을 때 밀 본연의 구수하고 담백한 풍미가 살아 있어 아이 간식이나 홈베이킹에 안심하고 쓰기 좋습니다.'
          },
          {
            q: '부침개·수제비·베이킹에 모두 사용할 수 있나요?',
            a: '네! 입자가 곱고 고르게 제분되어 수제비·칼국수·전 같은 한식 요리는 물론 팬케이크·와플·쿠키 같은 간단한 홈베이킹까지 다용도로 활용하실 수 있습니다.'
          }
        ]
      },
      peanut: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '생땅콩 떫은맛 없이 삶는 법', '에어프라이어 볶음땅콩 온도·시간', '단짠 윤기 땅콩조림 황금레시피', '수제 100% 땅콩버터 만들기', '산패 막는 냉동 보관법'을 가장 많이 찾습니다. 생땅콩 특성에 맞는 손질·조리 시간과 다양한 활용법을 함께 담으면 블로그 저장 수와 구매 전환율이 크게 올라갑니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '생땅콩 에어프라이어 굽기', intent: '레시피 검색', selected: true },
          { keyword: '단짠 땅콩조림 황금레시피', intent: '레시피 검색', selected: true },
          { keyword: '생땅콩 삶는법 시간', intent: '조리 노하우', selected: true },
          { keyword: '수제 땅콩버터 만들기', intent: '응용 레시피', selected: true },
          { keyword: '국산 햇땅콩 보관법', intent: '보관·손질', selected: true },
          { keyword: '멸치 땅콩볶음 밑반찬', intent: '육아·가족', selected: true },
          { keyword: '국내산 생알땅콩', intent: '구매 비교', selected: false }
        ],
        recipe: {
          title: `떫은맛 0%! 윤기 좌르르 단짠 밥도둑 '${ingredientName}' 땅콩조림 황금레시피`,
          meta: '생알땅콩 250g 기준 · 조리시간 약 25분 · 난이도 쉬움',
          ingredients: [
            `${ingredientName} 2컵 (약 250g)`,
            '초벌 삶기용: 물 넉넉히, 식초 1큰술(또는 소금 0.5큰술)',
            '조림 양념장: 물 1.5컵(300ml), 진간장 4큰술, 설탕 1큰술, 맛술 1큰술',
            '윤기 마무리: 올리고당(또는 물엿) 3큰술, 참기름 1작은술, 통깨 1큰술'
          ],
          steps: [
            {
              title: '생알땅콩 가볍게 씻어 물기 빼기',
              desc: `${ingredientName} 2컵을 체에 담아 흐르는 찬물에 2~3번 살살 헹궈 겉면의 얇은 속껍질 가루와 먼지를 정리해 주세요.`
            },
            {
              title: '끓는 물에 식초 1큰술 넣고 8~10분 초벌 삶기',
              desc: '냄비에 땅콩이 푹 잠길 만큼 물을 끓인 뒤 식초 1큰술을 넣고 8~10분간 삶아주세요. 이 과정을 거쳐야 생땅콩 특유의 떫은맛과 풋내가 싹 사라지고 속까지 포슬포슬해집니다. 삶은 뒤 찬물에 가볍게 헹궈 물기를 뺍니다.'
            },
            {
              title: '간장·설탕·맛술 양념에 중불로 15분 조리기',
              desc: '냄비에 초벌 삶은 땅콩과 물 1.5컵, 진간장 4큰술, 설탕 1큰술, 맛술 1큰술을 넣고 중불에서 양념이 속까지 배어들도록 약 15분간 은근하게 졸여줍니다.'
            },
            {
              title: '올리고당 3큰술 넣고 약불에서 윤기 나게 5분 마무리 조리기',
              desc: '국물이 바닥에 자작하게 1/4 정도 남았을 때 올리고당(또는 물엿) 3큰술을 넣고 약불로 줄여 3~5분간 천천히 뒤적여 주세요. 땅콩이 딱딱해지지 않고 쫀득한 윤기가 살아납니다.'
            },
            {
              title: '참기름·통깨 뿌려 고소한 밑반찬 완성',
              desc: '불을 끄고 참기름 1작은술과 통깨 1큰술을 골고루 버무려 한 김 식히면, 식어도 딱딱하지 않고 아삭·고소한 일주일 밥도둑 땅콩조림이 완성됩니다.'
            }
          ],
          proTip: '생알땅콩을 볶음땅콩으로 드실 때는 물에 살짝 씻어 물기를 완벽히 닦은 뒤 에어프라이어 160℃에서 15분(5분마다 1번씩 흔들어 주기) 구워 식히면 방앗간에서 갓 볶은 듯 바삭하고 고소합니다!'
        },
        pairings: [
          {
            name: '① 에어프라이어 160℃ 15분 바삭한 갓 볶은 땅콩 간식',
            extraIngredients: ['생알땅콩 200g', '구운 소금 한 꼬집(선택)', '키친타월'],
            howTo: `물에 가볍게 헹궈 물기를 뺀 ${ingredientName}을 에어프라이어 160℃에서 15분(중간 2회 뒤집기) 구운 뒤 5분 식혀 보세요. 식으면서 바삭함이 극대화되어 맥주 안주와 아이 영양 간식으로 최고입니다.`
          },
          {
            name: '② 잔멸치 + 올리고당 + 통깨 고소 멸치땅콩볶음',
            extraIngredients: ['볶음용 잔멸치 1컵', '볶은 땅콩 1/2컵', '식용유 1큰술', '올리고당 2큰술'],
            howTo: '마른 팬에 멸치 비린내를 날린 뒤 식용유와 볶은 땅콩을 넣고 가볍게 볶다 불을 끄고 올리고당과 통깨로 버무리면 고소함이 2배인 명품 밑반찬이 됩니다.'
          },
          {
            name: '③ 블렌더 3분! 무첨가 100% 홈메이드 수제 땅콩버터',
            extraIngredients: ['갓 볶아 식힌 땅콩 200g', '소금 1/4작은술', '꿀 1큰술(선택)'],
            howTo: '에어프라이어에 구운 땅콩을 믹서기·푸드프로세서에 넣고 2~3분간 곱게 갈면 자체 기름이 올라오며 크리미한 100% 무첨가 땅콩버터가 완성됩니다. 사과 조각이나 통밀빵에 발라 드세요.'
          },
          {
            name: '④ 소금물 25분 포슬포슬 고소한 햇땅콩 삶기',
            extraIngredients: ['생알땅콩 2컵', '굵은 소금 1큰술', '물 넉넉히'],
            howTo: '냄비에 땅콩과 굵은 소금 1큰술을 넣고 뚜껑 덮어 중불에서 25분간 삶아 보세요. 기름기 부담 없이 밤처럼 포슬포슬하고 담백해 어르신과 아이 간식으로 인기가 높습니다.'
          }
        ],
        storageTip: '생알땅콩은 일반 볶음땅콩보다 수분 함량이 높아 상온에 오래 두면 곰팡이나 산패가 생길 수 있습니다. 수령 즉시 지퍼백이나 밀폐용기에 1회분씩 소분해 냉장(2주 이내) 또는 냉동(최대 6개월) 보관하세요.',
        faqs: [
          {
            q: '생알땅콩은 볶지 않고 그냥 생으로 먹어도 되나요?',
            a: '생알땅콩은 반드시 익혀 드시는 것이 좋습니다. 에어프라이어(160℃ 15분)나 마른 팬 약불로 볶거나, 물에 삶아 땅콩조림·삶은 땅콩으로 조리하면 고소함이 살아나고 소화도 훨씬 편안합니다.'
          },
          {
            q: '에어프라이어에 구웠는데 바로 먹으니 조금 눅눅해요. 덜 익은 건가요?',
            a: '갓 구운 직후에는 내부 수증기 때문에 살짝 부드럽게 느껴질 수 있습니다. 접시에 펼쳐 5~10분만 완전히 식히시면 수분이 날아가면서 아주 바삭하고 고소해집니다.'
          }
        ]
      },
      nuts: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '하루 권장 섭취량', '산패 없이 바삭하게 구워 먹는 법', '멸치·견과류 볶음과 그릭요거트 토핑 활용법', '냉동 보관법'을 집중 탐색합니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '견과류 하루 섭취량', intent: '정보 탐색', selected: true },
          { keyword: '견과류 멸치볶음 레시피', intent: '레시피 검색', selected: true },
          { keyword: '그릭요거트 견과류 토핑', intent: '응용 레시피', selected: true },
          { keyword: '견과류 냉동 보관법', intent: '보관·손질', selected: true },
          { keyword: '건강한 직장인 간식', intent: '타겟 검색', selected: true }
        ],
        recipe: {
          title: `비린내 없이 바삭·고소한 '${ingredientName}' 잔멸치 견과류 볶음 황금레시피`,
          meta: '밑반찬 1통 기준 · 조리시간 약 10분 · 난이도 초간단',
          ingredients: [
            `${ingredientName} 1컵`,
            '볶음용 잔멸치 2컵 (약 100g)',
            '식용유 2큰술, 맛술 1큰술, 진간장 0.5큰술',
            '마무리: 올리고당 2큰술, 설탕 0.5큰술, 참기름 1작은술, 통깨 1큰술'
          ],
          steps: [
            { title: '잔멸치 체에 털어 마른 팬에 2분 덖기', desc: '잔멸치의 잔가루를 털어낸 뒤 기름 없는 마른 팬에서 약불로 2분간 덖어 수분과 비린내를 날려 주세요.' },
            { title: `${ingredientName} 먹기 좋게 다져 살짝 굽기`, desc: `${ingredientName}은 마른 팬이나 에어프라이어 150℃에서 3~4분 가볍게 구워 고소한 풍미를 끌어올립니다.` },
            { title: '식용유·맛술 둘러 중약불에서 바삭하게 볶기', desc: '팬에 식용유 2큰술과 멸치, 견과류를 넣고 맛술 1큰술을 둘러 2분간 고루 볶아줍니다.' },
            { title: '불 끄고 올리고당·설탕으로 코팅하기', desc: '반드시 불을 끈 상태에서 올리고당 2큰술과 설탕 0.5큰술을 넣어 섞어야 식었을 때 딱딱하게 뭉치지 않습니다.' },
            { title: '참기름·통깨 뿌려 한 김 식혀 완성', desc: '참기름 1작은술과 통깨를 더해 넓은 접시에 식히면 온 가족이 좋아하는 바삭한 견과류 멸치볶음이 완성됩니다.' }
          ],
          proTip: '올리고당은 불을 켠 채 넣으면 식으면서 엿처럼 굳어 버립니다. 꼭 불을 끄고 잔열에서만 코팅해 주세요!'
        },
        pairings: [
          { name: '① 꾸덕한 그릭요거트 + 꿀 + 제철 과일 브런치 볼', extraIngredients: ['그릭요거트 150g', '꿀 1큰술', '사과 또는 블루베리'], howTo: `그릭요거트 위에 굵게 다진 ${ingredientName}과 꿀을 듬뿍 올려 보세요. 포만감과 건강한 지방을 동시에 챙기는 아침 식사가 됩니다.` },
          { name: '② 오트밀 + 꿀 + 다크초콜릿 노오븐 수제 에너지바', extraIngredients: ['오트밀 1컵', '꿀 3큰술', '땅콩버터 2큰술'], howTo: '다진 견과류와 오트밀, 꿀을 섞어 사각 틀에 꾹 눌러 냉장 1시간 굳혀 썰면 바쁜 아침 영양 간식이 됩니다.' },
          { name: '③ 리코타치즈 + 발사믹 드레싱 카페 스타일 견과 샐러드', extraIngredients: ['어린잎 채소', '리코타치즈', '발사믹 글레이즈'], howTo: '신선한 샐러드 위에 구운 견과류를 올리면 고소한 식감이 더해져 다이어트 식단이 훨씬 즐거워집니다.' }
        ],
        storageTip: '견과류는 공기와 빛에 닿으면 산패하기 쉬우므로 개봉 후에는 공기를 뺀 밀폐용기·지퍼백에 담아 냉장 또는 냉동 보관하시고 먹을 만큼만 덜어 드세요.',
        faqs: [
          { q: '견과류는 하루에 얼마나 먹는 것이 적당한가요?', a: '성인 기준 하루 한 줌(약 25~30g) 정도를 꾸준히 챙겨 드시는 것이 가장 부담 없고 건강한 섭취량입니다.' },
          { q: '냉동 보관했다가 바로 먹어도 되나요?', a: '네! 견과류는 수분이 적어 냉동해도 딱딱하게 얼지 않아 꺼내자마자 아삭하고 신선하게 드실 수 있습니다.' }
        ]
      },
      fruit: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '당도 높은 과일 고르는 법', '잔류 농약 걱정 없는 깨끗한 세척법', '과즙 살리는 손질법', '그릭요거트·에이드 홈카페 활용법', '오래 신선한 냉장 보관법'을 가장 많이 찾아봅니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: `${kw} 세척법`, intent: '보관·손질', selected: true },
          { keyword: `${kw} 맛있게 보관법`, intent: '보관·손질', selected: true },
          { keyword: `${kw} 홈카페 디저트`, intent: '응용 레시피', selected: true },
          { keyword: '산지직송 제철과일', intent: '구매 비교', selected: true },
          { keyword: '아이 건강 과일 간식', intent: '육아·가족', selected: true }
        ],
        recipe: {
          title: `당도와 과즙을 2배 살리는 '${ingredientName}' 세척·손질 & 홈카페 요거트볼 5단계`,
          meta: '2인분 기준 · 준비시간 약 5분 · 난이도 초간단',
          ingredients: [
            `신선한 ${ingredientName} 적당량`,
            '세척용: 흐르는 찬물, 식초 1큰술(또는 베이킹소다 약간)',
            '홈카페 볼: 꾸덕한 그릭요거트 200g, 그래놀라 3큰술, 꿀(또는 메이플시럽) 1큰술',
            '선택 토핑: 구운 아몬드·민트 잎 약간'
          ],
          steps: [
            { title: '먹기 직전 찬물에 가볍게 씻어 과즙 보호하기', desc: '과일은 미리 씻어두면 수분이 빠지고 쉽게 무릅니다. 드시기 직전에 식초 몇 방울 푼 물에 1분 담갔다 흐르는 찬물에 깨끗이 헹궈주세요.' },
            { title: '키친타월로 물기 톡톡 닦아 당도 살리기', desc: '표면 물기를 가볍게 제거해야 잘랐을 때 과즙이 묽어지지 않고 본연의 진한 달콤함이 살아납니다.' },
            { title: '식감이 가장 좋은 한입 크기로 예쁘게 컷팅하기', desc: `${ingredientName}을 먹기 좋은 두께로 썰어 차갑게 식힌 접시나 볼에 가지런히 담아줍니다.` },
            { title: '그릭요거트·그래놀라 곁들여 브런치 볼 완성하기', desc: '그릇 한쪽에 꾸덕한 그릭요거트와 바삭한 그래놀라를 담고 썰어둔 과일을 풍성하게 올려 주세요.' },
            { title: '꿀 한 바퀴 둘러 상큼·달콤 홈카페 플레이팅 마무리', desc: '마지막에 꿀이나 시럽을 살짝 두르고 견과류를 톡톡 올리면 카페 브런치 부럽지 않은 건강한 한 그릇이 완성됩니다.' }
          ],
          proTip: '과일은 너무 차가운 상태보다 먹기 10분 전 냉장고에서 꺼내 살짝 냉기를 빼고 드시면 혀에서 느껴지는 단맛과 향이 훨씬 진해집니다!'
        },
        pairings: [
          { name: '① 탄산수 + 꿀 + 얼음 상큼한 홈메이드 과일 에이드', extraIngredients: ['플레인 탄산수 200ml', '꿀 1.5큰술', '얼음 가득'], howTo: `잘게 썬 ${ingredientName}에 꿀을 살짝 버무려 유리컵 바닥에 담고 얼음과 탄산수를 부으면 카페 부럽지 않은 청량 에이드가 됩니다.` },
          { name: '② 크림치즈 + 식빵 + 민트 5분 과일 오픈 샌드위치', extraIngredients: ['구운 식빵 또는 사워도우', '크림치즈 2큰술', '꿀 약간'], howTo: '노릇하게 구운 빵에 크림치즈를 바르고 얇게 썬 과일을 올리면 주말 아침 브런치로 완벽합니다.' },
          { name: '③ 리코타치즈 + 어린잎 채소 상큼 제철 과일 샐러드', extraIngredients: ['어린잎 채소', '리코타치즈', '올리브오일·레몬즙'], howTo: '신선한 채소 위에 과일과 치즈를 더하면 별도 무거운 드레싱 없이도 상큼하고 든든한 한 접시가 완성됩니다.' }
        ],
        storageTip: '과일은 서로 부딪히지 않도록 키친타월이나 신문지로 감싸 지퍼백·밀폐용기에 담아 냉장고 신선실(야채칸)에 보관하세요. 씻지 않은 상태로 보관하고 먹기 직전 세척하는 것이 핵심입니다.',
        faqs: [
          { q: '수령 후 바로 먹어도 되나요, 후숙이 필요한가요?', a: '수령 직후 1~2개를 먼저 맛보신 뒤 바로 드셔도 좋으며, 단단한 과육의 경우 서늘한 상온에서 1~2일 후숙하시면 당도와 향이 더욱 깊어집니다.' },
          { q: '아이 이유식이나 선물용으로 주문해도 신선하게 도착하나요?', a: '산지 선별 후 완충 안전 포장으로 출고되어 멍듦을 최소화하며, 온 가족 건강 간식과 선물용으로 모두 만족도가 높습니다.' }
        ]
      },
      rootveg: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '꿀 떨어지는 에어프라이어 온도·시간', '촉촉하게 냄비에 찌는 법', '버터구이·맛탕 아이 간식 레시피', '썩지 않게 보관하는 법'을 가장 많이 찾아봅니다.`,
        hotKeywords: [
          { keyword: `${kw} 에어프라이어 시간`, intent: '조리 노하우', selected: true },
          { keyword: `${kw} 맛있게 찌는법`, intent: '레시피 검색', selected: true },
          { keyword: `${kw} 보관법`, intent: '보관·손질', selected: true },
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '아이 간식 홈쿡', intent: '육아·가족', selected: true }
        ],
        recipe: {
          title: `겉은 쫀득 속은 꿀처럼 촉촉한 '${ingredientName}' 에어프라이어 200℃ 황금 굽기`,
          meta: '중간 크기 3~4개 기준 · 조리시간 약 30~35분 · 난이도 초간단',
          ingredients: [
            `${ingredientName} 3~4개 (크기가 비슷할수록 고르게 익어요)`,
            '세척용 부드러운 수세미 또는 솔',
            '곁들임: 무염버터 약간, 시나몬 파우더, 김치 또는 우유'
          ],
          steps: [
            { title: '흐르는 물에 흙만 가볍게 솔질해 씻기', desc: '껍질이 벗겨지지 않도록 부드러운 수세미로 겉면 흙만 톡톡 씻어내고 양 끝을 살짝 다듬어 주세요.' },
            { title: '포크로 2~3군데 구멍 내고 종이호일 깔기', desc: '익으면서 터지지 않도록 포크로 가볍게 구멍을 내어 에어프라이어 바스켓에 겹치지 않게 올립니다.' },
            { title: '1차 200℃에서 20분 구워 당도 끌어올리기', desc: '200℃에서 20분간 1차로 구워주면 전분이 천천히 당화되며 달콤한 향이 솔솔 올라옵니다.' },
            { title: '뒤집어서 2차 180~200℃ 10~15분 마저 굽기', desc: '한 번 뒤집어 10~15분 더 구운 뒤 젓가락으로 가장 두꺼운 부분을 찔러 쑥 들어가면 완성입니다.' },
            { title: '5분간 뜸 들여 속까지 촉촉하게 즐기기', desc: '바로 꺼내지 말고 바스켓 안에서 5분만 뜸을 들이면 껍질이 쏙 벗겨지며 꿀처럼 달콤하게 즐길 수 있습니다.' }
          ],
          proTip: '크기가 큰 경우에는 반으로 잘라 굽거나 180℃에서 시간을 10분 늘려 천천히 구워주면 겉이 타지 않고 속까지 훨씬 달콤하게 익습니다!'
        },
        pairings: [
          { name: '① 무염버터 + 소금 한 꼬집 휴게소 스타일 허니버터구이', extraIngredients: ['무염버터 1큰술', '꿀 1큰술', '파슬리 약간'], howTo: '따끈하게 익힌 뒤 반으로 갈라 버터 한 조각과 꿀을 올려 녹여 드시면 카페 디저트 부럽지 않은 별미가 됩니다.' },
          { name: '② 잘 익은 배추김치 + 우유 환상의 겨울 간식 조합', extraIngredients: ['잘 익은 김장김치', '시원한 흰 우유'], howTo: '달콤하고 포슬포슬한 식감에 시원한 김치 한 점과 우유를 곁들이면 남녀노소 누구나 반하는 최고의 조합입니다.' },
          { name: '③ 모짜렐라 치즈 + 우유 전자레인지 3분 치즈 그라탱', extraIngredients: ['모짜렐라 치즈 듬뿍', '우유 3큰술', '옥수수 콘'], howTo: '으깬 과육에 우유를 살짝 섞어 치즈를 듬뿍 올려 전자레인지에 3분 돌리면 아이들이 열광하는 든든한 간식이 됩니다.' }
        ],
        storageTip: '수령 즉시 박스를 열어 습기를 말려주세요. 냉장고에 넣으면 냉해를 입어 쉽게 무르므로 신문지에 싸서 통풍이 잘되는 서늘한 실온(12~15℃)에 보관하는 것이 가장 좋습니다.',
        faqs: [
          { q: '냉장 보관하면 안 되나요?', a: '고구마·감자·단호박 등은 저온에 약해 냉장 보관 시 속이 검게 변하거나 단맛이 떨어질 수 있습니다. 서늘하고 통풍 좋은 실온에 신문지로 감싸 보관해 주세요.' },
          { q: '에어프라이어와 찜기 중 어떤 방식이 더 맛있나요?', a: '쫀득하고 진한 단맛을 원하시면 에어프라이어(200℃ 30~35분), 부드럽고 촉촉한 식감을 원하시면 찜기에서 중불로 25분 쪄 드시는 것을 추천합니다.' }
        ]
      },
      kimchi: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '아삭한 숙성 기간·온도', '김치냉장고 보관법', '진한 국물 돼지고기 김치찌개 황금레시피', '수육·두부김치 꿀조합'을 집중 탐색합니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '돼지고기 김치찌개 황금레시피', intent: '레시피 검색', selected: true },
          { keyword: '김치 맛있게 익히는법', intent: '보관·손질', selected: true },
          { keyword: '국산 김치 추천', intent: '구매 비교', selected: true },
          { keyword: '김치볶음밥 맛있게', intent: '응용 레시피', selected: true }
        ],
        recipe: {
          title: `깊고 칼칼한 국물 끝판왕! '${ingredientName}' 돼지고기 김치찌개 황금레시피`,
          meta: '2~3인분 기준 · 조리시간 약 20분 · 난이도 쉬움',
          ingredients: [
            `잘 익은 ${ingredientName} 2컵 (김치국물 1/2컵 포함)`,
            '돼지고기 앞다리살(또는 삼겹살) 200g, 두부 1/2모, 대파 1/2대, 양파 1/2개',
            '쌀뜨물(또는 멸치육수) 600ml, 다진 마늘 1큰술, 고춧가루 1큰술, 국간장 1큰술, 참치액 1큰술',
            '들기름(또는 식용유) 1큰술, 설탕 0.5작은술(신맛 중화 시)'
          ],
          steps: [
            { title: '돼지고기 먼저 노릇하게 볶아 고소한 기름 내기', desc: '냄비에 들기름 1큰술을 두르고 한입 크기로 썬 돼지고기를 겉면이 노릇해질 때까지 중강불에서 2분간 볶아주세요.' },
            { title: `${ingredientName} 넣고 3분간 충분히 볶아 깊은 맛 끌어올리기`, desc: '먹기 좋게 썬 김치를 넣고 고기 기름에 3분 이상 달달 볶아주면 국물에 깊은 감칠맛이 배어듭니다.' },
            { title: '쌀뜨물 600ml와 김치국물·양념 넣어 팔팔 끓이기', desc: '쌀뜨물 600ml, 김치국물 1/2컵, 다진 마늘 1큰술, 고춧가루 1큰술을 넣고 센 불에서 끓어오르면 중불로 줄여 10분간 푹 끓여주세요.' },
            { title: '두부·양파 넣고 국간장·참치액으로 깔끔하게 간 맞추기', desc: '국물이 진해지면 도톰하게 썬 두부와 양파를 넣고 국간장·참치액으로 부족한 간을 맞춥니다.' },
            { title: '대파 올려 2분 더 끓여 뜨끈하게 완성', desc: '어슷 썬 대파를 올려 2분간 한소끔 더 끓여내면 밥 두 공기도 순식간에 비우는 진한 김치찌개가 완성됩니다.' }
          ],
          proTip: '김치가 아직 덜 익은 생김치라면 식초 0.5작은술을 살짝 넣고, 너무 시어졌다면 설탕 0.5작은술을 넣으면 국물 밸런스가 딱 맞아떨어집니다!'
        },
        pairings: [
          { name: '① 야들야들 보쌈 수육 + 갓 담은 겉절이·배추김치 한 상', extraIngredients: ['돼지고기 삼겹·목살 수육', '새우젓', '마늘·고추'], howTo: '갓 수령한 아삭한 김치는 따끈한 수육이나 구운 삼겹살에 척 걸쳐 먹을 때 최고의 풍미를 자랑합니다.' },
          { name: '② 따뜻한 데친 두부 + 들기름 볶음김치 고단백 안주·반찬', extraIngredients: ['부침·찌개용 두부 1모', '들기름 1.5큰술', '설탕 0.5큰술', '통깨'], howTo: '들기름에 달달 볶은 김치와 따뜻하게 데친 두부를 곁들이면 10분 만에 훌륭한 저녁 반찬이 완성됩니다.' },
          { name: '③ 반숙 계란후라이 + 김가루 + 스팸 5분 김치볶음밥', extraIngredients: ['찬밥 1공기', '반숙 계란후라이', '김가루', '참기름'], howTo: '잘게 썬 김치와 밥을 볶아 반숙 계란후라이와 김가루를 올리면 바쁜 평일 최고의 한 그릇이 됩니다.' }
        ],
        storageTip: '수령 즉시 김치냉장고(0~2℃) 또는 냉장고 안쪽에 보관하시고, 아삭한 숙성을 원하시면 상온에서 반나절~하루 정도만 익힌 뒤 김치통에 꾹꾹 눌러 공기를 빼 보관하세요.',
        faqs: [
          { q: '배송 직후 생김치 상태로 오나요, 익어서 오나요?', a: '가장 신선하고 아삭한 상태로 보내드리기 위해 갓 담근 김치 위주로 출고됩니다. 생김치 그대로 드시거나 취향에 맞춰 1~2일 숙성 후 드세요.' },
          { q: '김치 국물이 넉넉할 때 어떻게 활용하면 좋을까요?', a: '김치찌개, 김치볶음밥, 김치전, 비빔국수 양념에 2~3큰술 넣으시면 별도 조미료 없이도 시원한 감칠맛이 살아납니다.' }
        ]
      },
      seafood: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '비린내 없이 손질·굽는 법', '에어프라이어 온도·시간', '연기·냄새 줄이는 조리 팁', '냉동 보관 및 저온 해동법'을 가장 많이 찾아봅니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: `${kw} 에어프라이어 굽기`, intent: '레시피 검색', selected: true },
          { keyword: `${kw} 비린내 없애는법`, intent: '조리 노하우', selected: true },
          { keyword: `${kw} 해동 보관법`, intent: '보관·손질', selected: true },
          { keyword: '간단 생선·수산 반찬', intent: '육아·가족', selected: true }
        ],
        recipe: {
          title: `비린내·연기 걱정 제로! 겉바속촉 '${ingredientName}' 에어프라이어 황금 구이`,
          meta: '2인분 기준 · 조리시간 약 15분 · 난이도 초간단',
          ingredients: [
            `${ingredientName} 적당량`,
            '식용유(또는 올리브유) 1큰술, 맛술 1큰술, 후추 약간',
            '곁들임: 레몬 슬라이스(또는 간장·와사비 소스), 무순·쪽파 약간'
          ],
          steps: [
            { title: '냉장 저온 해동 후 키친타월로 물기 완벽 제거', desc: '해동한 원물의 표면 수분을 키친타월로 꾹꾹 닦아내야 구웠을 때 비린내 없이 겉이 바삭해집니다.' },
            { title: '맛술·오일 살짝 발라 촉촉함 가두기', desc: '맛술 1큰술을 가볍게 뿌린 뒤 식용유나 올리브유를 얇게 발라 수분 증발을 막아주세요.' },
            { title: '에어프라이어 180℃ 1차 8~10분 굽기', desc: '종이호일을 깔고 겹치지 않게 올린 뒤 180℃에서 8~10분간 1차로 노릇하게 익혀줍니다.' },
            { title: '뒤집어 200℃에서 4~5분 바삭하게 마무리 굽기', desc: '한 번 뒤집어 200℃로 온도를 올려 4~5분 더 구워주면 겉은 바삭하고 속살은 촉촉한 육즙이 살아납니다.' },
            { title: '레몬·와사비 간장 곁들여 깔끔하게 완성', desc: '접시에 담아 레몬즙을 살짝 뿌리거나 와사비 간장을 곁들이면 식당 부럽지 않은 메인 반찬이 완성됩니다.' }
          ],
          proTip: '물기를 완벽히 닦고 오일을 얇게 코팅하는 두 가지만 지켜도 집안 냄새 걱정 없이 겉바속촉 전문점 구이 맛을 낼 수 있습니다!'
        },
        pairings: [
          { name: '① 갓 지은 솥밥 + 쪽파 + 양념간장 프리미엄 수산 솥밥', extraIngredients: ['불린 쌀 2컵', '다시마 1장', '쪽파·버터 1조각', '양념간장'], howTo: `노릇하게 구운 ${ingredientName}을 갓 지은 밥 위에 올려 버터 한 조각과 쪽파, 양념간장을 비벼 드시면 고급 한식당 부럽지 않습니다.` },
          { name: '② 무 + 대파 + 고춧가루 칼칼한 감칠맛 조림 요리', extraIngredients: ['납작 썬 무 1/4개', '진간장 3큰술', '고춧가루 2큰술', '다진 마늘'], howTo: '무와 양념장을 먼저 5분 끓인 뒤 올려 중약불로 10분 조리면 밥도둑 매콤 조림이 됩니다.' },
          { name: '③ 따뜻한 된장국 + 계란말이 정갈한 한식 집밥 한 상', extraIngredients: ['바지락·두부 된장국', '폭신한 계란말이', '구운 김'], howTo: '담백한 수산 구이에 구수한 된장국과 계란말이를 곁들이면 아이도 잘 먹는 완벽한 가족 식탁이 됩니다.' }
        ],
        storageTip: '수산물은 수령 즉시 냉동 보관하시고, 드시기 하루 전 냉장실로 옮겨 천천히 저온 해동하시면 살이 부서지지 않고 탱글한 식감이 살아납니다.',
        faqs: [
          { q: '해동할 때 물에 담가 급하게 녹여도 되나요?', a: '흐르는 찬물에 밀봉 상태로 담가 해동하는 것은 가능하지만, 가능하면 냉장실 저온 해동이 감칠맛 손실이 가장 적습니다.' },
          { q: '에어프라이어 대신 프라이팬에 구워도 되나요?', a: '네! 중불로 예열한 팬에 종이호일을 깔고 식용유를 살짝 둘러 앞뒤로 4~5분씩 구우시면 기름 튐 없이 깔끔하게 조리됩니다.' }
        ]
      },
      seaweed: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '바삭함 유지 보관법', '아이 반찬 꼬마김밥·주먹밥 활용법', '눅눅해진 김 되살리는 팁', '저염·들기름·참기름 선택 기준'을 가장 많이 찾습니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '아이 반찬 주먹밥 레시피', intent: '육아·가족', selected: true },
          { keyword: '눅눅한 김 바삭하게', intent: '보관·손질', selected: true },
          { keyword: '국산 원초 김 추천', intent: '구매 비교', selected: true }
        ],
        recipe: {
          title: `바삭·고소 아이가 먼저 찾는 '${ingredientName}' 5분 참치마요 꼬마 주먹밥`,
          meta: '2인분 기준 · 조리시간 약 5분 · 난이도 초간단',
          ingredients: [
            `${ingredientName} 넉넉히`,
            '따끈한 밥 2공기, 기름 뺀 참치 1/2캔(또는 다진 멸치·단무지)',
            '마요네즈 1.5큰술, 참기름 1큰술, 통깨 1큰술, 소금 한 꼬집'
          ],
          steps: [
            { title: '따끈한 밥에 참기름·통깨 넣어 고소하게 밑간하기', desc: '볼에 따끈한 밥과 참기름 1큰술, 통깨를 넣고 주걱을 세워 고슬고슬하게 섞어줍니다.' },
            { title: '속재료(참치마요 또는 잘게 썬 단무지) 준비하기', desc: '기름을 뺀 참치에 마요네즈 1.5큰술을 섞어 부드럽고 고소한 속재료를 만듭니다.' },
            { title: `${ingredientName} 먹기 좋게 자르거나 부수어 넣기`, desc: `${ingredientName}을 손으로 잘게 부수어 밥에 섞거나, 한입 크기로 잘라 겉면을 감싸기 좋게 준비합니다.` },
            { title: '한입 크기로 동글동글 예쁘게 뭉치기', desc: '위생장갑을 끼고 밥 속에 참치마요를 조금 넣어 동그랗게 뭉쳐 아이가 집어 먹기 좋게 모양을 잡습니다.' },
            { title: '바삭한 김으로 감싸 5분 밥도둑 완성', desc: '먹기 직전에 바삭한 김을 둘러 접시에 담아내면 바쁜 아침·나들이 도시락으로 완벽한 주먹밥이 완성됩니다.' }
          ],
          proTip: '개봉 후 남은 김이 살짝 눅눅해졌다면 마른 팬 약불에 10초씩 앞뒤로 굽거나 전자레인지에 15초만 돌리면 처음처럼 바삭하게 되살아납니다!'
        },
        pairings: [
          { name: '① 간장 반숙 계란밥 + 바삭한 김 한 장 초간단 한 끼', extraIngredients: ['반숙 계란후라이', '진간장 1큰술', '참기름'], howTo: '갓 지은 밥에 반숙 계란과 참기름을 비벼 바삭한 김에 싸 먹으면 반찬 걱정 없는 최고의 한 끼가 됩니다.' },
          { name: '② 달래·파 간장 + 따끈한 흰밥 전통 밥도둑 조합', extraIngredients: ['송송 썬 쪽파·달래', '진간장 2큰술', '고춧가루·참기름'], howTo: '향긋한 양념간장만 하나 곁들여도 바다 향 가득한 김 본연의 고소함이 극대화됩니다.' },
          { name: '③ 따끈한 떡국·칼국수·비빔국수 고명 토핑', extraIngredients: ['국수·떡국', '가위로 얇게 썬 김채'], howTo: '면 요리나 국물 요리 마무리 고명으로 듬뿍 올리면 감칠맛과 향이 확 살아납니다.' }
        ],
        storageTip: '김·건어물은 습기와 빛에 가장 약하므로 밀봉 지퍼백에 공기를 최대한 빼서 담아 냉동 보관하시면 1년 내내 갓 구운 듯 바삭하게 드실 수 있습니다.',
        faqs: [
          { q: '냉동 보관했다가 해동 없이 바로 먹어도 되나요?', a: '네! 김은 수분이 거의 없어 냉동실에 두어도 얼지 않으며, 꺼내자마자 가장 바삭한 식감으로 드실 수 있습니다.' },
          { q: '아이 반찬으로 먹이기에 짜지 않나요?', a: '과도한 소금 간을 줄이고 원초 본연의 고소함을 살려 아이 주먹밥·김밥 재료로 부담 없이 활용하기 좋습니다.' }
        ]
      },
      noodle: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '면발이 퍼지지 않게 탱글하게 삶는 시간', '황금 비빔장·잔치국수 육수 비율', '여름·겨울 사계절 응용 레시피'를 가장 많이 찾아봅니다.`,
        hotKeywords: [
          { keyword: `${kw} 맛있게 삶는법`, intent: '조리 노하우', selected: true },
          { keyword: `${kw} 황금레시피`, intent: '레시피 검색', selected: true },
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '비빔국수 양념장 비율', intent: '레시피 검색', selected: true }
        ],
        recipe: {
          title: `퍼지지 않고 탱글탱글! 10분 완성 '${ingredientName}' 감칠맛 비빔·잔치국수 황금레시피`,
          meta: '2인분 기준 · 조리시간 약 10분 · 난이도 초간단',
          ingredients: [
            `${ingredientName} 2인분 (약 200g)`,
            '비빔장: 고추장 2큰술, 고춧가루 1큰술, 진간장 1.5큰술, 설탕 1.5큰술, 식초 2큰술, 다진 마늘 0.5큰술, 참기름 1큰술',
            '고명: 채 썬 오이·상추, 삶은 계란 1개, 김가루, 통깨'
          ],
          steps: [
            { title: '넉넉한 끓는 물에 면을 부채꼴로 펼쳐 넣기', desc: '면 양의 10배 정도 넉넉한 물이 팔팔 끓을 때 면을 펼쳐 넣고 젓가락으로 가볍게 저어 뭉침을 방지합니다.' },
            { title: '거품이 올라올 때 찬물 반 컵 붓기(깜짝물 비법)', desc: '물이 끓어 넘치려 할 때 찬물 반 컵을 부어 한 번 더 끓여주면 겉은 쫄깃하고 속까지 고르게 익습니다.' },
            { title: '차가운 물에 전분기 싹 빼며 탱글하게 헹구기', desc: '삶은 면을 즉시 찬물에 담아 손으로 비비듯 2~3회 헹군 뒤 얼음물에 잠깐 담가 물기를 꽉 짜주세요.' },
            { title: '황금 비율 비빔장(또는 따끈한 멸치육수)과 어우러지게 담기', desc: '미리 섞어둔 새콤달콤 비빔장을 넣고 조물조물 버무리거나, 따끈한 멸치·다시마 육수를 부어 담백하게 즐깁니다.' },
            { title: '오이·삶은 계란·참기름·통깨 올려 완성', desc: '아삭한 채소와 반숙 계란, 김가루와 통깨를 올려 10분 만에 근사한 한 그릇 국수를 완성하세요.' }
          ],
          proTip: '면을 헹굴 때 마지막에 얼음물로 10초만 헹궈 물기를 꽉 빼면 소스가 묽어지지 않고 면발 탄력이 끝까지 유지됩니다!'
        },
        pairings: [
          { name: '① 구운 삼겹살·차돌박이 + 비빔면 고기국수 조합', extraIngredients: ['구운 삼겹살 또는 대패삼겹', '상추·깻잎'], howTo: '노릇하게 구운 고기 한 점에 매콤달콤 비빈 면을 돌돌 말아 먹으면 식당 부럽지 않은 별미가 됩니다.' },
          { name: '② 들기름 2큰술 + 쯔유(간장) 1큰술 + 김가루 고소 들기름 막국수', extraIngredients: ['생들기름 2큰술', '쯔유 1.5큰술', '조미김가루·통깨 듬뿍'], howTo: '양념 없이 들기름과 간장, 김가루만으로 비벼 드시면 면 본연의 구수한 향이 2배 살아납니다.' },
          { name: '③ 바삭한 부추전·만두 곁들임 주말 분식 한 상', extraIngredients: ['바삭한 군만두 또는 부추전'], howTo: '시원한 국수 한 그릇에 노릇한 만두나 전을 곁들이면 온 가족 주말 점심이 완벽하게 해결됩니다.' }
        ],
        storageTip: '건면은 습기와 직사광선을 피해 밀봉해 서늘한 실온에 보관하시고, 생면·냉장면은 수령 즉시 냉장(또는 냉동) 보관해 유통기한 내 드세요.',
        faqs: [
          { q: '면이 들러붙거나 붇지 않게 삶는 핵심 팁이 있나요?', a: '물을 충분히 넉넉히 잡고 삶은 직후 찬물에 전분기를 깨끗이 헹궈 물기를 꼭 짜내는 것이 가장 중요합니다.' },
          { q: '아이와 함께 먹을 때는 어떻게 조리하면 좋을까요?', a: '고추장 대신 들기름·간장·김가루로 버무린 들기름 국수나 멸치육수 잔치국수로 만들어 주시면 아이들도 아주 잘 먹습니다.' }
        ]
      },
      tofu: {
        summary: `네이버 검색 트렌드 기준 '${kw}' 검색자는 '고소한 두부조림·부침 황금레시피', '국산콩·간수 확인법', '다이어트 고단백 활용법', '물 갈아주며 신선하게 보관하는 법'을 주로 검색합니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
          { keyword: '두부조림 황금레시피', intent: '레시피 검색', selected: true },
          { keyword: '고단백 집밥 반찬', intent: '육아·가족', selected: true },
          { keyword: `${kw} 보관법`, intent: '보관·손질', selected: true }
        ],
        recipe: {
          title: `부서지지 않고 양념이 쏙 배는 '${ingredientName}' 감칠맛 두부조림 황금레시피`,
          meta: '2인분 기준 · 조리시간 약 15분 · 난이도 쉬움',
          ingredients: [
            `${ingredientName} 1모 (약 300g)`,
            '양파 1/2개, 대파 1/2대, 청양고추 1개(선택)',
            '양념장: 진간장 3큰술, 고춧가루 1.5큰술, 올리고당 1큰술, 다진 마늘 0.5큰술, 물 100ml, 참기름·통깨'
          ],
          steps: [
            { title: '도톰하게 썰어 소금 한 꼬집 뿌리고 물기 빼기', desc: '1.5cm 두께로 썰어 키친타월 위에 올리고 소금을 살짝 뿌려 5분 두면 수분이 빠져 부서지지 않고 단단해집니다.' },
            { title: '중불 팬에 앞뒤로 노릇노릇하게 먼저 부치기', desc: '식용유를 두른 팬에 두부를 앞뒤로 노릇하게 먼저 지져야 조렸을 때 식감이 쫀득하고 고소합니다.' },
            { title: '채 썬 양파 깔고 양념장 골고루 붓기', desc: '부친 두부 위로 양파와 미리 섞은 양념장(물 100ml 포함)을 고르게 부어주세요.' },
            { title: '중약불에서 국물 끼얹으며 5분간 은근히 조리기', desc: '숟가락으로 양념을 두부 위에 끼얹어가며 국물이 자작해질 때까지 조려줍니다.' },
            { title: '대파·참기름·통깨 올려 고소하게 완성', desc: '송송 썬 대파와 참기름 몇 방울, 통깨를 올려 밥 반찬으로 완벽한 두부조림을 완성하세요.' }
          ],
          proTip: '조리기 전 두부를 앞뒤로 노릇하게 한 번 부쳐내는 과정만 지켜도 부서짐 없이 고소함이 2배 살아납니다!'
        },
        pairings: [
          { name: '① 들기름 두부구이 + 달래·쪽파 양념간장', extraIngredients: ['들기름 2큰술', '쪽파 양념장'], howTo: '향긋한 들기름에 노릇하게 지져 양념장만 올려도 아이·어른 모두 좋아하는 고단백 반찬이 됩니다.' },
          { name: '② 볶음김치 + 따끈하게 데친 두부김치', extraIngredients: ['잘 익은 김치', '들기름', '삼겹살(선택)'], howTo: '끓는 물에 살짝 데친 따뜻한 두부와 볶음김치를 곁들이면 최고의 단백질 밥상이 완성됩니다.' }
        ],
        storageTip: '개봉 후 남은 두부는 밀폐용기에 깨끗한 생수와 소금 한 꼬집을 넣어 두부가 잠기게 냉장 보관하시고, 이틀에 한 번 물을 갈아주시면 신선함이 오래갑니다.',
        faqs: [
          { q: '부침용과 찌개용 어떻게 활용하면 좋나요?', a: '단단한 식감을 원하면 들기름 부침·조림으로, 부드러운 식감을 원하면 된장찌개·순두부찌개나 샐러드 토핑으로 활용하시면 좋습니다.' }
        ]
      }
    };

    if (db[kind]) return db[kind];

    // Rich general Korean grocery / produce / tofu / seafood / noodle fallback tailored to product
    return {
      summary: `네이버 검색 트렌드 기준 '${kw}' 관련 인기 글은 '실패 없이 고르는 기준', '따라 하기 쉬운 단계별 레시피', '다른 식재료와의 조합 팁', '신선 보관법'을 모두 포함할 때 상위노출과 자사몰 유입률이 가장 높게 나타납니다.`,
      hotKeywords: [
        { keyword: `${kw} 추천`, intent: '구매 비교', selected: true },
        { keyword: `${kw} 맛있게 먹는법`, intent: '레시피 검색', selected: true },
        { keyword: `${kw} 황금레시피`, intent: '레시피 검색', selected: true },
        { keyword: `${kw} 고르는법`, intent: '정보 탐색', selected: true },
        { keyword: `${kw} 보관법`, intent: '보관·손질', selected: true },
        { keyword: '간단 집밥 반찬', intent: '육아·가족', selected: true },
        { keyword: '산지직송 먹거리', intent: '구매 비교', selected: true },
        { keyword: '건강한 한끼 식단', intent: '응용 레시피', selected: false }
      ],
      recipe: {
        title: `원물 풍미가 살아나는 '${ingredientName}' 10분 집밥 황금레시피`,
        meta: '2인분 기준 · 조리시간 약 10~15분 · 난이도 초간단',
        ingredients: [
          `${ingredientName} 적당량 (2인분 기준)`,
          '대파 1/2대, 양파 1/2개, 다진 마늘 0.5큰술',
          '기본 양념: 국간장(또는 진간장) 1큰술, 참기름 1큰술, 소금·후추 약간, 통깨 약간',
          '선택 육수 또는 물 1컵(국물·조림 요리 시)'
        ],
        steps: [
          {
            title: `${cleanName} 손질 및 기본 재료 준비하기`,
            desc: `${cleanName}은 상품 안내에 맞춰 가볍게 헹구거나 물기를 정리해 먹기 좋은 크기로 준비하고, 대파와 양파는 채 썰어 준비해 둡니다.`
          },
          {
            title: '파기름·마늘 향을 은은하게 끌어올리기',
            desc: '예열한 팬이나 냄비에 식용유 1큰술과 대파, 다진 마늘을 넣고 중약불에서 1분간 볶아 향긋한 베이스를 만들어 주세요.'
          },
          {
            title: '주재료 넣고 본연의 식감 살려 조리하기',
            desc: `${cleanName}을 넣고 과하게 뒤적이지 않으면서 중불에서 고루 익혀줍니다. 재료 자체가 신선할수록 짧은 조리 시간으로 식감을 살리는 것이 포인트예요.`
          },
          {
            title: '기본 간장과 소금으로 담백하게 간 맞추기',
            desc: '원물 고유의 풍미를 가리지 않도록 간장 1큰술과 소금·후추 약간으로 깔끔하게 간을 맞추고 1~2분간 맛이 배어들게 둡니다.'
          },
          {
            title: '참기름·통깨 마무리로 고소한 한 접시 완성',
            desc: '불을 끄고 참기름 몇 방울과 통깨, 송송 썬 쪽파를 올려 마무리하면 온 가족이 맛있게 먹는 건강한 집밥 메뉴가 완성됩니다.'
          }
        ],
        proTip: `신선한 ${kw}은 강한 양념으로 덮기보다 소금·간장·참기름 위주의 담백한 간으로 마무리할 때 재료 본연의 깊은 맛을 가장 잘 느낄 수 있습니다.`
      },
      pairings: [
        {
          name: `① 제철 채소(애호박·버섯·양배추) + 들기름 영양 듬뿍 한 접시`,
          extraIngredients: ['새송이·표고버섯', '양배추 또는 애호박', '들기름 1큰술', '국간장'],
          howTo: `${cleanName}에 채 썬 버섯과 제철 채소를 함께 넣어 볶거나 끓이면 식이섬유와 자연 단맛이 더해져 아이들도 부담 없이 잘 먹는 균형 잡힌 한 끼가 됩니다.`
        },
        {
          name: `② 반숙 계란 + 김가루 + 참기름 5분 든든 덮밥 조합`,
          extraIngredients: ['반숙 계란 프라이 1개', '구운 김가루', '참기름', '다진 대파'],
          howTo: `바쁜 평일 저녁에는 따끈한 밥 위에 조리한 ${cleanName}을 넉넉히 올리고 반숙 계란과 김가루, 참기름만 곁들여 보세요. 5분 만에 근사한 한 그릇 덮밥으로 변신합니다.`
        },
        {
          name: `③ 두부·어묵 또는 소고기 고명을 더한 단백질 보충 밥상`,
          extraIngredients: ['부침·찌개용 두부 1/2모', '소고기 다짐육 또는 어묵', '청양고추 약간'],
          howTo: `가족 저녁 메인 메뉴로 푸짐하게 차리고 싶다면 두부나 소고기 고명을 추가해 보세요. 국물이나 양념에 감칠맛이 깊어지고 단백질까지 한 번에 챙길 수 있어 만족도가 훨씬 높아집니다.`
        }
      ],
      storageTip: `수령 즉시 상품 라벨의 보관 기준(냉장 또는 냉동)에 맞춰 밀봉 보관해 주세요. 한 번에 먹을 양만큼 미리 소분해 두면 공기 접촉을 줄여 마지막 한 입까지 처음의 신선한 맛을 유지할 수 있습니다.`,
      faqs: [
        {
          q: `${kw}, 개봉 후 얼마나 보관할 수 있나요?`,
          a: '개봉 후에는 밀폐용기나 지퍼백에 담아 냉장 기준 가급적 3~5일 이내에 드시는 것이 가장 신선하며, 장기 보관이 필요한 경우 1회분씩 소분해 냉동 보관하시는 것을 추천합니다.'
        },
        {
          q: '아이와 함께 먹거나 선물용으로 주문해도 괜찮을까요?',
          a: '원산지와 위생 관리 기준(HACCP 등)을 꼼꼼히 확인해 선별하고 전용 안전 포장으로 출고하므로 가족 식탁은 물론 지인 선물용으로도 만족도가 높습니다.'
        }
      ]
    };
  }

  function hasBatchim(text) {
    const str = String(text || '').trim().replace(/[)"'\]\s]+$/g, '');
    if (!str) return false;
    const last = str[str.length - 1];
    const code = last.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      return (code - 0xAC00) % 28 !== 0;
    }
    if (/[013678lmnrLMNR]/.test(last)) return true;
    if (/[gG]$/.test(str)) return true; // 그램
    return false;
  }

  function josa(word, withBatchim, withoutBatchim) {
    return `${word}${hasBatchim(word) ? withBatchim : withoutBatchim}`;
  }

  /* ── Built-in Long-Form Naver SEO Blog Generator (1,800~2,600자) ── */
  function generateBlogPost(product, style, mainKeyword, subKeywords, trendData) {
    const name = product.productName || '밥상충전소 추천 상품';
    const cleanName = name.replace(/\[[^\]]*\]/g, '').trim() || name;
    const kw = (mainKeyword || '').trim() || deriveMainKeyword(product);
    const price = product.productPrice || '';
    const cp = Array.isArray(product.checkpoints) && product.checkpoints.length >= 3
      ? product.checkpoints
      : defaultProduct().checkpoints;
    const freshTitle = product.freshnessTitle || '직접 받아본 압도적인 신선함과 퀄리티';
    const freshBody = product.freshnessBody || `${cleanName} 특유의 신선한 풍미와 식감이 살아 있어 온 가족 식탁에 올리기 좋습니다.`;
    const cert = product.certSummary || '엄격한 품질 선별과 위생 관리 기준을 통과해 안심하고 드실 수 있습니다.';

    const kind = detectCategoryKind(product);
    const isSnack = kind === 'snack';
    const isDrink = kind === 'drink';
    const isReadyToEat = isSnack || isDrink;

    const intel = buildBuiltInTrendIntel(product, kw);
    const allTrends = trendData?.hotKeywords || intel.hotKeywords || [];
    const selectedTrends = allTrends.filter(k => k.selected).map(k => k.keyword);
    const activeTrendList = selectedTrends.length ? selectedTrends : intel.hotKeywords.slice(0, 6).map(k => k.keyword);
    const tk1 = activeTrendList[0] || `${kw} 추천`;
    const tk2 = activeTrendList[1] || (isReadyToEat ? `${kw} 맛있게 먹는법` : `${kw} 황금레시피`);
    const storageKw = activeTrendList.find(k => /보관|해동/.test(k)) || `${kw} 보관법`;
    const recipeKw = activeTrendList.find(k => /레시피|끓이는법|먹는법|삶는|굽는|간식|홈카페/.test(k) && k !== tk1) || activeTrendList[2] || (isReadyToEat ? `${kw} 맛있게 먹는법` : `${kw} 황금레시피`);

    const titleCandidates = isSnack
      ? [
          {
            tag: '간식 꿀팁·검색 유입형',
            title: `${kw} 추천부터 더 바삭하게 먹는 5단계 꿀팁·페어링 조합 총정리`
          },
          {
            tag: '실사용 후기·공감형',
            title: `${kw} 솔직 후기! ${cleanName} 아이 간식으로 고르는 기준과 맛있게 먹는 법`
          },
          {
            tag: '안심 원재료·가성비형',
            title: `${kw} 실패 없이 고르는 기준 3가지 (${cp[0].title}·바삭 보관법 포함)`
          }
        ]
      : isDrink
        ? [
            {
              tag: '홈카페·검색 유입형',
              title: `${kw} 추천부터 집에서 즐기는 홈카페 5단계 가이드·응용 조합 총정리`
            },
            {
              tag: '실사용 후기·공감형',
              title: `${kw} 솔직 후기! ${cleanName} 깔끔하게 즐기는 법과 보관 꿀팁`
            },
            {
              tag: '안심 원재료·가성비형',
              title: `${kw} 실패 없이 고르는 기준 3가지 (${cp[0].title}·홈카페 레시피 포함)`
            }
          ]
        : [
            {
              tag: '레시피·검색 유입형',
              title: `${kw} ${tk1}부터 실패 없는 5단계 레시피·식재료 조합 노하우 총정리`
            },
            {
              tag: '실사용 후기·공감형',
              title: `${kw} 추천 솔직 후기! ${cleanName} 고르는 법과 풍성하게 먹는 꿀팁`
            },
            {
              tag: '산지직송·가성비형',
              title: `${kw} 실패 없이 고르는 기준 3가지 (${cp[0].title}·단계별 조리법 포함)`
            }
          ];

    const chosenTitle = style === 'recipe'
      ? titleCandidates[0].title
      : style === 'story'
        ? titleCandidates[2].title
        : titleCandidates[1].title;

    const tagSet = new Set([
      kw.replace(/\s+/g, ''),
      ...activeTrendList.map(t => t.replace(/\s+/g, '')),
      ...(subKeywords || []).map(t => String(t).replace(/^#|\s+/g, '')),
      '밥상충전소',
      isSnack ? '아이간식추천' : isDrink ? '홈카페추천' : '집밥레시피',
      isSnack ? '건강한간식' : '산지직송'
    ]);
    const hashtags = [...tagSet].filter(Boolean).slice(0, 14);

    let categoryLabel = '밥상충전소 오늘의 식탁 · 솔직 후기';
    let intro = '';
    let sec1 = null;
    let sec2 = null;
    let outro = '';

    if (isReadyToEat) {
      const actionVerb = isSnack ? '개봉해 먹어 보니' : '따라 마셔 보니';
      const itemLabel = isSnack ? '건강한 간식' : '데일리 음료';
      const guideSummary = isSnack
        ? '더 바삭하고 고소하게 즐기는 5단계 꿀팁, 음료·토핑을 더해 2배 맛있게 먹는 조합 노하우'
        : '집에서도 카페처럼 즐기는 5단계 홈카페 가이드, 탄산수·간식과 함께 즐기는 조합 노하우';
      categoryLabel = isSnack
        ? '밥상충전소 건강한 간식 · 내돈내산급 꼼꼼 리뷰'
        : '밥상충전소 홈카페 · 내돈내산급 꼼꼼 리뷰';

      if (style === 'story') {
        intro = `좋은 ${itemLabel}은 화려한 포장보다 '어떤 원재료로 정직하게 만들었는가'에서 진짜 차이가 드러납니다. 최근 ${tk1}, ${tk2} 키워드로 안심 먹거리를 찾는 분들이 늘어난 이유도 가족과 아이가 먹는 것만큼은 타협하고 싶지 않기 때문이죠.\n\n오늘은 밥상충전소가 까다로운 선별 기준을 거쳐 소개하는 ${name}의 원재료 스토리와 함께, ${guideSummary}까지 한 번에 정리해 드릴게요.`;
      } else {
        intro = `매일 아이와 가족이 즐기는 ${itemLabel} 고를 때마다 원재료 함량이랑 첨가물, 신선도까지 하나하나 따져보게 되죠? 저도 요즘 ${josa(tk1, '이랑', '랑')} ${tk2} 검색하면서 믿고 먹을 만한 ${josa(kw, '을', '를')} 한참 찾다가 밥상충전소 ${josa(name, '을', '를')} 만나게 되었어요.\n\n${price ? `${price} 구성이라 부담도 적고 ` : ''}실제로 받아서 ${actionVerb} 아이부터 어른까지 반응이 정말 좋았는데요. 오늘은 ${kw} 솔직 개봉기부터 ${guideSummary}, ${storageKw}까지 꼼꼼하게 공유해 드릴게요!`;
      }

      sec1 = {
        heading: kw.includes(cp[0].title)
          ? `1. 왜 꼭 '${kw}'이어야 할까요?`
          : `1. 왜 꼭 '${cp[0].title}' ${josa(kw, '을', '를')} 선택해야 할까요?`,
        body: `아이와 가족이 자주 찾는 ${itemLabel}일수록 처음 선택 기준이 정말 중요하더라고요. ${cert} 저는 특히 '${cp[0].title}(${cp[0].desc})'과 '${cp[1].title}(${cp[1].desc})' 두 가지 기준을 가장 먼저 체크하는 편이에요.\n\n시중 제품 중에는 원재료가 아쉽거나 맛이 지나치게 자극적인 경우도 많았는데, 밥상충전소 ${josa(kw, '은', '는')} 원재료와 선별 기준이 투명하게 공개되어 있어서 장바구니에 담을 때부터 믿음이 갔습니다.`
      };
      sec2 = {
        heading: `2. ${freshTitle}, 직접 열어보고 즐겨본 솔직 디테일`,
        body: `온라인으로 식품을 주문할 때 가장 걱정되는 게 배송 상태잖아요. 이번에는 '${cp[2].title}(${cp[2].desc})'으로 꼼꼼하게 감싸져 와서 파손이나 눅눅함 걱정 없이 기분 좋게 받아볼 수 있었어요.\n\n${freshBody} ${isSnack ? '봉지를 열자마자 고소한 향이 퍼지면서 바삭하고 깔끔한 식감이 살아 있어서, 입맛 까다로운 가족들도 금세 한 봉지를 뚝딱 비우더라고요.' : '잔에 따르자마자 깔끔한 향과 원물 본연의 풍미가 살아 있어서, 입맛 까다로운 가족들도 기분 좋게 한 잔 비우더라고요.'} 확실히 좋은 원재료로 만든 ${josa(kw, '은', '는')} 첫 입부터 다르다는 걸 실감했어요.`
      };
      outro = `매일 즐기는 가족 ${itemLabel}을 조금 더 믿을 수 있는 품질로 바꾸고 싶으셨다면 밥상충전소 ${kw} 꼭 한 번 경험해 보세요. ${price ? `지금 자사몰에서 ${price} 혜택으로 만나보실 수 있고, ` : ''}재구매율 높은 구성과 당일 출고 정보는 아래 밥상충전소 공식 링크에서 바로 확인하실 수 있어요!`;
    } else if (style === 'recipe') {
      categoryLabel = '밥상충전소 황금레시피 · 장보기 가이드';
      intro = `요즘 네이버에서 ${josa(tk1, '이나', '나')} ${tk2} 찾아보시는 분들 정말 많으시죠? 막상 장을 봐도 어떤 ${josa(kw, '을', '를')} 골라야 식감이 살아나고 맛있게 완성되는지 고민될 때가 많습니다.\n\n오늘은 밥상충전소에서 ${price ? `${price} 조건으로 ` : ''}선보이는 ${josa(name, '을', '를')} 직접 살펴보면서, 실패 없는 선별 기준부터 따라 하기 쉬운 5단계 조리 순서, 그리고 냉장고 속 다른 식재료를 더해 2배 더 풍성하게 즐기는 조합 노하우까지 한 번에 정리해 드릴게요.`;
      sec1 = {
        heading: `1. ${kw} 고를 때 실패 확률 줄이는 3가지 핵심 기준`,
        body: `요리의 완성도는 결국 원재료에서 갈립니다. ${josa(kw, '을', '를')} 장바구니에 담기 전에는 꼭 세 가지를 확인해 보세요. 첫째는 '${cp[0].title}(${cp[0].desc})', 둘째는 '${cp[1].title}(${cp[1].desc})', 셋째는 배송 중 신선도를 지켜주는 '${cp[2].title}(${cp[2].desc})'입니다.\n\n${cert} 특히 가족이 매일 먹는 식재료인 만큼 가격만 보고 고르기보다 제조 위생 기준과 원물 상태를 꼼꼼히 따져봐야 ${josa(tk1, '을', '를')} 따라 했을 때도 재료 본연의 깊은 맛을 제대로 낼 수 있어요.`
      };
      sec2 = {
        heading: `2. 직접 받아본 ${cleanName} 포장 상태와 원물 퀄리티`,
        body: `${cp[2].title} 덕분에 택배 상자를 열었을 때 찌그러짐이나 신선도 저하 없이 깔끔한 상태로 도착했습니다. ${freshBody}\n\n요즘 ${recipeKw} 관련 후기들을 보면 원물 자체가 텁텁하거나 잡내가 나서 실패했다는 이야기가 많은데, 이번 ${josa(kw, '은', '는')} 개봉하자마자 깔끔한 상태가 눈에 띄어 기본 양념만으로도 기대 이상의 맛을 낼 수 있었습니다.`
      };
      outro = `오늘 정리해 드린 ${kw} 선별 기준과 5단계 레시피, 그리고 추가 식재료 조합 노하우가 오늘 저녁 메뉴 고민을 덜어드렸으면 좋겠습니다. ${price ? `현재 밥상충전소 자사몰에서 ${price} 혜택으로 만나보실 수 있으니, ` : ''}신선한 ${josa(kw, '을', '를')} 찾고 계셨다면 아래 공식 자사몰 링크에서 자세한 구성과 당일 출고 일정을 확인해 보세요!`;
    } else if (style === 'story') {
      categoryLabel = '밥상충전소 산지직송 스토리 · 미식 가이드';
      intro = `좋은 식재료는 화려한 광고보다 '어디서 어떤 기준으로 만들어졌는가'에서 진짜 차이가 드러납니다. 최근 ${tk1}, ${tk2} 키워드로 건강한 먹거리를 찾는 분들이 부쩍 늘어난 이유도 가족 식탁만큼은 타협하고 싶지 않기 때문이죠.\n\n오늘은 밥상충전소가 까다로운 선별 기준을 거쳐 소개하는 ${name}의 산지 스토리와 함께, ${kw} 본연의 매력을 100% 끌어올리는 단계별 레시피 및 식재료 페어링 노하우를 들려드릴게요.`;
      sec1 = {
        heading: `1. 산지의 정직한 기준을 그대로 지킨 ${cp[0].title}`,
        body: `${cert} 밥상충전소는 불필요한 중간 유통 단계를 줄이고 산지의 신선함을 식탁까지 곧바로 연결하기 위해 ${cp[0].title}(${cp[0].desc})과 ${cp[1].title}(${cp[1].desc}) 기준을 최우선으로 검증합니다.\n\n눈에 보이지 않는 위생 공정과 원물 선별에 공을 들인 덕분에, 별다른 기교 없이 조리해도 ${kw} 고유의 깨끗하고 진한 풍미가 고스란히 살아납니다.`
      };
      sec2 = {
        heading: `2. 상자를 여는 순간 체감되는 ${freshTitle}`,
        body: `${freshBody} 중간 보관 기간을 최소화하고 ${cp[2].title}(${cp[2].desc})으로 정성껏 출고하기 때문에 가정에서 수령하셨을 때 식감과 신선도의 차이가 확연히 느껴집니다.\n\n평소 ${josa(storageKw, '이나', '나')} ${josa(recipeKw, '을', '를')} 고민하며 여러 제품을 비교해 보셨던 분이라면, 첫 한 입에서 원물 등급의 차이를 바로 알아보실 거예요.`
      };
      outro = `정직한 원물과 깐깐한 위생 기준을 담아낸 ${kw}, 매일의 집밥을 조금 더 든든하고 건강하게 바꿔보세요. ${price ? `밥상충전소 자사몰에서 ${price} 구성으로 바로 주문 가능하며, ` : ''}아래 링크에서 산지직송 혜택과 상세 구성을 확인하실 수 있습니다.`;
    } else {
      // review (육아·주부 후기형, 해요체)
      categoryLabel = '밥상충전소 오늘의 식탁 · 내돈내산급 꼼꼼 리뷰';
      intro = `매일 가족 식탁에 올릴 식재료 고를 때마다 원산지랑 위생 인증, 신선도까지 하나하나 따져보게 되죠? 저도 요즘 ${josa(tk1, '이랑', '랑')} ${tk2} 검색하면서 믿고 먹을 만한 ${josa(kw, '을', '를')} 한참 찾다가 밥상충전소 ${josa(name, '을', '를')} 만나게 되었어요.\n\n${price ? `${price} 구성이라 부담도 적고 ` : ''}실제로 받아서 조리해 보니 아이부터 어른까지 반응이 정말 좋았는데요. 오늘은 ${kw} 솔직 개봉기부터 실패 없는 5단계 조리 순서, 냉장고 식재료를 더해 2배 더 푸짐하게 먹는 노하우, ${storageKw}까지 꼼꼼하게 공유해 드릴게요!`;
      sec1 = {
        heading: kw.includes(cp[0].title)
          ? `1. 왜 꼭 '${kw}'이어야 할까요?`
          : `1. 왜 꼭 '${cp[0].title}' ${josa(kw, '을', '를')} 선택해야 할까요?`,
        body: `아이 반찬이나 가족 한 끼로 자주 먹는 식재료일수록 처음 선택이 정말 중요하더라고요. ${cert} 저는 특히 '${cp[0].title}(${cp[0].desc})'과 '${cp[1].title}(${cp[1].desc})' 두 가지 기준을 가장 먼저 체크하는 편이에요.\n\n시중 제품 중에는 원재료 표기가 모호하거나 식감이 금세 무너지는 경우도 많았는데, 밥상충전소 ${josa(kw, '은', '는')} 선별 기준이 투명하게 공개되어 있어서 장바구니에 담을 때부터 믿음이 갔습니다.`
      };
      sec2 = {
        heading: `2. ${freshTitle}, 직접 열어보고 먹어본 솔직 디테일`,
        body: `온라인으로 식품을 주문할 때 가장 걱정되는 게 배송 상태잖아요. 이번에는 '${cp[2].title}(${cp[2].desc})'으로 꼼꼼하게 감싸져 와서 파손이나 변질 걱정 없이 기분 좋게 받아볼 수 있었어요.\n\n${freshBody} 바로 꺼내서 ${recipeKw} 방식으로 조리해 보니 잡내 없이 담백하고 식감이 살아 있어서, 입맛 까다로운 가족들도 한 그릇 뚝딱 비우더라고요. 확실히 신선한 ${josa(kw, '은', '는')} 첫 입부터 다르다는 걸 실감했어요.`
      };
      outro = `매일 먹는 집밥 재료를 조금 더 믿을 수 있는 품질로 바꾸고 싶으셨다면 밥상충전소 ${kw} 꼭 한 번 경험해 보세요. ${price ? `지금 자사몰에서 ${price} 혜택으로 만나보실 수 있고, ` : ''}재구매율 높은 구성과 당일 출고 정보는 아래 밥상충전소 공식 링크에서 바로 확인하실 수 있어요!`;
    }

    return {
      categoryLabel,
      title: chosenTitle,
      titleCandidates,
      intro,
      captions: isSnack
        ? [
            `${cp[2].title}으로 파손 없이 깔끔하게 도착한 ${cleanName}`,
            `${freshTitle} — 고소하고 바삭한 식감이 한눈에 보여요`,
            `바삭함을 2배 살리는 5단계 꿀팁으로 즐기는 ${cleanName} 간식 타임`,
            `우유·요거트·견과류 등 찰떡 페어링으로 더 맛있게 즐기는 간식 조합`,
            `밀폐 보관과 에어프라이어 팁으로 끝까지 바삭한 ${kw}`
          ]
        : isDrink
          ? [
              `${cp[2].title}으로 안전하고 깔끔하게 도착한 ${cleanName}`,
              `${freshTitle} — 원재료 본연의 깔끔한 빛깔과 풍미`,
              `집에서도 카페처럼 즐기는 ${cleanName} 홈카페 5단계 가이드`,
              `탄산수·우유·간식과 함께 2배 더 맛있게 즐기는 응용 조합`,
              `개봉 후 냉장 보관으로 마지막 한 모금까지 신선한 ${kw}`
            ]
          : [
              `${cp[2].title}으로 안전하고 깔끔하게 도착한 ${cleanName}`,
              `${freshTitle} — 원물 본연의 신선한 상태가 한눈에 보여요`,
              `따라 하기 쉬운 5단계 레시피로 완성한 ${cleanName} 집밥 한 그릇`,
              `냉장고 속 다른 식재료를 더해 2배 더 풍성하게 즐기는 조합 노하우`,
              `소분 보관만 잘해도 마지막까지 신선함이 유지되는 ${kw}`
            ],
      sections: [sec1, sec2],
      recipe: JSON.parse(JSON.stringify(intel.recipe)),
      pairings: JSON.parse(JSON.stringify(intel.pairings)),
      storageTip: intel.storageTip,
      faqs: JSON.parse(JSON.stringify(intel.faqs)),
      outro,
      hashtags
    };
  }

  /* ── Multi-Model Router (OpenRouter Claude/GPT/Gemini) + Direct Gemini REST Fallback ── */
  async function callGeminiJsonWithSearch(apiKey, prompt, useGoogleSearch = true, agentKey = 'blog_writer') {
    const seasonRule = window.RuahAiRouter?.getKoreanSeasonContext?.() || '';
    const seasonedPrompt = seasonRule ? `${seasonRule}\n\n${prompt}` : prompt;
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    // When OpenRouter key is configured, route blog writing/research through the assigned specialist model (e.g. Claude Sonnet 4.6)
    if (orKey && window.RuahAiRouter?.callOpenRouterJson) {
      try {
        const orRes = await window.RuahAiRouter.callOpenRouterJson(agentKey, {
          systemPrompt: '당신은 한국 네이버 블로그 SEO 전문 작성 에이전트입니다. 현재 날짜와 대한민국 계절에 완벽하게 맞는 시의성 있는 자연스러운 도입부와 레시피/활용법을 작성하며, 반드시 요청된 순수 JSON 객체만 출력하세요.',
          userPrompt: seasonedPrompt,
          temperature: 0.45,
          maxTokens: 6500
        });
        return { parsed: orRes.parsed, sources: [], queries: [], grounded: false, model: orRes.model };
      } catch (orErr) {
        if (!apiKey) throw orErr;
      }
    }

    if (!apiKey) throw new Error('OpenRouter 또는 Gemini API 키가 설정되지 않았습니다.');

    const models = [
      { name: 'gemini-2.5-flash-lite' },
      { name: 'gemini-2.5-flash' },
      { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
      { name: 'gemini-3.6-flash', thinkingLevel: 'minimal' }
    ];
    let lastErr = '';

    for (const m of models) {
      const model = m.name;
      const configs = useGoogleSearch ? [true, false] : [false];
      for (const withSearch of configs) {
        try {
          const generationConfig = {};
          if (m.thinkingLevel) {
            generationConfig.thinkingConfig = { thinkingLevel: m.thinkingLevel };
          }
          if (!withSearch) generationConfig.responseMimeType = 'application/json';
          const payload = {
            contents: [{ parts: [{ text: seasonedPrompt }] }],
            generationConfig
          };
          if (withSearch) {
            payload.tools = [{ googleSearch: {} }];
          }

          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            }
          );

          if (!res.ok) {
            const body = await res.text().catch(() => '');
            let msg = `HTTP ${res.status}`;
            try { msg = `HTTP ${res.status} (${JSON.parse(body)?.error?.message?.slice(0, 100) || ''})`; } catch {}
            lastErr = `${model}${withSearch ? '+search' : ''}: ${msg}`;
            if (res.status === 402 || /prepayment credits are depleted/i.test(body)) {
              const e = new Error('AI Studio 선불 크레딧 소진 (HTTP 402)');
              e.code = 'CREDITS_DEPLETED';
              throw e;
            }
            continue;
          }

          const data = await res.json();
          const cand = data?.candidates?.[0];
          const rawText = (cand?.content?.parts || []).map(p => p.text || '').join('\n');
          const stripped = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
          const first = stripped.indexOf('{');
          const last = stripped.lastIndexOf('}');
          if (first < 0 || last <= first) {
            lastErr = `${model}: JSON 형식 응답 누락`;
            continue;
          }

          const candidateStr = stripped.slice(first, last + 1);
          let parsed;
          try {
            parsed = JSON.parse(candidateStr);
          } catch {
            parsed = JSON.parse(candidateStr.replace(/,\s*([}\]])/g, '$1').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''));
          }
          const groundingChunks = cand?.groundingMetadata?.groundingChunks || [];
          const sources = [];
          const seenUrls = new Set();
          for (const ch of groundingChunks) {
            const uri = ch?.web?.uri;
            const title = ch?.web?.title || uri;
            if (uri && !seenUrls.has(uri)) {
              seenUrls.add(uri);
              sources.push({ title, url: uri });
            }
          }
          const queries = cand?.groundingMetadata?.webSearchQueries || [];
          return { parsed, sources, queries, grounded: withSearch && (sources.length > 0 || queries.length > 0) };
        } catch (err) {
          if (err && err.code === 'CREDITS_DEPLETED') throw err;
          lastErr = `${model}: ${err.message || '요청 실패'}`;
        }
      }
    }

    throw new Error(lastErr || 'Gemini 호출에 실패했습니다.');
  }

  /* ── Built-in Independent Topic Trend Intel & Long-Form Writer ── */
  function buildTopicBuiltInIntel(topic, mainKeyword) {
    const cat = topic?.category || 'foodspot';
    const titleText = (topic?.title || TOPIC_CATEGORY_META[cat].defaultTitle).trim();
    const region = (topic?.region || TOPIC_CATEGORY_META[cat].defaultRegion).trim();
    const notes = (topic?.notes || TOPIC_CATEGORY_META[cat].defaultNotes).trim();
    const kw = (mainKeyword || '').trim() || deriveTopicMainKeyword(topic);

    if (cat === 'foodspot') {
      return {
        summary: `네이버 검색 기준 '${kw}' 검색자는 단순 칭찬 후기보다 '주차 가능 여부', '웨이팅 피하는 시간대', '실패 없는 대표 메뉴 주문 조합', '식사 후 가기 좋은 인근 카페 동선'을 가장 많이 찾아봅니다. 방문 순서와 조합 노하우를 함께 담으면 블로그 체류시간과 저장 수가 크게 늘어납니다.`,
        hotKeywords: [
          { keyword: `${kw} 추천`, intent: '맛집 탐색', selected: true },
          { keyword: `${kw} 주차`, intent: '방문 정보', selected: true },
          { keyword: `${kw} 웨이팅 꿀팁`, intent: '방문 노하우', selected: true },
          { keyword: `${kw} 대표메뉴`, intent: '메뉴 비교', selected: true },
          { keyword: '점심 모임 식당', intent: '타겟 검색', selected: true },
          { keyword: '가족 외식 추천', intent: '타겟 검색', selected: true },
          { keyword: '인근 카페 코스', intent: '연계 동선', selected: true },
          { keyword: '내돈내산 솔직후기', intent: '신뢰 탐색', selected: false }
        ],
        recipe: {
          title: `처음 가도 실패 없는 '${kw}' 방문·주문 5단계 가이드`,
          meta: `${region || '방문 가이드'} · 추천 체류 약 1시간 30분 · 웨이팅 최소화 기준`,
          ingredients: [
            `핵심 체크: ${notes || '영업시간, 브레이크타임, 주차 지원 여부 사전 확인'}`,
            '추천 방문 시간: 평일 오전 11시 20분 이전 또는 주말 오픈 20분 전 도착',
            '예약 팁: 네이버 예약·캐치테이블 원격 줄서기 가능 여부 출발 전 체크',
            '추천 인원 구성: 2~4인 방문 시 대표 메뉴 + 사이드 1종 셰어 구성이 가장 알참'
          ],
          steps: [
            {
              title: '출발 전 브레이크타임·주차장 위치 먼저 확인하기',
              desc: '인기 맛집일수록 오후 3~5시 브레이크타임이나 재료 소진 마감이 잦습니다. 매장 전용 주차장 유무와 인근 공영주차장 도보 거리를 먼저 확인해 두면 도착해서 헤매지 않아요.'
            },
            {
              title: '웨이팅 피크 시간 피해서 스마트하게 입장하기',
              desc: '점심 피크(12:00~12:50)나 주말 저녁 6시 직후는 대기가 가장 깁니다. 20~30분만 일찍 움직이거나 테이블링 원격 대기를 걸어두면 대기 시간을 절반 이상 줄일 수 있어요.'
            },
            {
              title: '첫 방문이라면 시그니처 메인 + 곁들임 1종 조합 주문',
              desc: '메뉴판이 다양할수록 고민되기 마련인데, 첫 방문에는 가장 회전율이 높은 대표 메인 메뉴를 중심으로 고르는 것이 실패 확률이 가장 낮습니다. 자극적인 메뉴와 담백한 메뉴를 섞어 주문하면 마지막까지 질리지 않아요.'
            },
            {
              title: '기본 찬과 소스 조합으로 풍미 2배 즐기기',
              desc: '매장에서 직접 내어주는 장아찌, 쌈 채소, 특제 소스를 메인 요리에 곁들여 드셔보세요. 처음에는 본연의 맛 그대로 한 입, 두 번째부터는 곁들임 양념을 더해 먹으면 식감과 풍미가 훨씬 입체적으로 살아납니다.'
            },
            {
              title: '식사 후 영수증 주차 정산 & 인근 산책 코스 연계',
              desc: '계산 시 주차 등록(보통 1~2시간 무료 지원)을 꼭 챙기시고, 식사 직후 도보 5~10분 거리의 디저트 카페나 산책길로 이어가면 완벽한 반나절 코스가 완성됩니다.'
            }
          ],
          proTip: '주말이나 단체 가족 모임이라면 최소 하루 전 네이버 예약으로 룸·창가석 가능 여부를 확인하세요. 인기 메뉴는 오후 늦게 품절되는 경우가 많아 점심~이른 저녁 방문을 추천합니다.'
        },
        pairings: [
          {
            name: '① 식사 후 도보 5분 감성 디저트·로스터리 카페 코스',
            extraIngredients: ['핸드드립·라떼', '계절 디저트', '도보 5분 동선'],
            howTo: '든든한 식사 뒤 바로 이동하기 좋은 인근 조용한 카페를 미리 1~2곳 저장해 두세요. 식사 대기 중 미리 자리 분위기를 봐두면 이동 동선이 끊기지 않아 동행자 만족도가 훨씬 높아집니다.'
          },
          {
            name: '② 골목 편집숍·소품샵 가벼운 소화 산책 루트',
            extraIngredients: ['로컬 소품샵', '산책길', '포토스팟'],
            howTo: '배부르게 먹고 곧바로 차를 타기보다 주변 골목이나 공원 산책로를 20분 정도 천천히 걸어보세요. 계절별 풍경과 로컬 상점을 구경하다 보면 하루 나들이 만족도가 2배로 올라갑니다.'
          },
          {
            name: '③ 집에서도 이어가는 건강한 한 끼 & 포장 활용 팁',
            extraIngredients: ['반찬·국물 포장', '신선 집밥 식재료', '다음 날 아침 메뉴'],
            howTo: '맛있게 먹은 메뉴가 가족 생각날 때는 매장 포장 가능 여부를 확인해 보거나, 집에 돌아와 신선한 국내산 식재료로 비슷한 집밥 메뉴를 재현해 보세요. 외식의 즐거움이 일상의 건강한 밥상으로 이어집니다.'
          }
        ],
        storageTip: `방문 전 네이버 지도에서 최신 영업시간·휴무일·브레이크타임을 한 번 더 확인하세요. ${notes ? `특히 [${notes}] 항목은 방문 전 체크해 두시면 훨씬 여유롭게 식사하실 수 있습니다.` : '주차 지원 시간과 유아 의자 구비 여부도 미리 체크하시면 가족 외식이 한결 편해집니다.'}`,
        faqs: [
          {
            q: `${kw}, 아이와 함께 방문해도 괜찮을까요?`,
            a: '맵지 않은 담백한 메뉴나 정식 구성이 있는 곳이라면 아이와 함께 먹기 좋습니다. 유아 의자 구비 여부와 주차 접근성을 출발 전 네이버 플레이스에서 먼저 확인해 두시면 편리해요.'
          },
          {
            q: '웨이팅 없이 가장 여유롭게 식사할 수 있는 시간대는 언제인가요?',
            a: '평일은 오전 11시 20분 전후, 주말은 오픈 직후나 오후 2시 전후가 가장 쾌적합니다. 원격 줄서기 앱이나 네이버 예약을 활용하시면 현장 대기 시간을 크게 줄일 수 있어요.'
          }
        ]
      };
    }

    if (cat === 'travel') {
      const matchedCourse = window.RUAH_TRAVEL_COURSES?.findRegionalCourse(`${region} ${titleText} ${kw}`);
      let builtSteps;
      if (matchedCourse && Array.isArray(matchedCourse.steps) && matchedCourse.steps.length >= 2) {
        builtSteps = matchedCourse.steps.map(st => ({ ...st }));
        try { optimizeStepsByGeography(builtSteps, region || matchedCourse.region); } catch {}
      } else {
        builtSteps = [
          {
            placeName: (region || kw) + ' 가볼만한곳',
            title: '오전 10:00 · ' + (region || kw) + ' 대표 명소 산책 및 첫 일정 시작',
            desc: (region || kw) + '에서 가장 상징적이고 뷰가 아름다운 명소에 도착해 맑은 공기를 마시며 여유롭게 사진을 남깁니다.'
          },
          {
            placeName: (region || kw) + ' 맛집',
            title: '오후 12:30 · 동선상 가장 가까운 ' + (region || kw) + ' 현지인 점심 맛집',
            desc: '네이버 플레이스 후기 평점이 검증된 로컬 대표 식당에서 지역 특산 식재료로 정성껏 차려낸 든든한 점심을 즐깁니다.'
          },
          {
            placeName: (region || kw) + ' 액티비티',
            title: '오후 2:30 · 가족·연인과 함께 즐기는 ' + (region || kw) + ' 이색 체험 & 액티비티',
            desc: '지역 대표 체험·액티비티 명소에서 활기찬 시간을 보내며 특별한 추억을 만듭니다.'
          },
          {
            placeName: (region || kw) + ' 카페',
            title: '오후 4:30 · 풍경이 탁 트인 ' + (region || kw) + ' 시그니처 뷰 카페',
            desc: '자연 경관이 한눈에 들어오는 로컬 감성 카페에서 시그니처 음료와 디저트를 맛보며 여행의 여유를 충전합니다.'
          },
          {
            placeName: (region || kw) + ' 숙소',
            title: '오후 6:30 · 붉은 노을 포인트 감상 & 숙소 체크인',
            desc: '아름다운 일몰을 감상한 후 아늑한 숙소로 이동해 편안한 힐링의 밤을 보냅니다.'
          }
        ];
      }

      const spotKeywords = matchedCourse
        ? matchedCourse.steps.slice(0, 4).map(st => ({ keyword: st.placeName, intent: '실존 인기 스팟', selected: true }))
        : [];

      return {
        summary: matchedCourse
          ? `네이버 플레이스 후기·평점 상위 실존 명소(${matchedCourse.steps.map(s => s.placeName).join(' → ')})를 지리적 최단 직선 동선으로 연결했습니다. 동선 낭비 없는 시간순 가이드와 주차·맛집 팁을 함께 담으면 검색 상위노출과 저장 수가 크게 늘어납니다.`
          : `네이버 여행 검색에서 '${kw}' 키워드는 '시간순 효율 동선', '아이·부모님 동반 난이도', '주차장·입장료 정보', '실패 없는 현지인 맛집·카페'를 한 번에 정리한 글이 상위노출과 저장(스크랩) 비율이 가장 높습니다.`,
        hotKeywords: [
          { keyword: `${kw} 코스`, intent: '일정 탐색', selected: true },
          { keyword: `${kw} 맛집 추천`, intent: '맛집 탐색', selected: true },
          { keyword: `${kw} 가볼만한곳`, intent: '명소 탐색', selected: true },
          ...spotKeywords,
          { keyword: `${kw} 숙소 추천`, intent: '숙박 비교', selected: true },
          { keyword: '1박2일 가족여행', intent: '타겟 검색', selected: true }
        ].slice(0, 9),
        recipe: {
          title: `동선 낭비 없는 '${kw}' 시간순 알찬 5단계 추천 코스`,
          meta: `${region || matchedCourse?.region || '1박 2일 추천 일정'} · 네이버 플레이스 인기 검증 · 최단 직선 동선`,
          ingredients: [
            `핵심 코스: ${matchedCourse ? matchedCourse.steps.map(s => s.placeName).join(' → ') : (notes || '대표 명소, 현지인 맛집, 뷰 좋은 카페, 편한 주차 동선')}`,
            '추천 이동 수단: 자차 이용 시 공영주차장 사전 핀 저장 / 대중교통 시 핵심 거점 셔틀 확인',
            '필수 챙김물: 편한 운동화, 얇은 겉옷(바닷가·산간 바람 대비), 보조배터리, 텀블러',
            '예산 절약 팁: 지역 통합패스 및 네이버 사전 예매 할인 체크'
          ],
          steps: builtSteps,
          proTip: '하루에 5~6곳을 무리하게 채우기보다 오전 명소 1곳 + 점심 + 오후 휴식 스팟 1~2곳 정도로 여유를 두어야 아이·부모님과 함께하는 여행 만족도가 훨씬 높아집니다.'
        },
        pairings: [
          {
            name: '① 현지인 단골 향토 음식점 + 지역 전통시장 먹거리 조합',
            extraIngredients: ['지역 향토 메뉴', '시장 길거리 간식', '포장 특산물'],
            howTo: '관광지 한복판 프랜차이즈 대신 현지인들이 점심에 자주 찾는 노포나 전통시장 먹거리를 코스에 하나 꼭 넣어보세요. 여행의 기억은 결국 그 지역에서 먹은 따뜻한 한 끼로 오래 남습니다.'
          },
          {
            name: '② 비 오는 날·바람 강한 날 대비 실내 대안 스팟',
            extraIngredients: ['로컬 미술관·전시관', '대형 베이커리 카페', '실내 체험관'],
            howTo: '야외 일정만 잡아두면 갑작스러운 비나 강풍에 당황하기 쉽습니다. 메인 코스 반경 15분 내에 실내 전시관이나 쾌적한 대형 카페를 대안으로 1곳씩 메모해 두면 어떤 날씨에도 완벽한 여행이 돼요.'
          },
          {
            name: '③ 여행 후 집에서 즐기는 여운 가득한 집밥 한 끼',
            extraIngredients: ['지역 제철 식재료', '간편 밀키트·국물요리', '가족 식탁'],
            howTo: '즐겁게 다녀온 여행 다음 날은 장보기와 요리 준비가 번거롭기 마련이죠. 미리 냉장고에 산지직송 간편 식재료를 준비해 두면 여행 후에도 부담 없이 건강하고 든든한 집밥을 차릴 수 있습니다.'
          }
        ],
        storageTip: `성수기나 주말에는 인기 숙소와 체험 시설이 2~3주 전에 마감되므로 미리 예약해 두시는 것이 좋습니다. ${notes ? `출발 전 [${notes}] 동선을 네이버 지도에 즐겨찾기 폴더로 저장해 두면 현장 이동이 훨씬 매끄럽습니다.` : '네이버 지도에 가고 싶은 장소를 폴더별로 저장해 두면 길 찾기와 주차가 훨씬 편해집니다.'}`,
        faqs: [
          {
            q: `${kw}, 아이나 부모님과 함께 가기에도 무리가 없을까요?`,
            a: '도보 이동이 과하게 긴 언덕 위주 코스보다 평지 산책로와 차량 접근성이 좋은 스팟 위주로 묶어 구성했습니다. 중간에 카페 휴식 시간을 넉넉히 넣으면 전 연령대가 편안하게 즐길 수 있어요.'
          },
          {
            q: '당일치기와 1박 2일 중 어떤 일정이 더 좋을까요?',
            a: '핵심 명소 2~3곳과 맛집만 빠르게 둘러보신다면 당일치기도 가능하지만, 일몰 풍경과 다음 날 오전 로컬 시장까지 여유롭게 느끼시려면 1박 2일 일정을 가장 추천합니다.'
          }
        ]
      };
    }

    // health / lifestyle / free
    const meta = TOPIC_CATEGORY_META[cat] || TOPIC_CATEGORY_META.health;
    return {
      summary: `네이버 검색 트렌드 기준 '${kw}' 주제는 '핵심 요약 체크리스트', '바로 따라 할 수 있는 5단계 실천법', '함께 활용하면 효과 2배 시너지 조합', '자주 묻는 질문'까지 한 편에 정리했을 때 검색 상위노출과 블로그 이웃 유입이 가장 높습니다.`,
      hotKeywords: [
        { keyword: `${kw} 추천`, intent: '정보 탐색', selected: true },
        { keyword: `${kw} 방법`, intent: '실천 가이드', selected: true },
        { keyword: `${kw} 꿀팁`, intent: '노하우', selected: true },
        { keyword: `${kw} 정리`, intent: '핵심 요약', selected: true },
        { keyword: '건강한 식습관', intent: '라이프스타일', selected: true },
        { keyword: '주부 살림 노하우', intent: '타겟 검색', selected: true },
        { keyword: '가족 건강 관리', intent: '타겟 검색', selected: true },
        { keyword: '일상 생활 꿀팁', intent: '정보 탐색', selected: false }
      ],
      recipe: {
        title: `오늘부터 바로 실천하는 '${kw}' 핵심 5단계 가이드`,
        meta: `${region || meta.name} · 초보자도 5분 안에 이해하는 실전 핵심 정리`,
        ingredients: [
          `핵심 포인트: ${notes || '기본 원칙 이해, 실패 줄이는 기준, 일상 루틴화'}`,
          '권장 주기: 처음부터 무리하지 말고 주 2~3회 작은 습관부터 시작',
          '체크 기준: 성분·원산지·보관 환경 등 눈에 보이는 기본 원칙 먼저 점검'
        ],
        steps: [
          {
            title: '가장 먼저 점검해야 할 기본 기준 세우기',
            desc: '정보가 많을수록 어디서부터 시작할지 막막해집니다. 먼저 우리 집 생활 패턴과 가족 식탁에 꼭 필요한 핵심 기준 2~3가지를 정해두면 불필요한 시행착오를 크게 줄일 수 있어요.'
          },
          {
            title: '좋은 선택을 가르는 핵심 포인트 확인하기',
            desc: '겉모습이나 가격만 보지 말고 원산지, 신선도, 위생 인증, 실제 활용 빈도를 꼼꼼히 따져보세요. 기본이 탄탄한 선택을 할수록 만족도와 지속력이 훨씬 오래갑니다.'
          },
          {
            title: '부담 없이 매일 이어가는 실전 적용 순서',
            desc: '한 번에 완벽하게 바꾸려 하면 금방 지치기 쉽습니다. 오늘 당장 5분 안에 해볼 수 있는 가장 쉬운 단계부터 적용해 몸에 익히는 것이 오래가는 비결이에요.'
          },
          {
            title: '효율을 2배 높여주는 소소한 디테일 챙기기',
            desc: '작은 온도 차이, 보관 용기 선택, 섭취 타이밍처럼 사소해 보이는 디테일이 실제 결과에서는 큰 차이를 만듭니다. 체크리스트를 저장해 두고 필요할 때마다 꺼내 보세요.'
          },
          {
            title: '일주일 루틴으로 정착시켜 꾸준히 효과 느끼기',
            desc: '일주일에 한 번만 점검 루틴을 만들어 두면 식비와 시간은 줄어들고 가족의 건강한 일상 만족도는 눈에 띄게 높아집니다.'
          }
        ],
        proTip: '처음부터 모든 항목을 다 바꾸려 하기보다, 오늘 글에서 가장 마음에 와닿은 1~2가지 팁부터 당장 실행해 보시면 변화를 가장 빠르게 체감하실 수 있습니다.'
      },
      pairings: [
        {
          name: '① 제철 식재료와 함께 챙기는 균형 잡힌 집밥 루틴',
          extraIngredients: ['제철 채소·과일', '국내산 곡물', '단백질 반찬'],
          howTo: '생활·건강 관리의 기본은 결국 매일 먹는 식탁에서 시작됩니다. 제철 원재료와 신선한 기본 식재료를 곁들이면 따로 거창하게 챙기지 않아도 자연스럽게 컨디션이 좋아져요.'
        },
        {
          name: '② 바쁜 평일을 구해주는 주말 15분 미리 준비 조합',
          extraIngredients: ['1회분 소분 용기', '기본 육수·밑반찬', '냉장 정리 라벨'],
          howTo: '주말에 15분만 투자해 식재료를 1회분씩 소분해 두면 평일 저녁 준비 시간이 절반으로 줄어듭니다. 식재료 버리는 일도 사라져 자연스럽게 식비 절약까지 따라와요.'
        },
        {
          name: '③ 온 가족이 함께 즐기는 부담 없는 일상 응용 팁',
          extraIngredients: ['아이 맞춤형 간 조절', '간단 간식 활용', '가족 공유 메모'],
          howTo: '혼자만 지키기보다 아이와 가족 모두가 맛있고 편하게 동참할 수 있도록 난이도를 낮춰 적용해 보세요. 온 가족이 좋아하는 메뉴나 습관으로 연결하면 꾸준히 이어가기 훨씬 쉬워집니다.'
        }
      ],
      storageTip: `오늘 정리해 드린 '${kw}' 핵심 가이드는 필요할 때 바로 찾아보실 수 있도록 블로그 스크랩이나 저장을 해두시면 유용합니다. ${notes ? `특히 [${notes}] 부분은 꼭 기억해 두세요.` : ''}`,
      faqs: [
        {
          q: `${kw}, 처음 시작하는 초보자도 어렵지 않게 따라 할 수 있을까요?`,
          a: '네, 복잡한 준비 없이 집에서 바로 적용할 수 있는 5단계 순서로 정리했습니다. 우선 1~2단계부터 가볍게 시작해 보시는 것을 추천드려요.'
        },
        {
          q: '가장 효과가 빨리 느껴지는 핵심 포인트는 무엇인가요?',
          a: '기준을 정해두고 불필요한 시행착오를 줄이는 것과, 함께 활용하면 좋은 조합을 일상 루틴에 자연스럽게 붙이는 것이 가장 큰 차이를 만듭니다.'
        }
      ]
    };
  }

  function generateTopicBlogPost(topic, style, mainKeyword, subKeywords, trendData) {
    const cat = topic?.category || 'foodspot';
    const meta = TOPIC_CATEGORY_META[cat] || TOPIC_CATEGORY_META.foodspot;
    const titleText = (topic?.title || meta.defaultTitle).trim();
    const region = (topic?.region || meta.defaultRegion).trim();
    const kw = (mainKeyword || '').trim() || deriveTopicMainKeyword(topic);
    const rawNotes = (topic?.notes || meta.defaultNotes).trim();
    const isStaleGangneungNote = /안목해변|경포대/.test(rawNotes) && !/강릉/.test(region + ' ' + kw);
    const notes = isStaleGangneungNote ? '대표 명소, 현지인 맛집, 뷰 좋은 카페, 주차·동선 꿀팁' : rawNotes;
    const intel = buildTopicBuiltInIntel(topic, kw);

    const allTrends = trendData?.hotKeywords || intel.hotKeywords || [];
    const selectedTrends = allTrends.filter(k => k.selected).map(k => k.keyword);
    const activeTrendList = selectedTrends.length ? selectedTrends : intel.hotKeywords.slice(0, 6).map(k => k.keyword);
    const tk1 = activeTrendList[0] || `${kw} 추천`;
    const tk2 = activeTrendList[1] || `${kw} 꿀팁`;
    const tk3 = activeTrendList[2] || `${kw} 총정리`;

    const titleCandidates = [
      {
        tag: '검색 유입·총정리형',
        title: `${kw}, 처음 가도 실패 없는 5단계 가이드와 추천 조합 총정리`
      },
      {
        tag: '공감·실사용 후기형',
        title: `${kw} 직접 정리한 솔직 추천! ${titleText} 핵심 꿀팁 모음`
      },
      {
        tag: '실속·체크리스트형',
        title: `${kw} 출발 전 꼭 알아둘 3가지 기준 (${meta.name} 완벽 정리)`
      }
    ];
    const chosenTitle = style === 'recipe'
      ? titleCandidates[0].title
      : style === 'story'
        ? titleCandidates[2].title
        : titleCandidates[1].title;

    const tagSet = new Set([
      kw.replace(/\s+/g, ''),
      meta.name.replace(/[·\s]+/g, ''),
      ...activeTrendList.map(t => t.replace(/\s+/g, '')),
      ...(subKeywords || []).map(t => String(t).replace(/^#|\s+/g, '')),
      '밥상충전소매거진',
      '정보공유'
    ]);
    const hashtags = [...tagSet].filter(Boolean).slice(0, 14);

    const intro = `요즘 네이버에서 ${josa(tk1, '이나', '나')} ${tk2} 찾아보시는 분들 정말 많으시죠? 막상 검색해 보면 광고성 글이 너무 많아서 진짜 필요한 핵심 정보만 한눈에 정리된 글을 찾기가 쉽지 않더라고요.\n\n그래서 오늘은 ${region ? `${region} 기준으로 ` : ''}${josa(titleText, '을', '를')} 준비하시는 분들께 바로 도움이 되도록 핵심 선정 기준부터 5단계 추천 가이드, 함께 즐기면 만족도가 2배 높아지는 조합 노하우, 그리고 ${tk3}까지 꼼꼼하게 정리해 드릴게요!`;

    const sec1 = {
      heading: `1. ${kw}, 실패 없이 선택하기 위해 꼭 봐야 할 3가지 기준`,
      body: `시간과 비용을 들여 움직이거나 가족을 위해 준비할 때는 첫 선택 기준이 무엇보다 중요합니다. ${notes ? `특히 이번 주제에서는 [${notes}] 같은 실전 포인트를 최우선으로 꼼꼼히 따져보았어요.` : `실제 이용자 만족도가 높은 핵심 포인트와 재방문·재활용 가치가 높은 기준을 중심으로 정리했습니다.`}\n\n단순히 유명하다는 이유만으로 고르기보다 접근성, 실제 만족도, 동행자나 가족 모두가 편하게 즐길 수 있는 구성인지까지 확인하시면 ${kw} 만족도가 훨씬 높아집니다.`
    };

    const sec2 = {
      heading: `2. 직접 정리해 본 ${titleText} 핵심 매력과 디테일`,
      body: `${kw} 관련 후기와 최신 트렌드를 살펴보면, 겉으로 보이는 분위기만큼이나 세세한 이용 편의성과 퀄리티가 재방문 여부를 결정짓는 경우가 많습니다.\n\n${region ? `${region} 특성을 고려해 ` : ''}동선과 시간 낭비를 줄이면서도 알차게 즐길 수 있는 핵심 포인트만 골라 담았으니, 아래 5단계 가이드와 추천 조합을 그대로 저장해 두고 활용해 보세요.`
    };

    const outro = topic?.includeBrandCta
      ? `오늘 정리해 드린 ${kw} 핵심 가이드와 추천 조합이 즐겁고 알찬 하루를 준비하는 데 도움이 되셨길 바라요. 외출·여행을 다녀온 뒤 집에서도 건강하고 든든한 한 끼가 생각나실 때는, 아래 밥상충전소 자사몰에서 산지직송 신선 식재료도 함께 구경해 보세요!`
      : `오늘 정리해 드린 ${kw} 핵심 가이드와 추천 조합이 도움이 되셨길 바랍니다. 유용하셨다면 공감과 저장해 두시고, 다음에도 알찬 ${meta.name} 정보로 찾아올게요!`;

    return {
      categoryLabel: `밥상충전소 매거진 · ${meta.name}`,
      title: chosenTitle,
      titleCandidates,
      intro,
      captions: [
        `${titleText} — 핵심 포인트가 한눈에 들어오는 대표 장면`,
        `직접 챙겨두면 만족도가 확 달라지는 ${kw} 디테일 체크`,
        `처음이어도 헤매지 않는 ${kw} 5단계 추천 가이드`,
        `함께 즐기면 만족도가 2배 높아지는 추천 조합 노하우`,
        `출발·실천 전 꼭 확인해야 할 핵심 이용 꿀팁`
      ],
      sections: [sec1, sec2],
      recipe: JSON.parse(JSON.stringify(intel.recipe)),
      pairings: JSON.parse(JSON.stringify(intel.pairings)),
      storageTip: intel.storageTip,
      faqs: JSON.parse(JSON.stringify(intel.faqs)),
      outro,
      hashtags
    };
  }

  function buildActiveBuiltInIntel() {
    if (state.sourceMode === 'topic') {
      return buildTopicBuiltInIntel(state.topic, state.mainKeyword);
    }
    return buildBuiltInTrendIntel(state.product, state.mainKeyword);
  }

  function generateActiveBlogPost() {
    if (state.sourceMode === 'topic') {
      return generateTopicBlogPost(state.topic, state.style, state.mainKeyword, state.subKeywords, state.trendData);
    }
    return generateBlogPost(state.product, state.style, state.mainKeyword, state.subKeywords, state.trendData);
  }

  /* ── Free Real-Time Naver + Google + Wikipedia Web Search Fallback ── */
  function fetchJsonp(url, callbackParam = 'callback', timeoutMs = 4500) {
    return new Promise((resolve, reject) => {
      const cbName = '__ruahJsonp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      const script = document.createElement('script');
      let settled = false;
      const cleanup = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[cbName]; } catch { window[cbName] = undefined; }
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('JSONP timeout'));
      }, timeoutMs);

      window[cbName] = (data) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve(data);
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error('JSONP load error'));
      };

      const sep = url.includes('?') ? '&' : '?';
      script.src = url + sep + encodeURIComponent(callbackParam) + '=' + encodeURIComponent(cbName);
      document.head.appendChild(script);
    });
  }

  function classifyLiveKeywordIntent(kw, isTopic, topicCat) {
    const s = String(kw || '');
    if (/(코스|동선|일정|순서|지도|당일|1박|2박|루트|가볼만한)/.test(s)) return '일정·동선';
    if (/(맛집|식당|음식|먹거리|장어|짬뽕|갈비|회|카페|디저트|빵|커피)/.test(s)) return '맛집·카페';
    if (/(숙소|펜션|호텔|리조트|풀빌라|글램핑|캠핑)/.test(s)) return '숙소·휴식';
    if (/(주차|웨이팅|예약|입장료|가격|시간|위치|가는법)/.test(s)) return '방문 정보';
    if (/(레시피|요리|만들기|삶기|굽기|조리|양념)/.test(s)) return '레시피 검색';
    if (/(보관|손질|유통기한|냉동|세척)/.test(s)) return '보관·손질';
    if (/(추천|베스트|순위|리스트|평점|후기|꿀팁)/.test(s)) return isTopic ? '인기 탐색' : '구매 비교';
    if (topicCat === 'travel') return '여행 탐색';
    if (topicCat === 'foodspot') return '맛집 탐색';
    return '인기 검색';
  }

  async function runFreeLiveWebSearchFallback(mainKeyword, product) {
    const isTopic = state.sourceMode === 'topic';
    const topicCat = state.topic?.category || 'foodspot';
    const region = isTopic ? (state.topic?.region || '').trim() : '';
    const baseKw = (mainKeyword || (isTopic ? state.topic?.title : product?.productName) || '').trim();
    if (!baseKw) throw new Error('검색할 키워드가 비어 있습니다.');

    const seeds = [baseKw];
    if (isTopic && topicCat === 'travel') {
      const r = region || baseKw.split(/\s+/)[0] || baseKw;
      if (!seeds.includes(`${r} 여행코스`)) seeds.push(`${r} 여행코스`);
      if (!seeds.includes(`${r} 맛집`)) seeds.push(`${r} 맛집`);
    } else if (isTopic && topicCat === 'foodspot') {
      if (!seeds.includes(`${baseKw} 메뉴`)) seeds.push(`${baseKw} 메뉴`);
      if (!seeds.includes(`${baseKw} 주차`)) seeds.push(`${baseKw} 주차`);
    } else if (!isTopic) {
      if (!seeds.includes(`${baseKw} 레시피`)) seeds.push(`${baseKw} 레시피`);
      if (!seeds.includes(`${baseKw} 추천`)) seeds.push(`${baseKw} 추천`);
    } else {
      if (!seeds.includes(`${baseKw} 추천`)) seeds.push(`${baseKw} 추천`);
    }

    const noiseRe = /(디시|더쿠|클리앙|뽐뿌|인벤|펨코|나무위키|위키백과|사건|논란|사고|살인|도박|토토|무료보기|다시보기|torrent|웹툰)/i;
    const rawKeywords = [];

    const naverPromises = seeds.map(q =>
      fetchJsonp(
        `https://ac.search.naver.com/nx/ac?q=${encodeURIComponent(q)}&con=1&frm=nv&ans=2&r_format=json&r_enc=UTF-8&r_unicode=0&t_koreng=1&run=2&rev=4&q_enc=UTF-8&st=100`,
        '_callback',
        4000
      )
        .then(data => {
          const list = Array.isArray(data?.items?.[0]) ? data.items[0] : [];
          return list.map(row => (Array.isArray(row) ? String(row[0] || '') : '')).filter(Boolean);
        })
        .catch(() => [])
    );

    const googlePromises = seeds.slice(0, 2).map(q =>
      fetchJsonp(
        `https://suggestqueries.google.com/complete/search?client=chrome&hl=ko&gl=kr&q=${encodeURIComponent(q)}`,
        'callback',
        4000
      )
        .then(data => (Array.isArray(data?.[1]) ? data[1].map(String) : []))
        .catch(() => [])
    );

    const wikiPromise = fetch(
      `https://ko.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(region || baseKw)}&utf8=&format=json&origin=*&srlimit=4`
    )
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        const hits = Array.isArray(data?.query?.search) ? data.query.search : [];
        return hits.map(h => ({
          title: `[위키백과] ${h.title}`,
          url: 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(String(h.title || '').replace(/\s+/g, '_'))
        }));
      })
      .catch(() => []);

    const [naverSets, googleSets, wikiSources] = await Promise.all([
      Promise.all(naverPromises),
      Promise.all(googlePromises),
      wikiPromise
    ]);

    for (const arr of [...naverSets, ...googleSets]) {
      for (const item of arr) {
        const cleaned = String(item || '').replace(/\s+/g, ' ').trim();
        if (!cleaned || cleaned.length < 2 || cleaned.length > 26) continue;
        if (noiseRe.test(cleaned)) continue;
        rawKeywords.push(cleaned);
      }
    }

    const dedup = [];
    const seenCompact = new Set([baseKw.replace(/\s+/g, '').toLowerCase()]);
    for (const kw of rawKeywords) {
      const compact = kw.replace(/\s+/g, '').toLowerCase();
      if (seenCompact.has(compact)) continue;
      seenCompact.add(compact);
      dedup.push(kw);
      if (dedup.length >= 10) break;
    }

    if (!dedup.length) {
      throw new Error('실시간 자동완성 키워드를 가져오지 못했습니다.');
    }

    const hotKeywords = dedup.map((kw, idx) => ({
      keyword: kw,
      intent: classifyLiveKeywordIntent(kw, isTopic, topicCat),
      selected: idx < 7
    }));

    const top3 = hotKeywords.slice(0, 3).map(k => `'${k.keyword}'`).join(', ');
    const summary = `네이버·구글 실시간 자동완성 웹서치 결과, '${baseKw}' 검색자는 ${top3} 키워드를 가장 많이 함께 찾고 있습니다. 상위 검색 키워드를 본문 소제목과 해시태그에 자연스럽게 배치하면 블로그 검색 유입이 크게 높아집니다.`;

    const sources = [
      { title: `네이버 실시간 검색: ${baseKw}`, url: `https://search.naver.com/search.naver?where=blog&query=${encodeURIComponent(baseKw)}` },
      ...wikiSources.slice(0, 3)
    ];

    const titleCandidates = isTopic
      ? [
          { tag: '실시간 검색·총정리형', title: `${baseKw} 완벽 정리! ${hotKeywords[0]?.keyword || '추천 코스'}부터 ${hotKeywords[1]?.keyword || '꿀팁'}까지` },
          { tag: '공감·실사용 후기형', title: `직접 다녀온 ${baseKw} 솔직 코스 (${hotKeywords[0]?.keyword || '동선'} 핵심 정리)` },
          { tag: '실속·체크리스트형', title: `${baseKw} 출발 전 필수 체크! ${hotKeywords[2]?.keyword || '주차·동선'} 꿀팁 모음` }
        ]
      : [
          { tag: '실시간 검색·레시피형', title: `${baseKw} 완벽 활용법! ${hotKeywords[0]?.keyword || '황금 레시피'} 총정리` },
          { tag: '실사용 후기·공감형', title: `집밥이 달라지는 ${baseKw} 솔직 후기와 ${hotKeywords[1]?.keyword || '꿀조합'}` },
          { tag: '선별기준·가성비형', title: `${baseKw} 고르는 법부터 ${hotKeywords[2]?.keyword || '보관 꿀팁'}까지 한눈에` }
        ];

    return {
      summary,
      hotKeywords,
      titleCandidates,
      sources,
      grounded: true,
      engineLabel: '네이버·구글 무료 실시간 웹서치',
      updatedAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
    };
  }

  /* ── Live Web Search & Naver Trend Keyword Analysis ──────── */
  async function runLiveTrendResearch(apiKey, product, mainKeyword) {
    const isTopic = state.sourceMode === 'topic';
    const topicCat = state.topic?.category || 'foodspot';
    const topicMeta = TOPIC_CATEGORY_META[topicCat] || TOPIC_CATEGORY_META.foodspot;

    const now = new Date();
    const currentDateStr = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`;
    const currentMonthStr = `${now.getFullYear()}년 ${now.getMonth() + 1}월`;

    const topicSearchFocus = topicCat === 'foodspot'
      ? `[맛집 실시간 트렌드 및 최신 정보 수집]
1. 해당 맛집/상호명의 '실제 대표 시그니처 메뉴명 & 가격', '시그니처 메뉴의 맛과 식감 디테일'
2. '매장 인테리어 분위기, 웨이팅 시간대(캐치테이블/원격줄서기), 브레이크타임'
3. '주차 가능 여부(전용주차장 또는 인근 공영주차장 도보 거리)'
4. '방문객들이 극찬한 곁들임 찬/소스/꿀조합 및 식사 후 연계하기 좋은 인근 디저트 카페'`
      : topicCat === 'travel'
        ? `[국내여행 실시간 최신 축제/이벤트/코스 수집 - 기준: ${currentDateStr}]
1. 검색된 지역(${state.topic.region || state.topic.title})의 [${currentMonthStr} 전후 최신 축제·문화 행사·팝업·야시장·꽃축제·계절 이벤트]
2. 실제 당일치기 또는 1박 2일 알짜배기 시간대별 여행 동선(오전 명소 ➜ 점심 로컬 맛집 ➜ 오후 축제/체험 ➜ 감성 카페 ➜ 일몰/야경 스팟)
3. 각 명소별 입장료, 주차 요금 및 주차 꿀팁, 아이·부모님 동반 시 이동 편의성
4. 현지 주민들이 추천하는 찐 로컬 맛집과 꼭 먹어야 할 지역 특산 먹거리`
        : `[생활/건강/정보 실시간 수집]: 실생활에 즉시 적용 가능한 체크리스트와 꿀팁`;

    const prompt = isTopic
      ? [
          '당신은 한국 네이버 블로그·네이버 데이터랩·네이버 스마트블록 SEO 전문 리서처입니다.',
          `Google 검색을 활용해 아래 '${topicMeta.name}' 주제와 관련해 한국 사람들이 네이버에서 실제로 많이 검색하는 인기 키워드, 롱테일 검색어, 최신 축제/행사, 방문/실천 꿀팁 검색어를 조사하세요.`,
          `현재 기준 날짜: ${currentDateStr}`,
          `주제 카테고리: ${topicMeta.name}`,
          `주제/식당명/여행지: ${state.topic.title}`,
          `대표 키워드: ${mainKeyword}`,
          `지역/타겟: ${state.topic.region || ''}`,
          `핵심 포인트: ${state.topic.notes || ''}`,
          '',
          topicSearchFocus,
          '',
          '목표: 네이버 검색 상위노출(블로그·스마트블록·클립/숏폼)로 블로그 방문자를 극대화하는 유입형 키워드 발굴.',
          '반드시 코드블록 없이 아래 순수 JSON 스키마로만 응답하세요:',
          '{',
          '  "summary": "현재 네이버/웹 검색 트렌드 요약, 최신 축제/맛집 포인트 및 상위노출 공략 포인트 (한국어 2~3문장)",',
          '  "hotKeywords": [',
          '    {"keyword": "인기 검색어 1 (실제 네이버 검색어 형태)", "intent": "맛집 탐색|일정 탐색|방문 정보|꿀팁 검색|연계 동선|타겟 검색"},',
          '    {"keyword": "인기 검색어 2", "intent": "방문 정보"}',
          '  ],',
          '  "titleCandidates": [',
          '    {"tag": "검색 유입·총정리형", "title": "대표 키워드를 앞 18자 이내에 배치한 클릭률 높은 제목"},',
          '    {"tag": "공감·실사용 후기형", "title": "공감과 신뢰를 주는 후기형 제목"},',
          '    {"tag": "실속·체크리스트형", "title": "저장·스크랩을 부르는 정보형 제목"}',
          '  ]',
          '}',
          'hotKeywords는 반드시 8~10개를 서로 겹치지 않게 제시하세요.'
        ].join('\n')
      : [
          '당신은 한국 네이버 블로그·네이버 데이터랩·네이버 쇼핑 SEO 전문 리서처입니다.',
          'Google 검색을 활용해 아래 상품과 관련해 한국 소비자들이 네이버에서 실제로 많이 검색하는 인기 키워드, 레시피 검색어, 구매 비교 검색어, 보관·손질 롱테일 키워드를 조사하세요.',
          product.productBrand ? `브랜드 / 제조사: ${product.productBrand}` : '',
          product.labelInfo?.ingredients ? `실제 원재료: ${product.labelInfo.ingredients}` : '',
          `상품명: ${product.productName}`,
          `대표 키워드: ${mainKeyword}`,
          `카테고리: ${product.category || ''}`,
          `핵심 특징: ${product.notes || ''} ${(product.checkpoints || []).map(c => c.title).join(', ')}`,
          '',
          '목표: 네이버 검색 상위노출(블로그·스마트블록·클립/숏폼) 및 자사몰 구매 전환율 극대화.',
          '반드시 코드블록 없이 아래 순수 JSON 스키마로만 응답하세요:',
          '{',
          '  "summary": "현재 네이버/웹 검색 트렌드 요약 및 상위노출 공략 포인트 (한국어 2~3문장)",',
          '  "hotKeywords": [',
          '    {"keyword": "인기 검색어 1 (실제 네이버 검색어 형태)", "intent": "레시피 검색|구매 비교|조리 노하우|보관·손질|육아·가족|응용 레시피"},',
          '    {"keyword": "인기 검색어 2", "intent": "구매 비교"}',
          '  ],',
          '  "titleCandidates": [',
          '    {"tag": "레시피·검색 유입형", "title": "대표 키워드를 앞 18자 이내에 배치한 클릭률 높은 제목"},',
          '    {"tag": "실사용 후기·공감형", "title": "공감과 신뢰를 주는 후기형 제목"},',
          '    {"tag": "선별기준·가성비형", "title": "구매 전환을 높이는 정보·비교형 제목"}',
          '  ]',
          '}',
          'hotKeywords는 반드시 8~10개를 서로 겹치지 않게 제시하세요.'
        ].join('\n');

    const { parsed, sources, grounded } = await callGeminiJsonWithSearch(apiKey, prompt, true);
    const hotKeywords = (Array.isArray(parsed.hotKeywords) ? parsed.hotKeywords : [])
      .filter(item => item && item.keyword)
      .slice(0, 10)
      .map((item, idx) => ({
        keyword: String(item.keyword).trim(),
        intent: String(item.intent || '인기 검색').trim(),
        selected: idx < 7
      }));

    if (!hotKeywords.length) throw new Error('인기 키워드 결과를 얻지 못했습니다.');

    return {
      summary: parsed.summary || '실시간 웹서치 결과를 바탕으로 인기 검색 키워드를 추출했습니다.',
      hotKeywords,
      titleCandidates: Array.isArray(parsed.titleCandidates) ? sanitizeTitleCandidates(parsed.titleCandidates.slice(0, 3)) : null,
      sources: sources.slice(0, 6),
      grounded,
      updatedAt: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
    };
  }

  /* ── Live Gemini Long-Form SEO Blog Generator ────────────── */
  async function callGeminiBlogGenerator(apiKey, product, style, mainKeyword, subKeywords, trendData) {
    const isTopic = state.sourceMode === 'topic';
    const topicCat = state.topic?.category || 'foodspot';
    const topicMeta = TOPIC_CATEGORY_META[topicCat] || TOPIC_CATEGORY_META.foodspot;
    const selectedTrends = (trendData?.hotKeywords || [])
      .filter(k => k.selected)
      .map(k => k.keyword);
    const fallback = generateActiveBlogPost();

    const now = new Date();
    const currentDateStr = `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`;
    const currentMonthStr = `${now.getFullYear()}년 ${now.getMonth() + 1}월`;

    const isTravel = topicCat === 'travel';
    const isFood = topicCat === 'foodspot';
    const targetRegion = (state.topic.region || state.topic.title || '').trim();

    const topicSearchFocus = isFood
      ? `네이버 플레이스/블로그 실제 맛집 정밀 탐색:
1. 해당 맛집/상호명의 '실제 대표 시그니처 메뉴명 & 가격', '시그니처 메뉴의 맛과 식감 디테일'
2. '매장 인테리어 분위기, 웨이팅 시간대(캐치테이블/원격줄서기), 브레이크타임'
3. '주차 가능 여부(전용주차장 또는 인근 공영주차장 도보 거리)'
4. '방문객들이 극찬한 곁들임 찬/소스/꿀조합 및 식사 후 연계하기 좋은 인근 디저트 카페'`
      : isTravel
        ? `[국내여행 실시간 검증 & 네이버 플레이스 고평점 동선 기획 - 기준: ${currentDateStr}]
1. 대상 지역: [${targetRegion}] (※ 주의: 다른 인근 시/군 지역명 절대 혼입 금지. 오직 ${targetRegion} 지역만 집중!)
2. [단일 실존 업체 핀 지정 원칙]:
   - 액티비티, 식당, 카페, 숙소 등 모든 코스는 "아무 데나 골라가세요" 식의 모호한 복수 나열을 절대 금지합니다!
   - 네이버 플레이스 방문자 후기가 가장 많고 평점이 검증된 '딱 하나의 단일 실제 상호명/명소명(예: 강화씨사이드리조트 루지, 원조 갯벌장어구이, 조양방직 등)'을 콕 집어 확정 핀으로 추천하세요.
3. [지리적 순차 최단 동선(원웨이) 엄수]:
   - 마니산 갔다가 바닷가 갔다가 다시 산으로 돌아가는 갈팡질팡 낭비 동선 절대 금지!
   - 코스 1 ➜ 코스 2 ➜ 코스 3 ➜ 코스 4 ➜ 코스 5로 이어지는 진행 방향이 북부에서 남부(또는 입구에서 출구/해변)로 자연스럽게 이어지도록, 이동 경로 상 가장 가까운 인근 스팟들을 순서대로 배치하세요 (차량 10~15분 이내 연속 동선).
4. [${currentMonthStr} 전후 최신 축제·문화 행사·팝업·야시장·계절 이벤트]
5. 코스 구성 (★지리적 최단 원웨이 순서 최우선! 역주행 절대 금지):
   - 절대 "남쪽 액티비티 갔다가 북쪽 카페로 되돌아 올라가고 다시 남쪽 해변으로 내려가는" 식의 왕복 낭비 동선 금지! (예: 강화씨사이드리조트 → 조양방직 → 동막해변 금지! 반드시 북쪽 조양방직 → 중부 점심/명소 → 남쪽 강화씨사이드리조트 → 남단 동막해변 순으로 한 방향으로만 이동!)
   - 코스 1 (출발): 북부/진입로 첫 핵심 명소 또는 감성 카페 (예: 조양방직 등)
   - 코스 2 (경유1): 코스 1에서 차로 10~15분 이동 방향에 위치한 네이버 플레이스 1위 로컬 점심 맛집 (단일 실존 상호명 1곳)
   - 코스 3 (경유2): 코스 2에서 다음 목적지로 향하는 길목 최단거리 명소 또는 감성 카페
   - 코스 4 (경유3): 코스 3에서 차로 5~15분 거리의 네이버 최고평점 액티비티 체험 또는 해안 명소 (단일 실존 업체명 1곳)
   - 코스 5 (도착): 최종 남단/해변 일몰 명소 및 인근 만족도 1위 숙소 체크인 (단일 실존 상호명 1곳)`
        : `네이버 생활/건강/정보 기준: 실생활에 즉시 적용 가능한 체크리스트와 꿀팁`;

    const prompt = isTopic
      ? [
          '당신은 네이버 상위 0.1% 파워블로거이자 여행·맛집 전문 여행 작가/인플루언서입니다.',
          `목적: '${topicMeta.name}' 주제의 생생하고 전문적인 내돈내산 스타일 롱폼 블로그 글을 작성해 네이버 검색(스마트블록, 뷰탭) 상위노출과 높은 체류시간/저장(스크랩)을 달성합니다.`,
          `현재 기준 날짜: ${currentDateStr}`,
          '',
          '[독립 주제 정보]',
          `- 주제 카테고리: ${topicMeta.name}`,
          `- 주제/식당명/여행지: ${state.topic.title}`,
          `- 지역/타겟 독자: ${state.topic.region || '미입력'}`,
          `- 필수 반영 포인트: ${state.topic.notes || '미입력'}`,
          `- 대표 SEO 키워드: ${mainKeyword}`,
          `- 반드시 자연스럽게 녹여낼 네이버 인기/트렌드 키워드: ${selectedTrends.join(', ') || (subKeywords || []).join(', ')}`,
          `- 하단 브랜드 소프트 연결: ${state.topic.includeBrandCta ? '마무리(outro)에 광고 티 없이 자연스럽게 "즐거운 외출 후 집에서도 건강하고 든든한 한 끼가 생각날 땐 밥상충전소" 한 문장만 부드럽게 연결' : '브랜드 홍보 언급 없이 100% 순수 정보성 마무리'}`,
          '',
          '[실시간 웹서치 중점 조사 내용]',
          topicSearchFocus,
          '',
          '[파워블로거 100% 준수 작성 규칙]',
          '1. 딱딱한 가이드나 설명서 어조("~에 대해 알아보겠습니다", "1단계, 2단계")는 절대 금지! 진짜 내가 직접 그 지역/식당에 다녀와서 친구나 이웃에게 생생하게 들려주는 다정하고 신뢰감 넘치는 한국어 해요체 블로그 문체로 작성하세요.',
          isTravel
            ? `2. 국내여행 글 작성 시 (★파워블로거 핵심 원칙):
   - [단일 실존 업체 콕 집어 지정 (★가상 상호명 절대 금지)]:
     * 네이버 플레이스에서 방문자 후기가 가장 많고 평점이 검증된 '실존하는 단 하나의 정식 등록 상호명'(예: 강화씨사이드리조트, 조양방직, 전등사, 강화더리미장어마을 등)을 명확히 확정 지정하세요.
     * "다양한 맛집들이 있으니 골라보세요" 같은 무책임한 표현 절대 금지!
     * [환각·합성 상호명 절대 금지]: "국화저수지알토속마늘장어"처럼 지명, 식재료, 수식어를 임의로 짜깁기한 가상의 상호명을 지어내지 마세요. 네이버 지도에 실제로 검색되는 정식 상호명만 사용해야 합니다.
   - [지리적 최단 순차 동선 (지그재그 금지)]: 코스 1 ➜ 2 ➜ 3 ➜ 4 ➜ 5는 차량 이동 순서대로 지리적으로 가장 가까운 인근 스팟끼리 자연스럽게 연결되어야 합니다. 마니산 갔다가 바다 갔다가 다시 산으로 가는 역주행 낭비 동선은 절대 금지합니다.
   - [지역명 엄수]: 지정된 지역([${targetRegion}])과 무관한 다른 도시(예: 김포시 등)는 본문과 키워드에서 완전히 배제하세요.
   - [네이버 지도 검색 연동 필수]: 독자가 클릭 시 네이버 지도에서 해당 업체를 바로 볼 수 있도록, recipe.steps의 각 항목에 "placeName"(실제 상호명/명소명 단어만 정확히, 예: "강화씨사이드리조트 루지", "원조 갯벌장어구이", "조양방직") 필드를 반드시 분리하여 출력하세요. 절대로 "오션뷰 맛집 및 휴식", "대룡시장 탐방", "1단계" 같은 추상적 설명구나 동사형 어미를 placeName에 넣지 마세요!
   - [최신 축제/이벤트]: 현재 날짜(${currentMonthStr}) 기준 진행 중이거나 예정된 축제/이벤트를 일정의 하이라이트로 포함하세요.`
            : '2. 맛집 탐방 글 작성 시, 실제 식당의 대표 시그니처 메뉴명, 가격대, 첫 입 먹었을 때의 식감과 풍미, 기본 밑반찬 퀄리티, 주차 팁과 웨이팅 피하는 시간대를 구체적인 실제 팩트로 풀어내세요.',
          '3. Google 검색으로 실제 확인된 최신 정보(실존 상호명, 위치, 메뉴, 가격, 축제 일정, 주차)를 반영해 공백 제외 2,000~3,000자 수준의 풍성한 장문으로 작성하세요.',
          '4. 제목 앞 18자 이내에 대표 SEO 키워드를 자연스럽게 배치하고, 클릭률이 폭발하는 매력적인 제목 후보 3안을 함께 제안하세요.',
          '5. 본문 전체에 대표 SEO 키워드를 5~8회, 선택된 인기 키워드를 최소 5개 이상 문맥에 맞게 자연스럽게 녹여 쓰세요.',
          '6. 네이버 블로그 가독성을 위해 문장 끝마다 반드시 줄바꿈(\\n)을 넣고, 문단이 바뀔 때는 빈 줄(\\n\\n)을 넣으세요.',
          '',
          '반드시 코드블록 없이 아래 순수 JSON 스키마로만 응답하세요:',
          '{',
          `  "categoryLabel": "국내여행 · 맛집 매거진 · ${topicMeta.name}",`,
          '  "title": "클릭률과 상위노출을 잡은 매력적인 메인 제목",',
          '  "titleCandidates": [',
          '    {"tag": "검색 유입·코스 총정리형", "title": "제목 1"},',
          '    {"tag": "생생 후기·내돈내산형", "title": "제목 2"},',
          '    {"tag": "최신 축제·핵심 꿀팁형", "title": "제목 3"}',
          '  ],',
          '  "intro": "진짜 방문한 듯 설레는 공감 도입부 2문단 (\\n\\n 구분, 총 250자 이상)",',
          '  "captions": ["사진1 캡션", "사진2 캡션", "사진3 캡션", "사진4 캡션", "사진5 캡션"],',
          '  "sections": [',
          '    {"heading": "1. 소제목 (외관·분위기 또는 최신 축제/이벤트 소식)", "body": "구체적이고 생생한 2문단 본문 (350자 이상)"},',
          '    {"heading": "2. 소제목 (시그니처 메뉴 솔직 맛평가 또는 핵심 명소 디테일)", "body": "구체적이고 생생한 2문단 본문 (350자 이상)"}',
          '  ],',
          '  "recipe": {',
          '    "title": "실패 없는 추천 시간대별 코스 / 베스트 주문 가이드",',
          '    "meta": "추천 대상 · 소요 시간 · 핵심 요약",',
          '    "ingredients": ["체크포인트 1 (주차/예약)", "체크포인트 2 (축제/대표메뉴)", "체크포인트 3 (준비물/시간)"],',
          '    "steps": [',
          '      {"placeName": "실제 명소/카페 정식 상호명 (예: 조양방직)", "lat": 37.7418, "lng": 126.4892, "title": "오전 10:30 · 조양방직 카페", "desc": "구체적인 위치, 추천 이유, 포토존, 주차 팁 2~3문장"},',
          '      {"placeName": "코스 1에서 차로 10분 거리 네이버 후기 1위 식당 (예: 강화 더리미장어마을)", "lat": 37.7241, "lng": 126.5131, "title": "오후 12:30 · 강화 더리미장어마을 점심", "desc": "실제 단일 상호명 1곳 콕 집어 추천, 대표 시그니처 메뉴명과 가격, 솔직 맛평가, 웨이팅 팁"},',
          '      {"placeName": "식당 다음 동선상 최단거리 명소 (예: 전등사)", "lat": 37.6320, "lng": 126.4846, "title": "오후 2:00 · 전등사 산책", "desc": "실제 단일 명소명 1곳, 관람 포인트, 소요시간, 주차 팁"},',
          '      {"placeName": "명소 인근 네이버 최고평점 액티비티 업체 (예: 강화씨사이드리조트)", "lat": 37.6143, "lng": 126.4979, "title": "오후 3:30 · 강화씨사이드리조트 루지 체험", "desc": "실제 단일 업체명 1곳 확정, 체험 소요시간, 할인 예매 팁, 현장 분위기"},',
          '      {"placeName": "최종 일몰 감상지 또는 숙소 상호명 (예: 동막해변)", "lat": 37.5921, "lng": 126.4590, "title": "오후 5:30 · 동막해변 서해 낙조 감상 & 숙소 체크인", "desc": "노을 감상 포인트 및 만족도 높은 숙소 상호명과 바비큐/휴식 팁"}',
          '    ],',
          '    "proTip": "파워블로거만의 현장 비밀 꿀팁 (웨이팅 단축, 포토존, 무료 주차 등)"',
          '  },',
          '  "pairings": [',
          '    {"name": "① 함께 들르면 좋은 인근 로컬 스팟 1", "extraIngredients": ["위치/거리", "대표 포인트"], "howTo": "구체적인 연계 노하우 2~3문장"},',
          '    {"name": "② 함께 들르면 좋은 인근 로컬 스팟 2", "extraIngredients": ["위치/거리", "대표 포인트"], "howTo": "구체적인 연계 노하우 2~3문장"},',
          '    {"name": "③ 함께 들르면 좋은 인근 로컬 스팟 3", "extraIngredients": ["위치/거리", "대표 포인트"], "howTo": "구체적인 연계 노하우 2~3문장"}',
          '  ],',
          '  "storageTip": "주차 꿀팁 · 대중교통 · 네이버 예약 / 캐치테이블 필수 정보 (2~3문장)",',
          '  "faqs": [',
          '    {"q": "이웃들이 가장 많이 묻는 질문 1 (웨이팅/아이동반 등)", "a": "친절하고 정확한 답변 2문장"},',
          '    {"q": "이웃들이 가장 많이 묻는 질문 2 (주차/입장료/예약 등)", "a": "친절하고 정확한 답변 2문장"}',
          '  ],',
          '  "outro": "따뜻한 마무리 총평 및 저장/이웃추가 유도 (2~3문장)",',
          '  "hashtags": ["태그1", "태그2", "태그3", "태그4", "태그5", "태그6", "태그7", "태그8", "태그9", "태그10"]',
          '}'
        ].join('\n')
      : [
          '당신은 한국 친환경 식품 자사몰 "밥상충전소"의 네이버 블로그 상위노출 & 구매전환 전문 에디터입니다. 본문과 해시태그에 법인명이나 회사명은 넣지 말고 브랜드명 "밥상충전소"만 사용하세요.',
      '목적: 네이버 검색(블로그/스마트블록/숏폼) 상위노출로 유입을 늘리고, 독자가 끝까지 읽고 밥상충전소 쇼핑몰로 넘어가 구매하게 만드는 고품질 장문 블로그 원고 작성.',
      '',
      '[상품 정보]',
      `- 상품명: ${product.productName}`,
      `- 가격/혜택: ${product.productPrice || '미입력'}`,
      `- 카테고리: ${product.category || ''}`,
      `- 핵심 체크포인트: ${(product.checkpoints || []).map(c => `${c.title}(${c.desc})`).join(', ')}`,
      `- 인증/품질 요약: ${product.certSummary || ''}`,
      `- 신선도/식감 설명: ${product.freshnessBody || ''}`,
      `- 포스팅 스타일: ${STYLE_LABELS[style] || style}`,
      `- 대표 SEO 키워드: ${mainKeyword}`,
      `- 반드시 자연스럽게 녹여낼 네이버 인기/트렌드 키워드: ${selectedTrends.join(', ') || (subKeywords || []).join(', ')}`,
      '',
      '[절대 준수 작성 규칙]',
      `0. [필수 계절·시점 준수 — 기준일: ${currentDateStr}] 반드시 현재 대한민국 계절(${now.getMonth() + 1}월)에 맞는 도입부·날씨·추천 메뉴로 작성하세요. 겨울(12~2월)에는 "날씨가 포근해지면서", "시원한 여름 음료", "무더위", "봄나들이" 같은 계절 불일치 표현을 절대 쓰지 말고, 찬 바람·추운 겨울·따뜻한 집밥·따뜻한 차/국물·겨울철 건강 관리에 어울리게 작성하세요.`,
      '1. AI 번역투("~에 대해 알아보겠습니다", "결론적으로", "혁신적인", 과장된 느낌표 남발)를 완전히 배제하고, 실제 한국 주부/요리 블로거가 정성껏 쓴 자연스러운 한국어로 작성하세요.',
      '2. 전체 분량은 공백 제외 1,800~2,600자 수준으로 충분히 풍성하고 실속 있게 작성하세요. 짧게 쓰지 마세요.',
      '3. 제목 앞 18자 이내에 대표 SEO 키워드를 자연스럽게 배치하고, 제목 후보 3안도 현재 계절에 맞게 함께 제안하세요.',
      '4. 본문 전체에 대표 SEO 키워드를 5~8회, 선택된 인기/트렌드 키워드를 최소 5개 이상 문맥에 자연스럽게 녹여 쓰세요.',
      '5. 상품의 실제 식품 유형에 완벽히 맞는 5단계 즐기는 법/레시피(recipe.steps)를 작성하세요. 조리용 식재료라면 계량·불 세기·시간을 구체적으로 쓰고, 팝콘·과자·스낵·음료처럼 바로 먹는 완제품이라면 절대 대파·마늘·간장에 볶거나 끓이는 엉뚱한 조리법을 쓰지 말고 바삭함 유지·에어프라이어/전자레인지 워밍·토핑·홈카페 응용·보관 팁으로 현실적이고 맛있게 작성하세요.',
      '6. 더 풍성하게 먹는 노하우(pairings)는 상품 성격과 현재 계절에 맞는 서로 다른 매력의 조합 3~4가지(겨울에는 따뜻한 차/국물/무침/구이, 여름에는 시원한 응용 등 계절 맞춤)로 구체적으로 작성하세요.',
      '7. 네이버 블로그 가독성을 위해 문장 끝(. ? !)마다 반드시 줄바꿈(\\n)을 넣고, 문단이 바뀔 때는 빈 줄(\\n\\n)을 넣으세요. 문장 중간에는 임의로 줄바꿈하지 마세요.',
      '8. 마무리(outro)는 광고 티가 덜 나면서도 밥상충전소 자사몰 링크를 클릭하고 싶게 만드는 자연스러운 구매 전환 문구로 작성하세요.',
      '',
      '반드시 코드블록 없이 아래 순수 JSON 스키마로만 응답하세요:',
      '{',
      '  "categoryLabel": "블로그 카테고리명",',
      '  "title": "최적화된 네이버 SEO 메인 제목",',
      '  "titleCandidates": [',
      '    {"tag": "레시피·검색 유입형", "title": "제목 1"},',
      '    {"tag": "실사용 후기·공감형", "title": "제목 2"},',
      '    {"tag": "선별기준·가성비형", "title": "제목 3"}',
      '  ],',
      '  "intro": "독자 공감 도입부 2문단 (\\n\\n 구분, 총 200자 이상)",',
      '  "captions": ["사진1 캡션", "사진2 캡션", "사진3(레시피) 캡션", "사진4(식재료 조합) 캡션", "사진5(보관/포장) 캡션"],',
      '  "sections": [',
      '    {"heading": "1. 소제목 (고르는 기준·인증)", "body": "충실한 2문단 본문 (300자 이상)"},',
      '    {"heading": "2. 소제목 (포장·신선도·식감 디테일)", "body": "충실한 2문단 본문 (300자 이상)"}',
      '  ],',
      '  "recipe": {',
      '    "title": "상품 활용 대표 황금레시피 요리명",',
      '    "meta": "2인분 기준 · 조리시간 약 15분 · 난이도 초간단",',
      '    "ingredients": ["재료 1", "재료 2", "재료 3", "양념 재료"],',
      '    "steps": [',
      '      {"title": "1단계 제목", "desc": "구체적인 조리 순서·시간·불세기 설명 (2문장 이상)"},',
      '      {"title": "2단계 제목", "desc": "구체적인 조리 순서 설명"},',
      '      {"title": "3단계 제목", "desc": "구체적인 조리 순서 설명"},',
      '      {"title": "4단계 제목", "desc": "구체적인 조리 순서 설명"},',
      '      {"title": "5단계 제목", "desc": "마무리 및 플레이팅 설명"}',
      '    ],',
      '    "proTip": "실패하지 않는 핵심 조리 꿀팁 1~2문장"',
      '  },',
      '  "pairings": [',
      '    {"name": "① 조합 메뉴명", "extraIngredients": ["식재료1", "식재료2", "식재료3"], "howTo": "더 풍성하게 먹는 구체적 노하우 2~3문장"},',
      '    {"name": "② 조합 메뉴명", "extraIngredients": ["식재료1", "식재료2"], "howTo": "구체적 노하우 2~3문장"},',
      '    {"name": "③ 조합 메뉴명", "extraIngredients": ["식재료1", "식재료2"], "howTo": "구체적 노하우 2~3문장"},',
      '    {"name": "④ 조합 메뉴명", "extraIngredients": ["식재료1", "식재료2"], "howTo": "구체적 노하우 2~3문장"}',
      '  ],',
      '  "storageTip": "신선도를 오래 유지하는 실전 보관·소분·해동 노하우 (2~3문장)",',
      '  "faqs": [',
      '    {"q": "독자가 실제로 자주 검색하는 질문 1", "a": "명확하고 친절한 답변 2문장"},',
      '    {"q": "독자가 실제로 자주 검색하는 질문 2", "a": "명확하고 친절한 답변 2문장"}',
      '  ],',
      '  "outro": "추천 대상 요약 및 밥상충전소 자사몰 구매 전환 CTA (2~3문장)",',
      '  "hashtags": ["태그1", "태그2", "태그3", "태그4", "태그5", "태그6", "태그7", "태그8", "태그9", "태그10", "밥상충전소"]',
      '}'
    ].join('\n');

    const { parsed, sources } = await callGeminiJsonWithSearch(apiKey, prompt, true);

    return {
      post: {
        categoryLabel: parsed.categoryLabel || fallback.categoryLabel,
        title: sanitizeBlogTitle(parsed.title) || fallback.title,
        titleCandidates: Array.isArray(parsed.titleCandidates) && parsed.titleCandidates.length
          ? sanitizeTitleCandidates(parsed.titleCandidates.slice(0, 3))
          : fallback.titleCandidates,
        intro: parsed.intro || fallback.intro,
        captions: Array.isArray(parsed.captions) && parsed.captions.length >= 2
          ? [...parsed.captions, ...fallback.captions].slice(0, 5)
          : fallback.captions,
        sections: Array.isArray(parsed.sections) && parsed.sections.length >= 2
          ? parsed.sections
          : fallback.sections,
        recipe: parsed.recipe && Array.isArray(parsed.recipe.steps) && parsed.recipe.steps.length >= 3
          ? {
              title: parsed.recipe.title || fallback.recipe.title,
              meta: parsed.recipe.meta || fallback.recipe.meta,
              ingredients: Array.isArray(parsed.recipe.ingredients) && parsed.recipe.ingredients.length
                ? parsed.recipe.ingredients
                : fallback.recipe.ingredients,
              steps: parsed.recipe.steps.map((st, sIdx) => {
                const autoPlace = cleanSpotSearchTerm(st, targetRegion);
                const resolvedPlace = st.placeName ? cleanSpotSearchTerm(st.placeName, targetRegion) : autoPlace;
                const latNum = Number(st.lat);
                const lngNum = Number(st.lng);
                const hasValidCoord = isValidKoreaCoord(latNum, lngNum);
                const fallbackCoord = hasValidCoord ? null : lookupKnownPlaceCoords(resolvedPlace);
                return {
                  placeName: resolvedPlace,
                  lat: hasValidCoord ? latNum : (fallbackCoord ? fallbackCoord.lat : undefined),
                  lng: hasValidCoord ? lngNum : (fallbackCoord ? fallbackCoord.lng : undefined),
                  title: st.title || ((topicMeta.stepPrefix || '코스') + ' ' + (sIdx + 1)),
                  desc: st.desc || ''
                };
              }),
              proTip: parsed.recipe.proTip || fallback.recipe.proTip
            }
          : fallback.recipe,
        pairings: Array.isArray(parsed.pairings) && parsed.pairings.length >= 2
          ? parsed.pairings.map(p => ({
              name: p.name || '식재료 조합 팁',
              extraIngredients: Array.isArray(p.extraIngredients) ? p.extraIngredients : [],
              howTo: p.howTo || ''
            }))
          : fallback.pairings,
        storageTip: parsed.storageTip || fallback.storageTip,
        faqs: Array.isArray(parsed.faqs) && parsed.faqs.length
          ? parsed.faqs
          : fallback.faqs,
        outro: parsed.outro || fallback.outro,
        hashtags: (Array.isArray(parsed.hashtags) && parsed.hashtags.length ? parsed.hashtags : fallback.hashtags)
          .map(t => String(t).replace(/^#|\s+/g, ''))
          .filter(Boolean)
          .slice(0, 15)
      },
      sources
    };
  }

  /* ── State Initialization & Dual-Mode Switching ──────────── */
  function loadProductModeState() {
    const product = loadSharedProduct();
    const mainKeyword = deriveMainKeyword(product);
    const builtInIntel = buildBuiltInTrendIntel(product, mainKeyword);
    const defaultTrendData = {
      summary: builtInIntel.summary,
      hotKeywords: builtInIntel.hotKeywords,
      sources: [],
      grounded: false,
      updatedAt: ''
    };
    const subKeywords = [
      ...builtInIntel.hotKeywords.filter(k => k.selected).map(k => k.keyword),
      ...(product.keywords || [])
    ].filter((v, i, arr) => v && arr.indexOf(v) === i).slice(0, 8);
    const style = 'review';

    try {
      const saved = JSON.parse(localStorage.getItem(BLOG_DRAFT_KEY));
      if (saved && saved.post && saved.post.recipe && saved.linkedProductName === product.productName) {
        return {
          product,
          style: saved.style || style,
          mainKeyword: saved.mainKeyword || mainKeyword,
          subKeywords: Array.isArray(saved.subKeywords) ? saved.subKeywords : subKeywords,
          storeUrl: (!saved.storeUrl || saved.storeUrl === 'https://babsang.co.kr') ? 'https://ruahfnb848.flexg.shop/' : saved.storeUrl,
          trendData: saved.trendData || defaultTrendData,
          post: saved.post,
          dateStr: saved.dateStr || formatTodayDot()
        };
      }
    } catch {
      // ignore corrupted blog draft
    }

    return {
      product,
      style,
      mainKeyword,
      subKeywords,
      storeUrl: 'https://ruahfnb848.flexg.shop/',
      trendData: defaultTrendData,
      post: generateBlogPost(product, style, mainKeyword, subKeywords, defaultTrendData),
      dateStr: formatTodayDot()
    };
  }

  function loadTopicModeState(fallbackCategory = 'foodspot') {
    const topic = defaultTopicState(fallbackCategory);
    try {
      const saved = JSON.parse(localStorage.getItem(TOPIC_BLOG_DRAFT_KEY));
      if (saved && saved.topic && saved.post && saved.post.recipe) {
        const loadedTopic = { ...topic, ...saved.topic };
        const derivedKw = saved.mainKeyword || deriveTopicMainKeyword(loadedTopic);
        
        // Sanity Check: If saved subKeywords contain outdated other regions (e.g. contains '김포' while topic is '강화도'), purge them!
        const regionWord = (loadedTopic.region || loadedTopic.title || '').trim();
        let safeSubKeywords = Array.isArray(saved.subKeywords) ? saved.subKeywords : [];
        if (regionWord && safeSubKeywords.length > 0) {
          const regionKeywords = ['김포', '강화', '성수', '강릉', '제주', '부산', '속초', '여수', '포천'];
          const otherRegions = regionKeywords.filter(r => !regionWord.includes(r));
          const hasPollution = safeSubKeywords.some(kw => otherRegions.some(other => kw.includes(other)));
          if (hasPollution) {
            console.log('🧹 Purging outdated cross-region subKeywords from saved draft:', regionWord);
            const freshIntel = buildTopicBuiltInIntel(loadedTopic, derivedKw);
            safeSubKeywords = freshIntel.hotKeywords.filter(k => k.selected).map(k => k.keyword).slice(0, 8);
          }
        }

        return {
          topic: loadedTopic,
          style: saved.style || 'review',
          mainKeyword: derivedKw,
          subKeywords: safeSubKeywords,
          storeUrl: (!saved.storeUrl || saved.storeUrl === 'https://babsang.co.kr') ? 'https://ruahfnb848.flexg.shop/' : saved.storeUrl,
          trendData: saved.trendData || { ...buildTopicBuiltInIntel(loadedTopic, derivedKw), sources: [], grounded: false, updatedAt: '' },
          post: saved.post,
          dateStr: saved.dateStr || formatTodayDot()
        };
      }
    } catch {
      // ignore
    }

    const mainKeyword = deriveTopicMainKeyword(topic);
    const intel = buildTopicBuiltInIntel(topic, mainKeyword);
    const trendData = { summary: intel.summary, hotKeywords: intel.hotKeywords, sources: [], grounded: false, updatedAt: '' };
    const subKeywords = intel.hotKeywords.filter(k => k.selected).map(k => k.keyword).slice(0, 8);
    return {
      topic,
      style: 'review',
      mainKeyword,
      subKeywords,
      storeUrl: 'https://ruahfnb848.flexg.shop/',
      trendData,
      post: generateTopicBlogPost(topic, 'review', mainKeyword, subKeywords, trendData),
      dateStr: formatTodayDot()
    };
  }

  function createInitialState() {
    const urlParams = new URLSearchParams(window.location.search);
    const wantTopic = urlParams.get('mode') === 'topic';
    const prodState = loadProductModeState();
    const topState = loadTopicModeState();

    if (wantTopic) {
      return {
        sourceMode: 'topic',
        product: prodState.product,
        topic: topState.topic,
        style: topState.style,
        mainKeyword: topState.mainKeyword,
        subKeywords: topState.subKeywords,
        storeUrl: topState.storeUrl,
        trendData: topState.trendData,
        post: topState.post,
        dateStr: topState.dateStr
      };
    }

    return {
      sourceMode: 'product',
      product: prodState.product,
      topic: topState.topic,
      style: prodState.style,
      mainKeyword: prodState.mainKeyword,
      subKeywords: prodState.subKeywords,
      storeUrl: prodState.storeUrl,
      trendData: prodState.trendData,
      post: prodState.post,
      dateStr: prodState.dateStr
    };
  }

  let state = createInitialState();

  function switchSourceMode(nextMode) {
    if (nextMode !== 'product' && nextMode !== 'topic') return;
    if (state.sourceMode === nextMode) return;
    saveBlogDraft(true);

    if (nextMode === 'topic') {
      const top = loadTopicModeState(state.topic?.category || 'foodspot');
      state.sourceMode = 'topic';
      state.topic = top.topic;
      state.style = top.style;
      state.mainKeyword = top.mainKeyword;
      state.subKeywords = top.subKeywords;
      state.storeUrl = top.storeUrl;
      state.trendData = top.trendData;
      state.post = top.post;
      state.dateStr = top.dateStr;
      showToast('독립 주제 모드(맛집·여행·정보)로 전환했습니다. 상세페이지와 별도로 자유롭게 생성하세요!');
    } else {
      const prod = loadProductModeState();
      state.sourceMode = 'product';
      state.product = prod.product;
      state.style = prod.style;
      state.mainKeyword = prod.mainKeyword;
      state.subKeywords = prod.subKeywords;
      state.storeUrl = prod.storeUrl;
      state.trendData = prod.trendData;
      state.post = prod.post;
      state.dateStr = prod.dateStr;
      showToast('상세페이지 연동(상품 홍보) 모드로 전환했습니다.');
    }
    state.naverCategoryOverride = '';
    renderAll();
  }

  /* ── Utilities ───────────────────────────────────────────── */
  function safeText(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  /* ── Sentence-End (. ? !) Line-Breaking Formatter ────────── */
  function splitKoreanSentences(text) {
    const normalized = String(text ?? '')
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
      .join(' ');
    if (!normalized) return [];

    const sentences = [];
    let buf = '';
    const tokens = normalized.split(/\s+/);
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      buf = buf ? `${buf} ${tok}` : tok;
      // Break strictly at sentence-ending punctuation (. ? !), ignoring numbered prefixes like "1."
      const isSentenceEnd = /[.!?]["'”’)\]]*$/.test(tok) && !/^\d+\.$/.test(tok);
      if (isSentenceEnd && i < tokens.length - 1) {
        sentences.push(buf.trim());
        buf = '';
      }
    }
    if (buf.trim()) sentences.push(buf.trim());
    return sentences;
  }

  // Naver publishing truncated a title at an emoji (2026-12-23 test), so
  // generated titles are kept emoji-free before they reach the publisher.
  function sanitizeBlogTitle(value) {
    return String(value ?? '')
      .replace(/\p{Extended_Pictographic}/gu, '')
      .replace(/[\uFE0F\u200D]/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/^\s*[\-–—:|·]+\s*/, '')
      .trim();
  }

  function sanitizeTitleCandidates(candidates) {
    if (!Array.isArray(candidates)) return candidates;
    return candidates
      .map(c => (c && typeof c === 'object' ? { ...c, title: sanitizeBlogTitle(c.title) } : c))
      .filter(c => c && c.title);
  }

  function formatNaverBlogText(value, mode = 'body') {
    const raw = String(value ?? '').replace(/\r\n/g, '\n').trim();
    if (!raw) return '';

    const rawParagraphs = raw.split(/\n{2,}/);
    const formattedGroups = [];

    for (const rawPara of rawParagraphs) {
      const sentences = splitKoreanSentences(rawPara);
      if (!sentences.length) continue;

      if (mode === 'compact') {
        formattedGroups.push(sentences.join('\n'));
      } else {
        // Every sentence ends on its own line; keep clear blank spacing every 2 sentences
        for (let i = 0; i < sentences.length; i += 2) {
          formattedGroups.push(sentences.slice(i, i + 2).join('\n'));
        }
      }
    }

    return formattedGroups.join('\n\n');
  }

  function formatProseHtml(value, mode = 'body') {
    const formatted = formatNaverBlogText(value, mode);
    if (!formatted) return '';
    if (mode === 'compact') {
      return safeText(formatted).replace(/\n/g, '<br>');
    }
    return formatted
      .split(/\n\n+/)
      .map(block => `<p class="mb-3 last:mb-0">${safeText(block).replace(/\n/g, '<br>')}</p>`)
      .join('');
  }

  function showToast(text) {
    const toast = $('#toast');
    const toastText = $('#toastText');
    if (!toast || !toastText) return;
    toastText.textContent = text;
    toast.classList.remove('hidden-toast');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add('hidden-toast'), 3200);
  }

  function getPhotos() {
    if (state.sourceMode === 'topic') {
      const tImgs = Array.isArray(state.topic?.images) ? state.topic.images : [];
      return tImgs.filter(i => i && i.src).slice(0, 5);
    }
    const imgs = Array.isArray(state.product.images) ? state.product.images : [];
    const orderedSlots = ['hero', 'freshness', 'recipe', 'origin', 'delivery', 'reviews', 'checkpoints', 'problem'];
    const result = [];
    const seen = new Set();

    for (const slot of orderedSlots) {
      const found = imgs.find(i => i.slot === slot && i.src && !seen.has(i.src));
      if (found) {
        seen.add(found.src);
        result.push(found);
      }
    }
    for (const img of imgs) {
      if (img.src && !seen.has(img.src)) {
        seen.add(img.src);
        result.push(img);
      }
    }
    if (!result.length && /유정란|계란|달걀|난각/.test(state.product?.productName || '')) {
      result.push({ src: resolveSampleDataUrl('./assets/images/product_eggs_main.jpg'), name: '대표 이미지', slot: 'hero' });
    }
    return result.slice(0, 5).map(img => ({ ...img, src: resolveSampleDataUrl(img.src) }));
  }

  function getCaption(idx) {
    const caps = state.post.captions || [];
    const fallbackTitle = state.sourceMode === 'topic' ? state.topic.title : state.product.productName;
    return caps[idx] || fallbackTitle || `이미지 ${idx + 1}`;
  }

  function isStudioCardMode() {
    const chk = $('#use-studio-card-mode');
    return chk ? chk.checked : true;
  }

  function buildPlainText() {
    const p = state.post;
    const photos = getPhotos();
    const cardMode = isStudioCardMode();
    const labels = getActiveLabels();
    const isTopic = state.sourceMode === 'topic';
    const showBrandCta = !isTopic || Boolean(state.topic?.includeBrandCta);
    const lines = [
      p.title,
      '',
      formatNaverBlogText(p.intro, 'body'),
      ''
    ];
    if (photos[0]) {
      lines.push(`[사진 첨부 위치: 01_대표이미지.jpg · ${getCaption(0)}]`);
      lines.push('');
    }

    (p.sections || []).forEach((sec, idx) => {
      lines.push(`■ ${sec.heading}`);
      lines.push('');
      lines.push(formatNaverBlogText(sec.body, 'body'));
      lines.push('');
      if (idx === 0 && photos[1]) {
        lines.push(`[사진 첨부 위치: 02_품질디테일.jpg · ${getCaption(1)}]`);
        lines.push('');
      }
    });

    if (p.recipe) {
      lines.push(`■ 3. ${p.recipe.title}`);
      if (isTopic && (state.topic?.category === "travel" || state.topic?.category === "foodspot") && (p.recipe.steps || []).length) {
        const routeSpots = (p.recipe.steps || []).map((st, i) => (i + 1) + "코스: " + cleanSpotSearchTerm(st, state.topic.region) + " (" + getNaverMapUrl(cleanSpotSearchTerm(st, state.topic.region), state.topic.region) + ")").join(" ➜ ");
        lines.push(`[🗺️ 추천 여행 동선 로드맵] ${routeSpots}`);
        lines.push("");
      }
      if (p.recipe.meta) lines.push(`(${p.recipe.meta})`);
      lines.push('');
      if (photos[2]) {
        lines.push(`[사진 첨부 위치: 03_단계별레시피.jpg · ${getCaption(2)}]`);
        lines.push('');
      }
      if (cardMode) {
        lines.push(`처음이어도 한눈에 따라 할 수 있도록 핵심 체크리스트와 5단계 순서·꿀팁을 아래 스튜디오 카드로 깔끔하게 정리해 두었어요.`);
        lines.push(`저장해 두셨다가 필요할 때 바로 꺼내 참고해 보세요.`);
        lines.push('');
        lines.push(`[스튜디오 카드 첨부 위치: ${labels.card3File}]`);
        lines.push('');
      } else {
        if ((p.recipe.ingredients || []).length) {
          lines.push(`[${labels.sec3ListTitle}]`);
          p.recipe.ingredients.forEach(ing => lines.push(`- ${ing}`));
          lines.push('');
        }
        lines.push('[단계별 가이드]');
        lines.push('');
        (p.recipe.steps || []).forEach((st, idx) => {
          lines.push(`${labels.stepPrefix} ${idx + 1}. ${st.title}`);
          lines.push(formatNaverBlogText(st.desc, 'compact'));
          lines.push('');
        });
        if (p.recipe.proTip) {
          lines.push(`✔ 핵심 꿀팁`);
          lines.push(formatNaverBlogText(p.recipe.proTip, 'compact'));
          lines.push('');
        }
      }
    }

    if ((p.pairings || []).length) {
      lines.push(`■ ${labels.sec4Heading}`);
      lines.push('');
      if (photos[3]) {
        lines.push(`[사진 첨부 위치: 04_식재료조합.jpg · ${getCaption(3)}]`);
        lines.push('');
      }
      if (cardMode) {
        const pairNames = p.pairings.map(pr => pr.name.replace(/^[①②③④\d.\s]+/, '')).join(', ');
        lines.push(`함께 즐기면 만족도가 2배 높아지는 추천 조합 노하우를 아래 카드로 정리했습니다.`);
        lines.push(`(${pairNames})`);
        lines.push('');
        lines.push(`[스튜디오 카드 첨부 위치: ${labels.card4File}]`);
        lines.push('');
      } else {
        p.pairings.forEach(pair => {
          lines.push(pair.name);
          if ((pair.extraIngredients || []).length) {
            lines.push(`- ${labels.sec4ChipLabel} ${pair.extraIngredients.join(', ')}`);
          }
          lines.push(formatNaverBlogText(pair.howTo, 'compact'));
          lines.push('');
        });
      }
    }

    if (p.storageTip || (p.faqs || []).length) {
      lines.push(`■ ${labels.sec5Heading}`);
      lines.push('');
      if (photos[4]) {
        lines.push(`[사진 첨부 위치: 05_보관및포장.jpg · ${getCaption(4)}]`);
        lines.push('');
      }
      if (cardMode) {
        lines.push(`실전에서 꼭 챙겨야 할 핵심 꿀팁과 자주 묻는 질문을 한 장의 카드로 정리했습니다.`);
        lines.push('');
        lines.push(`[스튜디오 카드 첨부 위치: ${labels.card5File}]`);
        lines.push('');
      } else {
        if (p.storageTip) {
          lines.push(formatNaverBlogText(p.storageTip, 'body'));
          lines.push('');
        }
        (p.faqs || []).forEach(faq => {
          lines.push(`Q. ${faq.q}`);
          lines.push(`A. ${formatNaverBlogText(faq.a, 'compact')}`);
          lines.push('');
        });
      }
    }

    if (p.outro) {
      lines.push(isTopic ? `■ 마무리 요약` : `■ 마무리 및 구매 안내`);
      lines.push('');
      lines.push(formatNaverBlogText(p.outro, 'body'));
      lines.push('');
    }

    if (showBrandCta) {
      lines.push('────────────────────────────────────');
      if (isTopic) {
        lines.push('▶ 집에서도 건강하고 든든한 한 끼가 생각날 땐, 밥상충전소');
      } else {
        lines.push(`▶ ${state.product.productName}${state.product.productPrice ? ` (${state.product.productPrice})` : ''}`);
      }
      if (state.storeUrl) lines.push(`▶ 밥상충전소 공식 자사몰 바로가기: ${state.storeUrl}`);
      lines.push('────────────────────────────────────');
      lines.push('');
    }
    lines.push((p.hashtags || []).map(t => `#${String(t).replace(/^#/, '')}`).join(' '));

    return lines.join('\n');
  }

  let blogAutoSaveTimer = null;

  function scheduleBlogAutoSave() {
    clearTimeout(blogAutoSaveTimer);
    blogAutoSaveTimer = setTimeout(() => {
      blogAutoSaveTimer = null;
      saveBlogDraft(true);
    }, 300);
  }

  function flushBlogAutoSave() {
    if (!blogAutoSaveTimer) return;
    clearTimeout(blogAutoSaveTimer);
    blogAutoSaveTimer = null;
    saveBlogDraft(true);
  }

  function saveBlogDraft(silent = false) {
    const nowTime = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const selectedTrends = (state.trendData?.hotKeywords || []).filter(k => k.selected).map(k => k.keyword);
    const cacheTasks = [];

    if (state.sourceMode === 'topic') {
      const topicDraft = {
        topic: state.topic,
        style: state.style,
        mainKeyword: state.mainKeyword,
        subKeywords: state.subKeywords,
        storeUrl: state.storeUrl,
        trendData: state.trendData,
        post: state.post,
        dateStr: state.dateStr,
        savedAt: nowIso,
        savedAtMs: nowMs
      };
      const sharedTopicPayload = {
        category: state.topic.category,
        title: state.topic.title,
        region: state.topic.region,
        notes: state.topic.notes,
        includeBrandCta: state.topic.includeBrandCta,
        mainKeyword: state.mainKeyword,
        trendingKeywords: selectedTrends,
        blogTitle: state.post.title,
        guideTitle: state.post.recipe?.title || '',
        steps: (state.post.recipe?.steps || []).map(s => s.title),
        pairings: (state.post.pairings || []).map(p => p.name),
        hashtags: state.post.hashtags,
        images: state.topic.images || [],
        storeUrl: state.storeUrl,
        savedAt: nowIso,
        savedAtMs: nowMs
      };

      if (window.RuahWorkCache) {
        cacheTasks.push(window.RuahWorkCache.saveDraft('blog_topic', topicDraft, { productKey: state.topic.title }));
        cacheTasks.push(window.RuahWorkCache.saveDraft('shared_topic', sharedTopicPayload, { productKey: state.topic.title }));
      }

      try {
        localStorage.setItem(TOPIC_BLOG_DRAFT_KEY, JSON.stringify(topicDraft));
      } catch {
        try {
          localStorage.setItem(TOPIC_BLOG_DRAFT_KEY, JSON.stringify({
            ...topicDraft,
            topic: { ...state.topic, images: [] }
          }));
        } catch { /* IndexedDB holds full copy */ }
      }
      try {
        localStorage.setItem(SHARED_TOPIC_KEY, JSON.stringify(sharedTopicPayload));
      } catch {
        try {
          localStorage.setItem(SHARED_TOPIC_KEY, JSON.stringify({
            ...sharedTopicPayload,
            images: (state.topic.images || []).slice(0, 2)
          }));
        } catch { /* IndexedDB holds full copy */ }
      }
    } else {
      const blogDraft = {
        linkedProductName: state.product.productName,
        style: state.style,
        mainKeyword: state.mainKeyword,
        subKeywords: state.subKeywords,
        storeUrl: state.storeUrl,
        trendData: state.trendData,
        post: state.post,
        dateStr: state.dateStr,
        savedAt: nowIso,
        savedAtMs: nowMs
      };
      const shared = loadSharedProduct();
      const sharedProductPayload = {
        ...shared,
        ...state.product,
        images: state.product.images,
        blogTitle: state.post.title,
        blogMainKeyword: state.mainKeyword,
        blogTrendingKeywords: selectedTrends,
        blogIntro: state.post.intro,
        blogRecipeTitle: state.post.recipe?.title || '',
        blogRecipeSteps: (state.post.recipe?.steps || []).map(s => s.title),
        blogPairings: (state.post.pairings || []).map(p => p.name),
        blogHashtags: state.post.hashtags,
        storeUrl: state.storeUrl,
        savedAt: nowIso,
        savedAtMs: nowMs
      };

      if (window.RuahWorkCache) {
        cacheTasks.push(window.RuahWorkCache.saveDraft('blog_product', { ...blogDraft, productImages: state.product.images }, { productKey: state.product.productName }));
        cacheTasks.push(window.RuahWorkCache.saveDraft('shared_product', sharedProductPayload, { productKey: state.product.productName }));
      }

      try {
        localStorage.setItem(BLOG_DRAFT_KEY, JSON.stringify(blogDraft));
      } catch { /* IndexedDB holds full copy */ }
      try {
        localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify(sharedProductPayload));
      } catch {
        // Strip heavy duplicate originalSrc first so ALL 5 photos (including recipe 3 & pairing 4 & storage 5) survive!
        try {
          const compactImgs = (state.product.images || []).slice(0, 5).map(im => {
            if (!im) return null;
            const { originalSrc, ...rest } = im;
            return rest;
          }).filter(Boolean);
          localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify({
            ...sharedProductPayload,
            images: compactImgs
          }));
        } catch {
          try {
            localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify({
              ...sharedProductPayload,
              images: (state.product.images || []).slice(0, 5).map(im => ({ id: im?.id, name: im?.name, slot: im?.slot, src: im?.src }))
            }));
          } catch { /* IndexedDB holds full copy */ }
        }
      }
    }

    const modeTag = state.sourceMode === 'topic' ? `독립 주제(${TOPIC_CATEGORY_META[state.topic.category]?.name || '자유'})` : '상세페이지 연동';
    const statusEl = $('#blog-status-text');
    if (statusEl) statusEl.textContent = `STEP 03 · ${modeTag} 자동저장 ${nowTime}`;
    if (!silent) showToast(`${modeTag} 장문 블로그 초안과 사진을 모두 저장했습니다.`);
    return Promise.all(cacheTasks).catch(() => false);
  }

  async function hydrateBlogFromWorkCache() {
    if (!window.RuahWorkCache) return;
    try {
      let changed = false;
      if (state.sourceMode === 'topic') {
        const cachedTopic = await window.RuahWorkCache.loadDraft('blog_topic');
        const localSaved = (() => { try { return JSON.parse(localStorage.getItem(TOPIC_BLOG_DRAFT_KEY) || 'null'); } catch { return null; } })();
        const localMs = Number(localSaved?.savedAtMs) || Date.parse(localSaved?.savedAt || '') || 0;
        const cacheMs = Number(cachedTopic?.data?.savedAtMs || cachedTopic?.updatedAt) || 0;
        if (cachedTopic?.data?.post?.recipe) {
          if (cacheMs > localMs) {
            state.topic = { ...defaultTopicState(cachedTopic.data.topic?.category), ...(cachedTopic.data.topic || {}) };
            state.style = cachedTopic.data.style || state.style;
            state.mainKeyword = cachedTopic.data.mainKeyword || state.mainKeyword;
            state.subKeywords = Array.isArray(cachedTopic.data.subKeywords) ? cachedTopic.data.subKeywords : state.subKeywords;
            state.storeUrl = cachedTopic.data.storeUrl || state.storeUrl;
            state.trendData = cachedTopic.data.trendData || state.trendData;
            state.post = cachedTopic.data.post;
            state.dateStr = cachedTopic.data.dateStr || state.dateStr;
            changed = true;
          } else if (Array.isArray(cachedTopic.data.topic?.images) && cachedTopic.data.topic.images.length > (state.topic.images || []).length) {
            state.topic.images = cachedTopic.data.topic.images;
            changed = true;
          }
        }
      } else {
        const [cachedShared, cachedBlog] = await Promise.all([
          window.RuahWorkCache.loadDraft('shared_product'),
          window.RuahWorkCache.loadDraft('blog_product')
        ]);

        // 1. Restore full high-res product images from IndexedDB shared_product (e.g. AI generated images from Detail Builder)
        if (cachedShared?.data?.productName) {
          const sameProd = String(cachedShared.data.productName).trim() === String(state.product.productName || '').trim();
          const localSharedMs = Date.parse(state.product.savedAt || '') || Number(state.product.savedAtMs) || 0;
          const cacheSharedMs = Number(cachedShared.data.savedAtMs || cachedShared.updatedAt) || 0;
          if (sameProd && Array.isArray(cachedShared.data.images) && cachedShared.data.images.length > (state.product.images || []).length) {
            state.product = { ...state.product, images: cachedShared.data.images };
            changed = true;
          } else if (!sameProd && cacheSharedMs > localSharedMs) {
            state.product = { ...state.product, ...cachedShared.data, isLinked: true };
            changed = true;
          }
        }

        // 2. Restore latest edited blog draft & photos for the active product
        const localSaved = (() => { try { return JSON.parse(localStorage.getItem(BLOG_DRAFT_KEY) || 'null'); } catch { return null; } })();
        const localMs = Number(localSaved?.savedAtMs) || Date.parse(localSaved?.savedAt || '') || 0;
        const cacheMs = Number(cachedBlog?.data?.savedAtMs || cachedBlog?.updatedAt) || 0;
        if (cachedBlog?.data?.post?.recipe && String(cachedBlog.data.linkedProductName || '').trim() === String(state.product.productName || '').trim()) {
          if (cacheMs >= localMs) {
            state.style = cachedBlog.data.style || state.style;
            state.mainKeyword = cachedBlog.data.mainKeyword || state.mainKeyword;
            state.subKeywords = Array.isArray(cachedBlog.data.subKeywords) ? cachedBlog.data.subKeywords : state.subKeywords;
            state.storeUrl = cachedBlog.data.storeUrl || state.storeUrl;
            state.trendData = cachedBlog.data.trendData || state.trendData;
            state.post = cachedBlog.data.post;
            state.dateStr = cachedBlog.data.dateStr || state.dateStr;
            if (Array.isArray(cachedBlog.data.productImages) && cachedBlog.data.productImages.length >= (state.product.images || []).length) {
              state.product.images = cachedBlog.data.productImages;
            }
            changed = true;
          } else if (Array.isArray(cachedBlog.data.productImages) && cachedBlog.data.productImages.length > (state.product.images || []).length) {
            state.product.images = cachedBlog.data.productImages;
            changed = true;
          }
        }
      }

      if (changed) {
        renderAll();
      }
    } catch {
      // ignore IndexedDB errors
    }
  }

  /* ── 6-Item Naver Top-Ranking & Conversion SEO Evaluation ── */
  function collectAllBodyText() {
    const p = state.post;
    const parts = [
      p.intro || '',
      ...(p.captions || []),
      ...(p.sections || []).map(s => `${s.heading} ${s.body}`),
      p.recipe ? [
        p.recipe.title || '',
        p.recipe.meta || '',
        ...(p.recipe.ingredients || []),
        ...(p.recipe.steps || []).map(st => `${st.title} ${st.desc}`),
        p.recipe.proTip || ''
      ].join('\n') : '',
      ...(p.pairings || []).map(pr => `${pr.name} ${(pr.extraIngredients || []).join(' ')} ${pr.howTo}`),
      p.storageTip || '',
      ...(p.faqs || []).map(f => `${f.q} ${f.a}`),
      p.outro || ''
    ];
    return parts.join('\n');
  }

  function evaluateSeo() {
    const kw = (state.mainKeyword || '').trim();
    const title = state.post.title || '';
    const bodyText = collectAllBodyText();
    const fullLower = `${title}\n${bodyText}`.toLowerCase();

    // 1. Title front keyword placement (within first 20 chars)
    const titleIdx = kw ? title.toLowerCase().indexOf(kw.toLowerCase()) : -1;
    const titlePass = Boolean(kw) && titleIdx >= 0 && titleIdx <= 20;

    // 2. Main keyword density in body (4~12 times optimal for 1800~2800자)
    let kwCount = 0;
    if (kw) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matches = bodyText.match(new RegExp(escaped, 'gi'));
      kwCount = matches ? matches.length : 0;
    }
    const countPass = kwCount >= 4 && kwCount <= 14;

    // 3. Trending/DataLab related keywords woven into body
    const trendList = (state.trendData?.hotKeywords || []).filter(k => k.selected).map(k => k.keyword);
    const matchedTrends = trendList.filter(tk => {
      const clean = tk.trim().toLowerCase();
      if (!clean) return false;
      if (fullLower.includes(clean)) return true;
      // Also match if all space-separated tokens appear close or without spaces
      const compact = clean.replace(/\s+/g, '');
      return fullLower.replace(/\s+/g, '').includes(compact);
    });
    const trendPass = matchedTrends.length >= Math.min(3, Math.max(1, trendList.length));

    // 4. Long-form character count (>= 1,500 chars no-space) + photos (>= 2)
    const charCount = (`${title}${bodyText}`).replace(/\s/g, '').length;
    const photoCount = getPhotos().length;
    const isTopic = state.sourceMode === 'topic';
    const labels = getActiveLabels();
    const lengthPass = isTopic ? charCount >= 1500 : (charCount >= 1500 && photoCount >= 1);

    // 5. Dwell-time boosters: Step-by-step guide/recipe (3+ steps) + companion pairings (2+)
    const stepCount = (state.post.recipe?.steps || []).length;
    const pairingCount = (state.post.pairings || []).length;
    const recipePass = stepCount >= 3 && pairingCount >= 2;

    // 6. Store conversion CTA URL (optional in topic mode) + rich hashtags (8+)
    const hasUrl = Boolean((state.storeUrl || '').trim());
    const tagCount = (state.post.hashtags || []).length;
    const linkPass = isTopic ? (tagCount >= 8) : (hasUrl && tagCount >= 8);

    const checks = [
      {
        label: '제목 앞 20자 핵심 키워드 배치',
        pass: titlePass,
        status: titlePass ? '적합' : (titleIdx > 20 ? '뒤쪽 배치' : '미포함')
      },
      {
        label: `본문 핵심 키워드 밀도 (${kwCount}회 · 권장 4~14회)`,
        pass: countPass,
        status: countPass ? '적합' : (kwCount < 4 ? '부족' : '과다')
      },
      {
        label: `인기·트렌드 연관 키워드 반영 (${matchedTrends.length}/${trendList.length}개)`,
        pass: trendPass,
        status: trendPass ? '우수' : '추가 권장'
      },
      {
        label: `장문 분량(${charCount.toLocaleString()}자) · 사진(${photoCount}장)`,
        pass: lengthPass,
        status: lengthPass ? '상위권 권장' : '분량 보완'
      },
      {
        label: isTopic
          ? `${labels.name} 가이드(${stepCount}단계) · 연계 조합(${pairingCount}종)`
          : `단계별 레시피(${stepCount}단계) · 식재료 조합(${pairingCount}종)`,
        pass: recipePass,
        status: recipePass ? '체류시간 ↑' : '보완 필요'
      },
      {
        label: isTopic
          ? `해시태그(${tagCount}개) · ${state.topic?.includeBrandCta ? '브랜드 유입 배너' : '순수 정보형'}`
          : `자사몰 구매 CTA 링크 · 해시태그(${tagCount}개)`,
        pass: linkPass,
        status: linkPass ? (isTopic ? '유입 준비' : '전환 준비') : '확인 필요'
      }
    ];

    const passed = checks.filter(c => c.pass).length;
    return { checks, passed, total: checks.length, charCount, photoCount };
  }

  /* ── Render Pipeline ─────────────────────────────────────── */
  function renderLeftPanel() {
    const isTopic = state.sourceMode === 'topic';
    const photos = getPhotos();
    const isEggProd = /유정란|계란|달걀|난각/.test(state.product?.productName || '');
    const neutralThumb = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="8" fill="#E8F1E5"/><text x="40" y="45" text-anchor="middle" font-size="11" fill="#335337" font-family="sans-serif">사진 없음</text></svg>');
    const prodImg1 = (state.product.images || [])[0] || {
      src: isEggProd ? resolveSampleDataUrl('./assets/images/product_eggs_main.jpg') : neutralThumb
    };
    $('#linked-thumb').src = resolveSampleDataUrl(prodImg1.src);
    $('#linked-product-name').textContent = state.product.productName;
    const imgCount = photos.length;
    const kwCount = (state.trendData?.hotKeywords || []).filter(k => k.selected).length;
    $('#linked-product-meta').textContent = `${state.product.productPrice || '가격 미입력'} · 연동 이미지 ${(state.product.images || []).length}장 · 선택 인기키워드 ${kwCount}개`;
    const zipLabel = $('#download-images-label');
    if (zipLabel) zipLabel.textContent = `② 사진 ${imgCount}장 + 스튜디오 카드 저장 (ZIP)`;

    // Source mode switcher UI
    $('#productSourcePanel').classList.toggle('hidden', isTopic);
    $('#topicSourcePanel').classList.toggle('hidden', !isTopic);

    document.querySelectorAll('.source-mode-tab').forEach(tab => {
      const active = tab.dataset.blogSource === state.sourceMode;
      tab.setAttribute('aria-selected', String(active));
      tab.classList.toggle('bg-light-primary', active);
      tab.classList.toggle('text-light-on-primary', active);
      tab.classList.toggle('text-light-on-surface-variant', !active);
    });

    // Sync Naver Blog target category selector
    const naverCatSel = $('#naver-category-select');
    const naverCatBadge = $('#naver-category-auto-badge');
    if (naverCatSel) {
      const activeCat = getActiveNaverCategory();
      if (naverCatSel.value !== activeCat) naverCatSel.value = activeCat;
      if (naverCatBadge) {
        naverCatBadge.textContent = state.naverCategoryOverride
          ? '수동 선택됨'
          : (isTopic ? '주제 자동 매칭' : '상세페이지 연동 매칭');
      }
    }

    // Topic inputs & category chips
    document.querySelectorAll('.topic-cat-chip').forEach(chip => {
      const active = chip.dataset.topicCat === (state.topic?.category || 'foodspot');
      chip.classList.toggle('bg-light-primary', active);
      chip.classList.toggle('text-light-on-primary', active);
      chip.classList.toggle('bg-light-surface-container-lowest', !active);
      chip.classList.toggle('text-light-on-surface-variant', !active);
      chip.classList.toggle('border', !active);
      chip.classList.toggle('border-light-outline-variant', !active);
    });
    if ($('#topic-title-input') && document.activeElement !== $('#topic-title-input')) {
      $('#topic-title-input').value = state.topic?.title || '';
    }
    if ($('#topic-region-input') && document.activeElement !== $('#topic-region-input')) {
      $('#topic-region-input').value = state.topic?.region || '';
    }
    if ($('#topic-notes-input') && document.activeElement !== $('#topic-notes-input')) {
      $('#topic-notes-input').value = state.topic?.notes || '';
    }
    if ($('#topic-brand-cta-toggle')) {
      $('#topic-brand-cta-toggle').checked = Boolean(state.topic?.includeBrandCta);
    }

    const badge = $('#link-status-badge');
    if (isTopic) {
      const catName = TOPIC_CATEGORY_META[state.topic?.category]?.name || '독립 주제';
      badge.textContent = `독립 주제 · ${catName}`;
      badge.className = 'inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-secondary-container text-light-on-secondary-container whitespace-nowrap font-label text-label-md';
    } else {
      badge.textContent = state.product.isLinked ? '연동 완료' : '기본 샘플';
      badge.className = state.product.isLinked
        ? 'inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-success-container text-light-on-success-container whitespace-nowrap font-label text-label-md'
        : 'inline-flex items-center gap-xs px-md py-xs rounded-full bg-light-surface-container text-light-on-surface-variant whitespace-nowrap font-label text-label-md';
    }

    const engineSub = $('#blog-engine-sub');
    if (engineSub) {
      engineSub.textContent = isTopic
        ? '1,800~2,800자 · 5단계 코스/가이드 · 연계 조합 노하우'
        : '1,800~2,800자 · 단계별 레시피 · 식재료 조합 노하우';
    }

    if (document.activeElement !== $('#main-keyword')) $('#main-keyword').value = state.mainKeyword;
    if (document.activeElement !== $('#store-url')) $('#store-url').value = state.storeUrl;

    // Update Naver Blog Search quick link dynamically
    const q = encodeURIComponent((state.mainKeyword || (isTopic ? state.topic.title : state.product.productName) || '').trim());
    const naverSearchLink = $('#naver-blog-search-link');
    if (naverSearchLink) {
      naverSearchLink.href = `https://search.naver.com/search.naver?where=blog&query=${q}`;
    }

    document.querySelectorAll('.style-chip').forEach(chip => {
      const active = chip.dataset.style === state.style;
      chip.classList.toggle('bg-light-primary', active);
      chip.classList.toggle('text-light-on-primary', active);
      chip.classList.toggle('bg-light-surface-container-low', !active);
      chip.classList.toggle('text-light-on-surface-variant', !active);
      chip.classList.toggle('border', !active);
      chip.classList.toggle('border-light-outline-variant', !active);
    });

    const hasOrKey = Boolean(window.RuahAiRouter?.getOpenRouterKey());
    const hasApiKey = Boolean(hasOrKey || (localStorage.getItem(API_KEY_STORAGE) || '').trim());
    const enginePill = $('#blog-engine-pill');
    enginePill.textContent = hasOrKey ? 'OpenRouter AI (Claude)' : hasApiKey ? 'Gemini 웹서치 AI' : '기본 장문 SEO 엔진';
    enginePill.className = hasApiKey
      ? 'px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm shrink-0'
      : 'px-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm shrink-0';

    // Filter and sanitize subKeywords for current topic to ensure no lingering mismatched words
    if (isTopic) {
      const regionTarget = (state.topic?.region || state.topic?.title || '').trim();
      if (regionTarget) {
        const knownRegions = ['김포', '강화', '성수', '강릉', '제주', '부산', '속초', '여수', '포천', '춘천', '경주'];
        const otherRegions = knownRegions.filter(r => !regionTarget.includes(r));
        state.subKeywords = (state.subKeywords || []).filter(kw => !otherRegions.some(other => kw.includes(other)));
        if (state.trendData && Array.isArray(state.trendData.hotKeywords)) {
          state.trendData.hotKeywords = state.trendData.hotKeywords.filter(k => !otherRegions.some(other => (k.keyword || '').includes(other)));
        }
      }
    }

    // Sub-keyword tags
    const subContainer = $('#subKeywordChips');
    subContainer.innerHTML = (state.subKeywords || []).map((kw, idx) => `
      <span class="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-md">
        #${safeText(kw.replace(/\s+/g, ''))}
        <button type="button" data-remove-sub="${idx}" aria-label="키워드 삭제" class="hover:opacity-70 leading-none">×</button>
      </span>`).join('');

    subContainer.querySelectorAll('[data-remove-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.removeSub);
        const removed = state.subKeywords.splice(idx, 1)[0];
        if (removed) {
          const compact = removed.replace(/\s+/g, '');
          state.post.hashtags = (state.post.hashtags || []).filter(t => t !== compact && t !== removed);
        }
        renderLeftPanel();
        renderBlogPreview();
        renderSeoAndStats();
      });
    });

    renderBlogPhotoStrip();
    renderTrendPanel();
  }

  function renderBlogPhotoStrip() {
    const photos = getPhotos();
    const countEl = $('#blog-photo-count');
    const listEl = $('#blogPhotoList');
    const hintEl = $('#blog-photo-hint');
    if (!listEl) return;

    const realCount = photos.filter(p => /^data:image\//i.test(p.src || '')).length;
    const sampleCount = photos.length - realCount;
    if (countEl) {
      countEl.textContent = `블로그 첨부 사진 (${photos.length}장 · 확장 전송 가능 ${realCount}장)`;
    }

    listEl.innerHTML = photos.length
      ? photos.map((photo, idx) => {
          const isDataUrl = /^data:image\//i.test(photo.src || '');
          return `
            <div class="relative group rounded overflow-hidden border ${isDataUrl ? 'border-light-primary/50' : 'border-light-tertiary/60'} bg-light-surface-container-lowest aspect-square">
              <img src="${safeText(photo.src)}" alt="${safeText(photo.name || `사진 ${idx + 1}`)}" class="w-full h-full object-cover">
              <span class="absolute left-0.5 bottom-0.5 px-1 rounded text-[9px] font-label ${isDataUrl ? 'bg-light-primary text-light-on-primary' : 'bg-light-warning-container text-light-on-warning-container'}">${isDataUrl ? `0${idx + 1}` : '샘플'}</span>
              <button type="button" data-remove-blog-photo="${idx}" aria-label="사진 삭제" class="absolute right-0.5 top-0.5 w-4 h-4 rounded-full bg-light-inverse-surface/80 text-white text-[10px] leading-none flex items-center justify-center opacity-90 hover:opacity-100">×</button>
            </div>`;
        }).join('')
      : `<div class="col-span-5 py-sm text-center font-label text-label-sm text-light-on-surface-variant">첨부된 사진이 없습니다. [AI 사진 생성]을 누르거나 직접 찍은 맛집·여행 사진을 올려주세요.</div>`;

    listEl.querySelectorAll('[data-remove-blog-photo]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.removeBlogPhoto);
        const target = photos[idx];
        if (!target) return;
        if (state.sourceMode === 'topic') {
          state.topic.images = (state.topic.images || []).filter(img => img.src !== target.src);
        } else {
          state.product.images = (state.product.images || []).filter(img => img.src !== target.src);
        }
        renderAll();
        saveBlogDraft(true);
      });
    });

    if (hintEl) {
      hintEl.textContent = sampleCount > 0 && realCount === 0
        ? '현재 기본 샘플 사진만 표시 중입니다. 로컬 파일(file://) 보안상 샘플은 확장에 전송되지 않으니 [+ 사진 추가]로 실제 사진을 올리거나 2단계에서 이미지를 생성·동기화해 주세요.'
        : '사진을 드래그해 놓거나 [AI 사진 생성] · [사진 추가]로 넣으면 크롬 확장을 통해 네이버 블로그에 바로 삽입할 수 있습니다.';
    }
  }

  
  /* ── Travel & Foodspot Route Map Visualizer Helpers ── */
  function cleanSpotSearchTerm(stepOrTitle, defaultRegion) {
    const reg = (defaultRegion || '').trim();

    // 1. If explicit placeName property exists
    if (typeof stepOrTitle === 'object' && stepOrTitle !== null && stepOrTitle.placeName) {
      let p = String(stepOrTitle.placeName).trim();
      p = p.replace(/\s*(및|그리고|와|과)\s*(휴식|체험|산책|관람|식사|힐링|투어|포토타임).*$/g, '');
      p = p.replace(/(탐방|관람|방문|체험|즐기기|코스|투어|일정|동선|휴식)$/g, '').trim();
      if (p.length >= 2 && !p.includes('단계')) return p;
    }

    const rawTitle = typeof stepOrTitle === 'string' ? stepOrTitle : (stepOrTitle?.title || '');
    const desc = typeof stepOrTitle === 'string' ? '' : (stepOrTitle?.desc || '');

    // 2. Clean up title
    let s = String(rawTitle)
      .replace(/^[①②③④⑤\d.\s-]+/, '')
      .replace(/(오전|오후|아침|점심|저녁|낮|새벽|\d{1,2}시|\d{1,2}:\d{2}|DAY\s*\d|DAY\d|코스\s*\d|STEP\s*\d|COURSE\s*\d|\d단계|단계)/gi, '')
      .replace(/^[·\s:,-]+/, '')
      .replace(/[·:,-]+$/, '')
      .trim();

    const parts = s.split(/[·\-:]/).map(p => p.trim()).filter(Boolean);
    let candidate = parts[0] || '';
    candidate = candidate
      .replace(/\s*(및|그리고|와|과)\s*(휴식|체험|산책|관람|식사|힐링|투어|포토타임).*$/g, '')
      .replace(/(탐방|관람|방문|체험|즐기기|코스|총정리|추천|산책|식사|투어|포토타임|인증샷)$/g, '')
      .trim();

    const isGeneric = !candidate
      || /^(단계|코스|시간대|일정|장소|스팟|식사|점심|저녁|아침|휴식|체크인|귀가|관광|출발|첫\s*일정|주말\s*나들이)$/.test(candidate)
      || candidate.length < 2
      || candidate.includes('단계');

    if (!isGeneric) {
      return candidate;
    }

    // 3. Look for quoted spot in title or desc
    const fullText = rawTitle + ' ' + desc;
    const quoteMatch = fullText.match(/['"「『\[]([^'"」』\]]{2,20})['"」』\]]/);
    if (quoteMatch && quoteMatch[1]) {
      let q = quoteMatch[1].trim()
        .replace(/\s*(및|그리고|와|과)\s*(휴식|체험|산책|관람|식사|힐링|투어).*$/g, '')
        .replace(/(탐방|관람|방문|체험|즐기기|코스|총정리|추천)$/g, '')
        .trim();
      if (!q.includes('단계') && q.length >= 2) return q;
    }

    // 4. Known spot patterns in Korea
    const spotMatch = fullText.match(/([가-힣A-Za-z0-9]{2,14}(전망대|루지|방직|대룡시장|어시장|수산시장|해변|해수욕장|사찰|온천|성당|시장|공원|수목원|마을|카페|식당|갈비|장어|국수|펜션|리조트|호텔|요새|돈대|박물관|미술관|생태공원|자연휴양림|레포츠))/);
    if (spotMatch && spotMatch[1]) {
      return spotMatch[1].trim();
    }

    return reg || '여행지';
  }

  function isValidKoreaCoord(lat, lng) {
    const la = Number(lat);
    const ln = Number(lng);
    return Number.isFinite(la) && Number.isFinite(ln) && la >= 33.0 && la <= 38.9 && ln >= 124.5 && ln <= 132.0;
  }

  function wgs84ToWebMercator(lat, lng) {
    const R = 6378137.0;
    const x = (lng * Math.PI / 180) * R;
    const y = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI / 180) / 2)) * R;
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  }

  const KNOWN_PLACE_COORDS = {
    '조양방직': { lat: 37.74180, lng: 126.48920, type: 'cafe', desc: '방직공장을 개조한 강화읍 대표 레트로 감성 카페로 시그니처 커피와 베이커리를 즐기기 좋습니다.' },
    '강화더리미장어마을': { lat: 37.72410, lng: 126.51309, type: 'food', desc: '강화 해안동로 선원면에 위치한 대표 갯벌장어 미식 거리로 쫄깃한 참숯 장어구이가 인기입니다.' },
    '더리미장어마을': { lat: 37.72410, lng: 126.51309, type: 'food', desc: '강화 해안동로 선원면에 위치한 대표 갯벌장어 미식 거리로 쫄깃한 참숯 장어구이가 인기입니다.' },
    '강화씨사이드리조트': { lat: 37.61429, lng: 126.49789, type: 'activity', desc: '동양 최대 규모 1.8km 트랙을 자랑하는 강화 대표 루지 & 곤돌라 액티비티 명소입니다.' },
    '강화씨사이드리조트루지': { lat: 37.61429, lng: 126.49789, type: 'activity', desc: '동양 최대 규모 1.8km 트랙을 자랑하는 강화 대표 루지 & 곤돌라 액티비티 명소입니다.' },
    '강화루지': { lat: 37.61429, lng: 126.49789, type: 'activity', desc: '동양 최대 규모 1.8km 트랙을 자랑하는 강화 대표 루지 & 곤돌라 액티비티 명소입니다.' },
    '전등사': { lat: 37.63197, lng: 126.48465, type: 'spot', desc: '삼랑성 안쪽 고즈넉한 솔숲길과 천년고찰의 정취를 함께 즐길 수 있는 강화 대표 명소입니다.' },
    '동막해변': { lat: 37.59213, lng: 126.45900, type: 'sunset', desc: '강화 남단의 대표 해수욕장이자 서해 붉은 낙조와 갯벌 체험, 오션뷰 숙소로 유명한 일몰 명소입니다.' },
    '동막해수욕장': { lat: 37.59213, lng: 126.45900, type: 'sunset', desc: '강화 남단의 대표 해수욕장이자 서해 붉은 낙조와 갯벌 체험, 오션뷰 숙소로 유명한 일몰 명소입니다.' },
    '강화평화전망대': { lat: 37.82637, lng: 126.43292, type: 'spot', desc: '강화 최북단에서 북녘 땅과 한강 하구를 한눈에 조망할 수 있는 대표 안보·풍경 전망대입니다.' },
    '평화전망대': { lat: 37.82637, lng: 126.43292, type: 'spot', desc: '강화 최북단에서 북녘 땅과 한강 하구를 한눈에 조망할 수 있는 대표 안보·풍경 전망대입니다.' },
    '교동도대룡시장': { lat: 37.78238, lng: 126.27942, type: 'food', desc: '1960~70년대 옛 골목 정취와 화개산 먹거리, 쌍화차·강냉이 간식으로 유명한 레트로 전통시장입니다.' },
    '교동대룡시장': { lat: 37.78238, lng: 126.27942, type: 'food', desc: '1960~70년대 옛 골목 정취와 화개산 먹거리, 쌍화차·강냉이 간식으로 유명한 레트로 전통시장입니다.' },
    '교동대룡리시장': { lat: 37.78238, lng: 126.27942, type: 'food', desc: '1960~70년대 옛 골목 정취와 화개산 먹거리, 쌍화차·강냉이 간식으로 유명한 레트로 전통시장입니다.' },
    '대룡시장': { lat: 37.78238, lng: 126.27942, type: 'food', desc: '1960~70년대 옛 골목 정취와 화개산 먹거리, 쌍화차·강냉이 간식으로 유명한 레트로 전통시장입니다.' },
    '보문사': { lat: 37.68825, lng: 126.32156, type: 'spot', desc: '석모도 낙가산 중턱에서 서해 바다와 마애석불좌상을 함께 만날 수 있는 한국 3대 관음성지입니다.' },
    '석모도보문사': { lat: 37.68825, lng: 126.32156, type: 'spot', desc: '석모도 낙가산 중턱에서 서해 바다와 마애석불좌상을 함께 만날 수 있는 한국 3대 관음성지입니다.' },
    '석모도미네랄온천': { lat: 37.69085, lng: 126.32480, type: 'activity', desc: '서해 바다를 바라보며 천연 미네랄 노천탕에서 피로를 풀 수 있는 석모도 대표 힐링 스파입니다.' },
    '석모도미네랄스파': { lat: 37.69085, lng: 126.32480, type: 'activity', desc: '서해 바다를 바라보며 천연 미네랄 노천탕에서 피로를 풀 수 있는 석모도 대표 힐링 스파입니다.' },
    '마니산': { lat: 37.61554, lng: 126.42968, type: 'spot', desc: '단군 참성단과 서해 다도해 조망으로 유명한 강화 대표 명산입니다.' },
    '광성보': { lat: 37.66393, lng: 126.52784, type: 'spot', desc: '강화 해안동로를 따라 바다 풍경과 역사 유적을 함께 산책하기 좋은 강화 대표 돈대입니다.' },
    '초지진': { lat: 37.63264, lng: 126.53222, type: 'spot', desc: '초지대교 인근 바다 전망과 근대 역사 현장을 둘러볼 수 있는 강화 남동부 대표 유적지입니다.' },
    '강화소창체험관': { lat: 37.74815, lng: 126.48790, type: 'activity', desc: '강화 전통 직물인 소창에 직접 스탬프를 찍어 손수건을 만들어 보는 강화읍 인기 체험관입니다.' },
    '소창체험관': { lat: 37.74815, lng: 126.48790, type: 'activity', desc: '강화 전통 직물인 소창에 직접 스탬프를 찍어 손수건을 만들어 보는 강화읍 인기 체험관입니다.' },
    '고려궁지': { lat: 37.75140, lng: 126.48513, type: 'spot', desc: '강화읍 중심에 자리해 외규장각과 고목 풍경을 한적하게 거닐기 좋은 역사 공원입니다.' },
    '강화풍물시장': { lat: 37.74143, lng: 126.49283, type: 'food', desc: '밴댕이회무침, 순무김치, 인삼막걸리 등 강화 현지 로컬 먹거리가 한자리에 모인 대표 시장입니다.' },
    '풍물시장': { lat: 37.74143, lng: 126.49283, type: 'food', desc: '밴댕이회무침, 순무김치, 인삼막걸리 등 강화 현지 로컬 먹거리가 한자리에 모인 대표 시장입니다.' },
    '외포항': { lat: 37.70142, lng: 126.37388, type: 'food', desc: '신선한 꽃게탕과 새우젓, 갈매기 떼 풍경으로 유명한 강화 서쪽 해안 포구입니다.' },
    '외포리선착장': { lat: 37.70142, lng: 126.37388, type: 'food', desc: '신선한 꽃게탕과 새우젓, 갈매기 떼 풍경으로 유명한 강화 서쪽 해안 포구입니다.' },
    '민머루해변': { lat: 37.65052, lng: 126.33407, type: 'sunset', desc: '석모도 남쪽의 한적한 갯벌 해변으로 서해 낙조 감상 포인트로 손꼽힙니다.' },
    '강화레포츠파크': { lat: 37.67425, lng: 126.46280, type: 'activity', desc: '짚라인, 클라이밍, 고카트 등 온 가족이 즐길 수 있는 강화 대표 야외 레포츠 테마파크입니다.' },
    '화개정원': { lat: 37.78855, lng: 126.29215, type: 'spot', desc: '교동도 화개산 스카이워크 전망대와 사계절 테마 정원을 함께 즐길 수 있는 최신 인기 명소입니다.' },
    '교동도화개정원': { lat: 37.78855, lng: 126.29215, type: 'spot', desc: '교동도 화개산 스카이워크 전망대와 사계절 테마 정원을 함께 즐길 수 있는 최신 인기 명소입니다.' },
    '연미정': { lat: 37.77510, lng: 126.51250, type: 'spot', desc: '한강과 임진강이 만나 서해로 흐르는 장쾌한 물길을 바라보는 강화팔경 대표 정자입니다.' },
    '강화고인돌유적': { lat: 37.77285, lng: 126.43570, type: 'spot', desc: '유네스코 세계문화유산으로 지정된 국내 최대 규모의 청동기 고인돌 유적지입니다.' },
    '대한성공회강화성당': { lat: 37.74955, lng: 126.48940, type: 'spot', desc: '전통 한옥 양식과 서양 성당 구조가 어우러진 강화읍 대표 근대 건축 명소입니다.' },
    '강화성공회성당': { lat: 37.74955, lng: 126.48940, type: 'spot', desc: '전통 한옥 양식과 서양 성당 구조가 어우러진 강화읍 대표 근대 건축 명소입니다.' },
    '옥토끼우주센터': { lat: 37.65520, lng: 126.50155, type: 'activity', desc: '아이와 함께 우주 체험과 야외 공룡공원을 즐길 수 있는 강화 대표 가족 테마파크입니다.' },
    '갑곶돈대': { lat: 37.73475, lng: 126.51945, type: 'spot', desc: '강화대교 바로 옆 강화전쟁박물관과 함께 둘러보기 좋은 해안 요새 유적지입니다.' }
  };

  // Merge all 36-region (180+ verified Naver-Place spots) coordinates automatically
  if (window.RUAH_TRAVEL_COURSES && window.RUAH_TRAVEL_COURSES.PLACE_COORDS_MAP) {
    Object.assign(KNOWN_PLACE_COORDS, window.RUAH_TRAVEL_COURSES.PLACE_COORDS_MAP);
  }

  async function discoverLiveCourseForUnlistedRegion(region) {
    const cleanReg = String(region || '').replace(/(1박2일|당일치기|여행|코스|맛집|추천|가볼만한곳)/g, '').trim();
    const shortReg = cleanReg.split(/\s+/).pop() || cleanReg;
    if (!shortReg || shortReg.length < 2) return null;

    const excludeRe = /(초등학교|중학교|고등학교|대학교|경찰서|소방서|우체국|군청|시청|면사무소|읍사무소|보건소|터미널|나들목|IC|요금소|아파트|마을회관|경로당|가볼만한곳|맛집|카페|숙소|펜션|여행|코스|날씨|지도|디시|더쿠|클리앙)/i;
    const spotHintRe = /(공원|해변|해수욕장|사찰|사$|암$|계곡|폭포|전망대|스카이워크|케이블카|출렁다리|수목원|정원|마을|성$|시장|박물관|미술관|테마파크|리조트|온천|휴양림|랜드|월드|목장|호수|저수지|항$|포구|섬$|산$|동굴|서원|향교|카페|식당|갈비|장어|국수|회관|빵집|베이커리)/;

    const candidates = [];
    const seen = new Set();
    const addCandidate = (rawName, role = 'spot') => {
      const n = String(rawName || '').replace(/\s+/g, ' ').trim();
      if (!n || n.length < 2 || n.length > 20) return;
      if (excludeRe.test(n) || isSuspiciousPlaceName(n)) return;
      const k = n.replace(/\s+/g, '');
      if (seen.has(k) || k === shortReg.replace(/\s+/g, '')) return;
      seen.add(k);
      candidates.push({ name: n, role });
    };

    try {
      // 1) Wikipedia KO search for real landmarks in this county/city
      const wikiRes = await fetch(
        `https://ko.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(shortReg + ' 관광 명소')}&utf8=&format=json&origin=*&srlimit=12`
      );
      if (wikiRes.ok) {
        const wData = await wikiRes.json();
        for (const h of (wData?.query?.search || [])) {
          const t = String(h.title || '').replace(/\s*\([^)]*\)\s*/g, '').trim();
          if (spotHintRe.test(t)) addCandidate(t, 'spot');
        }
      }
    } catch {}

    try {
      // 2) Naver Real-Time Autocomplete for popular local spots / food / cafes
      const acQueries = [`${shortReg} 맛집 `, `${shortReg} 카페 `, `${shortReg} `];
      for (const q of acQueries) {
        const acData = await fetchJsonp(
          `https://ac.search.naver.com/nx/ac?q=${encodeURIComponent(q)}&con=1&frm=nv&ans=2&r_format=json&r_enc=UTF-8&r_unicode=0&t_koreng=1&run=2&rev=4&q_enc=UTF-8&st=100`,
          '_callback',
          3500
        ).catch(() => null);
        const rows = Array.isArray(acData?.items?.[0]) ? acData.items[0] : [];
        for (const r of rows) {
          const term = Array.isArray(r) ? String(r[0] || '').trim() : '';
          if (!term) continue;
          const stripped = term.replace(new RegExp('^' + shortReg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*(맛집|카페)?\\s*'), '').trim();
          if (stripped.length >= 2 && spotHintRe.test(stripped)) {
            addCandidate(term.includes(shortReg) && term.length <= 16 ? term : stripped, q.includes('맛집') ? 'food' : (q.includes('카페') ? 'cafe' : 'spot'));
          }
        }
      }
    } catch {}

    // 3) Geocode candidates via Nominatim to verify real Korean coordinates
    const verified = [];
    for (const c of candidates.slice(0, 12)) {
      if (verified.length >= 5) break;
      const coord = lookupKnownPlaceCoords(c.name) || await geocodeSpotNominatim(c.name, shortReg);
      if (coord && isValidKoreaCoord(coord.lat, coord.lng)) {
        verified.push({
          placeName: c.name,
          lat: coord.lat,
          lng: coord.lng,
          type: c.role
        });
      }
    }

    if (verified.length < 3) return null;

    const timeSlots = ['오전 10:30', '오후 12:30', '오후 2:10', '오후 3:50', '오후 5:30'];
    const steps = verified.slice(0, 5).map((v, i) => ({
      placeName: v.placeName,
      lat: v.lat,
      lng: v.lng,
      title: `${timeSlots[i] || `코스 ${i + 1}`} · ${shortReg} 대표 인기 스팟 ${v.placeName}`,
      desc: `${shortReg} 여행에서 네이버 검색과 방문객 후기가 검증된 실존 인기 명소 '${v.placeName}'에서 여유롭게 풍경과 로컬 매력을 만끽합니다.`
    }));
    try { optimizeStepsByGeography(steps, shortReg); } catch {}
    return steps;
  }

  const VERIFIED_GANGHWA_CATALOG = [
    { placeName: '강화 더리미장어마을', lat: 37.72410, lng: 126.51309, type: 'food', desc: '강화 해안동로 선원면에 위치한 대표 갯벌장어 미식 거리로 참숯 장어구이가 인기입니다.' },
    { placeName: '강화풍물시장', lat: 37.74143, lng: 126.49283, type: 'food', desc: '밴댕이회무침, 순무김치, 인삼막걸리 등 강화 현지 로컬 먹거리가 모인 대표 맛집 시장입니다.' },
    { placeName: '조양방직', lat: 37.74180, lng: 126.48920, type: 'cafe', desc: '방직공장을 개조한 강화읍 대표 레트로 감성 카페로 커피와 베이커리가 인기입니다.' },
    { placeName: '전등사', lat: 37.63197, lng: 126.48465, type: 'spot', desc: '삼랑성 안쪽 고즈넉한 솔숲길과 천년고찰 풍경을 즐길 수 있는 강화 대표 명소입니다.' },
    { placeName: '강화씨사이드리조트', lat: 37.61429, lng: 126.49789, type: 'activity', desc: '1.8km 트랙을 달리는 강화 네이버 플레이스 방문자 1위 루지·곤돌라 액티비티 명소입니다.' },
    { placeName: '동막해변', lat: 37.59213, lng: 126.45900, type: 'sunset', desc: '강화 남단의 대표 해수욕장이자 서해 낙조 감상 및 오션뷰 숙소로 유명한 일몰 명소입니다.' },
    { placeName: '광성보', lat: 37.66393, lng: 126.52784, type: 'spot', desc: '강화 해안동로를 따라 바다 풍경과 역사 유적을 함께 산책하기 좋은 대표 돈대입니다.' },
    { placeName: '강화소창체험관', lat: 37.74815, lng: 126.48790, type: 'activity', desc: '전통 소창 직물에 직접 스탬프를 찍어 손수건을 만드는 강화읍 인기 체험 명소입니다.' },
    { placeName: '강화레포츠파크', lat: 37.67425, lng: 126.46280, type: 'activity', desc: '짚라인, 클라이밍, 고카트 등 온 가족이 함께 즐기는 강화 대표 야외 액티비티 파크입니다.' },
    { placeName: '외포항', lat: 37.70142, lng: 126.37388, type: 'food', desc: '신선한 꽃게탕과 젓갈시장, 서해 바다 풍경으로 유명한 강화 대표 포구입니다.' }
  ];

  const _geocodeRuntimeCache = new Map();
  let _geocodeInFlight = false;

  function isSuspiciousPlaceName(spotName) {
    const raw = String(spotName || '').trim();
    const compact = raw.replace(/\s+/g, '');
    if (!compact || compact.length < 2) return true;
    // Generic non-place words
    if (/^(맛집|카페|숙소|여행지|가볼만한곳|액티비티|식당|점심|저녁|아침|단계|코스|일정|휴식|체크인)$/.test(compact)) return true;
    // Descriptive non-business phrases
    if (/(근처\s*맛집|인근\s*맛집|인근\s*카페|오션뷰\s*맛집|오션뷰\s*숙소|현지인\s*맛집|현지인\s*추천|주변\s*식당|및\s*휴식|일몰\s*감상|숙소\s*체크인|추천\s*코스)/.test(raw)) return true;
    // AI-hallucinated long compound names (e.g. "국화저수지앞토속마늘장어")
    if (compact.length >= 10 && !raw.includes(' ') && /(앞|근처|인근|주변|토속|원조|마늘|오션뷰|로컬|현지인|뷰맛집|숨은|추천)/.test(compact)) return true;
    if (compact.length >= 12 && /(앞토속|저수지앞|해변앞|산앞|입구앞)/.test(compact)) return true;
    return false;
  }

  function lookupKnownPlaceCoords(spotName) {
    const key = String(spotName || '').replace(/\s+/g, '').trim();
    if (!key || isSuspiciousPlaceName(spotName)) return null;
    if (KNOWN_PLACE_COORDS[key]) return { lat: KNOWN_PLACE_COORDS[key].lat, lng: KNOWN_PLACE_COORDS[key].lng, verified: true };
    if (_geocodeRuntimeCache.has(key)) return _geocodeRuntimeCache.get(key);
    for (const [k, coords] of Object.entries(KNOWN_PLACE_COORDS)) {
      if (k.length >= 3 && Math.abs(key.length - k.length) <= 4 && (key.includes(k) || k.includes(key))) {
        return { lat: coords.lat, lng: coords.lng, verified: true };
      }
    }
    return null;
  }

  function resolveSpotCoords(step, cleanSpot) {
    if (isSuspiciousPlaceName(cleanSpot)) return null;
    const known = lookupKnownPlaceCoords(cleanSpot);
    if (known && isValidKoreaCoord(known.lat, known.lng)) {
      return { lat: Number(known.lat), lng: Number(known.lng) };
    }
    if (step && isValidKoreaCoord(step.lat, step.lng)) {
      return { lat: Number(step.lat), lng: Number(step.lng) };
    }
    return null;
  }

  function haversineKm(a, b) {
    const toRad = d => (d * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  function evaluateRouteVerification(spots) {
    const validCoords = spots.map(sp => sp.coords).filter(Boolean);
    let medianCoord = null;
    if (validCoords.length >= 2) {
      const lats = validCoords.map(c => c.lat).sort((a, b) => a - b);
      const lngs = validCoords.map(c => c.lng).sort((a, b) => a - b);
      const mid = Math.floor(lats.length / 2);
      medianCoord = { lat: lats[mid], lng: lngs[mid] };
    }

    return spots.map(sp => {
      if (isSuspiciousPlaceName(sp.cleanSpot)) {
        return Object.assign({}, sp, { verified: false, verifyReason: '가상·합성 상호명 의심', coords: null });
      }
      if (!sp.coords || !isValidKoreaCoord(sp.coords.lat, sp.coords.lng)) {
        return Object.assign({}, sp, { verified: false, verifyReason: '네이버 지도 좌표 미확인', coords: null });
      }
      if (medianCoord && haversineKm(sp.coords, medianCoord) > 85) {
        return Object.assign({}, sp, { verified: false, verifyReason: '동선 지역 이탈 의심', coords: null });
      }
      return Object.assign({}, sp, { verified: true, verifyReason: '실존 장소 확인' });
    });
  }

  function inferStepCategory(step) {
    // Check placeName FIRST so transition phrases in title (e.g. "루지에서 해안도로 타고 동막해변 일몰") never misclassify the destination!
    const placeOnly = String(step?.placeName || '').trim();
    const matchCat = (s) => {
      if (/(해변|해수욕장|일몰|낙조|노을|숙소|체크인|펜션|호텔)/.test(s)) return 'sunset';
      if (/(카페|방직|커피|디저트|베이커리|브런치)/.test(s)) return 'cafe';
      if (/(장어|맛집|식당|갈비|국수|횟집|회센터|어시장|풍물시장|대룡시장|시장|먹거리|점심|저녁|식사)/.test(s)) return 'food';
      if (/(루지|씨사이드|액티비티|체험|레포츠|온천|스파|테마파크|우주센터|곤돌라|케이블카)/.test(s)) return 'activity';
      if (/(사찰|전등사|보문사|전망대|돈대|광성보|초지진|고려궁지|마니산|정원|공원|성당|유적|박물관)/.test(s)) return 'spot';
      return '';
    };
    const fromPlace = matchCat(placeOnly);
    if (fromPlace) return fromPlace;
    const fromAll = matchCat((step?.title || '') + ' ' + (step?.desc || ''));
    return fromAll || 'spot';
  }

  function pickFallbackVerifiedSpot(steps, idx, region) {
    const used = new Set(steps.map((s, i) => i === idx ? '' : cleanSpotSearchTerm(s, region).replace(/\s+/g, '')));
    const desiredType = inferStepCategory(steps[idx]);

    // Find reference coordinate from adjacent valid step
    let refCoord = null;
    for (const delta of [-1, 1, -2, 2]) {
      const nb = steps[idx + delta];
      if (!nb) continue;
      const c = resolveSpotCoords(nb, cleanSpotSearchTerm(nb, region));
      if (c) { refCoord = c; break; }
    }

    if (/강화|교동|석모/.test(region || '')) {
      const candidates = VERIFIED_GANGHWA_CATALOG.filter(item => {
        const k = item.placeName.replace(/\s+/g, '');
        for (const u of used) {
          if (u && (u.includes(k) || k.includes(u))) return false;
        }
        return true;
      });
      if (candidates.length) {
        candidates.sort((a, b) => {
          const typeScoreA = a.type === desiredType ? -10 : 0;
          const typeScoreB = b.type === desiredType ? -10 : 0;
          const distA = refCoord ? haversineKm(refCoord, a) : 0;
          const distB = refCoord ? haversineKm(refCoord, b) : 0;
          return (typeScoreA + distA) - (typeScoreB + distB);
        });
        return candidates[0];
      }
    }
    return null;
  }

  async function queryGeminiReplacementSpot(apiKey, badStep, steps, idx, region) {
    if (!apiKey) return null;
    const usedNames = steps
      .filter((_, i) => i !== idx)
      .map(s => cleanSpotSearchTerm(s, region))
      .filter(Boolean);
    const prevName = idx > 0 ? cleanSpotSearchTerm(steps[idx - 1], region) : '';
    const nextName = idx < steps.length - 1 ? cleanSpotSearchTerm(steps[idx + 1], region) : '';
    const roleHint = inferStepCategory(badStep);
    const roleKor = { food: '식당/맛집', cafe: '감성 카페', activity: '액티비티/체험', sunset: '해변/일몰/숙소', spot: '관광 명소' }[roleHint] || '명소';

    const prompt = [
      '지역: ' + (region || '국내여행'),
      '교체 대상(미확인 상호): ' + (badStep.placeName || badStep.title),
      '원래 역할: ' + roleKor,
      prevName ? ('이전 코스: ' + prevName) : '',
      nextName ? ('다음 코스: ' + nextName) : '',
      usedNames.length ? ('이미 포함된 장소(중복 절대 금지): ' + usedNames.join(', ')) : '',
      '',
      'Google 검색으로 네이버 플레이스에 실제 등록되어 영업 중인 단 하나의 정식 상호명/명소명 1곳을 찾아주세요.',
      '이전 코스와 다음 코스 사이(또는 최단 동선 인근)에 위치한 실존 장소여야 하며, 가상 합성 상호명 절대 금지입니다.',
      '반드시 코드블록 없이 순수 JSON 객체만 출력하세요:',
      '{"placeName":"정식상호명","lat":37.7241,"lng":126.5131,"title":"오후 12:30 · 정식상호명 방문","desc":"추천 이유와 대표 메뉴/포인트 2문장"}'
    ].filter(Boolean).join('\n');

    try {
      const res = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            tools: [{ googleSearch: {} }],
            generationConfig: { temperature: 0.2 }
          })
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return null;
      const parsed = JSON.parse(jsonMatch[0]);
      const pName = cleanSpotSearchTerm(parsed.placeName || '', region);
      if (!pName || isSuspiciousPlaceName(pName)) return null;
      let lat = Number(parsed.lat);
      let lng = Number(parsed.lng);
      if (!isValidKoreaCoord(lat, lng)) {
        const geo = lookupKnownPlaceCoords(pName) || await geocodeSpotNominatim(pName, region);
        if (!geo) return null;
        lat = geo.lat;
        lng = geo.lng;
      }
      return {
        placeName: pName,
        lat,
        lng,
        title: parsed.title || pName,
        desc: parsed.desc || ''
      };
    } catch (e) {
      return null;
    }
  }

  async function replaceUnverifiedRouteSteps(steps, region, apiKey) {
    if (!Array.isArray(steps) || !steps.length) return { replacedCount: 0, replacedNames: [] };

    const spots = steps.map((st, i) => {
      const cleanSpot = cleanSpotSearchTerm(st, region);
      return { idx: i + 1, step: st, cleanSpot, coords: resolveSpotCoords(st, cleanSpot) };
    });
    const evaluated = evaluateRouteVerification(spots);

    let replacedCount = 0;
    const replacedNames = [];

    for (let i = 0; i < evaluated.length; i++) {
      if (evaluated[i].verified) continue;
      const badName = evaluated[i].cleanSpot;

      // First try Nominatim for non-suspicious names that just lacked coords
      if (!isSuspiciousPlaceName(badName)) {
        const nom = await geocodeSpotNominatim(badName, region);
        if (nom && isValidKoreaCoord(nom.lat, nom.lng)) {
          steps[i].lat = nom.lat;
          steps[i].lng = nom.lng;
          continue;
        }
      }

      // Replace unverified / hallucinated place via Gemini Google Search or verified regional catalog
      let replacement = await queryGeminiReplacementSpot(apiKey, steps[i], steps, i, region);
      if (!replacement) {
        const fb = pickFallbackVerifiedSpot(steps, i, region);
        if (fb) {
          const timeSlots = ['오전 10:30', '오후 12:30', '오후 2:30', '오후 4:30', '오후 6:00'];
          replacement = {
            placeName: fb.placeName,
            lat: fb.lat,
            lng: fb.lng,
            title: (timeSlots[i] || ('코스 ' + (i + 1))) + ' · ' + fb.placeName,
            desc: fb.desc
          };
        }
      }

      if (replacement) {
        steps[i] = {
          placeName: replacement.placeName,
          lat: replacement.lat,
          lng: replacement.lng,
          title: replacement.title,
          desc: replacement.desc
        };
        replacedCount++;
        replacedNames.push(badName + ' → ' + replacement.placeName);
      }
    }

    if (replacedCount > 0) {
      optimizeStepsByGeography(steps, region);
    }
    return { replacedCount, replacedNames };
  }

  function optimizeStepsByGeography(steps, region) {
    if (!Array.isArray(steps) || steps.length < 3) return { optimized: false, savedKm: 0 };

    const items = steps.map((st, idx) => {
      const cleanSpot = cleanSpotSearchTerm(st, region);
      const coords = resolveSpotCoords(st, cleanSpot);
      return { st, idx, cleanSpot, coords };
    });

    const geoIndices = items.map((it, i) => (it.coords ? i : -1)).filter(i => i >= 0);
    if (geoIndices.length < 3) return { optimized: false, savedKm: 0 };

    const geoItems = geoIndices.map(i => items[i]);
    const pathLen = seq => {
      let sum = 0;
      for (let i = 0; i < seq.length - 1; i++) {
        sum += haversineKm(seq[i].coords, seq[i + 1].coords);
      }
      return sum;
    };

    const currentDist = pathLen(geoItems);
    if (currentDist < 1) return { optimized: false, savedKm: 0 };

    const lastGeo = geoItems[geoItems.length - 1];
    const lastText = ((lastGeo.st.title || '') + ' ' + (lastGeo.st.desc || '') + ' ' + lastGeo.cleanSpot);
    const fixEnd = /(일몰|낙조|노을|숙소|체크인|펜션|호텔|해변|해수욕장|마무리)/.test(lastText);

    let bestSeq = geoItems.slice();
    let bestDist = currentDist;

    function permute(arr, fixedTail) {
      if (arr.length <= 1) {
        const candidate = fixedTail ? arr.concat([fixedTail]) : arr;
        const d = pathLen(candidate);
        const tieBias = (candidate[0].idx === geoItems[0].idx) ? -0.15 : 0;
        if (d + tieBias < bestDist) {
          bestDist = d;
          bestSeq = candidate.slice();
        }
        return;
      }
      function heap(k, list) {
        if (k === 1) {
          const candidate = fixedTail ? list.concat([fixedTail]) : list;
          const d = pathLen(candidate);
          const tieBias = (candidate[0].idx === geoItems[0].idx) ? -0.15 : 0;
          if (d + tieBias < bestDist) {
            bestDist = d;
            bestSeq = candidate.slice();
          }
          return;
        }
        for (let i = 0; i < k; i++) {
          heap(k - 1, list);
          const swapIdx = (k % 2 === 0) ? i : 0;
          const tmp = list[swapIdx];
          list[swapIdx] = list[k - 1];
          list[k - 1] = tmp;
        }
      }
      heap(arr.length, arr.slice());
    }

    if (geoItems.length <= 7) {
      if (fixEnd) {
        permute(geoItems.slice(0, -1), lastGeo);
      } else {
        permute(geoItems.slice(), null);
      }
    }

    const savedKm = currentDist - bestDist;
    if (bestDist >= currentDist * 0.88 || savedKm < 2.0) {
      return { optimized: false, savedKm: 0 };
    }

    const reordered = steps.slice();
    geoIndices.forEach((slotIdx, k) => {
      reordered[slotIdx] = bestSeq[k].st;
    });

    const timeSlots = ['오전 10:30', '오후 12:30', '오후 2:30', '오후 4:30', '오후 6:00', '오후 7:30'];
    const timePrefixRe = /^(오전|오후|아침|점심|저녁)\s*\d{1,2}(:\d{2}|시)\s*[·:\-]\s*/;
    reordered.forEach((st, i) => {
      if (st && typeof st.title === 'string' && timePrefixRe.test(st.title)) {
        st.title = st.title.replace(timePrefixRe, (timeSlots[i] || ('코스 ' + (i + 1))) + ' · ');
      }
    });

    for (let i = 0; i < steps.length; i++) {
      steps[i] = reordered[i];
    }
    return { optimized: true, savedKm: Number(savedKm.toFixed(1)) };
  }

  function sanitizeNaverRouteLabel(name) {
    return String(name || '장소')
      .replace(/[,:/\\?#&]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || '장소';
  }

  function getNaverMapUrl(spotName, region) {
    const reg = (region || '').trim();
    let spot = (spotName || '').trim();

    spot = spot
      .replace(/\s*(및|그리고|와|과)\s*(휴식|체험|산책|관람|식사|힐링|투어|포토타임).*$/g, '')
      .replace(/(탐방|관람|방문|체험|즐기기|코스|총정리|추천|산책|식사|투어)$/g, '')
      .trim();

    if (spot.includes('동막해변') && spot.includes('맛집')) {
      spot = '동막해변 맛집';
    } else if (spot.includes('교동도') && spot.includes('대룡시장')) {
      spot = '교동도 대룡시장';
    } else if (spot.includes('오션뷰 맛집') || spot === '맛집' || spot === '현지인 맛집') {
      spot = reg ? (reg + ' 맛집') : '맛집';
    } else if (spot.includes('감성 카페') || spot === '카페') {
      spot = reg ? (reg + ' 카페') : '카페';
    } else if (spot.includes('숙소') || spot.includes('펜션 체크인')) {
      spot = reg ? (reg + ' 숙소') : '숙소';
    }

    if (!spot || spot === '단계' || spot.includes('단계') || spot.length < 2) {
      spot = reg || '여행지';
    }

    const isGenericKeyword = /^(맛집|카페|숙소|여행지|가볼만한곳|액티비티|펜션|호텔|체험)$/.test(spot);
    let query = spot;
    if (reg && !spot.includes(reg) && isGenericKeyword) {
      query = reg + ' ' + spot;
    }

    query = query.replace(/\s*단계\s*$/g, '').trim();
    return 'https://map.naver.com/p/search/' + encodeURIComponent(query);
  }

  function buildNaverMultiDirectionsUrl(spots, region) {
    if (!Array.isArray(spots) || !spots.length) {
      return getNaverMapUrl('', region);
    }

    const geoStops = spots
      .map(sp => {
        const coords = sp.coords || resolveSpotCoords(sp.step, sp.cleanSpot);
        if (!coords || !isValidKoreaCoord(coords.lat, coords.lng)) return null;
        const m = wgs84ToWebMercator(coords.lat, coords.lng);
        return {
          name: sanitizeNaverRouteLabel(sp.cleanSpot),
          x: m.x,
          y: m.y
        };
      })
      .filter(Boolean);

    // Verified Naver Map PC Web multi-waypoint car directions format:
    // https://map.naver.com/p/directions/{startX},{startY},{startName}/{endX},{endY},{endName}/{via1}:{via2}:.../car
    if (geoStops.length >= 2) {
      const start = geoStops[0];
      const end = geoStops[geoStops.length - 1];
      const vias = geoStops.slice(1, -1).slice(0, 5);
      const startSeg = start.x + ',' + start.y + ',' + encodeURIComponent(start.name);
      const endSeg = end.x + ',' + end.y + ',' + encodeURIComponent(end.name);
      const viaSeg = vias.length
        ? vias.map(v => v.x + ',' + v.y + ',' + encodeURIComponent(v.name)).join(':')
        : '-';
      return 'https://map.naver.com/p/directions/' + startSeg + '/' + endSeg + '/' + viaSeg + '/car';
    }

    // Never fall back to Google Maps: keep user 100% on Naver Map search if coordinates are missing/unverified
    if (spots.length >= 2) {
      const targetSpot = spots.find(s => !s.coords) || spots[spots.length - 1];
      return getNaverMapUrl(targetSpot.cleanSpot, region);
    }

    return getNaverMapUrl(spots[0].cleanSpot, region);
  }

  async function geocodeSpotNominatim(spotName, region) {
    const key = String(spotName || '').replace(/\s+/g, '').trim();
    if (!key) return null;
    if (_geocodeRuntimeCache.has(key)) return _geocodeRuntimeCache.get(key);

    const queries = [spotName];
    if (region && !spotName.includes(region)) {
      queries.push(region + ' ' + spotName);
    }

    for (const q of queries) {
      try {
        const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=kr&q=' + encodeURIComponent(q);
        const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
        if (!res.ok) continue;
        const arr = await res.json();
        if (Array.isArray(arr) && arr[0]) {
          const lat = Number(arr[0].lat);
          const lng = Number(arr[0].lon);
          if (isValidKoreaCoord(lat, lng)) {
            const coord = { lat, lng };
            _geocodeRuntimeCache.set(key, coord);
            return coord;
          }
        }
      } catch (e) {
        // Ignore network/rate-limit errors silently
      }
    }
    _geocodeRuntimeCache.set(key, null);
    return null;
  }

  async function ensureRouteStepCoordinates(steps, region) {
    if (!Array.isArray(steps) || !steps.length || _geocodeInFlight) return;
    const missing = [];
    for (const st of steps) {
      const cleanSpot = cleanSpotSearchTerm(st, region);
      if (isValidKoreaCoord(st.lat, st.lng)) continue;
      const known = lookupKnownPlaceCoords(cleanSpot);
      if (known) {
        st.lat = known.lat;
        st.lng = known.lng;
        continue;
      }
      const key = String(cleanSpot || '').replace(/\s+/g, '').trim();
      if (!_geocodeRuntimeCache.has(key)) {
        missing.push({ st, cleanSpot });
      }
    }

    if (!missing.length) return;
    _geocodeInFlight = true;
    let updated = false;
    try {
      for (const item of missing) {
        const coord = await geocodeSpotNominatim(item.cleanSpot, region);
        if (coord) {
          item.st.lat = coord.lat;
          item.st.lng = coord.lng;
          updated = true;
        }
      }
    } finally {
      _geocodeInFlight = false;
    }

    if (updated) {
      const optRes = optimizeStepsByGeography(steps, region);
      if (optRes.optimized) {
        renderBlogPreview();
        scheduleBlogAutoSave();
        return;
      }
      const spots = steps.map((st, i) => {
        const cleanSpot = cleanSpotSearchTerm(st, region);
        return { idx: i + 1, step: st, cleanSpot, coords: resolveSpotCoords(st, cleanSpot) };
      });
      const freshUrl = buildNaverMultiDirectionsUrl(spots, region);
      document.querySelectorAll('a[data-route-directions="1"]').forEach(a => {
        a.setAttribute('href', freshUrl);
      });
      for (let i = 0; i < spots.length - 1; i++) {
        const segUrl = buildNaverMultiDirectionsUrl([spots[i], spots[i + 1]], region);
        document.querySelectorAll('[data-route-segment="' + i + '"]').forEach(el => {
          el.setAttribute('href', segUrl);
          if (el.namespaceURI === 'http://www.w3.org/2000/svg') {
            el.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', segUrl);
          }
        });
      }
      scheduleBlogAutoSave();
    }
  }

  function renderRouteSvgVisual(spots, region) {
    if (!spots || !spots.length) return '';
    const N = spots.length;
    const W = 800;
    const H = 220;
    const paddingX = 72;
    const stepX = N > 1 ? (W - paddingX * 2) / (N - 1) : 0;

    // Alternating top (y=74, card above) and bottom (y=146, card below) leaves
    // the entire center band (y=93..127) clean for clickable segment route buttons
    const nodes = spots.map((sp, i) => {
      const x = Math.round(paddingX + i * stepX);
      const y = (i % 2 === 0) ? 74 : 146;
      return Object.assign({}, sp, { x: x, y: y });
    });

    const segColors = ['#10B981', '#0EA5E9', '#6366F1', '#EC4899', '#F59E0B'];
    let segmentsSvg = '';
    for (let i = 0; i < nodes.length - 1; i++) {
      const curr = nodes[i];
      const next = nodes[i + 1];
      const midX = Math.round((curr.x + next.x) / 2);
      const midY = Math.round((curr.y + next.y) / 2);
      const segD = 'M ' + curr.x + ' ' + curr.y + ' C ' + midX + ' ' + curr.y + ', ' + midX + ' ' + next.y + ', ' + next.x + ' ' + next.y;
      const segUrl = buildNaverMultiDirectionsUrl([curr, next], region);
      const segColor = segColors[i % segColors.length];
      const fromBadge = i === 0 ? '출발' : String(i);
      const toBadge = (i + 1 === nodes.length - 1) ? '도착' : String(i + 1);
      const tooltip = safeText(curr.cleanSpot + ' ➜ ' + next.cleanSpot + ' 네이버 자동차 길찾기');

      segmentsSvg += `
        <a href="${segUrl}" xlink:href="${segUrl}" data-route-segment="${i}" target="_blank" rel="noopener noreferrer" class="route-seg-link" style="cursor:pointer;">
          <title>${tooltip}</title>
          <path d="${segD}" fill="none" stroke="transparent" stroke-width="30" stroke-linecap="round" />
          <path class="route-seg-glow" d="${segD}" fill="none" stroke="${segColor}" stroke-width="16" stroke-opacity="0.22" stroke-linecap="round" />
          <path d="${segD}" fill="none" stroke="#334155" stroke-width="14" stroke-linecap="round" />
          <path d="${segD}" fill="none" stroke="${segColor}" stroke-width="7" stroke-linecap="round" />
          <path d="${segD}" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-dasharray="5,5" stroke-linecap="round" opacity="0.85" />
          <g class="route-seg-pill-wrap">
            <rect class="route-seg-pill" x="${midX - 35}" y="${midY - 12}" width="70" height="24" rx="12" fill="#0F172A" stroke="${segColor}" stroke-width="1.6" />
            <text x="${midX}" y="${midY + 4}" text-anchor="middle" fill="#F8FAFC" font-size="10" font-weight="bold" font-family="'Noto Sans KR', sans-serif">🚗 길찾기</text>
          </g>
        </a>`;
    }

    let pinsSvg = '';
    nodes.forEach((nd, i) => {
      const isStart = i === 0;
      const isEnd = i === nodes.length - 1;
      const isUnverified = nd.verified === false;
      const pinColor = isUnverified ? '#F59E0B' : (isStart ? '#10B981' : (isEnd ? '#F43F5E' : '#3B82F6'));
      const badgeLabel = isUnverified ? '!' : (isStart ? '출발' : (isEnd ? '도착' : String(i)));
      const cardY = (i % 2 === 0) ? 12 : 174;
      const cardW = 140;
      const cardX = Math.max(4, Math.min(W - cardW - 4, nd.x - Math.round(cardW / 2)));
      const cardCx = cardX + Math.round(cardW / 2);
      const shortName = nd.cleanSpot.length > 12 ? (nd.cleanSpot.slice(0, 11) + '..') : nd.cleanSpot;
      const nameFontSize = shortName.length >= 9 ? 10 : 11;
      const pinTooltip = safeText(isUnverified ? (nd.cleanSpot + ' (미확인 상호 - 상단 자동 교체 버튼 클릭)') : (nd.cleanSpot + ' 네이버 지도 보기'));
      const cardStroke = isUnverified ? '#F59E0B' : '#475569';
      const subText = isUnverified ? '⚠️ 미확인 상호' : ('코스 ' + nd.idx + ' 지도 ➜');
      const subColor = isUnverified ? '#FBBF24' : '#38BDF8';

      pinsSvg += `
        <a href="${nd.mapUrl}" xlink:href="${nd.mapUrl}" target="_blank" rel="noopener noreferrer" style="cursor:pointer;">
          <title>${pinTooltip}</title>
          <circle cx="${nd.x}" cy="${nd.y}" r="18" fill="${pinColor}" fill-opacity="0.25" />
          <circle cx="${nd.x}" cy="${nd.y}" r="12" fill="${pinColor}" stroke="#FFFFFF" stroke-width="2.5" />
          <text x="${nd.x}" y="${nd.y + 4}" text-anchor="middle" fill="#FFFFFF" font-size="10" font-weight="bold" font-family="'Noto Sans KR', sans-serif">${badgeLabel}</text>
          <rect x="${cardX}" y="${cardY}" width="${cardW}" height="34" rx="6" fill="#1E293B" stroke="${cardStroke}" stroke-width="${isUnverified ? 1.8 : 1}" />
          <text x="${cardCx}" y="${cardY + 15}" text-anchor="middle" fill="#F8FAFC" font-size="${nameFontSize}" font-weight="bold" font-family="'Noto Sans KR', sans-serif">${safeText(shortName)}</text>
          <text x="${cardCx}" y="${cardY + 28}" text-anchor="middle" fill="${subColor}" font-size="9" font-family="'Noto Sans KR', sans-serif">${subText}</text>
        </a>`;
    });

    const directionsUrl = buildNaverMultiDirectionsUrl(spots, region);

    return `
      <div style="width:100%;overflow-x:auto;border-radius:12px;background:linear-gradient(135deg, #0F172A 0%, #1E293B 100%);padding:14px 10px 10px;margin:10px 0;box-shadow:0 4px 14px rgba(0,0,0,0.2);">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;padding:0 6px 8px;border-bottom:1px solid #334155;margin-bottom:4px;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="font-size:14px;">🚗</span>
            <span style="font-size:12px;font-weight:700;color:#F8FAFC;">코스 1 (${safeText(spots[0].cleanSpot)}) ➜ 코스 ${spots.length} (${safeText(spots[spots.length - 1].cleanSpot)}) · 구간별 길찾기 클릭 가능</span>
          </div>
          <a href="${directionsUrl}" data-route-directions="1" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:6px;background-color:#0284C7;color:#FFFFFF;font-size:11px;font-weight:700;text-decoration:none;white-space:nowrap;">
            🧭 네이버 전체 길찾기
          </a>
        </div>
        <div style="width:100%;min-width:520px;">
          <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
            <style>
              .route-seg-link:hover .route-seg-glow { stroke-opacity: 0.6; }
              .route-seg-link:hover .route-seg-pill { fill: #0284C7; stroke: #FFFFFF; }
            </style>
            ${segmentsSvg}
            ${pinsSvg}
          </svg>
        </div>
      </div>`;
  }

  function renderVisualRouteMapPreviewHtml(steps, region) {
    if (!Array.isArray(steps) || !steps.length) return '';
    const rawSpots = steps.map((st, i) => {
      const rawTitle = st.title || '';
      const cleanSpot = cleanSpotSearchTerm(st, region);
      const mapUrl = getNaverMapUrl(cleanSpot, region);
      const coords = resolveSpotCoords(st, cleanSpot);
      return { idx: i + 1, step: st, rawTitle, cleanSpot, mapUrl, coords };
    });
    const spots = evaluateRouteVerification(rawSpots);
    const unverifiedSpots = spots.filter(sp => !sp.verified);
    const interactiveUrl = buildInteractiveRoadmapPageUrl(spots, region, state?.post?.recipe?.title || state?.post?.title || '');

    const verifyBannerHtml = unverifiedSpots.length
      ? '<div class="flex items-center justify-between flex-wrap gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-300 text-amber-900">' +
          '<div class="flex items-center gap-1.5 text-[12px] font-bold">' +
            '<span>⚠️</span>' +
            '<span>네이버 지도 미확인 상호 ' + unverifiedSpots.length + '건 감지 (' + safeText(unverifiedSpots.map(s => s.cleanSpot).join(', ')) + ')</span>' +
          '</div>' +
          '<button type="button" data-fix-unverified-route="1" class="px-2.5 py-1 rounded bg-amber-600 text-white text-[12px] font-bold hover:bg-amber-700 transition-colors cursor-pointer whitespace-nowrap">' +
            '🛠️ 실존 장소로 자동 교체' +
          '</button>' +
        '</div>'
      : '<div class="inline-flex items-center gap-1 self-start px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold whitespace-nowrap">✅ 전 코스 실존 장소 · 네이버 길찾기 검증 완료</div>';

    const gridColsClass = spots.length >= 5
      ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'
      : (spots.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3');

    const cardsHtml = spots.map((sp, i) => {
      const hasNext = i < spots.length - 1;
      const segUrl = hasNext ? buildNaverMultiDirectionsUrl([sp, spots[i + 1]], region) : '';
      const isBad = !sp.verified;
      const cardBorder = isBad ? 'border-amber-400 bg-amber-50/50' : 'border-light-outline-variant bg-light-surface-container-lowest';
      return '<div class="p-2.5 rounded-lg border ' + cardBorder + ' shadow-xs flex flex-col gap-1.5 min-w-0 hover:border-light-primary transition-all">' +
        '<div class="flex items-center justify-between gap-1 flex-nowrap">' +
          '<span class="px-1.5 py-0.5 rounded ' + (isBad ? 'bg-amber-600 text-white' : 'bg-light-primary text-light-on-primary') + ' font-mono text-[10px] font-bold whitespace-nowrap shrink-0">' + (isBad ? '⚠️ 미확인' : ('코스 ' + sp.idx)) + '</span>' +
          (hasNext
            ? '<a href="' + segUrl + '" data-route-segment="' + i + '" target="_blank" rel="noopener noreferrer" title="' + safeText(sp.cleanSpot + ' ➜ ' + spots[i + 1].cleanSpot + ' 길찾기') + '" class="text-[10.5px] font-bold text-sky-700 hover:underline inline-flex items-center gap-0.5 whitespace-nowrap shrink-0">길찾기 ➜</a>'
            : '<span class="text-[10.5px] font-bold text-light-primary whitespace-nowrap shrink-0">🏁 도착</span>') +
        '</div>' +
        '<strong class="font-title text-[12.5px] text-light-on-surface leading-snug break-keep" title="' + safeText(sp.rawTitle) + '">' + safeText(sp.cleanSpot) + '</strong>' +
        '<a href="' + sp.mapUrl + '" target="_blank" rel="noopener noreferrer" class="mt-auto inline-flex items-center gap-1 text-[11px] font-bold text-light-primary hover:underline pt-1.5 border-t border-light-outline-variant/60 whitespace-nowrap">' +
          '<span class="material-symbols-outlined text-[13px] shrink-0">map</span>' + (isBad ? '네이버 검색' : '지도·위치') +
        '</a>' +
      '</div>';
    }).join('');

    const svgVisualHtml = renderRouteSvgVisual(spots, region);

    return '<div class="p-md rounded-xl bg-gradient-to-br from-light-surface-container-low via-light-surface to-light-surface-container border-2 border-light-primary/30 shadow-sm flex flex-col gap-sm my-xs">' +
      '<div class="flex items-center justify-between flex-wrap gap-2">' +
        '<div class="flex items-center gap-2">' +
          '<span class="w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-bold text-sm shadow-xs shrink-0">🗺️</span>' +
          '<div>' +
            '<h5 class="font-title text-[15px] font-bold text-light-on-surface leading-tight">추천 여행 동선 로드맵 (코스 1 ➜ ' + spots.length + ')</h5>' +
            '<span class="font-label text-[12px] text-light-on-surface-variant">구간 선(🚗 길찾기) 클릭 시 해당 구간 네이버 자동차 길찾기 바로 열림</span>' +
          '</div>' +
        '</div>' +
        '<div class="flex items-center gap-1.5 flex-wrap">' +
          (interactiveUrl
            ? '<a href="' + interactiveUrl + '" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-md bg-light-primary text-light-on-primary text-[12px] font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-1 shadow-xs whitespace-nowrap">' +
                '<span class="material-symbols-outlined text-[14px]">open_in_new</span>블로그 공유 로드맵' +
              '</a>'
            : '') +
          '<a href="' + getNaverMapUrl('', region) + '" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-md bg-light-surface border border-light-outline-variant text-[12px] font-bold text-light-primary hover:bg-light-surface-container-high transition-colors inline-flex items-center gap-1 whitespace-nowrap">' +
            '<span class="material-symbols-outlined text-[14px]">near_me</span>' + safeText(region || '전체 지역') + ' 지도' +
          '</a>' +
        '</div>' +
      '</div>' +
      verifyBannerHtml +
      svgVisualHtml +
      '<div class="grid ' + gridColsClass + ' gap-2 pt-0.5">' +
        cardsHtml +
      '</div>' +
    '</div>';
  }

  function buildInteractiveRoadmapPageUrl(spots, region, title) {
    if (!Array.isArray(spots) || !spots.length) return '';
    const reg = String(region || '').trim();
    const routeTitle = String(title || (reg ? (reg + ' 추천 여행 동선 로드맵') : '추천 여행 동선 로드맵')).trim().slice(0, 60);
    const stopsParam = spots
      .map(sp => {
        const lat = sp.coords?.lat ?? sp.lat ?? '';
        const lng = sp.coords?.lng ?? sp.lng ?? '';
        return String(sp.cleanSpot || '').replace(/[|,]/g, ' ').trim() + ',' + lat + ',' + lng;
      })
      .join('|');
    return 'https://babting22.github.io/work-studio/route-map.html?r=' +
      encodeURIComponent(reg) +
      '&t=' + encodeURIComponent(routeTitle) +
      '&s=' + encodeURIComponent(stopsParam);
  }

  function buildStructuredRouteMapData(steps, region) {
    if (!Array.isArray(steps) || !steps.length) return null;
    const rawSpots = steps.map((st, i) => {
      const rawTitle = st.title || '';
      const cleanSpot = cleanSpotSearchTerm(st, region);
      const mapUrl = getNaverMapUrl(cleanSpot, region);
      const coords = resolveSpotCoords(st, cleanSpot);
      const badgeLabel = i === 0 ? '출발' : (i === steps.length - 1 ? '도착' : String(i));
      return { idx: i + 1, badgeLabel, step: st, rawTitle, cleanSpot, mapUrl, coords };
    });
    const spots = evaluateRouteVerification(rawSpots);
    const fullDirectionsUrl = buildNaverMultiDirectionsUrl(spots, region);
    const interactiveUrl = buildInteractiveRoadmapPageUrl(spots, region, state?.post?.recipe?.title || state?.post?.title || '');
    const segments = [];
    for (let i = 0; i < spots.length - 1; i++) {
      segments.push({
        fromIdx: i + 1,
        toIdx: i + 2,
        fromBadge: spots[i].badgeLabel,
        toBadge: spots[i + 1].badgeLabel,
        fromSpot: spots[i].cleanSpot,
        toSpot: spots[i + 1].cleanSpot,
        directionsUrl: buildNaverMultiDirectionsUrl([spots[i], spots[i + 1]], region)
      });
    }
    return {
      region: String(region || '').trim(),
      fullDirectionsUrl,
      interactiveUrl,
      spots: spots.map(sp => ({
        idx: sp.idx,
        badgeLabel: sp.badgeLabel,
        cleanSpot: sp.cleanSpot,
        title: sp.rawTitle,
        mapUrl: sp.mapUrl,
        lat: sp.coords?.lat ?? null,
        lng: sp.coords?.lng ?? null,
        verified: Boolean(sp.verified)
      })),
      segments,
      smartEditorTableHtml: renderVisualRouteMapSmartEditorTable(steps, region)
    };
  }

  function renderVisualRouteMapSmartEditorTable(steps, region) {
    if (!Array.isArray(steps) || !steps.length) return '';
    const spots = steps.map((st, i) => {
      const rawTitle = st.title || '';
      const cleanSpot = cleanSpotSearchTerm(st, region);
      const mapUrl = getNaverMapUrl(cleanSpot, region);
      const coords = resolveSpotCoords(st, cleanSpot);
      const badgeLabel = i === 0 ? '출발' : (i === steps.length - 1 ? '도착' : ('경유 ' + i));
      return { idx: i + 1, badgeLabel, step: st, rawTitle, cleanSpot, mapUrl, coords };
    });

    const directionsUrl = buildNaverMultiDirectionsUrl(spots, region);
    const interactiveUrl = buildInteractiveRoadmapPageUrl(spots, region, state?.post?.recipe?.title || state?.post?.title || '');

    const spotSpan = (spots.length % 2 === 0) ? 1 : 2;
    const totalCols = spots.length * spotSpan;
    const halfSpan = totalCols / 2;

    const cellsHtml = spots.map((sp, i) => {
      const badgeColor = i === 0 ? '#059669' : (i === spots.length - 1 ? '#E11D48' : '#2563EB');
      return '<td colspan="' + spotSpan + '" style="width:' + (100 / spots.length).toFixed(2) + '%;background-color:#FFFFFF;padding:14px 8px;border:1px solid #DDE6DE;vertical-align:top;text-align:center;line-height:1.55;">' +
        '<span style="font-size:11px;font-weight:700;color:' + badgeColor + ';">● ' + sp.badgeLabel + ' · 코스 ' + sp.idx + '</span><br>' +
        '<b style="font-size:13.5px;color:#111827;">' + safeText(sp.cleanSpot) + '</b><br>' +
        '<a href="' + sp.mapUrl + '" target="_blank" rel="noopener noreferrer" style="font-size:11.5px;font-weight:700;">📍 네이버 지도</a>' +
      '</td>';
    }).join('');

    const segments = spots.slice(0, -1).map((sp, i) => {
      const next = spots[i + 1];
      return {
        fromShort: i === 0 ? '출발' : String(i),
        toShort: (i + 1 === spots.length - 1) ? '도착' : String(i + 1),
        fromSpot: sp.cleanSpot,
        toSpot: next.cleanSpot,
        url: buildNaverMultiDirectionsUrl([sp, next], region)
      };
    });

    let segRowsHtml = '';
    for (let i = 0; i < segments.length; i += 2) {
      const left = segments[i];
      const right = segments[i + 1];
      if (right) {
        segRowsHtml += '<tr>' +
          '<td colspan="' + halfSpan + '" style="width:50%;background-color:#F8FAFC;padding:11px 12px;border:1px solid #DDE6DE;text-align:center;line-height:1.6;">' +
            '<span style="font-size:11px;font-weight:700;color:#475569;">🚗 구간 ' + (i + 1) + ' · ' + left.fromShort + ' ➜ ' + left.toShort + '</span><br>' +
            '<a href="' + left.url + '" target="_blank" rel="noopener noreferrer" style="font-size:12.5px;font-weight:700;">' + safeText(left.fromSpot) + ' → ' + safeText(left.toSpot) + ' 길찾기</a>' +
          '</td>' +
          '<td colspan="' + halfSpan + '" style="width:50%;background-color:#F8FAFC;padding:11px 12px;border:1px solid #DDE6DE;text-align:center;line-height:1.6;">' +
            '<span style="font-size:11px;font-weight:700;color:#475569;">🚗 구간 ' + (i + 2) + ' · ' + right.fromShort + ' ➜ ' + right.toShort + '</span><br>' +
            '<a href="' + right.url + '" target="_blank" rel="noopener noreferrer" style="font-size:12.5px;font-weight:700;">' + safeText(right.fromSpot) + ' → ' + safeText(right.toSpot) + ' 길찾기</a>' +
          '</td>' +
        '</tr>';
      } else {
        segRowsHtml += '<tr>' +
          '<td colspan="' + totalCols + '" style="background-color:#F8FAFC;padding:11px 12px;border:1px solid #DDE6DE;text-align:center;line-height:1.6;">' +
            '<span style="font-size:11px;font-weight:700;color:#475569;">🚗 구간 ' + (i + 1) + ' · ' + left.fromShort + ' ➜ ' + left.toShort + '</span><br>' +
            '<a href="' + left.url + '" target="_blank" rel="noopener noreferrer" style="font-size:12.5px;font-weight:700;">' + safeText(left.fromSpot) + ' → ' + safeText(left.toSpot) + ' 길찾기</a>' +
          '</td>' +
        '</tr>';
      }
    }

    return '<table border="1" cellspacing="0" cellpadding="8" style="width:100%;border-collapse:collapse;border:1px solid #C2C8BF;margin:16px 0;">' +
      '<tbody>' +
        '<tr>' +
          '<td colspan="' + totalCols + '" style="background-color:#264631;color:#FFFFFF;padding:14px 16px;text-align:center;font-size:15px;font-weight:700;border:1px solid #264631;">' +
            '🗺️ ' + safeText(region ? (region + ' 추천 여행 동선 로드맵') : '추천 여행 동선 로드맵') + ' · 코스 1 ➜ ' + spots.length +
          '</td>' +
        '</tr>' +
        '<tr>' +
          '<td colspan="' + (interactiveUrl ? halfSpan : totalCols) + '" style="width:' + (interactiveUrl ? '50%' : '100%') + ';background-color:#ECFDF5;padding:12px 10px;border:1px solid #DDE6DE;text-align:center;line-height:1.6;">' +
            '<span style="font-size:11.5px;font-weight:700;color:#065F46;">🧭 원클릭 전체 코스 안내</span><br>' +
            '<a href="' + directionsUrl + '" target="_blank" rel="noopener noreferrer" style="font-size:13px;font-weight:700;">네이버 전체 자동차 길찾기 열기 ➜</a>' +
          '</td>' +
          (interactiveUrl
            ? '<td colspan="' + halfSpan + '" style="width:50%;background-color:#EFF6FF;padding:12px 10px;border:1px solid #DDE6DE;text-align:center;line-height:1.6;">' +
                '<span style="font-size:11.5px;font-weight:700;color:#1E40AF;">🗺️ 스튜디오 인터랙티브 지도</span><br>' +
                '<a href="' + interactiveUrl + '" target="_blank" rel="noopener noreferrer" style="font-size:13px;font-weight:700;">실시간 동선 로드맵 화면 열기 ➜</a>' +
              '</td>'
            : '') +
        '</tr>' +
        '<tr>' + cellsHtml + '</tr>' +
        (segRowsHtml
          ? '<tr><td colspan="' + totalCols + '" style="background-color:#F1F5F9;padding:8px 12px;border:1px solid #DDE6DE;text-align:center;font-size:12px;font-weight:700;color:#334155;">구간별 네이버 자동차 길찾기 — 원하는 이동 구간을 눌러 바로 출발하세요</td></tr>' + segRowsHtml
          : '') +
      '</tbody>' +
    '</table>';
  }

  function compressBlogPhotoFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('이미지 읽기 실패'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(reader.result);
        img.onload = () => {
          const maxW = 1200;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleBlogPhotoFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/'));
    if (!files.length) {
      showToast('이미지 파일(JPG, PNG, WebP)을 선택해 주세요.');
      return;
    }

    const targetList = state.sourceMode === 'topic' ? (state.topic.images || []) : (state.product.images || []);
    const existingReal = targetList.filter(img => /^data:image\//i.test(img.src || ''));
    const slots = ['hero', 'freshness', 'recipe', 'origin', 'delivery'];

    for (const file of files) {
      if (existingReal.length >= 5) break;
      try {
        const dataUrl = await compressBlogPhotoFile(file);
        existingReal.push({
          id: `blog-img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name.replace(/\.[^.]+$/, ''),
          src: dataUrl,
          slot: slots[existingReal.length] || 'hero'
        });
      } catch {
        showToast(`${file.name} 이미지를 읽지 못했습니다.`);
      }
    }

    if (state.sourceMode === 'topic') {
      state.topic.images = existingReal;
    } else {
      state.product.images = existingReal;
    }
    renderAll();
    saveBlogDraft(true);
    showToast(`블로그 사진 ${files.length}장을 추가했습니다! 이제 크롬 확장으로 네이버에 바로 삽입할 수 있습니다.`);
  }

  /* ── Direct Gemini AI Blog Photo Generation & Sync ───────── */
  function extractImageFromGeminiResp(data) {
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
    return null;
  }

  function fitBlogPhotoTo4x3(dataUrl) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const W = 860;
        const H = 645;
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

  async function callGeminiSingleBlogPhoto(apiKey, scenePrompt, refDataUrl) {
    const isTopic = state.sourceMode === 'topic';
    const subjectName = isTopic
      ? (state.topic?.title || state.mainKeyword || '한국 여행 맛집')
      : (state.product.productName || state.mainKeyword || '한국 프리미엄 식품').replace(/\[[^\]]*\]/g, '').trim();
    const styleLine = isTopic && state.topic?.category === 'travel'
      ? 'Style: crisp natural daylight Korean travel magazine editorial photography, scenic realistic atmosphere, DSLR lens, rich natural colors.'
      : isTopic && state.topic?.category === 'foodspot'
        ? 'Style: inviting Korean gourmet restaurant & cafe editorial photography, warm natural light, appetizing plated signature dishes, shallow depth of field, DSLR.'
        : 'Style: warm natural morning sunlight, appetizing editorial Korean home-cooking & lifestyle photography, ceramic tableware, natural wood, DSLR shallow depth of field.';

    const refMatch = String(refDataUrl || '').match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    const packagingRule = isTopic
      ? ''
      : (refMatch
          ? 'STRICT REAL-PRODUCT COMPOSITING FIDELITY: When showing the product, composite the EXACT real product from the attached reference photo faithfully (exact silhouette, colors, and authentic appearance). NEVER invent a fake alternate package or print fake brand logos on cardboard shipping boxes.'
          : 'NO FAKE PACKAGING RULE: Show ONLY freshly cooked plated dishes and raw natural ingredients on clean tableware. NEVER invent or draw any product pouch, bag, jar, label, or branded box.');

    const fullPrompt = [
      `Photorealistic high-resolution Korean blog photography for "${subjectName}".`,
      `Scene: ${scenePrompt}`,
      styleLine,
      packagingRule,
      'STRICT REQUIREMENT: Pure photograph ONLY. Do NOT render any extra text, captions, watermarks, UI overlays, or printed logos on shipping boxes.'
    ].filter(Boolean).join('\n');
    const models = [
      { name: 'gemini-nano-banana-2.1', withConfig: true },
      { name: 'gemini-3.1-flash-image', withConfig: true },
      { name: 'gemini-2.5-flash-image', withConfig: false },
      { name: 'gemini-3.1-flash-image-preview', withConfig: true }
    ];

    let lastErr = '';
    for (const m of models) {
      try {
        const parts = [{ text: fullPrompt }];
        if (refMatch) parts.push({ inlineData: { mimeType: refMatch[1], data: refMatch[2] } });
        const generationConfig = { responseModalities: ['TEXT', 'IMAGE'] };
        if (m.withConfig) generationConfig.imageConfig = { aspectRatio: '4:3' };

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${m.name}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts }], generationConfig })
          }
        );
        if (!res.ok) {
          const body = await res.text().catch(() => '');
          let msg = `HTTP ${res.status}`;
          try { msg = `HTTP ${res.status} (${JSON.parse(body)?.error?.message?.slice(0, 90) || ''})`; } catch {}
          lastErr = `${m.name}: ${msg}`;
          continue;
        }
        const img = extractImageFromGeminiResp(await res.json());
        if (img && img.data) {
          const rawUrl = `data:${img.mimeType};base64,${img.data}`;
          return await fitBlogPhotoTo4x3(rawUrl);
        }
        lastErr = `${m.name}: 응답에 이미지 없음`;
      } catch (err) {
        lastErr = `${m.name}: ${err.message || '요청 실패'}`;
      }
    }
    throw new Error(lastErr || '이미지 생성 모델 호출 실패');
  }

  /* ── 100% Commercial Copyright-Safe Free Photo Engine (Wikimedia Commons + Openverse CC0/CC-BY) ── */
  function isCommercialSafeLicense(lic) {
    const s = String(lic || '').trim();
    if (!s) return false;
    // Strictly block NonCommercial (NC), NoDerivatives (ND), Fair Use, Copyrighted
    if (/(^|[^a-z])(nc|nd)([^a-z]|$)|non-?commercial|no-?deriv|fair\s*use|copyrighted|all\s*rights|restricted/i.test(s)) {
      return false;
    }
    return /^(cc0|pdm|public\s*domain|pd\b|by(-sa)?$|cc[\s-]*by([\s-]*sa)?(\s+\d(\.\d)?)?|공공누리\s*제?1유형|kogl\s*type\s*1)/i.test(s);
  }

  function formatSafeLicenseLabel(lic) {
    const s = String(lic || '').trim();
    const low = s.toLowerCase();
    if (low === 'cc0') return 'CC0';
    if (low === 'pdm' || low.includes('public domain') || low === 'pd') return 'Public Domain (CC0)';
    if (low === 'by') return 'CC BY';
    if (low === 'by-sa') return 'CC BY-SA';
    return s;
  }

  function isCleanSafePhotoTitle(title) {
    const t = String(title || '');
    return !/(north\s*korea|dprk|pyongyang|kim\s*jong|san\s*francisco|california|powell|market\s*street|trolley|tram|streetcar|london|paris|europe|new\s*york|coin|banknote|currency|\bwon\b|stamp|flag|coat\s*of\s*arms|map\b|logo|icon|diagram|chart|floor\s*plan|pdf|scan|poster|screenshot|mugshot|portrait|\bman\b|\bwoman\b|old\s*man|people|person)/i.test(t);
  }

  async function remoteImageToDataUrl(imgUrl) {
    try {
      const res = await fetch(imgUrl, { mode: 'cors' });
      if (!res.ok) return imgUrl;
      const blob = await res.blob();
      if (!blob || blob.size < 1000) return imgUrl;
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await new Promise((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = objUrl;
        });
        const maxW = 840;
        const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        return canvas.toDataURL('image/jpeg', 0.74);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    } catch {
      return imgUrl;
    }
  }

  async function searchWikimediaSafePhoto(query, usedUrls) {
    try {
      const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=' +
        encodeURIComponent(query) +
        '&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1200';
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      const candidates = [];
      for (const p of pages) {
        const info = p.imageinfo?.[0];
        if (!info || info.mime !== 'image/jpeg') continue;
        if ((info.width || 0) < 600 || (info.height || 0) < 350) continue;
        if (info.width < info.height * 0.8) continue;
        if (!isCleanSafePhotoTitle(p.title || '')) continue;
        const meta = info.extmetadata || {};
        const rawLic = meta.LicenseShortName?.value || '';
        if (!isCommercialSafeLicense(rawLic)) continue;
        const imgUrl = info.thumburl || info.url;
        if (!imgUrl || usedUrls.has(imgUrl)) continue;
        const licLabel = formatSafeLicenseLabel(rawLic);
        const rawArtist = String(meta.Artist?.value || 'Wikimedia Commons')
          .replace(/<[^>]+>/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 36) || 'Wikimedia Commons';
        const isCc0 = /cc0|public\s*domain/i.test(licLabel);
        candidates.push({
          url: imgUrl,
          license: licLabel,
          creator: rawArtist,
          sourceName: 'Wikimedia Commons',
          isCc0,
          creditText: isCc0
            ? '무료 상업적 이용 가능 (Wikimedia Commons · CC0)'
            : `출처: ${rawArtist} (${licLabel} · Wikimedia Commons)`
        });
      }
      candidates.sort((a, b) => (b.isCc0 ? 1 : 0) - (a.isCc0 ? 1 : 0));
      return candidates[0] || null;
    } catch {
      return null;
    }
  }

  async function searchOpenverseSafePhoto(query, usedUrls) {
    try {
      const url = 'https://api.openverse.org/v1/images/?q=' +
        encodeURIComponent(query) +
        '&license=cc0,pdm,by,by-sa&category=photograph&aspect_ratio=wide&page_size=10';
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      const items = Array.isArray(data?.results) ? data.results : [];
      const candidates = [];
      for (const item of items) {
        if (!isCommercialSafeLicense(item.license)) continue;
        const tagStr = Array.isArray(item.tags) ? item.tags.map(t => t?.name || '').join(' ') : '';
        if (!isCleanSafePhotoTitle((item.title || '') + ' ' + tagStr)) continue;
        const imgUrl = item.thumbnail || item.url;
        if (!imgUrl || usedUrls.has(imgUrl)) continue;
        const licLabel = formatSafeLicenseLabel(item.license);
        const creator = String(item.creator || 'Openverse').trim().slice(0, 36) || 'Openverse';
        const isCc0 = /cc0|public\s*domain/i.test(licLabel);
        candidates.push({
          url: imgUrl,
          license: licLabel,
          creator,
          sourceName: 'Openverse',
          isCc0,
          creditText: isCc0
            ? `무료 상업적 이용 가능 (${licLabel} · Openverse)`
            : `출처: ${creator} (${licLabel} · Openverse)`
        });
      }
      candidates.sort((a, b) => (b.isCc0 ? 1 : 0) - (a.isCc0 ? 1 : 0));
      return candidates[0] || null;
    } catch {
      return null;
    }
  }

  async function fetchCopyrightSafeCoursePhoto(stepMeta, region, topicCat, usedUrls) {
    const spotName = String(stepMeta.placeName || '').trim();
    const cat = stepMeta.stepObj ? inferStepCategory(stepMeta.stepObj) : (topicCat === 'foodspot' ? 'food' : 'spot');

    // 1. Try Wikimedia Commons first for exact real Korean landmarks & traditional foods
    const wmQueries = [];
    if (spotName && spotName.length >= 2) wmQueries.push(spotName);
    if (/장어|더리미/.test(spotName)) wmQueries.push('장어구이');
    if (/풍물시장|대룡시장|시장/.test(spotName)) wmQueries.push('전통시장');

    for (const q of wmQueries) {
      const hit = await searchWikimediaSafePhoto(q, usedUrls);
      if (hit) {
        usedUrls.add(hit.url);
        const dataUrl = await remoteImageToDataUrl(hit.url);
        return Object.assign({}, hit, { src: dataUrl });
      }
    }

    // 2. Fallback to Openverse official CC0 / CC-BY visually clean, close-up/nature-only photographs (NO foreign streets/trams!)
    const ovQueriesByCat = {
      cafe: ['latte coffee cup', 'pastry coffee', 'espresso cup'],
      food: ['grilled seafood', 'asian dinner', 'noodle bowl'],
      activity: ['mountain gondola', 'hiking mountain', 'forest trail'],
      sunset: ['ocean sunset beach', 'sea sunset', 'coastal sunset'],
      spot: ['korean temple', 'mountain coast', 'forest trail']
    };
    const ovQueries = ovQueriesByCat[cat] || ['mountain coast', 'latte coffee cup', 'ocean sunset beach'];
    for (const q of ovQueries) {
      const hit = await searchOpenverseSafePhoto(q, usedUrls);
      if (hit) {
        usedUrls.add(hit.url);
        const dataUrl = await remoteImageToDataUrl(hit.url);
        return Object.assign({}, hit, { src: dataUrl });
      }
    }

    // Final broad safe fallback
    const lastHit = await searchOpenverseSafePhoto('ocean sunset beach', usedUrls);
    if (lastHit) {
      usedUrls.add(lastHit.url);
      const dataUrl = await remoteImageToDataUrl(lastHit.url);
      return Object.assign({}, lastHit, { src: dataUrl });
    }
    return null;
  }

  const OPENAI_KEY_STORAGE = 'ruah_openai_api_key_v1';

  async function callOpenAiSingleBlogPhoto(openaiKey, prompt) {
    const fullPrompt = `${prompt} High-end Korean editorial photography, crisp natural daylight, authentic texture, ZERO text, ZERO letters, ZERO watermark.`;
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
          prompt: fullPrompt,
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
          throw new Error('OpenAI API 크레딧 잔액이 소진되었습니다 (https://platform.openai.com/settings/organization/billing/overview 에서 충전 필요).');
        }
        if (res.status === 401) {
          throw new Error('OpenAI API 키가 올바르지 않습니다.');
        }
        continue;
      }
      const data = JSON.parse(txt);
      const b64 = data?.data?.[0]?.b64_json;
      if (b64) {
        const rawUrl = `data:image/png;base64,${b64}`;
        return await compressDataUrlForBlog(rawUrl, 1080, 0.86);
      }
    }
    throw new Error(lastErr || 'OpenAI 고화질 이미지 생성 실패');
  }

  function compressDataUrlForBlog(dataUrl, maxW = 1080, quality = 0.86) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const scale = w > maxW ? maxW / w : 1;
        const c = document.createElement('canvas');
        c.width = Math.round(w * scale);
        c.height = Math.round(h * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function getRealProductRefDataUrlForBlog() {
    if (state.sourceMode === 'topic') return '';
    const isEgg = /유정란|계란|달걀|난각/.test(state.product?.productName || '');
    const samples = window.RUAH_SAMPLE_IMAGES || {};
    const found = (state.product?.images || []).find(img => {
      if (!img || img.isDefaultSample) return false;
      const src = resolveSampleDataUrl(img.originalSrc || img.src);
      if (!/^data:image\//i.test(src)) return false;
      if (!isEgg && (src === samples.eggsMain || src === samples.eggsYolk)) return false;
      return true;
    });
    return found ? resolveSampleDataUrl(found.originalSrc || found.src) : '';
  }

  function buildContextMatchedBlogPhotoPrompt(captionIdx) {
    const isTopic = state.sourceMode === 'topic';
    const cleanName = isTopic
      ? (state.topic?.title || state.mainKeyword || '추천 테마').trim()
      : (state.product?.productName || state.mainKeyword || '프리미엄 한국 식품').replace(/\[[^\]]*\]/g, '').trim();
    const p = state.post || {};
    const recTitle = (p.recipe?.title || `${cleanName} 활용 요리`).trim();
    const recIngs = (p.recipe?.ingredients || []).slice(0, 6).join(', ');
    const recStepSummary = (p.recipe?.steps || []).slice(0, 3).map(s => s.title).join(' -> ');
    const pair0 = p.pairings?.[0];
    const pairText = pair0
      ? `${pair0.name}${pair0.extraIngredients?.length ? ` (${pair0.extraIngredients.join(', ')})` : ''} — ${String(pair0.howTo || '').slice(0, 100)}`
      : `${cleanName} 집밥 조합`;
    const capText = (p.captions?.[captionIdx] || '').trim();
    const hasRef = Boolean(!isTopic && getRealProductRefDataUrlForBlog());
    const realismRules = [
      'High-end Korean commercial food magazine editorial photography, shot on 50mm DSLR lens, crisp authentic texture, natural warm window daylight.',
      'STRICT PHYSICS & FIDELITY RULES:',
      '- Every bowl, plate, bottle, jar, cup, and utensil MUST rest solidly flat on the wooden table surface (ZERO floating objects, ZERO self-pouring pitchers/bottles without a visible human hand).',
      hasRef ? '- Feature the EXACT real product bottle/package from the attached reference photo resting naturally beside the dish on the table (preserving its exact shape, cap, illustration, and Korean label faithfully; NEVER substitute a generic blank bottle or unrelated English-labeled jar).' : '',
      '- Strictly match the exact Korean dish/scene described above (do NOT substitute an iced drink or unrelated food if the recipe is a side dish/soup/salad!).',
      '- ZERO overlaid text, ZERO promotional badges, ZERO watermarks.'
    ].filter(Boolean).join('\n');

    if (captionIdx === 0) {
      return `Hero Korean editorial tabletop food photograph of "${cleanName}". Context: ${capText || p.title || cleanName}.\n${realismRules}`;
    }
    if (captionIdx === 1) {
      return `Close-up Korean editorial food photograph highlighting fresh raw ingredients, texture, and quality of "${cleanName}". Section context: ${p.sections?.[0]?.heading || ''} / ${capText}.\n${realismRules}`;
    }
    if (captionIdx === 2) {
      return [
        `Appetizing finished Korean home-cooked dish photograph specifically depicting the EXACT recipe: "${recTitle}".`,
        recIngs ? `Visible ingredients & garnish in the dish: ${recIngs}.` : '',
        recStepSummary ? `Preparation style: ${recStepSummary}.` : '',
        capText ? `Photo caption target: "${capText}".` : '',
        'Plated neatly in handmade Korean stoneware ceramic bowls on a warm sunlit oak dining table with chopsticks and cozy home-table warmth. The finished dish described in the recipe title MUST be the clear hero subject in the foreground!',
        realismRules
      ].filter(Boolean).join('\n');
    }
    if (captionIdx === 3) {
      return [
        `Inviting Korean home dining tabletop photograph specifically depicting this exact pairing menu: "${pairText}".`,
        capText ? `Photo caption target: "${capText}".` : '',
        'Served neatly in Korean ceramic tableware on a warm wooden dining table with realistic morning daylight.',
        realismRules
      ].filter(Boolean).join('\n');
    }
    return [
      `Clean Korean kitchen countertop photograph showing proper neat storage and packaging care for "${cleanName}".`,
      p.storageTip ? `Context: ${String(p.storageTip).slice(0, 120)}.` : '',
      capText ? `Photo caption target: "${capText}".` : '',
      realismRules
    ].filter(Boolean).join('\n');
  }

  async function regenerateSingleBlogPhoto(captionIdx, silent = false) {
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    const openaiKey = (localStorage.getItem(OPENAI_KEY_STORAGE) || '').trim();
    if (!orKey && !apiKey && !openaiKey) {
      if (!silent) {
        showToast('내용 맞춤 AI 사진을 생성하려면 좌측 [AI API 키 설정]에서 OpenRouter 키를 등록해 주세요.');
        document.getElementById('sidebar-api-btn')?.click();
      }
      return false;
    }

    const prompt = buildContextMatchedBlogPhotoPrompt(captionIdx);
    const refDataUrl = getRealProductRefDataUrlForBlog();
    const slotNames = ['hero', 'freshness', 'recipe', 'origin', 'delivery'];
    const labels = ['대표이미지', '품질디테일', '레시피완성컷', '식재료조합컷', '보관포장컷'];
    const slot = slotNames[captionIdx] || 'recipe';
    let compressed = '';

    if (orKey && window.RuahAiRouter?.callOpenRouterImage) {
      const orImg = await window.RuahAiRouter.callOpenRouterImage('detail_designer', {
        prompt,
        aspectRatio: '4:3',
        referenceImageDataUrl: refDataUrl
      });
      compressed = await compressDataUrlForBlog(orImg.dataUrl, 1080, 0.86);
    } else if (apiKey) {
      compressed = await callGeminiSingleBlogPhoto(apiKey, prompt, refDataUrl || null);
    } else if (openaiKey) {
      const rawUrl = await callOpenAiSingleBlogPhoto(openaiKey, prompt);
      compressed = await compressDataUrlForBlog(rawUrl, 1080, 0.86);
    }

    if (!compressed) return false;

    const newImgObj = {
      id: `blog-ctx-${slot}-${Date.now()}-${captionIdx}`,
      name: `AI실사_${labels[captionIdx] || '맞춤컷'}`,
      src: compressed,
      slot,
      isAiGenerated: true
    };

    if (state.sourceMode === 'topic') {
      const imgs = Array.isArray(state.topic.images) ? [...state.topic.images] : [];
      imgs[captionIdx] = newImgObj;
      state.topic.images = imgs;
    } else {
      const imgs = Array.isArray(state.product.images) ? [...state.product.images] : [];
      // Replace any existing image occupying this exact slot (e.g. 'recipe' or 'origin') so getPhotos() ALWAYS picks the new photo!
      const existingSlotIdx = imgs.findIndex(im => im && im.slot === slot);
      if (existingSlotIdx >= 0) {
        imgs[existingSlotIdx] = newImgObj;
      } else {
        imgs.push(newImgObj);
      }
      state.product.images = imgs.filter(Boolean);
    }

    renderAll();
    saveBlogDraft(true);
    if (!silent) {
      showToast(`✅ [${labels[captionIdx] || `사진 ${captionIdx + 1}`}] 본문 설명에 딱 맞는 실사 이미지로 교체했습니다!`);
    }
    return true;
  }

  async function generateBlogPhotosWithGemini() {
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    const openaiKey = (localStorage.getItem(OPENAI_KEY_STORAGE) || '').trim();
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const isTopicInitial = state.sourceMode === 'topic';
    if (!orKey && !apiKey && !openaiKey && !isTopicInitial) {
      showToast('고화질 AI 실사 사진 생성을 위해 좌측 [AI API 키 설정]에 OpenRouter(추천) · Gemini · OpenAI 키를 입력해 주세요.');
      const apiBtn = document.getElementById('sidebar-api-btn');
      if (apiBtn) apiBtn.click();
      return;
    }

    const btn = $('#gen-blog-photos-btn');
    const label = $('#gen-blog-photos-label');
    btn.disabled = true;

    const isTopic = state.sourceMode === 'topic';
    const topicCat = state.topic?.category || 'foodspot';
    const cleanName = isTopic
      ? (state.topic?.title || state.mainKeyword || '추천 스팟').trim()
      : (state.product.productName || state.mainKeyword || '프리미엄 식품').replace(/\[[^\]]*\]/g, '').trim();
    const regionRaw = (state.topic?.region || '').trim();
    const regionHint = isTopic && regionRaw ? ` in ${regionRaw}` : '';
    const recipeTitle = state.post.recipe?.title || `${cleanName} 가이드`;
    const firstPairing = (state.post.pairings?.[0]?.name || `${cleanName} 추천 조합`).replace(/^[①②③④\d.\s]+/, '');

    function buildCoursePhotoPrompt(st, idx) {
      const spotName = cleanSpotSearchTerm(st, regionRaw || cleanName);
      const stepDesc = String(st?.desc || st?.title || '').trim();
      const cat = inferStepCategory(st);

      const landmarkVisuals = [
        { re: /조양방직/, cue: 'atmospheric vintage red-brick Korean textile factory renovated into a retro art cafe, warm sunlight through tall industrial windows, antique wooden furniture, specialty latte and freshly baked pastries on a rustic wood table' },
        { re: /더리미|장어/, cue: 'authentic Korean charcoal-grilled mudflat eel sizzling golden-brown over glowing charcoal grill, served with fresh ginger strips, garlic, perilla leaves, and neat traditional Korean banchan side dishes, appetizing steam' },
        { re: /전등사/, cue: 'tranquil centuries-old traditional Korean Buddhist mountain temple with ornate colorful dancheong wooden eaves nestled among lush green pine trees and stone lanterns in crisp golden afternoon sunlight' },
        { re: /씨사이드리조트|루지/, cue: 'sunny scenic Korean hillside luge racing track winding down a green mountain with coastal West Sea panorama in the background and colorful cable car gondolas against a bright blue sky' },
        { re: /동막해변|민머루해변/, cue: 'breathtaking golden-crimson West Sea sunset over a wide serene Korean coastal tidal flat beach, glowing orange sky reflected on calm shallow sea water, peaceful romantic evening atmosphere' },
        { re: /평화전망대/, cue: 'panoramic scenic Korean hilltop observatory deck overlooking a wide tranquil river estuary, coastal green hills, and clear bright sky' },
        { re: /대룡시장/, cue: 'nostalgic charming 1970s Korean retro traditional market alley with vintage wooden storefronts, warm daylight, and appetizing traditional Korean street snacks' },
        { re: /풍물시장/, cue: 'vibrant authentic Korean local traditional market food spread featuring fresh spicy sashimi salad, turnip kimchi, and crispy savory Korean pancakes on a warm dining table' },
        { re: /보문사/, cue: 'serene Korean coastal mountain temple nestled along dramatic granite cliffside overlooking the sparkling West Sea under bright natural light' },
        { re: /미네랄온천|온천|스파/, cue: 'relaxing Korean outdoor mineral hot spring stone bath with gentle rising steam overlooking a scenic coastal sea view' },
        { re: /화개정원/, cue: 'scenic Korean botanical hillside garden and modern panoramic skywalk observatory overlooking coastal sea islands in vibrant daylight' },
        { re: /광성보|초지진|갑곶돈대|고려궁지/, cue: 'historic Korean coastal stone fortress wall and traditional wooden pavilion overlooking shimmering sea and lush green pine hills in bright natural sunlight' },
        { re: /소창체험관/, cue: 'bright cozy traditional Korean hanok textile craft studio with natural white cotton linen fabric, wooden stamps, and sunlit courtyard window' },
        { re: /레포츠파크/, cue: 'energetic outdoor Korean forest adventure park with ziplines and wooden activity courses surrounded by lush green mountain trees under clear blue sky' }
      ];

      const matchedLandmark = landmarkVisuals.find(l => l.re.test(spotName) || l.re.test(stepDesc));
      if (matchedLandmark) {
        return `Ultra-photorealistic Korean travel editorial photograph for Course ${idx + 1} "${spotName}"${regionHint}: ${matchedLandmark.cue}. Shot on 35mm DSLR, crisp natural light, rich true-to-life colors, ZERO text, ZERO letters on signs, ZERO watermark.`;
      }

      const categoryCue = {
        food: `authentic appetizing Korean local restaurant gourmet dish and steaming table spread representing "${spotName}"${regionHint} (${stepDesc.slice(0, 80)}), warm natural dining daylight, neat ceramic tableware, shallow depth of field`,
        cafe: `inviting scenic Korean specialty cafe interior and sunlit window table representing "${spotName}"${regionHint} (${stepDesc.slice(0, 80)}), artisan coffee and bakery dessert, cozy architectural aesthetic`,
        activity: `vibrant daytime outdoor Korean travel activity and scenic experience at "${spotName}"${regionHint} (${stepDesc.slice(0, 80)}), energetic bright atmosphere, natural blue sky`,
        sunset: `stunning golden-hour Korean coastal sunset landscape and cozy scenic stay atmosphere at "${spotName}"${regionHint} (${stepDesc.slice(0, 80)}), glowing warm orange evening sky`,
        spot: `scenic Korean travel landmark and natural landscape view of "${spotName}"${regionHint} (${stepDesc.slice(0, 80)}), crisp daylight, editorial travel magazine composition`
      }[cat] || `photorealistic Korean travel photograph of "${spotName}"${regionHint}`;

      return `Ultra-photorealistic Korean travel editorial photograph for Course ${idx + 1} "${spotName}": ${categoryCue}. Shot on 35mm DSLR, natural colors, ZERO text, ZERO letters, ZERO watermark.`;
    }

    let plan;
    let existingUploaded = null;
    const slotKeys = ['hero', 'freshness', 'recipe', 'origin', 'delivery'];
    let isCourseSyncedPlan = false;

    if (isTopic) {
      // Only preserve manually uploaded user photos (never treat stale previously AI-generated photos as user uploads!)
      existingUploaded = (state.topic.images || []).find(img =>
        /^data:image\//i.test(img.src || '') &&
        !img.isAiGenerated &&
        !/^(AI실사_|코스\d+_)/.test(String(img.name || ''))
      ) || null;

      const courseSteps = Array.isArray(state.post?.recipe?.steps) ? state.post.recipe.steps.slice(0, 5) : [];

      if ((topicCat === 'travel' || topicCat === 'foodspot') && courseSteps.length >= 2) {
        isCourseSyncedPlan = true;
        plan = courseSteps.map((st, idx) => {
          const spotName = cleanSpotSearchTerm(st, regionRaw || cleanName);
          const safeSpot = spotName.replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 14) || ('스팟' + (idx + 1));
          return {
            slot: slotKeys[idx] || ('course' + (idx + 1)),
            courseIndex: idx,
            placeName: spotName,
            stepObj: st,
            name: `코스${idx + 1}_${safeSpot}`,
            caption: `코스 ${idx + 1} · ${spotName}`,
            prompt: buildCoursePhotoPrompt(st, idx)
          };
        });
      } else if (topicCat === 'travel') {
        plan = [
          { slot: 'hero', name: 'AI실사_대표풍경', prompt: `Ultra-photorealistic travel photograph of "${cleanName}"${regionHint}, scenic panoramic landmark view with vibrant natural light, crystal clear atmosphere, editorial travel magazine cover style, ZERO text.` },
          { slot: 'freshness', name: 'AI실사_현지명소', prompt: `Scenic Korean landmark and charming street view in "${cleanName}"${regionHint}, natural daylight, DSLR travel photography, ZERO text.` },
          { slot: 'recipe', name: 'AI실사_현지맛집먹거리', prompt: `Close-up authentic local delicacy and appetizing regional Korean meal in "${cleanName}", steaming dish in ceramic tableware, natural light, ZERO text.` },
          { slot: 'origin', name: 'AI실사_감성카페휴식', prompt: `Trendy Korean scenic view cafe overlooking "${cleanName}" landscape, signature coffee and bakery dessert on wooden table, warm sunlight, ZERO text.` }
        ];
      } else if (topicCat === 'foodspot') {
        const sigMenu = state.post.recipe?.steps?.[0]?.title || state.post.recipe?.title || cleanName;
        plan = [
          { slot: 'hero', name: 'AI실사_대표메뉴한상', prompt: `Appetizing real gourmet Korean restaurant feast featuring "${sigMenu}" at "${cleanName}"${regionHint}, generous steaming table spread, neat side dishes, warm natural dining ambiance, ZERO text.` },
          { slot: 'freshness', name: 'AI실사_시그니처클로즈업', prompt: `Mouthwatering macro close-up shot of the signature dish "${sigMenu}" at "${cleanName}", glistening texture, rich steam, sizzling fresh ingredients, shallow depth of field, ZERO text.` },
          { slot: 'recipe', name: 'AI실사_매장인테리어분위기', prompt: `Inviting modern Korean dining restaurant interior of "${cleanName}", warm ambient lighting, clean wooden tables, welcoming atmosphere, ZERO text.` },
          { slot: 'origin', name: 'AI실사_인근카페디저트', prompt: `Artisanal iced coffee latte and stylish seasonal bakery dessert at a trendy cafe near "${cleanName}", sunlit wooden table, cozy post-meal vibe, ZERO text.` }
        ];
      } else {
        plan = [
          { slot: 'hero', name: 'AI실사_대표컨셉', prompt: `Clean editorial Korean lifestyle and fresh seasonal food tabletop photography representing "${cleanName}", warm morning sunlight, ZERO text.` },
          { slot: 'freshness', name: 'AI실사_핵심디테일', prompt: `Close-up detailed shot illustrating the key fresh ingredients and neat preparation for "${cleanName}", natural bright light, ZERO text.` },
          { slot: 'recipe', name: 'AI실사_실천가이드', prompt: `Organized Korean kitchen counter showing step-by-step healthy meal or home-living preparation for "${recipeTitle}", ZERO text.` },
          { slot: 'origin', name: 'AI실사_응용조합', prompt: `Inviting Korean home dining table showing "${firstPairing}" with balanced fresh ingredients and neat containers, ZERO text.` }
        ];
      }
    } else {
      const isEgg = /유정란|계란|달걀|난각/.test(state.product.productName || '');
      const samples = window.RUAH_SAMPLE_IMAGES || {};
      existingUploaded = (state.product.images || []).find(img => {
        if (img?.isDefaultSample) return false;
        const src = resolveSampleDataUrl(img.originalSrc || img.src);
        if (!/^data:image\//i.test(src)) return false;
        if (!isEgg && (src === samples.eggsMain || src === samples.eggsYolk)) return false;
        return true;
      }) || null;

      // HARD LOCK: Never generate fake product blog photos if NO real product image exists!
      if (!existingUploaded) {
        btn.disabled = false;
        showToast('⚠️ 실제 상품 이미지가 없어 가짜 상품 사진을 생성할 수 없습니다. 실제 상품 사진을 먼저 1장 이상 첨부해 주세요!');
        return;
      }

      plan = [
        { slot: 'hero', name: 'AI실사_대표이미지', prompt: buildContextMatchedBlogPhotoPrompt(0) },
        { slot: 'freshness', name: 'AI실사_품질디테일', prompt: buildContextMatchedBlogPhotoPrompt(1) },
        { slot: 'recipe', name: 'AI실사_단계별레시피', prompt: buildContextMatchedBlogPhotoPrompt(2) },
        { slot: 'origin', name: 'AI실사_식재료조합', prompt: buildContextMatchedBlogPhotoPrompt(3) }
      ];
    }

    const refSrc = existingUploaded ? resolveSampleDataUrl(existingUploaded.src) : null;
    const keepUserHero = Boolean(existingUploaded && !isCourseSyncedPlan);
    const generated = keepUserHero ? [{ ...existingUploaded, slot: 'hero' }] : [];
    const targetPlan = keepUserHero ? plan.slice(1) : plan;
    let okCount = 0;
    let useOpenRouterImg = Boolean(orKey && window.RuahAiRouter?.callOpenRouterImage);
    let useOpenAi = !useOpenRouterImg && !apiKey && Boolean(openaiKey);
    let usedFreeSafeFallback = !useOpenRouterImg && !apiKey && !openaiKey && isTopic;
    const usedSafeUrls = new Set();

    try {
      for (let i = 0; i < targetPlan.length; i++) {
        const step = targetPlan[i];
        label.textContent = usedFreeSafeFallback
          ? `저작권 안전 실사 검색 (${i + 1}/${targetPlan.length})…`
          : useOpenRouterImg
            ? `OpenRouter 고화질 실사 생성 (${i + 1}/${targetPlan.length})…`
            : useOpenAi
              ? `OpenAI 고화질 실사 생성 (${i + 1}/${targetPlan.length})…`
              : (isCourseSyncedPlan
                  ? `코스 ${(step.courseIndex ?? i) + 1} (${step.placeName}) 생성 중 (${i + 1}/${targetPlan.length})…`
                  : `생성 중 (${i + 1}/${targetPlan.length})…`);

        if (useOpenRouterImg && !usedFreeSafeFallback) {
          try {
            const orImg = await window.RuahAiRouter.callOpenRouterImage('detail_designer', {
              prompt: step.prompt,
              aspectRatio: '4:3',
              referenceImageDataUrl: !isTopic ? (refSrc || '') : ''
            });
            const compressed = await compressDataUrlForBlog(orImg.dataUrl, 1080, 0.86);
            generated.push({
              id: `blog-or-${step.slot}-${Date.now()}-${i}`,
              name: step.name,
              src: compressed,
              slot: step.slot,
              courseIndex: Number.isInteger(step.courseIndex) ? step.courseIndex : undefined,
              placeName: step.placeName || '',
              isAiGenerated: true
            });
            if (isCourseSyncedPlan && step.caption) {
              if (!Array.isArray(state.post.captions)) state.post.captions = [];
              state.post.captions[step.courseIndex ?? i] = step.caption;
            }
            okCount++;
            continue;
          } catch (orErr) {
            useOpenRouterImg = false;
            if (!apiKey && !openaiKey) {
              if (isTopic) {
                usedFreeSafeFallback = true;
              } else {
                showToast(`OpenRouter 이미지 생성 오류: ${orErr.message}`);
                if (i === 0) break;
                continue;
              }
            }
          }
        }

        if (!usedFreeSafeFallback && !useOpenAi && apiKey) {
          try {
            const dataUrl = await callGeminiSingleBlogPhoto(apiKey, step.prompt, i === 0 && !isTopic ? refSrc : null);
            generated.push({
              id: `blog-ai-${step.slot}-${Date.now()}-${i}`,
              name: step.name,
              src: dataUrl,
              slot: step.slot,
              courseIndex: Number.isInteger(step.courseIndex) ? step.courseIndex : undefined,
              placeName: step.placeName || '',
              isAiGenerated: true
            });
            if (isCourseSyncedPlan && step.caption) {
              if (!Array.isArray(state.post.captions)) state.post.captions = [];
              state.post.captions[step.courseIndex ?? i] = step.caption;
            }
            okCount++;
            continue;
          } catch (err) {
            const errMsg = String(err?.message || '');
            const isBillingOrQuota = /402|429|403|credit|depleted|quota|billing/i.test(errMsg);
            if (openaiKey && isBillingOrQuota) {
              useOpenAi = true;
              label.textContent = `OpenAI 고화질 실사 자동 전환 (${i + 1}/${targetPlan.length})…`;
            } else if (isTopic && isBillingOrQuota) {
              usedFreeSafeFallback = true;
              label.textContent = `무료 저작권 안전 실사 전환 (${i + 1}/${targetPlan.length})…`;
            } else {
              showToast(`AI 사진 생성 오류: ${errMsg} (좌측 [AI API 키 설정]에서 OpenAI 키를 등록하거나 크레딧을 충전해 주세요)`);
              if (i === 0) break;
              continue;
            }
          }
        }

        if (useOpenAi && openaiKey && !usedFreeSafeFallback) {
          try {
            const dataUrl = await callOpenAiSingleBlogPhoto(openaiKey, step.prompt);
            generated.push({
              id: `blog-oai-${step.slot}-${Date.now()}-${i}`,
              name: step.name,
              src: dataUrl,
              slot: step.slot,
              courseIndex: Number.isInteger(step.courseIndex) ? step.courseIndex : undefined,
              placeName: step.placeName || '',
              isAiGenerated: true
            });
            if (isCourseSyncedPlan && step.caption) {
              if (!Array.isArray(state.post.captions)) state.post.captions = [];
              state.post.captions[step.courseIndex ?? i] = step.caption;
            }
            okCount++;
            continue;
          } catch (oaiErr) {
            const errMsg = String(oaiErr?.message || '');
            if (isTopic) {
              usedFreeSafeFallback = true;
              label.textContent = `무료 저작권 안전 실사 전환 (${i + 1}/${targetPlan.length})…`;
            } else {
              showToast(`OpenAI 고화질 실사 생성 실패: ${errMsg}`);
              if (i === 0) break;
              continue;
            }
          }
        }

        if (usedFreeSafeFallback && isTopic) {
          const safeHit = await fetchCopyrightSafeCoursePhoto(step, regionRaw || cleanName, topicCat, usedSafeUrls);
          if (safeHit && safeHit.src) {
            generated.push({
              id: `blog-safe-${step.slot}-${Date.now()}-${i}`,
              name: step.name,
              src: safeHit.src,
              origUrl: safeHit.url,
              slot: step.slot,
              courseIndex: Number.isInteger(step.courseIndex) ? step.courseIndex : undefined,
              placeName: step.placeName || '',
              license: safeHit.license,
              creator: safeHit.creator,
              sourceName: safeHit.sourceName,
              creditText: safeHit.creditText,
              isAiGenerated: true
            });
            if (isCourseSyncedPlan && step.caption) {
              if (!Array.isArray(state.post.captions)) state.post.captions = [];
              state.post.captions[step.courseIndex ?? i] = `${step.caption} (${safeHit.creditText})`;
            }
            okCount++;
          }
        }
      }

      if (okCount > 0) {
        if (isTopic) {
          state.topic.images = generated.slice(0, 5);
        } else {
          state.product.images = generated.slice(0, 5);
        }
        renderAll();
        saveBlogDraft(true);
        showToast(usedFreeSafeFallback
          ? `✅ 저작권 안전 무료 실사(CC0·CC BY 상업적 이용 가능) ${okCount}장을 찾아 코스별 배치 & 출처 표기까지 완료했습니다!`
          : (isCourseSyncedPlan
              ? `코스 1~${okCount} 맞춤 실사 이미지 ${okCount}장을 생성해 각 코스에 자동 배치했습니다!`
              : `블로그용 실사 이미지 ${okCount}장을 생성하고 동기화했습니다! 이제 크롬 확장으로 네이버에 바로 삽입할 수 있습니다.`));
      } else if (usedFreeSafeFallback) {
        showToast('무료 저작권 안전 실사 검색에 일시적 네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      btn.disabled = false;
      label.textContent = 'AI 사진 생성';
    }
  }

  function renderTrendPanel() {
    const td = state.trendData || { summary: '', hotKeywords: [], sources: [] };
    const summaryBox = $('#trend-summary-box');
    if (summaryBox) {
      summaryBox.innerHTML = `
        <div class="flex items-center justify-between gap-xs mb-1">
          <span class="font-label text-label-sm ${td.grounded ? 'text-light-success' : 'text-light-primary'}">
            ${td.grounded ? `실시간 웹서치 반영 완료 (${safeText(td.updatedAt || '방금')})` : '네이버 카테고리 검색 의도 분석'}
          </span>
        </div>
        <p class="m-0">${safeText(td.summary)}</p>`;
    }

    const chipsWrap = $('#trendKeywordChips');
    if (chipsWrap) {
      chipsWrap.innerHTML = (td.hotKeywords || []).map((item, idx) => `
        <button type="button" data-toggle-trend="${idx}" class="inline-flex items-center gap-xs px-sm py-1 rounded-full font-label text-label-sm transition-colors duration-state-change ${
          item.selected
            ? 'bg-light-primary text-light-on-primary'
            : 'bg-light-surface-container-low text-light-on-surface-variant border border-light-outline-variant hover:border-light-primary'
        }">
          <span>${item.selected ? '✓' : '+'} ${safeText(item.keyword)}</span>
          <span class="opacity-75 text-[10px]">${safeText(item.intent || '')}</span>
        </button>`).join('');

      chipsWrap.querySelectorAll('[data-toggle-trend]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.toggleTrend);
          const item = state.trendData.hotKeywords[idx];
          if (!item) return;
          item.selected = !item.selected;
          const compact = item.keyword.replace(/\s+/g, '');
          if (item.selected) {
            if (!state.subKeywords.includes(item.keyword)) state.subKeywords.push(item.keyword);
            if (!state.post.hashtags.includes(compact)) state.post.hashtags.push(compact);
          } else {
            state.subKeywords = state.subKeywords.filter(k => k !== item.keyword);
          }
          renderLeftPanel();
          renderBlogPreview();
          renderSeoAndStats();
          saveBlogDraft(true);
        });
      });
    }

    const srcWrap = $('#trendSourcesWrap');
    const srcList = $('#trendSourcesList');
    if (srcWrap && srcList) {
      const sources = td.sources || [];
      srcWrap.classList.toggle('hidden', !sources.length);
      srcList.innerHTML = sources.map(s => `
        <a href="${safeText(s.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-xs px-sm py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant text-light-secondary font-label text-label-sm hover:underline max-w-full truncate">
          <span class="truncate max-w-[200px]">${safeText(s.title)}</span>
          <span class="material-symbols-outlined text-[12px] shrink-0" aria-hidden="true">open_in_new</span>
        </a>`).join('');
    }
  }

  function renderTitleCandidates() {
    const bar = $('#titleCandidatesBar');
    if (!bar) return;
    const candidates = state.post.titleCandidates || [];
    bar.innerHTML = candidates.map((c, idx) => {
      const isCurrent = state.post.title === c.title;
      return `
        <button type="button" data-pick-title="${idx}" class="w-full text-left px-md py-sm rounded border transition-colors duration-state-change flex items-center justify-between gap-sm ${
          isCurrent
            ? 'bg-light-surface-container-lowest border-light-primary text-light-on-surface'
            : 'bg-light-surface-container-lowest/60 border-light-outline-variant text-light-on-surface-variant hover:border-light-primary hover:text-light-on-surface'
        }">
          <span class="font-body text-label-md truncate flex-1">
            <strong class="font-label text-label-sm text-light-primary mr-1">[${safeText(c.tag || `후보 ${idx + 1}`)}]</strong>
            ${safeText(c.title)}
          </span>
          <span class="font-label text-label-sm shrink-0 ${isCurrent ? 'text-light-success' : 'text-light-secondary'}">${isCurrent ? '적용됨' : '적용'}</span>
        </button>`;
    }).join('');

    bar.querySelectorAll('[data-pick-title]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.pickTitle);
        const picked = state.post.titleCandidates?.[idx];
        if (!picked) return;
        state.post.title = picked.title;
        renderTitleCandidates();
        renderBlogPreview();
        renderSeoAndStats();
        saveBlogDraft(true);
        showToast('선택한 상위노출 제목을 적용했습니다.');
      });
    });
  }

  function renderSeoAndStats() {
    const seo = evaluateSeo();
    const readMin = Math.max(1, Math.round(seo.charCount / 450));
    $('#blog-stats').textContent = `공백 제외 ${seo.charCount.toLocaleString()}자 · 이미지 ${seo.photoCount}장 · 예상 읽기 ${readMin}분`;

    const scoreBadge = $('#seo-score-badge');
    scoreBadge.textContent = `${seo.passed}/${seo.total} 통과`;
    scoreBadge.className = seo.passed === seo.total
      ? 'font-mono text-mono-md text-light-success tabular-nums'
      : 'font-mono text-mono-md text-light-warning tabular-nums';

    $('#seoCheckList').innerHTML = seo.checks.map(c => `
      <li class="p-md rounded bg-light-surface-container-low flex items-center justify-between gap-sm">
        <span class="font-body text-body-md text-light-on-surface">${safeText(c.label)}</span>
        <span class="font-label text-label-md whitespace-nowrap ${c.pass ? 'text-light-success' : 'text-light-tertiary'}">${safeText(c.status)}</span>
      </li>`).join('');

    $('#plainTextArea').value = buildPlainText();
  }

  function renderPhotoFigure(photo, captionIdx) {
    if (!photo) return '';
    return `
      <figure class="flex flex-col gap-xs items-center my-xs">
        <div class="relative w-full group">
          <img src="${safeText(photo.src)}" alt="${safeText(getCaption(captionIdx))}" class="w-full h-auto rounded-md border border-light-outline-variant">
          <button type="button" data-regen-blog-photo="${captionIdx}" title="이 섹션의 실제 레시피·본문 설명에 딱 맞는 AI 실사 사진으로 새로 생성" class="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#171D18]/80 hover:bg-[#335337] text-white font-label text-[11px] font-bold shadow-sm transition-colors cursor-pointer">🔄 내용 맞춤 AI 사진</button>
        </div>
        <figcaption contenteditable="true" data-edit-caption="${captionIdx}" class="font-label text-label-md text-light-on-surface-variant text-center rounded px-sm py-0.5 focus:outline-none focus:bg-light-surface-container-low focus:ring-1 focus:ring-light-primary">${safeText(getCaption(captionIdx))}</figcaption>
      </figure>`;
  }

  function renderBlogPreview() {
    const p = state.post;
    const photos = getPhotos();
    const labels = getActiveLabels();
    const isTopic = state.sourceMode === 'topic';
    if (isTopic && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot') && Array.isArray(p?.recipe?.steps) && p.recipe.steps.length >= 3) {
      const optRes = optimizeStepsByGeography(p.recipe.steps, state.topic.region || state.mainKeyword);
      if (optRes.optimized) {
        scheduleBlogAutoSave();
      }
    }
    const showBrandCta = !isTopic || Boolean(state.topic?.includeBrandCta);
    const canvas = $('#blogCanvas');

    const sectionsHtml = (p.sections || []).map((sec, idx) => `
      <div class="flex flex-col gap-sm">
        <h4 contenteditable="true" data-edit-sec="${idx}" data-edit-field="heading" class="font-title text-[20px] leading-snug text-light-on-surface rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low focus:ring-1 focus:ring-light-primary">${safeText(sec.heading)}</h4>
        <div contenteditable="true" data-edit-sec="${idx}" data-edit-field="body" class="font-body text-[16px] text-light-on-surface-variant leading-[1.85] rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low focus:ring-1 focus:ring-light-primary">${formatProseHtml(sec.body)}</div>
      </div>
      ${idx === 0 && photos[1] && !(isTopic && photos.some(ph => Number.isInteger(ph?.courseIndex) || /^코스\d+_/.test(String(ph?.name || '')))) ? renderPhotoFigure(photos[1], 1) : ''}
    `).join('');

    // Step-by-Step Guide / Recipe Block
    const rec = p.recipe;
    const recipeHtml = rec ? `
      <section class="p-lg rounded-md bg-light-surface border border-light-outline-variant flex flex-col gap-md">
        <div class="flex flex-col gap-xs">
          <span class="font-label text-label-md text-light-secondary">${safeText(labels.sec3Eyebrow)}</span>
          ${(isTopic && (state.topic?.category === "travel" || state.topic?.category === "foodspot") && (rec.steps || []).length) ? renderVisualRouteMapPreviewHtml(rec.steps, state.topic.region || state.mainKeyword) : ""}
          <h4 contenteditable="true" data-edit-recipe="title" class="font-title text-[20px] leading-snug text-light-on-surface rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-lowest focus:ring-1 focus:ring-light-primary">3. ${safeText(rec.title)}</h4>
          <span contenteditable="true" data-edit-recipe="meta" class="font-label text-label-md text-light-on-surface-variant rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-lowest">${safeText(rec.meta || '')}</span>
        </div>

        ${photos[2] && !(isTopic && photos.some(ph => Number.isInteger(ph?.courseIndex) || /^코스\d+_/.test(String(ph?.name || '')))) ? renderPhotoFigure(photos[2], 2) : ''}

        <div class="p-md rounded bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-xs">
          <span class="font-label text-label-md text-light-primary">${safeText(labels.sec3ListTitle)}</span>
          <ul class="flex flex-col gap-1 pl-md list-disc">
            ${(rec.ingredients || []).map((ing, i) => `
              <li contenteditable="true" data-edit-ing="${i}" class="font-body text-[15px] text-light-on-surface leading-relaxed rounded px-xs focus:outline-none focus:bg-light-surface-container-low">${safeText(ing)}</li>
            `).join('')}
          </ul>
        </div>

        <ol class="flex flex-col gap-md">
          ${(rec.steps || []).map((st, idx) => {
            const hasCoursePhotos = isTopic && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot') && photos.some(ph => Number.isInteger(ph?.courseIndex) || /^코스\d+_/.test(String(ph?.name || '')));
            const coursePhoto = hasCoursePhotos ? (photos.find(ph => ph?.courseIndex === idx) || photos[idx] || null) : null;
            const coursePlace = cleanSpotSearchTerm(st, state.topic?.region || state.mainKeyword);
            return `
            <li class="p-md rounded bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-sm">
              <div class="flex gap-md items-start">
                <span class="px-sm py-0.5 rounded bg-light-primary text-light-on-primary font-mono text-label-sm shrink-0 mt-0.5">${safeText(labels.stepPrefix)} ${idx + 1}</span>
                <div class="flex flex-col gap-1 min-w-0 flex-1">
                  <strong contenteditable="true" data-edit-step="${idx}" data-edit-step-field="title" class="font-title text-[16px] text-light-on-surface rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low">${safeText(st.title)}</strong>
                  <div contenteditable="true" data-edit-step="${idx}" data-edit-step-field="desc" class="font-body text-[15px] text-light-on-surface-variant leading-[1.85] rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low">${formatProseHtml(st.desc, 'compact')}</div>
                </div>
              </div>
              ${coursePhoto ? `
                <figure class="mt-xs flex flex-col gap-1">
                  <div class="relative rounded-md overflow-hidden border border-light-outline-variant bg-light-surface-container-low">
                    <img src="${safeText(coursePhoto.src)}" alt="${safeText(coursePlace)}" class="w-full max-h-[340px] object-cover block">
                    <span class="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 text-white font-label text-[11px] font-bold">📸 코스 ${idx + 1} · ${safeText(coursePlace)}</span>
                    <button type="button" data-swap-course-photo="${idx}" class="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 hover:bg-black/90 text-white font-label text-[11px] font-bold cursor-pointer">🔄 다른 사진</button>
                    ${coursePhoto.license ? `<span class="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-emerald-700/85 text-white font-label text-[10px] font-bold">🛡️ ${safeText(coursePhoto.license)} 상업적 안전</span>` : ''}
                  </div>
                  ${coursePhoto.creditText ? `<figcaption class="font-label text-[11px] text-light-on-surface-variant px-1">📷 ${safeText(coursePhoto.creditText)}</figcaption>` : ''}
                </figure>
              ` : ''}
            </li>`;
          }).join('')}
        </ol>

        ${rec.proTip ? `
          <div class="p-md rounded bg-light-success-container/60 border border-light-outline-variant flex items-start gap-sm">
            <span class="material-symbols-outlined text-light-primary text-title-md shrink-0 mt-0.5" aria-hidden="true">tips_and_updates</span>
            <div contenteditable="true" data-edit-recipe="proTip" class="font-body text-[15px] text-light-on-surface leading-[1.85] flex-1 rounded px-xs focus:outline-none focus:bg-light-surface-container-lowest">${formatProseHtml(rec.proTip, 'compact')}</div>
          </div>` : ''}
      </section>` : '';

    // Companion Pairings / Know-how Block
    const pairingsHtml = (p.pairings || []).length ? `
      <section class="flex flex-col gap-md">
        <div class="flex flex-col gap-xs">
          <span class="font-label text-label-md text-light-tertiary">${safeText(labels.sec4Eyebrow)}</span>
          <h4 class="font-title text-[20px] leading-snug text-light-on-surface">${safeText(labels.sec4Heading)}</h4>
        </div>

        ${photos[3] && !(isTopic && photos.some(ph => Number.isInteger(ph?.courseIndex) || /^코스\d+_/.test(String(ph?.name || '')))) ? renderPhotoFigure(photos[3], 3) : ''}

        <div class="flex flex-col gap-md">
          ${p.pairings.map((pair, idx) => `
            <div class="p-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-sm">
              <strong contenteditable="true" data-edit-pair="${idx}" data-edit-pair-field="name" class="font-title text-[17px] text-light-on-surface rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-lowest">${safeText(pair.name)}</strong>
              ${(pair.extraIngredients || []).length ? `
                <div class="flex flex-wrap gap-xs">
                  <span class="font-label text-label-sm text-light-on-surface-variant self-center">${safeText(labels.sec4ChipLabel)}</span>
                  ${pair.extraIngredients.map(ex => `<span class="px-sm py-0.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-primary">+ ${safeText(ex)}</span>`).join('')}
                </div>` : ''}
              <div contenteditable="true" data-edit-pair="${idx}" data-edit-pair-field="howTo" class="font-body text-[15px] text-light-on-surface-variant leading-[1.85] rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-lowest">${formatProseHtml(pair.howTo, 'compact')}</div>
            </div>
          `).join('')}
        </div>
      </section>` : '';

    // Tips & FAQ Block
    const storageFaqHtml = (p.storageTip || (p.faqs || []).length) ? `
      <section class="flex flex-col gap-md">
        <h4 class="font-title text-[20px] leading-snug text-light-on-surface">${safeText(labels.sec5Heading)}</h4>
        ${p.storageTip ? `
          <div contenteditable="true" data-edit-post="storageTip" class="p-md rounded bg-light-surface-container-low border border-light-outline-variant font-body text-[15px] text-light-on-surface leading-[1.85] focus:outline-none focus:bg-light-surface-container-lowest focus:ring-1 focus:ring-light-primary">${formatProseHtml(p.storageTip, 'body')}</div>
        ` : ''}
        ${photos[4] && !(isTopic && photos.some(ph => Number.isInteger(ph?.courseIndex) || /^코스\d+_/.test(String(ph?.name || '')))) ? renderPhotoFigure(photos[4], 4) : ''}
        ${(p.faqs || []).length ? `
          <div class="flex flex-col gap-sm">
            ${p.faqs.map((faq, idx) => `
              <div class="p-md rounded bg-light-surface-container-lowest border border-light-outline-variant flex flex-col gap-1">
                <strong contenteditable="true" data-edit-faq="${idx}" data-edit-faq-field="q" class="font-label text-[15px] text-light-primary rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low">Q. ${safeText(faq.q)}</strong>
                <div contenteditable="true" data-edit-faq="${idx}" data-edit-faq-field="a" class="font-body text-[15px] text-light-on-surface-variant leading-[1.85] rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low">${formatProseHtml(faq.a, 'compact')}</div>
              </div>
            `).join('')}
          </div>` : ''}
      </section>` : '';

    const ctaCardHtml = showBrandCta ? `
      <a href="${safeText(state.storeUrl || '#')}" target="_blank" rel="noopener noreferrer" class="p-lg rounded-md bg-light-surface-container-low border-2 border-light-primary/40 hover:border-light-primary transition-colors duration-state-change flex items-center justify-between gap-md">
        <div class="flex items-center gap-md min-w-0">
          ${photos[0] ? `<img src="${safeText(photos[0].src)}" alt="밥상충전소 바로가기" class="w-16 h-16 rounded-sm object-cover shrink-0 border border-light-outline-variant">` : `<div class="w-14 h-14 rounded-sm bg-light-primary text-light-on-primary flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-headline-md" aria-hidden="true">storefront</span></div>`}
          <div class="flex flex-col gap-0.5 min-w-0">
            <span class="font-label text-label-sm text-light-secondary">${isTopic ? '밥상충전소 공식 자사몰 · 건강한 집밥 큐레이션' : '밥상충전소 공식 자사몰 · 산지직송 혜택'}</span>
            <span class="font-title text-title-md text-light-on-surface truncate">${isTopic ? '집에서도 건강하고 든든한 한 끼가 생각날 땐, 밥상충전소' : safeText(state.product.productName)}</span>
            <span class="font-label text-label-md text-light-primary tabular-nums truncate">${isTopic ? '친환경 산지직송 먹거리 구경하기' : `${state.product.productPrice ? `${safeText(state.product.productPrice)} · ` : ''}지금 바로 상품 자세히 보기`}</span>
          </div>
        </div>
        <span class="material-symbols-outlined text-light-primary text-headline-md shrink-0" aria-hidden="true">open_in_new</span>
      </a>` : '';

    canvas.innerHTML = `
      <header class="flex flex-col gap-sm pb-lg border-b border-light-outline-variant">
        <span class="font-label text-label-md text-light-primary">${safeText(p.categoryLabel)}</span>
        <h3 contenteditable="true" data-edit-post="title" class="font-headline text-[26px] leading-snug text-light-on-surface rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low focus:ring-1 focus:ring-light-primary">${safeText(p.title)}</h3>
        <div class="flex items-center gap-sm text-light-on-surface-variant">
          <span class="font-label text-label-md">밥상충전소 공식 블로그</span>
          <span class="font-mono text-mono-md tabular-nums">· ${safeText(state.dateStr)}</span>
        </div>
      </header>

      <div contenteditable="true" data-edit-post="intro" class="font-body text-[16px] text-light-on-surface leading-[1.85] rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low focus:ring-1 focus:ring-light-primary">${formatProseHtml(p.intro)}</div>

      ${photos[0] ? renderPhotoFigure(photos[0], 0) : ''}

      ${sectionsHtml}

      ${recipeHtml}

      ${pairingsHtml}

      ${storageFaqHtml}

      ${p.outro ? `
        <div class="pt-md border-t border-light-outline-variant flex flex-col gap-sm">
          <div contenteditable="true" data-edit-post="outro" class="font-body text-[16px] text-light-on-surface leading-[1.85] rounded px-xs -mx-xs focus:outline-none focus:bg-light-surface-container-low focus:ring-1 focus:ring-light-primary">${formatProseHtml(p.outro)}</div>
        </div>` : ''}

      ${ctaCardHtml}

      <p class="font-label text-[14px] text-light-secondary leading-relaxed">
        ${(p.hashtags || []).map(t => `#${safeText(String(t).replace(/^#/, ''))}`).join(' ')}
      </p>`;

    // Bind inline contenteditable syncing (with immediate debounced auto-save!)
    canvas.querySelectorAll('[data-edit-post]').forEach(el => {
      el.addEventListener('input', () => {
        state.post[el.dataset.editPost] = el.innerText.trim();
        if (el.dataset.editPost === 'title') renderTitleCandidates();
        renderSeoAndStats();
        scheduleBlogAutoSave();
      });
    });

    canvas.querySelectorAll('[data-edit-caption]').forEach(el => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.editCaption);
        if (!Array.isArray(state.post.captions)) state.post.captions = [];
        state.post.captions[idx] = el.textContent.trim();
        renderSeoAndStats();
        scheduleBlogAutoSave();
      });
    });

    canvas.querySelectorAll('[data-edit-sec]').forEach(el => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.editSec);
        state.post.sections[idx][el.dataset.editField] = el.innerText.trim();
        renderSeoAndStats();
        scheduleBlogAutoSave();
      });
    });

    canvas.querySelectorAll('[data-edit-recipe]').forEach(el => {
      el.addEventListener('input', () => {
        if (!state.post.recipe) return;
        const field = el.dataset.editRecipe;
        state.post.recipe[field] = el.innerText.replace(/^3\.\s*/, '').trim();
        renderSeoAndStats();
        scheduleBlogAutoSave();
      });
    });

    canvas.querySelectorAll('[data-edit-ing]').forEach(el => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.editIng);
        if (state.post.recipe?.ingredients) {
          state.post.recipe.ingredients[idx] = el.textContent.trim();
          renderSeoAndStats();
          scheduleBlogAutoSave();
        }
      });
    });

    canvas.querySelectorAll('[data-edit-step]').forEach(el => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.editStep);
        const field = el.dataset.editStepField;
        if (state.post.recipe?.steps?.[idx]) {
          state.post.recipe.steps[idx][field] = el.innerText.trim();
          renderSeoAndStats();
          scheduleBlogAutoSave();
        }
      });
    });

    canvas.querySelectorAll('[data-edit-pair]').forEach(el => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.editPair);
        const field = el.dataset.editPairField;
        if (state.post.pairings?.[idx]) {
          state.post.pairings[idx][field] = el.innerText.trim();
          renderSeoAndStats();
          scheduleBlogAutoSave();
        }
      });
    });

    canvas.querySelectorAll('[data-edit-faq]').forEach(el => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.editFaq);
        const field = el.dataset.editFaqField;
        if (state.post.faqs?.[idx]) {
          state.post.faqs[idx][field] = el.innerText.replace(/^Q\.\s*/, '').trim();
          renderSeoAndStats();
          scheduleBlogAutoSave();
        }
      });
    });

    if (isTopic && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot') && Array.isArray(p?.recipe?.steps) && p.recipe.steps.length >= 2) {
      ensureRouteStepCoordinates(p.recipe.steps, state.topic.region || state.mainKeyword);
      const fixBtn = canvas.querySelector('[data-fix-unverified-route="1"]');
      if (fixBtn) {
        fixBtn.addEventListener('click', async () => {
          fixBtn.disabled = true;
          fixBtn.textContent = '🔍 실존 장소 검증·교체 중...';
          const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
          const res = await replaceUnverifiedRouteSteps(p.recipe.steps, state.topic.region || state.mainKeyword, apiKey);
          renderBlogPreview();
          renderSeoAndStats();
          saveBlogDraft(true);
          if (res.replacedCount > 0) {
            showToast('미확인 장소 ' + res.replacedCount + '건을 실존 장소로 교체하고 최단 동선으로 정렬했습니다! (' + res.replacedNames.join(', ') + ')');
          } else {
            showToast('모든 장소의 지도 좌표를 최신 정보로 다시 확인했습니다.');
          }
        });
      }

      canvas.querySelectorAll('[data-swap-course-photo]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const idx = Number(btn.dataset.swapCoursePhoto);
          const st = p.recipe.steps[idx];
          if (!st) return;
          btn.disabled = true;
          btn.textContent = '🔍 교체 중…';
          try {
            const imgs = Array.isArray(state.topic.images) ? state.topic.images : [];
            const used = new Set(imgs.map(im => im?.origUrl || im?.src).filter(Boolean));
            const spotName = cleanSpotSearchTerm(st, state.topic.region || state.mainKeyword);
            const hit = await fetchCopyrightSafeCoursePhoto({ placeName: spotName, stepObj: st }, state.topic.region || state.mainKeyword, state.topic.category, used);
            if (hit && hit.src) {
              const slotKeys = ['hero', 'freshness', 'recipe', 'origin', 'delivery'];
              const safeSpot = spotName.replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 14) || ('스팟' + (idx + 1));
              const nextImg = {
                id: `blog-safe-swap-${Date.now()}-${idx}`,
                name: `코스${idx + 1}_${safeSpot}`,
                src: hit.src,
                origUrl: hit.url,
                slot: slotKeys[idx] || ('course' + (idx + 1)),
                courseIndex: idx,
                placeName: spotName,
                license: hit.license,
                creator: hit.creator,
                sourceName: hit.sourceName,
                creditText: hit.creditText,
                isAiGenerated: true
              };
              const targetIdx = imgs.findIndex(im => im?.courseIndex === idx);
              if (targetIdx >= 0) imgs[targetIdx] = nextImg;
              else imgs[idx] = nextImg;
              state.topic.images = imgs;
              if (!Array.isArray(state.post.captions)) state.post.captions = [];
              state.post.captions[idx] = `코스 ${idx + 1} · ${spotName} (${hit.creditText})`;
              renderAll();
              saveBlogDraft(true);
              showToast(`코스 ${idx + 1} (${spotName}) 사진을 다른 저작권 안전 실사로 교체했습니다!`);
            } else {
              showToast('추가로 교체할 무료 사진을 찾지 못했습니다.');
            }
          } finally {
            btn.disabled = false;
            btn.textContent = '🔄 다른 사진';
          }
        });
      });
    }

    canvas.querySelectorAll('[data-regen-blog-photo]').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.preventDefault();
        e.stopPropagation();
        const idx = Number(btn.dataset.regenBlogPhoto);
        if (!Number.isInteger(idx) || idx < 0) return;
        btn.disabled = true;
        btn.textContent = '🎨 본문 맞춤 생성 중…';
        try {
          await regenerateSingleBlogPhoto(idx, false);
        } catch (err) {
          showToast(`내용 맞춤 사진 생성 오류: ${err?.message || '실패'}`);
          btn.disabled = false;
          btn.textContent = '🔄 내용 맞춤 AI 사진';
        }
      });
    });
  }

  function syncViewMode() {
    const isSmart = viewMode === 'smart';
    $('#smartEditorView').classList.toggle('hidden', !isSmart);
    $('#plainTextView').classList.toggle('hidden', isSmart);

    document.querySelectorAll('.blog-tab').forEach(tab => {
      const active = tab.dataset.blogView === viewMode;
      tab.setAttribute('aria-selected', String(active));
      tab.classList.toggle('bg-light-surface-container-lowest', active);
      tab.classList.toggle('text-light-primary', active);
      tab.classList.toggle('border', active);
      tab.classList.toggle('border-light-outline-variant', active);
      tab.classList.toggle('text-light-on-surface-variant', !active);
    });
  }

  function renderAll() {
    renderLeftPanel();
    renderTitleCandidates();
    renderBlogPreview();
    renderSeoAndStats();
    syncViewMode();
  }

  /* ── Copy, Rich SmartEditor Copy & Numbered ZIP Image Export ── */
  const PHOTO_SLOT_FILENAMES = [
    '01_대표이미지',
    '02_품질디테일',
    '03_단계별레시피',
    '04_식재료조합',
    '05_보관및포장'
  ];

  function buildSmartEditorRichHtml() {
    const p = state.post;
    const photos = getPhotos();

    // Naver SmartEditor ONE natively preserves: <p> per line, <p><br></p> blank lines,
    // <blockquote> (인용구), <hr> (구분선), <table> with cell background/border (표), <b>/<strong>, color/font-size.
    const spacer = '<p><br></p>';
    const bodySentencesHtml = text => {
      const formatted = formatNaverBlogText(text, 'body');
      if (!formatted) return '';
      return formatted
        .split(/\n\n+/)
        .map(group =>
          group
            .split('\n')
            .map(line => `<p style="margin:0 0 6px;font-size:16px;line-height:1.85;color:#222222;">${safeText(line)}</p>`)
            .join('\n')
        )
        .join(`\n${spacer}\n`);
    };

    const compactCellLines = text => formatNaverBlogText(text, 'compact')
      .split('\n')
      .map(line => safeText(line))
      .join('<br>');

    const sectionQuote = title => `
      <blockquote style="margin:24px 0 14px;padding:12px 16px;border-left:4px solid #335337;background-color:#F5FBF2;color:#171D18;">
        <p style="margin:0;font-size:19px;font-weight:700;color:#171D18;">${safeText(title)}</p>
      </blockquote>`;

    // Use clean text-paragraph markers (NOT <table>!) so clicking the marker keeps cursor inside a normal .se-text paragraph where Naver allows image insertion!
    const photoMarkerTable = idx => {
      if (!photos[idx]) return '';
      const fname = PHOTO_SLOT_FILENAMES[idx] || `0${idx + 1}_이미지`;
      return `
        <p style="margin:14px 0 4px;font-size:14px;color:#335337;"><b>▼ [사진 첨부 위치 · ${fname}.jpg]</b> (${safeText(getCaption(idx))})</p>
        <p><br></p>`;
    };

    const studioCardMarkerTable = (filename, titleDesc) => `
      <p style="margin:14px 0 4px;font-size:14px;color:#00696B;"><b>▼ [스튜디오 카드 첨부 위치 · ${safeText(filename)}]</b> (${safeText(titleDesc)})</p>
      <p><br></p>`;

    const cardMode = isStudioCardMode();
    const labels = getActiveLabels();
    const isTopic = state.sourceMode === 'topic';
    const showBrandCta = !isTopic || Boolean(state.topic?.includeBrandCta);
    const htmlParts = [];
    htmlParts.push(bodySentencesHtml(p.intro));
    if (photos[0]) {
      htmlParts.push(spacer);
      htmlParts.push(photoMarkerTable(0));
    }

    (p.sections || []).forEach((sec, idx) => {
      htmlParts.push(spacer);
      htmlParts.push('<hr>');
      htmlParts.push(sectionQuote(sec.heading));
      htmlParts.push(bodySentencesHtml(sec.body));
      if (idx === 0 && photos[1]) {
        htmlParts.push(spacer);
        htmlParts.push(photoMarkerTable(1));
      }
    });

    // Step-by-step Guide/Recipe (Studio Card Placeholder OR Native SmartEditor Table)
    if (p.recipe) {
      htmlParts.push(spacer);
      htmlParts.push('<hr>');
      htmlParts.push(sectionQuote(`3. ${p.recipe.title}`));
      if (isTopic && (state.topic?.category === "travel" || state.topic?.category === "foodspot") && (p.recipe.steps || []).length) {
        if (cardMode) {
          htmlParts.push(studioCardMarkerTable('00-스튜디오카드_동선로드맵.png', '한눈에 보는 추천 여행 동선 로드맵 비주얼 카드'));
          htmlParts.push(spacer);
        }
        htmlParts.push(renderVisualRouteMapSmartEditorTable(p.recipe.steps, state.topic.region || state.mainKeyword));
        htmlParts.push(spacer);
      }
      if (p.recipe.meta) {
        htmlParts.push(`<p style="margin:0 0 12px;font-size:14px;font-weight:700;color:#00696B;">✔ ${safeText(p.recipe.meta)}</p>`);
      }
      if (photos[2]) {
        htmlParts.push(photoMarkerTable(2));
        htmlParts.push(spacer);
      }

      if (cardMode) {
        htmlParts.push(bodySentencesHtml('처음이어도 실패 없이 따라 할 수 있도록 핵심 체크리스트와 5단계 순서·꿀팁까지 한눈에 보기 쉽게 카드로 정리해 두었어요.\n이미지를 저장해 두셨다가 필요할 때 바로 꺼내 참고해 보세요.'));
        htmlParts.push(spacer);
        htmlParts.push(studioCardMarkerTable(labels.card3File, `${labels.sec3ListTitle} · ${labels.stepPrefix} 1~5 · 꿀팁 카드`));
      } else {
        if ((p.recipe.ingredients || []).length) {
          htmlParts.push(`
            <table border="1" cellspacing="0" cellpadding="12" style="width:100%;border-collapse:collapse;border:1px solid #C2C8BF;margin:12px 0;">
              <tbody>
                <tr>
                  <td style="background-color:#EFF5ED;padding:10px 14px;font-size:15px;font-weight:700;color:#335337;">${safeText(labels.sec3ListTitle)}</td>
                </tr>
                <tr>
                  <td style="background-color:#FFFFFF;padding:12px 14px;font-size:15px;line-height:1.85;color:#222222;">
                    ${p.recipe.ingredients.map(i => `• ${safeText(i)}`).join('<br>')}
                  </td>
                </tr>
              </tbody>
            </table>`);
          htmlParts.push(spacer);
        }

        if ((p.recipe.steps || []).length) {
          const hasCoursePhotos = isTopic && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot') && photos.some(ph => Number.isInteger(ph?.courseIndex) || /^코스\d+_/.test(String(ph?.name || '')));
          if (hasCoursePhotos) {
            p.recipe.steps.forEach((st, idx) => {
              htmlParts.push(`
                <table border="1" cellspacing="0" cellpadding="12" style="width:100%;border-collapse:collapse;border:1px solid #C2C8BF;margin:10px 0;">
                  <tbody>
                    <tr>
                      <td style="width:88px;background-color:#335337;color:#FFFFFF;font-weight:700;font-size:14px;text-align:center;vertical-align:top;padding:12px 8px;">${safeText(labels.stepPrefix)} ${idx + 1}</td>
                      <td style="background-color:#FFFFFF;padding:12px 14px;font-size:15px;line-height:1.85;color:#222222;">
                        <b style="font-size:16px;color:#171D18;">${safeText(st.title)}</b><br>
                        ${compactCellLines(st.desc)}
                      </td>
                    </tr>
                  </tbody>
                </table>`);
              if (photos[idx]) {
                htmlParts.push(photoMarkerTable(idx));
                htmlParts.push(spacer);
              }
            });
          } else {
            const stepRows = p.recipe.steps.map((st, idx) => `
              <tr>
                <td style="width:88px;background-color:#335337;color:#FFFFFF;font-weight:700;font-size:14px;text-align:center;vertical-align:top;padding:12px 8px;">${safeText(labels.stepPrefix)} ${idx + 1}</td>
                <td style="background-color:#FFFFFF;padding:12px 14px;font-size:15px;line-height:1.85;color:#222222;">
                  <b style="font-size:16px;color:#171D18;">${safeText(st.title)}</b><br>
                  ${compactCellLines(st.desc)}
                </td>
              </tr>`).join('');
            htmlParts.push(`
              <table border="1" cellspacing="0" cellpadding="12" style="width:100%;border-collapse:collapse;border:1px solid #C2C8BF;margin:12px 0;">
                <tbody>${stepRows}</tbody>
              </table>`);
          }
        }

        if (p.recipe.proTip) {
          htmlParts.push(spacer);
          htmlParts.push(`
            <blockquote style="margin:12px 0;padding:12px 16px;border-left:4px solid #00696B;background-color:#EFF5ED;">
              <p style="margin:0;font-size:15px;line-height:1.85;color:#171D18;"><b>✔ 핵심 꿀팁</b><br>${compactCellLines(p.recipe.proTip)}</p>
            </blockquote>`);
        }
      }
    }

    // Companion Pairings (Studio Card Placeholder OR Native SmartEditor Table)
    if ((p.pairings || []).length) {
      htmlParts.push(spacer);
      htmlParts.push('<hr>');
      htmlParts.push(sectionQuote(labels.sec4Heading));
      if (photos[3]) {
        htmlParts.push(photoMarkerTable(3));
        htmlParts.push(spacer);
      }

      if (cardMode) {
        const pairSummary = p.pairings.map(pr => pr.name.replace(/^[①②③④\d.\s]+/, '')).join(' · ');
        htmlParts.push(bodySentencesHtml(`함께 즐기면 만족도가 2배 높아지는 추천 조합(${pairSummary}) 노하우를 아래 카드에서 확인해 보세요.`));
        htmlParts.push(spacer);
        htmlParts.push(studioCardMarkerTable(labels.card4File, labels.sec4CardTitle));
      } else {
        const pairRows = p.pairings.map(pair => {
          const extraTag = (pair.extraIngredients || []).length
            ? `<br><span style="font-size:14px;font-weight:700;color:#00696B;">+ ${safeText(labels.sec4ChipLabel)} ${safeText(pair.extraIngredients.join(', '))}</span>`
            : '';
          return `
            <tr>
              <td style="background-color:#EFF5ED;padding:10px 14px;font-size:16px;font-weight:700;color:#171D18;">
                ${safeText(pair.name)}${extraTag}
              </td>
            </tr>
            <tr>
              <td style="background-color:#FFFFFF;padding:12px 14px;font-size:15px;line-height:1.85;color:#333333;">
                ${compactCellLines(pair.howTo)}
              </td>
            </tr>`;
        }).join('');
        htmlParts.push(`
          <table border="1" cellspacing="0" cellpadding="12" style="width:100%;border-collapse:collapse;border:1px solid #C2C8BF;margin:12px 0;">
            <tbody>${pairRows}</tbody>
          </table>`);
      }
    }

    // Tips & FAQ (Studio Card Placeholder OR Native SmartEditor Table)
    if (p.storageTip || (p.faqs || []).length) {
      htmlParts.push(spacer);
      htmlParts.push('<hr>');
      htmlParts.push(sectionQuote(labels.sec5Heading));
      if (photos[4]) {
        htmlParts.push(photoMarkerTable(4));
        htmlParts.push(spacer);
      }

      if (cardMode) {
        htmlParts.push(bodySentencesHtml('출발·이용 전 꼭 챙겨야 할 핵심 꿀팁과 자주 묻는 질문을 한눈에 정리했습니다.'));
        htmlParts.push(spacer);
        htmlParts.push(studioCardMarkerTable(labels.card5File, labels.sec5CardTitle));
      } else {
        if (p.storageTip) {
          htmlParts.push(bodySentencesHtml(p.storageTip));
          htmlParts.push(spacer);
        }
        if ((p.faqs || []).length) {
          const faqRows = p.faqs.map(faq => `
            <tr>
              <td style="background-color:#F5FBF2;padding:10px 14px;font-size:15px;font-weight:700;color:#335337;">Q. ${safeText(faq.q)}</td>
            </tr>
            <tr>
              <td style="background-color:#FFFFFF;padding:12px 14px;font-size:15px;line-height:1.85;color:#222222;">A. ${compactCellLines(faq.a)}</td>
            </tr>`).join('');
          htmlParts.push(`
            <table border="1" cellspacing="0" cellpadding="12" style="width:100%;border-collapse:collapse;border:1px solid #C2C8BF;margin:12px 0;">
              <tbody>${faqRows}</tbody>
            </table>`);
        }
      }
    }

    if (p.outro) {
      htmlParts.push(spacer);
      htmlParts.push('<hr>');
      htmlParts.push(sectionQuote(isTopic ? '마무리 요약' : '마무리 및 구매 안내'));
      htmlParts.push(bodySentencesHtml(p.outro));
    }

    // Conversion / Soft Brand CTA Card Table
    if (showBrandCta) {
      const url = (state.storeUrl || '').trim();
      htmlParts.push(spacer);
      htmlParts.push(`
        <table border="1" cellspacing="0" cellpadding="14" style="width:100%;border-collapse:collapse;border:2px solid #335337;margin:16px 0;">
          <tbody>
            <tr>
              <td style="background-color:#EFF5ED;padding:14px 16px;font-size:15px;line-height:1.85;color:#171D18;">
                <span style="font-size:13px;font-weight:700;color:#00696B;">${isTopic ? '밥상충전소 공식 자사몰 · 건강한 집밥 큐레이션' : '밥상충전소 공식 자사몰 · 산지직송 혜택'}</span><br>
                <b style="font-size:17px;color:#171D18;">${isTopic ? '집에서도 건강하고 든든한 한 끼가 생각날 땐, 밥상충전소' : `${safeText(state.product.productName)}${state.product.productPrice ? ` (${safeText(state.product.productPrice)})` : ''}`}</b>
                ${url ? `<br>▶ 밥상충전소 바로가기: <a href="${safeText(url)}" style="color:#00696B;font-weight:700;">${safeText(url)}</a>` : ''}
              </td>
            </tr>
          </tbody>
        </table>`);
    }

    const tags = (p.hashtags || []).map(t => `#${String(t).replace(/^#/, '')}`).join(' ');
    htmlParts.push(spacer);
    htmlParts.push(`<p style="margin:0;font-size:15px;color:#00696B;line-height:1.85;">${safeText(tags)}</p>`);

    return `<div>${htmlParts.join('\n')}</div>`;
  }

  async function copyTitleOnly() {
    const title = sanitizeBlogTitle(state.post.title);
    if (!title) return;
    try {
      await navigator.clipboard.writeText(title);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = title;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    showToast('블로그 제목을 복사했습니다. 네이버 글쓰기 제목란에 붙여넣어 주세요.');
  }

  async function copyRichPost() {
    const html = buildSmartEditorRichHtml();
    const plain = buildPlainText();

    try {
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([plain], { type: 'text/plain' })
          })
        ]);
        showToast('스마트에디터 서식 본문을 복사했습니다! 네이버 글쓰기 본문에 Ctrl+V 하세요.');
        return;
      }
    } catch {
      // Fall back to contenteditable rich DOM selection copy (works on file://)
    }

    try {
      const holder = document.createElement('div');
      holder.contentEditable = 'true';
      holder.style.position = 'fixed';
      holder.style.left = '-9999px';
      holder.style.top = '0';
      holder.style.opacity = '0';
      holder.innerHTML = html;
      document.body.appendChild(holder);
      const range = document.createRange();
      range.selectNodeContents(holder);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('copy');
      sel.removeAllRanges();
      holder.remove();
      showToast('스마트에디터 서식 본문을 복사했습니다! 네이버 글쓰기 본문에 Ctrl+V 하세요.');
    } catch {
      await copyFullPost();
    }
  }

  /* ── Zero-Dependency Standard ZIP Builder (UTF-8 Korean Filenames) ── */
  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function buildZipBlob(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    const now = new Date();
    const dosTime = ((now.getHours() & 0x1F) << 11) | ((now.getMinutes() & 0x3F) << 5) | ((now.getSeconds() >> 1) & 0x1F);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7F) << 9) | (((now.getMonth() + 1) & 0x0F) << 5) | (now.getDate() & 0x1F);

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const data = file.bytes;
      const crc = crc32(data);

      // Local file header (30 bytes + filename)
      const localHeader = new ArrayBuffer(30);
      const lv = new DataView(localHeader);
      lv.setUint32(0, 0x04034B50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // STORE (no compression needed for JPEG/PNG)
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);

      localParts.push(new Uint8Array(localHeader), nameBytes, data);

      // Central directory header (46 bytes + filename)
      const centralHeader = new ArrayBuffer(46);
      const cv = new DataView(centralHeader);
      cv.setUint32(0, 0x02014B50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); // UTF-8 filename flag
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);

      centralParts.push(new Uint8Array(centralHeader), nameBytes);
      offset += 30 + nameBytes.length + data.length;
    }

    const centralSize = centralParts.reduce((sum, arr) => sum + arr.length, 0);
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054B50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], { type: 'application/zip' });
  }

  async function photoSrcToBytes(src) {
    const resolvedSrc = resolveSampleDataUrl(src);
    const dataMatch = String(resolvedSrc || '').match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (dataMatch) {
      const mime = dataMatch[1].toLowerCase();
      const bin = atob(dataMatch[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      return { bytes, ext };
    }

    try {
      const res = await fetch(src);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      const mime = (res.headers.get('content-type') || '').toLowerCase();
      const ext = mime.includes('png') || /\.png$/i.test(src) ? 'png' : 'jpg';
      return { bytes: new Uint8Array(buf), ext };
    } catch {
      return null;
    }
  }

  /* ── Studio-Design Blog Visual Card PNG Renderer (740px) ─── */
  function drawCardRoundRect(ctx, x, y, w, h, r) {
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

  function wrapCardLines(ctx, text, maxW) {
    const lines = [];
    const formatted = formatNaverBlogText(text, 'compact');
    for (const para of formatted.split('\n')) {
      const words = para.trim().split(/\s+/).filter(Boolean);
      if (!words.length) continue;
      let cur = '';
      for (const word of words) {
        const cand = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(cand).width <= maxW) {
          cur = cand;
        } else {
          if (cur) lines.push(cur);
          cur = word;
        }
      }
      if (cur) lines.push(cur);
    }
    return lines.length ? lines : [''];
  }

  function canvasToPngBytes(canvas) {
    return new Promise(resolve => {
      canvas.toBlob(async blob => {
        if (!blob) return resolve(null);
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      }, 'image/png');
    });
  }

  async function renderRecipeStudioCardPng() {
    const rec = state.post.recipe;
    if (!rec) return null;
    const labels = getActiveLabels();
    const W = 740;
    const pad = 36;
    const innerW = W - pad * 2;
    const fontFamily = '"Noto Sans KR", "Malgun Gothic", sans-serif';

    const drawPass = (ctx, measureOnly) => {
      let y = pad;
      if (!measureOnly) {
        ctx.fillStyle = '#F5FBF2';
        ctx.fillRect(0, 0, W, ctx.canvas.height);
        drawCardRoundRect(ctx, 12, 12, W - 24, ctx.canvas.height - 24, 16);
        ctx.strokeStyle = '#C2C8BF';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Eyebrow & Title
      ctx.font = `700 15px ${fontFamily}`;
      if (!measureOnly) {
        ctx.fillStyle = '#00696B';
        ctx.fillText(`${labels.sec3Eyebrow} · 밥상충전소`, pad, y + 16);
      }
      y += 30;

      ctx.font = `700 24px ${fontFamily}`;
      const titleLines = wrapCardLines(ctx, rec.title, innerW);
      if (!measureOnly) {
        ctx.fillStyle = '#171D18';
        titleLines.forEach((l, i) => ctx.fillText(l, pad, y + 24 + i * 34));
      }
      y += titleLines.length * 34 + 8;

      if (rec.meta) {
        ctx.font = `600 15px ${fontFamily}`;
        if (!measureOnly) {
          ctx.fillStyle = '#424841';
          ctx.fillText(rec.meta, pad, y + 16);
        }
        y += 30;
      }

      // Visual Route Map Bar for Travel
      const isTravelOrFood = state.sourceMode === 'topic' && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot');
      if (isTravelOrFood && (rec.steps || []).length > 0) {
        const routeSpots = (rec.steps || []).map((s, i) => ({
          idx: i + 1,
          name: cleanSpotSearchTerm(s, state.topic?.region || state.mainKeyword)
        }));
        const barH = 78;
        if (!measureOnly) {
          drawCardRoundRect(ctx, pad, y, innerW, barH, 12);
          ctx.fillStyle = '#EFF5ED';
          ctx.fill();
          ctx.strokeStyle = '#335337';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.font = '700 13px ' + fontFamily;
          ctx.fillStyle = '#00696B';
          ctx.fillText('🗺️ 한눈에 보는 추천 여행 동선 로드맵', pad + 16, y + 24);

          const stepWidth = (innerW - 32) / routeSpots.length;
          routeSpots.forEach((sp, i) => {
            const spotX = pad + 16 + i * stepWidth;
            const spotY = y + 42;

            // Pin badge
            drawCardRoundRect(ctx, spotX, spotY, 22, 22, 11);
            ctx.fillStyle = '#335337';
            ctx.fill();
            ctx.font = '700 11px ' + fontFamily;
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.fillText(String(sp.idx), spotX + 11, spotY + 15);
            ctx.textAlign = 'left';

            // Spot Name
            ctx.font = '700 12px ' + fontFamily;
            ctx.fillStyle = '#171D18';
            const shortName = sp.name.length > 7 ? (sp.name.slice(0, 6) + '…') : sp.name;
            ctx.fillText(shortName, spotX + 26, spotY + 16);

            // Arrow
            if (i < routeSpots.length - 1) {
              ctx.font = '700 12px ' + fontFamily;
              ctx.fillStyle = '#A0B29F';
              ctx.fillText('➜', spotX + stepWidth - 14, spotY + 16);
            }
          });
        }
        y += barH + 16;
      }

      // Checklist / Ingredients Card
      if ((rec.ingredients || []).length) {
        ctx.font = `400 16px ${fontFamily}`;
        const ingWrapped = rec.ingredients.flatMap(ing => wrapCardLines(ctx, `• ${ing}`, innerW - 40));
        const boxH = 48 + ingWrapped.length * 26 + 14;
        if (!measureOnly) {
          drawCardRoundRect(ctx, pad, y, innerW, boxH, 12);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = '#D5DDD3';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.font = `700 16px ${fontFamily}`;
          ctx.fillStyle = '#335337';
          ctx.fillText(labels.sec3ListTitle, pad + 20, y + 30);

          ctx.font = `400 16px ${fontFamily}`;
          ctx.fillStyle = '#222222';
          ingWrapped.forEach((l, i) => ctx.fillText(l, pad + 20, y + 58 + i * 26));
        }
        y += boxH + 18;
      }

      // Steps
      for (let idx = 0; idx < (rec.steps || []).length; idx++) {
        const st = rec.steps[idx];
        ctx.font = `700 17px ${fontFamily}`;
        const stTitle = wrapCardLines(ctx, st.title, innerW - 126);
        ctx.font = `400 16px ${fontFamily}`;
        const stDesc = wrapCardLines(ctx, st.desc, innerW - 126);
        const cardH = Math.max(76, 22 + stTitle.length * 25 + 6 + stDesc.length * 25 + 18);

        if (!measureOnly) {
          drawCardRoundRect(ctx, pad, y, innerW, cardH, 12);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = '#D5DDD3';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // STEP/POINT/COURSE badge
          drawCardRoundRect(ctx, pad + 16, y + 18, 82, 28, 6);
          ctx.fillStyle = '#335337';
          ctx.fill();
          ctx.font = `700 12px ${fontFamily}`;
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.fillText(`${labels.stepPrefix} ${idx + 1}`, pad + 57, y + 37);
          ctx.textAlign = 'left';

          ctx.font = `700 17px ${fontFamily}`;
          ctx.fillStyle = '#171D18';
          stTitle.forEach((l, i) => ctx.fillText(l, pad + 112, y + 36 + i * 25));

          ctx.font = `400 16px ${fontFamily}`;
          ctx.fillStyle = '#424841';
          const descY = y + 36 + stTitle.length * 25 + 4;
          stDesc.forEach((l, i) => ctx.fillText(l, pad + 112, descY + i * 25));
        }
        y += cardH + 14;
      }

      // Pro Tip
      if (rec.proTip) {
        ctx.font = `500 16px ${fontFamily}`;
        const tipLines = wrapCardLines(ctx, `✔ 꿀팁: ${rec.proTip}`, innerW - 40);
        const tipH = 26 + tipLines.length * 26 + 14;
        if (!measureOnly) {
          drawCardRoundRect(ctx, pad, y, innerW, tipH, 12);
          ctx.fillStyle = '#E4F1E3';
          ctx.fill();
          ctx.fillStyle = '#171D18';
          tipLines.forEach((l, i) => ctx.fillText(l, pad + 20, y + 32 + i * 26));
        }
        y += tipH + 12;
      }

      return y + pad - 12;
    };

    const mCanvas = document.createElement('canvas');
    mCanvas.width = W;
    mCanvas.height = 100;
    const totalH = Math.ceil(drawPass(mCanvas.getContext('2d'), true));

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = totalH;
    drawPass(canvas.getContext('2d'), false);
    return canvasToPngBytes(canvas);
  }

  async function renderPairingsStudioCardPng() {
    const pairings = state.post.pairings || [];
    if (!pairings.length) return null;
    const labels = getActiveLabels();
    const W = 740;
    const pad = 36;
    const innerW = W - pad * 2;
    const fontFamily = '"Noto Sans KR", "Malgun Gothic", sans-serif';

    const drawPass = (ctx, measureOnly) => {
      let y = pad;
      if (!measureOnly) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, W, ctx.canvas.height);
        drawCardRoundRect(ctx, 12, 12, W - 24, ctx.canvas.height - 24, 16);
        ctx.strokeStyle = '#C2C8BF';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.font = `700 15px ${fontFamily}`;
      if (!measureOnly) {
        ctx.fillStyle = '#833200';
        ctx.fillText(`${labels.sec4Eyebrow} · 밥상충전소`, pad, y + 16);
      }
      y += 30;

      ctx.font = `700 24px ${fontFamily}`;
      const titleLines = wrapCardLines(ctx, labels.sec4CardTitle, innerW);
      if (!measureOnly) {
        ctx.fillStyle = '#171D18';
        titleLines.forEach((l, i) => ctx.fillText(l, pad, y + 24 + i * 34));
      }
      y += titleLines.length * 34 + 18;

      for (const pair of pairings) {
        ctx.font = `700 18px ${fontFamily}`;
        const nameLines = wrapCardLines(ctx, pair.name, innerW - 40);
        const extraText = (pair.extraIngredients || []).length
          ? `+ ${labels.sec4ChipLabel} ${pair.extraIngredients.join(' · ')}`
          : '';
        ctx.font = `600 14px ${fontFamily}`;
        const extraLines = extraText ? wrapCardLines(ctx, extraText, innerW - 40) : [];
        ctx.font = `400 16px ${fontFamily}`;
        const descLines = wrapCardLines(ctx, pair.howTo, innerW - 40);

        const cardH = 22 + nameLines.length * 26 + (extraLines.length ? extraLines.length * 22 + 8 : 0) + descLines.length * 26 + 22;

        if (!measureOnly) {
          drawCardRoundRect(ctx, pad, y, innerW, cardH, 12);
          ctx.fillStyle = '#F5FBF2';
          ctx.fill();
          ctx.strokeStyle = '#D5DDD3';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          let cy = y + 32;
          ctx.font = `700 18px ${fontFamily}`;
          ctx.fillStyle = '#171D18';
          nameLines.forEach(l => { ctx.fillText(l, pad + 20, cy); cy += 26; });

          if (extraLines.length) {
            cy += 2;
            ctx.font = `600 14px ${fontFamily}`;
            ctx.fillStyle = '#00696B';
            extraLines.forEach(l => { ctx.fillText(l, pad + 20, cy); cy += 22; });
            cy += 6;
          }

          ctx.font = `400 16px ${fontFamily}`;
          ctx.fillStyle = '#424841';
          descLines.forEach(l => { ctx.fillText(l, pad + 20, cy); cy += 26; });
        }
        y += cardH + 14;
      }

      return y + pad - 10;
    };

    const mCanvas = document.createElement('canvas');
    mCanvas.width = W;
    mCanvas.height = 100;
    const totalH = Math.ceil(drawPass(mCanvas.getContext('2d'), true));

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = totalH;
    drawPass(canvas.getContext('2d'), false);
    return canvasToPngBytes(canvas);
  }

  async function renderStorageFaqStudioCardPng() {
    const storageTip = state.post.storageTip || '';
    const faqs = state.post.faqs || [];
    if (!storageTip && !faqs.length) return null;
    const labels = getActiveLabels();
    const W = 740;
    const pad = 36;
    const innerW = W - pad * 2;
    const fontFamily = '"Noto Sans KR", "Malgun Gothic", sans-serif';

    const drawPass = (ctx, measureOnly) => {
      let y = pad;
      if (!measureOnly) {
        ctx.fillStyle = '#F5FBF2';
        ctx.fillRect(0, 0, W, ctx.canvas.height);
        drawCardRoundRect(ctx, 12, 12, W - 24, ctx.canvas.height - 24, 16);
        ctx.strokeStyle = '#C2C8BF';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.font = `700 15px ${fontFamily}`;
      if (!measureOnly) {
        ctx.fillStyle = '#335337';
        ctx.fillText(labels.sec5CardEyebrow, pad, y + 16);
      }
      y += 30;

      ctx.font = `700 24px ${fontFamily}`;
      const headLines = wrapCardLines(ctx, labels.sec5CardTitle, innerW);
      if (!measureOnly) {
        ctx.fillStyle = '#171D18';
        headLines.forEach((l, i) => ctx.fillText(l, pad, y + 24 + i * 34));
      }
      y += headLines.length * 34 + 14;

      if (storageTip) {
        ctx.font = `400 16px ${fontFamily}`;
        const lines = wrapCardLines(ctx, storageTip, innerW - 40);
        const boxH = 24 + lines.length * 26 + 16;
        if (!measureOnly) {
          drawCardRoundRect(ctx, pad, y, innerW, boxH, 12);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = '#D5DDD3';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = '#222222';
          lines.forEach((l, i) => ctx.fillText(l, pad + 20, y + 32 + i * 26));
        }
        y += boxH + 16;
      }

      for (const faq of faqs) {
        ctx.font = `700 16px ${fontFamily}`;
        const qLines = wrapCardLines(ctx, `Q. ${faq.q}`, innerW - 40);
        ctx.font = `400 16px ${fontFamily}`;
        const aLines = wrapCardLines(ctx, `A. ${faq.a}`, innerW - 40);
        const boxH = 22 + qLines.length * 25 + 6 + aLines.length * 26 + 18;
        if (!measureOnly) {
          drawCardRoundRect(ctx, pad, y, innerW, boxH, 12);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = '#D5DDD3';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          let cy = y + 32;
          ctx.font = `700 16px ${fontFamily}`;
          ctx.fillStyle = '#335337';
          qLines.forEach(l => { ctx.fillText(l, pad + 20, cy); cy += 25; });
          cy += 4;
          ctx.font = `400 16px ${fontFamily}`;
          ctx.fillStyle = '#424841';
          aLines.forEach(l => { ctx.fillText(l, pad + 20, cy); cy += 26; });
        }
        y += boxH + 14;
      }

      return y + pad - 10;
    };

    const mCanvas = document.createElement('canvas');
    mCanvas.width = W;
    mCanvas.height = 100;
    const totalH = Math.ceil(drawPass(mCanvas.getContext('2d'), true));

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = totalH;
    drawPass(canvas.getContext('2d'), false);
    return canvasToPngBytes(canvas);
  }

  async function downloadAllBlogImagesZip() {
    const btn = $('#download-images-btn');
    const label = $('#download-images-label');
    const photos = getPhotos();

    btn.disabled = true;
    label.textContent = '사진 · 스튜디오 카드 묶는 중…';

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }

      const zipEntries = [];
      let photoAdded = 0;
      let cardAdded = 0;

      for (let i = 0; i < photos.length; i++) {
        const res = await photoSrcToBytes(photos[i].src);
        if (res && res.bytes.length) {
          const baseName = PHOTO_SLOT_FILENAMES[i] || `0${i + 1}_블로그이미지`;
          zipEntries.push({
            name: `${baseName}.${res.ext}`,
            bytes: res.bytes
          });
          photoAdded++;
        }
      }

      // Render crisp 740px Studio Design Cards matching the active mode
      const labels = getActiveLabels();
      const recipePng = await renderRecipeStudioCardPng();
      if (recipePng && recipePng.length) {
        zipEntries.push({ name: labels.card3File, bytes: recipePng });
        cardAdded++;
      }
      const pairingsPng = await renderPairingsStudioCardPng();
      if (pairingsPng && pairingsPng.length) {
        zipEntries.push({ name: labels.card4File, bytes: pairingsPng });
        cardAdded++;
      }
      const faqPng = await renderStorageFaqStudioCardPng();
      if (faqPng && faqPng.length) {
        zipEntries.push({ name: labels.card5File, bytes: faqPng });
        cardAdded++;
      }

      if (!zipEntries.length) {
        showToast('저장할 이미지가 없습니다.');
        return;
      }

      const blob = buildZipBlob(zipEntries);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeFile = (state.mainKeyword || state.product.productName || '블로그이미지').replace(/[\\/:*?"<>|]/g, '').slice(0, 35);
      const zipFileName = `네이버블로그_사진및카드_${safeFile}.zip`;
      a.href = url;
      a.download = zipFileName;
      a.click();
      URL.revokeObjectURL(url);

      showToast(
        `상품 사진 ${photoAdded}장 + 스튜디오 디자인 카드 ${cardAdded}장을 ZIP으로 저장했습니다! 압축 해제 후 네이버 글쓰기 창에 드래그하세요.`
      );

      // Auto-archive SEO blog draft to Firestore permanent DB + upload ZIP to Google Drive
      if (window.RuahArchiveHub && typeof window.RuahArchiveHub.archiveCurrentWork === 'function') {
        const isTopic = state.sourceMode === 'topic';
        const itemTitle = isTopic ? (state.topic?.title || state.post?.title || '독립주제 블로그') : (state.product?.productName || state.post?.title || '상품 블로그');
        window.RuahArchiveHub.archiveCurrentWork({
          kind: 'blog',
          title: itemTitle,
          brand: isTopic ? '독립 주제' : (state.product?.productBrand || ''),
          category: isTopic ? (state.topic?.category || '') : (state.product?.category || ''),
          summary: `네이버 SEO 블로그: ${state.post?.title || itemTitle} (사진 ${photoAdded}장 · 카드 ${cardAdded}장)`.slice(0, 180),
          tags: state.post?.hashtags || state.subKeywords || [],
          payloadObj: isTopic
            ? { isTopic: true, topic_blog_draft: JSON.parse(localStorage.getItem(TOPIC_BLOG_DRAFT_KEY) || 'null') }
            : { isTopic: false, blog_draft: JSON.parse(localStorage.getItem(BLOG_DRAFT_KEY) || 'null') },
          fileBlob: blob,
          fileName: zipFileName,
          mimeType: 'application/zip',
          folderName: itemTitle
        }).then(() => {
          if (window.RuahWorkCache) window.RuahWorkCache.markCompleted(isTopic ? 'blog_topic' : 'blog_product', itemTitle);
        }).catch(() => {});
      }
    } finally {
      btn.disabled = false;
      label.textContent = `② 사진 ${getPhotos().length}장 + 스튜디오 카드 저장 (ZIP)`;
    }
  }

  /* ── Chrome Extension Autofill Bridge ────────────────────── */
  function uint8ToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function updateExtStatusUI() {
    const badge = $('#ext-status-badge');
    if (!badge) return;
    if (extConnected || document.documentElement?.dataset?.ruahExtReady) {
      extConnected = true;
      badge.textContent = '연결됨';
      badge.className = 'px-xs py-0.5 rounded-full bg-light-success-container text-light-on-success-container text-[10px] font-label';
    } else {
      badge.textContent = '설치 안내';
      badge.className = 'px-xs py-0.5 rounded-full bg-white/20 text-[10px] font-label';
    }
  }

  function openExtInstallModal() {
    const modal = $('#ext-install-modal');
    if (modal) modal.classList.remove('hidden');
  }

  function closeExtInstallModal() {
    const modal = $('#ext-install-modal');
    if (modal) modal.classList.add('hidden');
  }

  async function renderRouteRoadmapCardPng() {
    const isTravelOrFood = state.sourceMode === 'topic' && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot');
    const steps = state.post?.recipe?.steps || [];
    if (!isTravelOrFood || steps.length < 2) return null;

    const region = state.topic?.region || state.mainKeyword || '';
    const spots = steps.map((st, i) => ({
      idx: i + 1,
      badge: i === 0 ? '출발' : (i === steps.length - 1 ? '도착' : String(i)),
      name: cleanSpotSearchTerm(st, region)
    }));

    const W = 900;
    const H = 310;
    const canvas = document.createElement('canvas');
    const dpr = 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const fontFamily = '"Noto Sans KR", "Malgun Gothic", sans-serif';

    // Dark-slate gradient card background matching Studio SVG roadmap
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#0F172A');
    bgGrad.addColorStop(1, '#1E293B');
    drawCardRoundRect(ctx, 0, 0, W, H, 18);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Header bar
    ctx.font = `700 17px ${fontFamily}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(`🗺️ ${region ? (region + ' ') : ''}추천 여행 동선 로드맵 (코스 1 ➜ ${spots.length})`, 28, 36);
    ctx.font = `600 12px ${fontFamily}`;
    ctx.fillStyle = '#38BDF8';
    ctx.fillText('아래 표에서 장소·구간 버튼을 누르면 네이버 지도 & 자동차 길찾기가 바로 열립니다', 28, 56);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(24, 68);
    ctx.lineTo(W - 24, 68);
    ctx.stroke();

    // Compute node positions
    const padX = 86;
    const stepX = spots.length > 1 ? (W - padX * 2) / (spots.length - 1) : 0;
    const nodes = spots.map((sp, i) => ({
      ...sp,
      x: Math.round(padX + i * stepX),
      y: (i % 2 === 0) ? 152 : 226
    }));

    const segColors = ['#10B981', '#0EA5E9', '#6366F1', '#EC4899', '#F59E0B'];
    for (let i = 0; i < nodes.length - 1; i++) {
      const c = nodes[i];
      const n = nodes[i + 1];
      const midX = (c.x + n.x) / 2;
      const midY = (c.y + n.y) / 2;
      const col = segColors[i % segColors.length];

      // Glow + dark road + colored route + dashed center
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.bezierCurveTo(midX, c.y, midX, n.y, n.x, n.y);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 13;
      ctx.stroke();

      ctx.strokeStyle = col;
      ctx.lineWidth = 7;
      ctx.stroke();

      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Segment pill badge at midpoint
      drawCardRoundRect(ctx, midX - 34, midY - 12, 68, 24, 12);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.font = `700 10.5px ${fontFamily}`;
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'center';
      ctx.fillText('🚗 길찾기', midX, midY + 4);
      ctx.textAlign = 'left';
    }

    // Pins and place name cards
    nodes.forEach((nd, i) => {
      const isStart = i === 0;
      const isEnd = i === nodes.length - 1;
      const col = isStart ? '#10B981' : (isEnd ? '#F43F5E' : '#3B82F6');

      ctx.beginPath();
      ctx.arc(nd.x, nd.y, 20, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.25;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      ctx.arc(nd.x, nd.y, 13, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.font = `700 10.5px ${fontFamily}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(nd.badge, nd.x, nd.y + 4);

      const cardY = (i % 2 === 0) ? 84 : 254;
      const shortName = nd.name.length > 9 ? (nd.name.slice(0, 8) + '..') : nd.name;
      drawCardRoundRect(ctx, nd.x - 66, cardY, 132, 38, 8);
      ctx.fillStyle = '#1E293B';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = `700 12px ${fontFamily}`;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(shortName, nd.x, cardY + 17);
      ctx.font = `600 10px ${fontFamily}`;
      ctx.fillStyle = '#38BDF8';
      ctx.fillText(`코스 ${nd.idx} · 네이버 지도`, nd.x, cardY + 31);
      ctx.textAlign = 'left';
    });

    return canvasToPngBytes(canvas);
  }

  async function buildExtensionImages() {
    const out = [];
    const photos = getPhotos();
    for (let i = 0; i < photos.length; i++) {
      const res = await photoSrcToBytes(photos[i].src);
      if (res && res.bytes.length) {
        const mime = res.ext === 'png' ? 'image/png' : res.ext === 'webp' ? 'image/webp' : 'image/jpeg';
        const customName = /^코스\d+_/.test(String(photos[i]?.name || '')) ? photos[i].name : '';
        const baseName = customName || PHOTO_SLOT_FILENAMES[i] || `0${i + 1}_블로그이미지`;
        out.push({
          name: `${baseName}.${res.ext}`,
          mimeType: mime,
          kind: 'photo',
          dataUrl: `data:${mime};base64,${uint8ToBase64(res.bytes)}`
        });
      }
    }

    const roadmapPng = await renderRouteRoadmapCardPng();
    if (roadmapPng && roadmapPng.length) {
      out.push({
        name: '00-스튜디오카드_동선로드맵.png',
        mimeType: 'image/png',
        kind: 'card',
        dataUrl: `data:image/png;base64,${uint8ToBase64(roadmapPng)}`
      });
    }

    const labels = getActiveLabels();
    const recipePng = await renderRecipeStudioCardPng();
    if (recipePng && recipePng.length) {
      out.push({
        name: labels.card3File,
        mimeType: 'image/png',
        kind: 'card',
        dataUrl: `data:image/png;base64,${uint8ToBase64(recipePng)}`
      });
    }
    const pairingsPng = await renderPairingsStudioCardPng();
    if (pairingsPng && pairingsPng.length) {
      out.push({
        name: labels.card4File,
        mimeType: 'image/png',
        kind: 'card',
        dataUrl: `data:image/png;base64,${uint8ToBase64(pairingsPng)}`
      });
    }
    const faqPng = await renderStorageFaqStudioCardPng();
    if (faqPng && faqPng.length) {
      out.push({
        name: labels.card5File,
        mimeType: 'image/png',
        kind: 'card',
        dataUrl: `data:image/png;base64,${uint8ToBase64(faqPng)}`
      });
    }
    return out;
  }

  async function sendPostToChromeExtension() {
    if (!extConnected && !document.documentElement?.dataset?.ruahExtReady) {
      window.postMessage({ source: 'RUAH_STUDIO', type: 'RUAH_PING_EXT' }, '*');
      await new Promise(r => setTimeout(r, 250));
    }

    if (!extConnected && !document.documentElement?.dataset?.ruahExtReady) {
      openExtInstallModal();
      return;
    }

    const btn = $('#ext-autofill-btn');
    const label = $('#ext-autofill-label');
    btn.disabled = true;
    label.textContent = '사진·카드 묶어 네이버로 전송 중…';

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      const images = await buildExtensionImages();
      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const ackPromise = new Promise(resolve => {
        const timer = setTimeout(() => {
          pendingExtRequests.delete(requestId);
          resolve({ ok: false, timeout: true });
        }, 4000);
        pendingExtRequests.set(requestId, res => {
          clearTimeout(timer);
          pendingExtRequests.delete(requestId);
          resolve(res);
        });
      });

      window.postMessage(
        {
          source: 'RUAH_STUDIO',
          type: 'RUAH_SEND_TO_NAVER',
          requestId,
          openTab: true,
          payload: {
            title: sanitizeBlogTitle(state.post.title),
            richHtml: buildSmartEditorRichHtml(),
            plainText: buildPlainText(),
            useStudioCardMode: isStudioCardMode(),
            images,
            hashtags: state.post.hashtags || [],
            storeUrl: state.storeUrl || '',
            naverCategory: getActiveNaverCategory()
          }
        },
        '*'
      );

      const ack = await ackPromise;
      if (ack && ack.ok) {
        const photoSent = images.filter(i => i.kind !== 'card').length;
        const cardSent = images.filter(i => i.kind === 'card').length;
        showToast(
          photoSent === 0
            ? `네이버 글쓰기 탭을 열었습니다! (카드 ${cardSent}장 전송 · 영구 DB 및 구글 드라이브 자동 백업 진행)`
            : `네이버 블로그 글쓰기 탭을 열었습니다! (사진 ${photoSent}장 · 카드 ${cardSent}장 전송 · DB/드라이브 자동 백업)`
        );

        // Treat Naver Autofill click as blog completion -> auto-archive to Firestore DB + upload ZIP (text + photos + cards) to Google Drive!
        if (window.RuahArchiveHub && typeof window.RuahArchiveHub.archiveCurrentWork === 'function') {
          try {
            saveBlogDraft();
            const isTopic = state.sourceMode === 'topic';
            const itemTitle = isTopic
              ? (state.topic?.title || state.post?.title || '독립주제 블로그')
              : (state.product?.productName || state.post?.title || '상품 블로그');
            const safeFile = (state.mainKeyword || itemTitle || '블로그').replace(/[\\/:*?"<>|]/g, '').slice(0, 35);
            const zipEntries = [
              { name: `00_네이버블로그_원고_${safeFile}.txt`, bytes: new TextEncoder().encode(buildPlainText()) }
            ];
            for (const im of images) {
              const b64Idx = String(im.dataUrl || '').indexOf('base64,');
              if (b64Idx < 0) continue;
              const bin = atob(im.dataUrl.slice(b64Idx + 7));
              const bytes = new Uint8Array(bin.length);
              for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
              zipEntries.push({ name: im.name || 'image.jpg', bytes });
            }
            const backupZipBlob = buildZipBlob(zipEntries);
            window.RuahArchiveHub.archiveCurrentWork({
              kind: 'blog',
              title: itemTitle,
              brand: isTopic ? '독립 주제' : (state.product?.productBrand || ''),
              category: isTopic ? (state.topic?.category || '') : (state.product?.category || ''),
              summary: `[네이버 자동입력 완료] ${state.post?.title || itemTitle} (사진 ${photoSent}장 · 카드 ${cardSent}장)`.slice(0, 180),
              tags: state.post?.hashtags || state.subKeywords || [],
              payloadObj: isTopic
                ? { isTopic: true, topic_blog_draft: JSON.parse(localStorage.getItem(TOPIC_BLOG_DRAFT_KEY) || 'null') }
                : { isTopic: false, blog_draft: JSON.parse(localStorage.getItem(BLOG_DRAFT_KEY) || 'null') },
              fileBlob: backupZipBlob,
              fileName: `네이버블로그_완료백업_${safeFile}.zip`,
              mimeType: 'application/zip',
              folderName: itemTitle
            }).then(() => {
              if (window.RuahWorkCache) window.RuahWorkCache.markCompleted(isTopic ? 'blog_topic' : 'blog_product', itemTitle);
            }).catch(() => {});
          } catch {
            // non-fatal background backup
          }
        }
      } else if (ack && ack.timeout) {
        openExtInstallModal();
      } else {
        showToast(`확장프로그램 전송 오류: ${ack?.error || '다시 시도해 주세요.'}`);
      }
    } finally {
      btn.disabled = false;
      label.textContent = '크롬 확장으로 네이버 자동 입력';
    }
  }

  async function copyFullPost() {
    const text = buildPlainText();
    try {
      await navigator.clipboard.writeText(text);
      showToast('네이버 스마트에디터용 장문 블로그 원고 전체를 복사했습니다.');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('네이버 스마트에디터용 장문 블로그 원고 전체를 복사했습니다.');
    }
  }

  function downloadBlogText() {
    const text = buildPlainText();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeFile = (state.mainKeyword || state.product.productName || '블로그원고').replace(/[\\/:*?"<>|]/g, '').slice(0, 40);
    a.href = url;
    a.download = `네이버블로그_${safeFile}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('장문 블로그 원고 텍스트 파일을 저장했습니다.');
  }

  /* ── Events ──────────────────────────────────────────────── */
  function bindEvents() {
    // Mobile sidebar toggle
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

    // Blog photo AI generation, file input & drag-and-drop
    const genPhotoBtn = $('#gen-blog-photos-btn');
    if (genPhotoBtn) {
      genPhotoBtn.addEventListener('click', generateBlogPhotosWithGemini);
    }

    const photoInput = $('#blog-photo-input');
    if (photoInput) {
      photoInput.addEventListener('change', async e => {
        try {
          await handleBlogPhotoFiles(e.target.files);
        } finally {
          e.target.value = '';
        }
      });
    }

    const photoDrop = $('#blogPhotoDropZone');
    if (photoDrop) {
      let dragDepth = 0;
      const hasFiles = ev => Array.from(ev.dataTransfer?.types || []).includes('Files');
      window.addEventListener('dragover', ev => { if (hasFiles(ev)) ev.preventDefault(); });
      window.addEventListener('drop', ev => { if (hasFiles(ev)) ev.preventDefault(); });
      photoDrop.addEventListener('dragenter', ev => {
        if (!hasFiles(ev)) return;
        ev.preventDefault();
        dragDepth++;
        photoDrop.classList.add('dragover');
      });
      photoDrop.addEventListener('dragover', ev => {
        if (!hasFiles(ev)) return;
        ev.preventDefault();
        ev.dataTransfer.dropEffect = 'copy';
        photoDrop.classList.add('dragover');
      });
      photoDrop.addEventListener('dragleave', ev => {
        if (!hasFiles(ev)) return;
        ev.preventDefault();
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) photoDrop.classList.remove('dragover');
      });
      photoDrop.addEventListener('drop', async ev => {
        if (!hasFiles(ev)) return;
        ev.preventDefault();
        dragDepth = 0;
        photoDrop.classList.remove('dragover');
        await handleBlogPhotoFiles(ev.dataTransfer.files);
      });
    }

    // Re-sync from latest detail-builder data (prefers full IndexedDB high-res images!)
    $('#sync-detail-btn').addEventListener('click', async () => {
      let latest = loadSharedProduct();
      if (window.RuahWorkCache) {
        try {
          const cached = await window.RuahWorkCache.loadDraft('shared_product');
          if (cached?.data?.productName) {
            const sameProd = String(cached.data.productName).trim() === String(latest.productName || '').trim();
            if (sameProd && Array.isArray(cached.data.images) && cached.data.images.length >= (latest.images || []).length) {
              latest = { ...latest, ...cached.data, isLinked: true };
            } else if (!sameProd) {
              const localMs = Date.parse(latest.savedAt || '') || Number(latest.savedAtMs) || 0;
              const cacheMs = Number(cached.data.savedAtMs || cached.updatedAt) || 0;
              if (cacheMs > localMs) latest = { ...latest, ...cached.data, isLinked: true };
            }
          }
        } catch { /* ignore */ }
      }
      state.product = latest;
      state.mainKeyword = deriveMainKeyword(state.product);
      const intel = buildBuiltInTrendIntel(state.product, state.mainKeyword);
      state.trendData = {
        summary: intel.summary,
        hotKeywords: intel.hotKeywords,
        sources: [],
        grounded: false,
        updatedAt: ''
      };
      state.subKeywords = [
        ...intel.hotKeywords.filter(k => k.selected).map(k => k.keyword),
        ...(state.product.keywords || [])
      ].filter((v, i, arr) => v && arr.indexOf(v) === i).slice(0, 8);
      state.post = generateBlogPost(state.product, state.style, state.mainKeyword, state.subKeywords, state.trendData);
      renderAll();
      saveBlogDraft(true);
      showToast('최신 상세페이지 정보·생성 이미지·인기 키워드를 불러와 장문 원고를 갱신했습니다.');
    });

    // Dual Mode Switcher (Product Linked vs Independent Topic)
    document.querySelectorAll('.source-mode-tab').forEach(tab => {
      tab.addEventListener('click', () => switchSourceMode(tab.dataset.blogSource));
    });

    // Independent Topic category chips
    document.querySelectorAll('.topic-cat-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const cat = chip.dataset.topicCat;
        const meta = TOPIC_CATEGORY_META[cat] || TOPIC_CATEGORY_META.foodspot;
        const prevDefault = TOPIC_CATEGORY_META[state.topic.category]?.defaultTitle || '';
        state.topic.category = cat;
        state.naverCategoryOverride = '';
        if (!state.topic.title.trim() || state.topic.title.trim() === prevDefault) {
          state.topic.title = meta.defaultTitle;
          state.topic.region = meta.defaultRegion;
          state.topic.notes = meta.defaultNotes;
        }
        state.mainKeyword = deriveTopicMainKeyword(state.topic);
        const intel = buildTopicBuiltInIntel(state.topic, state.mainKeyword);
        state.trendData = { summary: intel.summary, hotKeywords: intel.hotKeywords, sources: [], grounded: false, updatedAt: '' };
        state.subKeywords = intel.hotKeywords.filter(k => k.selected).map(k => k.keyword).slice(0, 8);
        state.post = generateTopicBlogPost(state.topic, state.style, state.mainKeyword, state.subKeywords, state.trendData);
        renderAll();
        saveBlogDraft(true);
        showToast(`'${meta.name}' 주제로 블로그 구성과 추천 키워드를 전환했습니다.`);
      });
    });

    // Independent Topic inputs
    if ($('#topic-title-input')) {
      $('#topic-title-input').addEventListener('input', e => {
        state.topic.title = e.target.value;
        state.mainKeyword = deriveTopicMainKeyword(state.topic);
        $('#main-keyword').value = state.mainKeyword;
        
        // Auto-refresh keywords based on new topic title & purge old region pollution
        const intel = buildTopicBuiltInIntel(state.topic, state.mainKeyword);
        state.trendData = { summary: intel.summary, hotKeywords: intel.hotKeywords, sources: [], grounded: false, updatedAt: '' };
        state.subKeywords = intel.hotKeywords.filter(k => k.selected).map(k => k.keyword).slice(0, 8);
        state.post.hashtags = [
          state.mainKeyword.replace(/\s+/g, ''),
          ...(state.topic.region || '').split(/\s+/).map(r => r.replace(/\s+/g, '')),
          ...intel.hotKeywords.slice(0, 6).map(k => k.keyword.replace(/\s+/g, ''))
        ].filter(Boolean);

        renderLeftPanel();
        renderBlogPreview();
        renderSeoAndStats();
        scheduleBlogAutoSave();
      });
    }
    let regionChangeTimer = null;
    if ($('#topic-region-input')) {
      $('#topic-region-input').addEventListener('input', e => {
        state.topic.region = e.target.value;
        const intel = buildTopicBuiltInIntel(state.topic, state.mainKeyword);
        state.trendData = { summary: intel.summary, hotKeywords: intel.hotKeywords, sources: [], grounded: false, updatedAt: '' };
        state.subKeywords = intel.hotKeywords.filter(k => k.selected).map(k => k.keyword).slice(0, 8);
        renderLeftPanel();
        clearTimeout(regionChangeTimer);
        regionChangeTimer = setTimeout(() => {
          if (state.sourceMode === 'topic' && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot')) {
            const matched = window.RUAH_TRAVEL_COURSES?.findRegionalCourse(`${state.topic.region} ${state.topic.title}`);
            if (matched) {
              state.topic.images = [];
              state.post = generateActiveBlogPost();
              renderAll();
              saveBlogDraft(true);
              showToast(`🗺️ '${matched.region}' 네이버 플레이스 인기 실존 코스 5곳을 최단 동선으로 자동 구성했습니다!`);
              return;
            }
          }
          scheduleBlogAutoSave();
        }, 450);
      });
    }
    if ($('#topic-notes-input')) {
      $('#topic-notes-input').addEventListener('input', e => {
        state.topic.notes = e.target.value;
        scheduleBlogAutoSave();
      });
    }
    if ($('#topic-brand-cta-toggle')) {
      $('#topic-brand-cta-toggle').addEventListener('change', e => {
        state.topic.includeBrandCta = e.target.checked;
        renderBlogPreview();
        renderSeoAndStats();
        saveBlogDraft(true);
      });
    }

    // Style chips
    document.querySelectorAll('.style-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        state.style = chip.dataset.style;
        state.post = generateActiveBlogPost();
        renderAll();
        saveBlogDraft(true);
      });
    });

    // Main keyword & URL inputs
    $('#main-keyword').addEventListener('input', e => {
      state.mainKeyword = e.target.value;
      const q = encodeURIComponent(state.mainKeyword.trim());
      const naverSearchLink = $('#naver-blog-search-link');
      if (naverSearchLink) naverSearchLink.href = `https://search.naver.com/search.naver?where=blog&query=${q}`;
      renderSeoAndStats();
      scheduleBlogAutoSave();
    });

    $('#naver-category-select')?.addEventListener('change', e => {
      const picked = String(e.target.value || '').trim();
      const defCat = getDefaultNaverCategory();
      state.naverCategoryOverride = (picked && picked !== defCat) ? picked : '';
      if (state.post) state.post.naverCategory = getActiveNaverCategory();
      renderLeftPanel();
      scheduleBlogAutoSave();
      showToast('네이버 블로그 업로드 카테고리를 [' + getActiveNaverCategory() + ']로 설정했습니다.');
    });

    $('#store-url').addEventListener('input', e => {
      state.storeUrl = e.target.value.trim();
      renderBlogPreview();
      scheduleBlogAutoSave();
      renderSeoAndStats();
    });

    // 1-Click Clear Sub-Keywords
    const clearSubBtn = $('#clearSubKeywordsBtn');
    if (clearSubBtn) {
      clearSubBtn.addEventListener('click', () => {
        state.subKeywords = [];
        if (state.trendData && Array.isArray(state.trendData.hotKeywords)) {
          state.trendData.hotKeywords.forEach(k => { k.selected = false; });
        }
        state.post.hashtags = [state.mainKeyword.replace(/\s+/g, '')];
        renderLeftPanel();
        renderBlogPreview();
        renderSeoAndStats();
        saveBlogDraft(true);
        showToast('키워드를 모두 비웠습니다. [추천 인기 키워드 전체 적용]이나 [웹서치 분석]으로 새로 채울 수 있습니다.');
      });
    }

    // Sub-keyword add form (supports comma-separated paste from Naver DataLab!)
    $('#subKeywordForm').addEventListener('submit', e => {
      e.preventDefault();
      const input = $('#subKeywordInput');
      const items = input.value
        .split(/[,，\n]+/)
        .map(s => s.trim().replace(/^#/, ''))
        .filter(Boolean);
      if (!items.length) return;

      for (const kw of items) {
        if (!state.subKeywords.includes(kw)) state.subKeywords.push(kw);
        const compact = kw.replace(/\s+/g, '');
        if (!state.post.hashtags.includes(compact)) state.post.hashtags.push(compact);
        if (!state.trendData.hotKeywords.some(t => t.keyword === kw)) {
          state.trendData.hotKeywords.unshift({ keyword: kw, intent: '직접 추가', selected: true });
        }
      }
      input.value = '';
      renderLeftPanel();
      renderBlogPreview();
      renderSeoAndStats();
      saveBlogDraft(true);
      showToast(`인기 키워드 ${items.length}건을 추가했습니다. [인기 키워드 반영 장문 원고 생성]을 누르면 본문에 반영됩니다.`);
    });

    // Apply all recommended trend keywords
    $('#apply-all-trends-btn').addEventListener('click', () => {
      (state.trendData.hotKeywords || []).forEach(item => {
        item.selected = true;
        if (!state.subKeywords.includes(item.keyword)) state.subKeywords.push(item.keyword);
        const compact = item.keyword.replace(/\s+/g, '');
        if (!state.post.hashtags.includes(compact)) state.post.hashtags.push(compact);
      });
      renderLeftPanel();
      renderBlogPreview();
      renderSeoAndStats();
      saveBlogDraft(true);
      showToast('추천 인기 키워드를 모두 선택했습니다.');
    });

    // Live Web Search & Naver Trend Analysis button
    $('#research-trends-btn').addEventListener('click', async () => {
      const btn = $('#research-trends-btn');
      const label = $('#research-trends-label');
      const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();

      btn.disabled = true;
      label.textContent = apiKey ? '실시간 검색 중…' : '키워드 분석 중…';

      try {
        const applyLiveTrendResult = (live) => {
          state.trendData = {
            summary: live.summary,
            hotKeywords: live.hotKeywords,
            sources: live.sources || [],
            grounded: live.grounded,
            updatedAt: live.updatedAt
          };
          if (live.titleCandidates && live.titleCandidates.length) {
            state.post.titleCandidates = live.titleCandidates;
          }
          if (state.sourceMode === 'topic') {
            state.subKeywords = live.hotKeywords.filter(k => k.selected).map(k => k.keyword);
            state.post.hashtags = [
              state.mainKeyword.replace(/\s+/g, ''),
              ...(state.topic.region || '').split(/\s+/).map(r => r.replace(/\s+/g, '')),
              ...live.hotKeywords.slice(0, 8).map(k => k.keyword.replace(/\s+/g, ''))
            ].filter(Boolean);
          } else {
            live.hotKeywords.filter(k => k.selected).forEach(k => {
              if (!state.subKeywords.includes(k.keyword)) state.subKeywords.push(k.keyword);
              const compact = k.keyword.replace(/\s+/g, '');
              if (!state.post.hashtags.includes(compact)) state.post.hashtags.push(compact);
            });
          }
        };

        let handled = false;
        let geminiFailedReason = '';

        if (apiKey) {
          try {
            const live = await runLiveTrendResearch(apiKey, state.product, state.mainKeyword);
            applyLiveTrendResult(live);
            showToast(`실시간 웹서치로 인기 검색 키워드 ${live.hotKeywords.length}개를 추출했습니다!`);
            handled = true;
          } catch (err) {
            geminiFailedReason = err?.code === 'CREDITS_DEPLETED' || /402|prepayment credits/i.test(err?.message || '')
              ? 'AI Studio 크레딧 소진'
              : (err?.message || 'Gemini 호출 실패');
          }
        }

        if (!handled) {
          try {
            const freeLive = await runFreeLiveWebSearchFallback(state.mainKeyword, state.product);
            applyLiveTrendResult(freeLive);
            showToast(
              geminiFailedReason
                ? `네이버·구글 무료 실시간 웹서치로 인기 키워드 ${freeLive.hotKeywords.length}개를 추출했습니다! (${geminiFailedReason} → 무료 실시간 자동 전환)`
                : `네이버·구글 무료 실시간 웹서치로 인기 키워드 ${freeLive.hotKeywords.length}개를 추출했습니다!`
            );
            handled = true;
          } catch (freeErr) {
            const intel = buildActiveBuiltInIntel();
            state.trendData = { summary: intel.summary, hotKeywords: intel.hotKeywords, sources: [], grounded: false, updatedAt: '' };
            if (state.sourceMode === 'topic') {
              state.subKeywords = intel.hotKeywords.filter(k => k.selected).map(k => k.keyword).slice(0, 8);
              state.post.hashtags = [
                state.mainKeyword.replace(/\s+/g, ''),
                ...(state.topic.region || '').split(/\s+/).map(r => r.replace(/\s+/g, '')),
                ...intel.hotKeywords.slice(0, 6).map(k => k.keyword.replace(/\s+/g, ''))
              ].filter(Boolean);
            }
            showToast(`기본 카테고리 트렌드를 적용했습니다. (${geminiFailedReason || freeErr.message})`);
          }
        }
        renderAll();
        saveBlogDraft(true);
      } finally {
        btn.disabled = false;
        label.textContent = '웹서치 분석';
      }
    });

    // Regenerate long-form blog post (with live search & trending keywords)
    $('#regenerate-blog-btn').addEventListener('click', async () => {
      const btn = $('#regenerate-blog-btn');
      const label = $('#regenerate-blog-label');
      const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
      const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';

      btn.disabled = true;
      label.textContent = orKey
        ? `블로그 에이전트(${window.RuahAiRouter.getModelMeta(window.RuahAiRouter.getAgentModel('blog_writer')).label}) 장문 작성 중…`
        : (apiKey ? '웹서치 · 인기 키워드 반영 장문 작성 중…' : '상위노출 장문 원고 생성 중…');

      try {
        if (orKey || apiKey) {
          try {
            const { post, sources } = await callGeminiBlogGenerator(
              apiKey,
              state.product,
              state.style,
              state.mainKeyword,
              state.subKeywords,
              state.trendData
            );
            if (state.sourceMode === 'topic' && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot') && Array.isArray(post?.recipe?.steps) && post.recipe.steps.length >= 2) {
              try {
                await replaceUnverifiedRouteSteps(post.recipe.steps, state.topic.region || state.mainKeyword, apiKey);
                optimizeStepsByGeography(post.recipe.steps, state.topic.region || state.mainKeyword);
              } catch (e) {}
            }
            state.post = post;
            if (sources && sources.length) {
              const merged = [...(state.trendData.sources || [])];
              for (const s of sources) {
                if (!merged.some(m => m.url === s.url)) merged.push(s);
              }
              state.trendData.sources = merged.slice(0, 6);
              state.trendData.grounded = true;
              state.trendData.updatedAt = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
            }
            const writerBadge = orKey
              ? window.RuahAiRouter.getModelMeta(window.RuahAiRouter.getAgentModel('blog_writer')).label
              : 'Gemini AI';
            renderAll();
            saveBlogDraft(true);

            // Auto-sync photo 3 (Recipe) & photo 4 (Pairing) to match the newly generated blog recipe/pairings!
            if (state.sourceMode !== 'topic' && orKey && window.RuahAiRouter?.callOpenRouterImage && getRealProductRefDataUrlForBlog()) {
              label.textContent = '레시피·조합 설명에 맞는 실사 사진 자동 교체 중…';
              showToast(`✅ [${writerBadge}] 장문 원고 작성 완료! 이제 새 레시피·조합에 딱 맞는 실사 사진 2장도 자동 생성합니다…`);
              try {
                await regenerateSingleBlogPhoto(2, true);
              } catch {}
              try {
                await regenerateSingleBlogPhoto(3, true);
              } catch {}
              showToast(`✅ [${writerBadge}] 현재 계절 장문 원고 + 레시피·조합 맞춤 실사 사진까지 모두 완료했습니다!`);
            } else {
              showToast(`✅ [${writerBadge}] 현재 계절에 맞춘 장문 블로그 원고를 새로 작성했습니다!`);
            }
            document.getElementById('blogPreview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } catch (err) {
            state.post = generateActiveBlogPost();
            const isTravelTopic = state.sourceMode === 'topic' && state.topic?.category === 'travel';
            const regStr = (state.topic?.region || state.topic?.title || state.mainKeyword || '').trim();
            const matchedCourse = isTravelTopic ? window.RUAH_TRAVEL_COURSES?.findRegionalCourse(`${regStr} ${state.mainKeyword}`) : null;

            if (isTravelTopic && !matchedCourse && Array.isArray(state.post?.recipe?.steps)) {
              try {
                const liveSteps = await discoverLiveCourseForUnlistedRegion(regStr);
                if (liveSteps && liveSteps.length >= 3) {
                  state.post.recipe.steps = liveSteps;
                  state.post.recipe.ingredients = [
                    `핵심 코스: ${liveSteps.map(s => s.placeName).join(' → ')}`,
                    ...(state.post.recipe.ingredients || []).slice(1)
                  ];
                }
              } catch {}
            }
            if (isTravelTopic) {
              state.topic.images = [];
            }
            const isCreditsOut = err?.code === 'CREDITS_DEPLETED' || /402|prepayment credits/i.test(err?.message || '');
            showToast(
              matchedCourse
                ? `🗺️ '${matchedCourse.region}' 네이버 플레이스 인기 실존 명소·맛집 5곳 최단 동선으로 자동 생성했습니다!`
                : (isCreditsOut
                    ? '실존 명소·최단 동선 SEO 엔진으로 장문 원고를 자동 생성했습니다.'
                    : `기본 장문 SEO 엔진으로 생성했습니다. (${err.message})`)
            );
          }
        } else {
          state.post = generateActiveBlogPost();
          const isTravelTopic = state.sourceMode === 'topic' && state.topic?.category === 'travel';
          const regStr = (state.topic?.region || state.topic?.title || state.mainKeyword || '').trim();
          const matchedCourse = isTravelTopic ? window.RUAH_TRAVEL_COURSES?.findRegionalCourse(`${regStr} ${state.mainKeyword}`) : null;
          if (isTravelTopic && !matchedCourse && Array.isArray(state.post?.recipe?.steps)) {
            try {
              const liveSteps = await discoverLiveCourseForUnlistedRegion(regStr);
              if (liveSteps && liveSteps.length >= 3) {
                state.post.recipe.steps = liveSteps;
                state.post.recipe.ingredients = [
                  `핵심 코스: ${liveSteps.map(s => s.placeName).join(' → ')}`,
                  ...(state.post.recipe.ingredients || []).slice(1)
                ];
              }
            } catch {}
          }
          if (isTravelTopic) {
            state.topic.images = [];
          }
          showToast(
            matchedCourse
              ? `🗺️ '${matchedCourse.region}' 네이버 플레이스 인기 실존 명소·맛집 5곳 최단 동선으로 자동 생성했습니다!`
              : '인기 키워드·5단계 가이드·추천 조합이 담긴 장문 원고를 생성했습니다.'
          );
        }
        renderAll();
        saveBlogDraft(true);
      } finally {
        btn.disabled = false;
        label.textContent = '인기 키워드 반영 장문 원고 생성';
      }
    });

    // View tabs
    document.querySelectorAll('.blog-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        viewMode = tab.dataset.blogView;
        syncViewMode();
      });
    });

    // Action buttons
    $('#ext-autofill-btn').addEventListener('click', sendPostToChromeExtension);
    $('#ext-modal-close').addEventListener('click', closeExtInstallModal);
    $('#ext-modal-ok').addEventListener('click', closeExtInstallModal);
    $('#ext-install-modal').addEventListener('click', e => {
      if (e.target === $('#ext-install-modal')) closeExtInstallModal();
    });
    $('#copy-ext-path-btn').addEventListener('click', async () => {
      const pathText = $('#ext-folder-path').textContent.trim();
      try {
        await navigator.clipboard.writeText(pathText);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = pathText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast('확장프로그램 폴더 경로를 복사했습니다.');
    });

    window.addEventListener('message', event => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.source !== 'RUAH_EXT') return;
      if (msg.type === 'RUAH_EXT_READY') {
        extConnected = true;
        updateExtStatusUI();
      } else if (msg.type === 'RUAH_EXT_ACK') {
        const cb = pendingExtRequests.get(msg.requestId);
        if (cb) cb(msg);
      }
    });

    document.addEventListener('ruah-ext-ready', () => {
      extConnected = true;
      updateExtStatusUI();
    });

    $('#use-studio-card-mode').addEventListener('change', () => {
      renderSeoAndStats();
      showToast(
        isStudioCardMode()
          ? '스튜디오 카드 위치 표시 모드: 복사 시 중복 표 없이 카드 첨부 위치만 표시됩니다.'
          : '텍스트 표 포함 모드: 복사 시 레시피·식재료 조합·FAQ 표가 함께 복사됩니다.'
      );
    });
    $('#copy-title-btn').addEventListener('click', copyTitleOnly);
    $('#copy-rich-btn').addEventListener('click', copyRichPost);
    $('#download-images-btn').addEventListener('click', downloadAllBlogImagesZip);
    $('#copy-all-btn').addEventListener('click', copyFullPost);
    $('#copy-plain-btn').addEventListener('click', copyFullPost);
    $('#download-blog-btn').addEventListener('click', downloadBlogText);
    $('#publish-draft-btn').addEventListener('click', () => saveBlogDraft(false));

    $('#sync-blog-to-review-btn')?.addEventListener('click', async () => {
      const btn = $('#sync-blog-to-review-btn');
      const lbl = $('#sync-blog-to-review-label');
      if (btn) btn.disabled = true;
      if (lbl) lbl.textContent = '검수실 반영 중…';
      try {
        await saveBlogDraft(true);
        const nowIso = new Date().toISOString();
        const kstNow = new Date(Date.now() + 9 * 3600 * 1000);
        const mm = String(kstNow.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(kstNow.getUTCDate()).padStart(2, '0');
        const hh = String(kstNow.getUTCHours()).padStart(2, '0');
        const mi = String(kstNow.getUTCMinutes()).padStart(2, '0');
        const nowLbl = `${mm}/${dd} ${hh}:${mi}`;
        const todayKst = kstNow.toISOString().slice(0, 10);

        const params = new URLSearchParams(window.location.search);
        const reviewIdParam = (params.get('reviewId') || '').trim();
        const isTopicMode = state.sourceMode === 'topic';
        const curName = isTopicMode
          ? String(state.topic?.title || state.post?.title || state.mainKeyword || '독립 주제 블로그').trim()
          : String(state.linkedProductName || state.product?.productName || state.post?.title || '수정 블로그').trim();
        const curTitle = String(state.post?.title || curName).trim();
        const tagsStr = Array.isArray(state.post?.hashtags) && state.post.hashtags.length
          ? Array.from(new Set([...state.post.hashtags.slice(0, 8).map(h => `#${String(h).replace(/^#/, '')}`), '#밥상충전소']))
            .filter(t => !/^#(shorts|쇼츠|숏츠)$/i.test(t))
            .join(' ')
          : '';

        const metaRaw = JSON.parse(localStorage.getItem('ruah_workspace_meta_v1') || '{}') || {};
        if (!Array.isArray(metaRaw.reviewQueue)) metaRaw.reviewQueue = [];
        if (!Array.isArray(metaRaw.agentLogs)) metaRaw.agentLogs = [];
        // Heal any previously bloated base64 editedBlogImages in reviewQueue so workspace_meta stays tiny (< 100 KB for Firestore 1 MiB limit!)
        metaRaw.reviewQueue.forEach(item => {
          if (item && item.editedBlogImages) delete item.editedBlogImages;
        });

        let target = reviewIdParam ? metaRaw.reviewQueue.find(r => r.id === reviewIdParam) : null;
        if (!target && curName) {
          const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
          target = metaRaw.reviewQueue.find(r => {
            if (isTopicMode && r.sourceMode !== 'topic' && r.productBrand !== '독립 주제') return false;
            return norm(r.productName) === norm(curName) || norm(r.productName).includes(norm(curName));
          });
        }
        // Only fall back to an existing pending_review item in product mode — NEVER hijack a product (egg) ZIP item for an independent topic!
        if (!target && !isTopicMode && metaRaw.reviewQueue.length) {
          target = metaRaw.reviewQueue.find(r => r.status === 'pending_review') || metaRaw.reviewQueue[0];
        }

        const targetNaverCat = getActiveNaverCategory();
        if (state.post) state.post.naverCategory = targetNaverCat;

        const publishNaverNow = window.confirm(
          '수정한 블로그 원고를 최종 검수실과 DB에 반영합니다.\n' +
          '📂 네이버 블로그 업로드 카테고리: [' + targetNaverCat + ']\n\n' +
          '[확인] = 지금 바로 [' + targetNaverCat + '] 카테고리에 자동 발행 진행\n' +
          '[취소] = 검수실에 수정본만 반영해 두기'
        );

        if (!target) {
          target = {
            id: `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            productName: curName,
            productBrand: isTopicMode ? '독립 주제' : (state.linkedProduct?.productBrand || ''),
            sourceMode: state.sourceMode,
            topicCategory: isTopicMode ? (state.topic?.category || 'travel') : '',
            createdAt: nowIso,
            createdLabel: nowLbl,
            privacy: 'public',
            naverBlogMode: 'publish',
            selectedChannels: ['naver_blog'],
            files: {},
            publishResults: {}
          };
          metaRaw.reviewQueue.unshift(target);
        }

        if (target) {
          // Ensure latest 5 ordered blog photos (including newly generated recipe/pairing cuts!) are saved to shared_product before cloud push
          if (!isTopicMode) {
            const orderedPhotos = getPhotos().slice(0, 5).map(im => {
              const { originalSrc, ...rest } = im || {};
              return rest;
            });
            if (orderedPhotos.length) {
              try {
                const spCur = JSON.parse(localStorage.getItem(SHARED_PRODUCT_KEY) || '{}') || {};
                spCur.images = orderedPhotos;
                localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify(spCur));
              } catch {}
            }
          }
          target.productName = curName;
          target.blogTitle = curTitle;
          target.blogUpdatedLabel = nowLbl;
          target.editedBlogDraft = JSON.parse(JSON.stringify(state.post || {}));
          target.editedBlogDraft.title = sanitizeBlogTitle(target.editedBlogDraft.title);
          target.editedBlogDraft.naverCategory = targetNaverCat;
          target.editedBlogDraft.sourceMode = state.sourceMode;
          target.editedBlogDraft.topicCategory = isTopicMode ? (state.topic?.category || 'travel') : '';
          target.editedBlogDraft.includeBrandCta = !isTopicMode || Boolean(state.topic?.includeBrandCta);
          target.editedBlogDraft.studioLabels = getActiveLabels();
          if (isTopicMode && (state.topic?.category === 'travel' || state.topic?.category === 'foodspot') && Array.isArray(state.post?.recipe?.steps) && state.post.recipe.steps.length) {
            target.editedBlogDraft.routeMapData = buildStructuredRouteMapData(state.post.recipe.steps, state.topic.region || state.mainKeyword);
          }
          target.sourceMode = state.sourceMode;
          target.topicCategory = isTopicMode ? (state.topic?.category || 'travel') : '';
          target.naverCategory = targetNaverCat;
          if (isTopicMode) {
            // Strictly clear any stale product ZIP path so old product (egg) studio cards NEVER leak into topic blog posts!
            target.files = {};
            delete target.editedBlogImages;
            // Store ONLY tiny lightweight image URL/metadata refs in workspace_meta (actual image data lives in topic_blog_draft doc!)
            if (Array.isArray(state.topic?.images) && state.topic.images.length) {
              target.editedBlogImageRefs = state.topic.images.slice(0, 5).map((im, idx) => ({
                name: im.name || `코스${idx + 1}_사진`,
                origUrl: /^https?:\/\//i.test(im.origUrl || '') ? im.origUrl : (/^https?:\/\//i.test(im.src || '') ? im.src : ''),
                courseIndex: Number.isInteger(im.courseIndex) ? im.courseIndex : idx,
                placeName: im.placeName || '',
                license: im.license || '',
                creditText: im.creditText || ''
              }));
            }
          }
          if (tagsStr) target.publishTags = tagsStr;
          target.naverBlogMode = target.naverBlogMode || 'publish';
          if (publishNaverNow) {
            target.selectedChannels = ['naver_blog'];
            target.status = 'approved';
            target.approvedAt = nowIso;
            target.approvedLabel = nowLbl;
            target.publishResults = { ...(target.publishResults || {}), naver_blog: { status: 'queued' } };
            target.summary = `블로그 수정본 네이버 바로 발행 요청 (${nowLbl}): ${curTitle.slice(0, 55)}`;
          } else {
            target.summary = `블로그 수정 반영됨 (${nowLbl}): ${curTitle.slice(0, 60)}`;
            if (target.status === 'published') target.status = 'pending_review';
          }
        }

        const maxT = (metaRaw.tasks || []).reduce((mx, t) => Math.max(mx, Number(t.no) || 0), 0);
        const maxL = (metaRaw.agentLogs || []).reduce((mx, l) => Math.max(mx, Number(l.no) || 0), 0);
        const seqNo = Math.max(Number(metaRaw.lastSeqNo) || 0, maxT, maxL) + 1;
        metaRaw.lastSeqNo = seqNo;
        metaRaw.agentLogs.unshift({
          id: `blog_sync_${Date.now().toString(36)}`,
          no: seqNo,
          kind: 'blog',
          status: 'done',
          summary: `[블로그 수정 → 검수실 반영] ${curName} (${curTitle.slice(0, 50)})`,
          links: [{ label: '검수·발행실', href: 'review.html' }, { label: '블로그', href: 'blog-generator.html' }],
          at: nowLbl,
          iso: nowIso,
          reportedAt: nowIso,
          reportedDateKst: todayKst
        });
        metaRaw.agentLogs = metaRaw.agentLogs.slice(0, 80);
        localStorage.setItem('ruah_workspace_meta_v1', JSON.stringify(metaRaw));

        if (window.RuahWorkspaceSync?.pushAllLocalToCloud) {
          await window.RuahWorkspaceSync.pushAllLocalToCloud().catch(() => {});
        }
        if (window.RuahArchiveHub?.archiveCurrentWork) {
          await window.RuahArchiveHub.archiveCurrentWork({
            kind: 'blog',
            title: `${curName} (블로그 수정본)`,
            brand: state.sourceMode === 'topic' ? '독립 주제' : (state.linkedProduct?.productBrand || ''),
            category: '블로그 수정 반영',
            summary: `최종 검수실 반영: ${curTitle}`,
            tags: ['블로그수정본', ...(state.post?.hashtags || []).slice(0, 6)],
            payloadObj: { blog_draft: JSON.parse(localStorage.getItem('ruah_blog_draft_v2') || '{}') }
          }).catch(() => {});
        }

        showToast(publishNaverNow
          ? '🚀 블로그 수정본을 검수실에 반영하고 네이버 블로그 자동 발행을 시작했습니다!'
          : '✅ 블로그 수정사항이 최종 검수실과 DB 보관함에 반영되었습니다!');
        setTimeout(() => { window.location.href = './review.html'; }, 1200);
      } catch (err) {
        showToast(`검수실 반영 오류: ${err?.message || err}`);
      } finally {
        if (btn) btn.disabled = false;
        if (lbl) lbl.textContent = '수정사항 검수실 반영';
      }
    });

    // Handoff to Module 4 (Shorts / Naver Clip) preserving active mode!
    $('#handoff-shorts-btn').addEventListener('click', async () => {
      await saveBlogDraft(true);
      window.location.href = state.sourceMode === 'topic'
        ? './shorts-generator.html?mode=topic'
        : './shorts-generator.html';
    });

    window.addEventListener('pagehide', flushBlogAutoSave);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushBlogAutoSave();
    });

    window.addEventListener('ruah:apikey-changed', renderLeftPanel);
  }

  bindEvents();
  renderAll();
  hydrateBlogFromWorkCache();
  updateExtStatusUI();
  window.postMessage({ source: 'RUAH_STUDIO', type: 'RUAH_PING_EXT' }, '*');
  setTimeout(() => {
    updateExtStatusUI();
    if (!extConnected) window.postMessage({ source: 'RUAH_STUDIO', type: 'RUAH_PING_EXT' }, '*');
  }, 400);
  setTimeout(updateExtStatusUI, 1200);
})();
