(() => {
  const SHARED_PRODUCT_KEY = 'ruah_shared_product_v1';
  const SHARED_TOPIC_KEY = 'ruah_shared_topic_v1';
  const SHORTS_DRAFT_KEY = 'ruah_shorts_draft_v1';
  const TOPIC_SHORTS_DRAFT_KEY = 'ruah_topic_shorts_draft_v1';
  const API_KEY_STORAGE = 'ruah_gemini_api_key_v1';
  const DESIGNED_VOICES_STORAGE = 'ruah_gemini_designed_voices_v1';
  const $ = selector => document.querySelector(selector);

  let toastTimer = null;
  let activeSceneIdx = 0;
  let isPlaying = false;
  let isRendering = false;
  let isGeneratingVoice = false;
  let playRafId = null;
  let playStartTime = 0;
  let currentElapsed = 0;
  let lastSpokenScene = -1;
  let activeAudioEl = null;
  let activeBgmAudioEl = null;
  let isGeneratingBgm = false;
  let isPreviewingBgm = false;
  let bgmPreviewTimer = null;
  let lastVoiceBeforeMute = 'auto';

  // Memory caches
  const sceneAudioCache = new Map(); // `${voiceKey}::${spokenText}` -> { blob, url, duration }
  const proceduralBgmCache = new Map(); // `${moodId}::${durSec}` -> { blob, url, duration, isAi: false }
  const aiBgmCache = new Map(); // `${moodId}::${subject}` -> { blob, url, duration, isAi: true, label }

  const BGM_MOODS = {
    acoustic_warm: {
      id: 'acoustic_warm',
      label: '따뜻한 어쿠스틱 기타 (자연광)',
      bpm: 88,
      style: 'acoustic',
      lyriaPrompt: 'Warm, sunlit fingerpicked acoustic nylon guitar and gentle cello pad background music, no drums, cozy organic Korean farm and artisan bakery morning vibe. Instrumental only, no vocals.'
    },
    bright_cooking: {
      id: 'bright_cooking',
      label: '경쾌한 쿠킹 팝 · 마림바 (신나는 리듬)',
      bpm: 124,
      style: 'marimba',
      lyriaPrompt: 'Upbeat, energetic 124 BPM Korean cooking show pop background music with snappy wooden marimba, bouncy funk bass, crisp handclaps, lively and appetizing. Instrumental only, no vocals.'
    },
    cozy_kids: {
      id: 'cozy_kids',
      label: '밝고 포근한 우쿨렐레 · 오르골',
      bpm: 112,
      style: 'ukulele',
      lyriaPrompt: 'Cute, bright, heartwarming island-strummed ukulele and sparkling glockenspiel music-box melody with light woodblock taps for family and kids food video. Instrumental only, no vocals.'
    },
    premium_jazz: {
      id: 'premium_jazz',
      label: '고급 카페 스윙 재즈 트리오',
      bpm: 78,
      style: 'jazz',
      lyriaPrompt: 'Classy, slow triplet-swing Korean luxury gourmet cafe jazz trio with walking upright bass, rich Rhodes jazz chords, brushed ride cymbal swing, and warm muted sax lead. Instrumental only, no vocals.'
    },
    vlog_lofi: {
      id: 'vlog_lofi',
      label: '산뜻한 브이로그 로파이 힙합',
      bpm: 84,
      style: 'lofi',
      lyriaPrompt: 'Chill 84 BPM Seoul cafe and travel vlog lo-fi hip-hop instrumental with dusty boom-bap beat, subtle vinyl crackle, tape-wobble Rhodes chords, and deep smooth sub-bass. Instrumental only, no vocals.'
    }
  };

  function normalizeBgmMood(raw) {
    if (raw === 'auto' || raw === 'none' || BGM_MOODS[raw]) return raw;
    return 'auto';
  }

  const VOICE_PROFILES = {
    female_20: {
      id: 'female_20',
      label: '경쾌한 20대 여자 아나운서',
      shortLabel: '20대 여 아나운서',
      gender: 'female',
      ageGroup: '20s',
      openrouterVoice: 'coral',
      openrouterPrompt: 'You are a bright, cheerful, energetic Korean female broadcast announcer in her mid-20s (경쾌하고 생기발랄한 20대 여성 아나운서). Speak standard Seoul Korean with lively upward intonation, crisp friendly diction, and natural breathing. Read ONLY the exact Korean text provided by the user verbatim without adding or omitting any word.',
      prebuiltVoices: ['Aoede', 'Zephyr', 'Kore'],
      designName: 'Ruah Korean 20s Cheerful Female Announcer',
      designPrompt: 'A bright, cheerful, energetic Korean female lifestyle broadcast announcer in her mid-20s speaking standard Seoul Korean with crisp lively pronunciation, upbeat friendly warmth, smooth broadcast breathing, and zero robotic tone.',
      style: 'bright, cheerful, upbeat Korean female announcer in her mid-20s with lively friendly energy, crisp standard Seoul pronunciation, and fresh modern pacing',
      scriptToneGuide: '경쾌하고 생기발랄한 20대 여성 아나운서 말투 (친근하고 산뜻한 "~해요!", "~어떠세요?", "~강력 추천해요!" 톤)',
      sampleLine: '안녕하세요, 밥상충전소입니다! 오늘 식탁을 상큼하고 기분 좋게 채워줄 요즘 대세 먹거리를 바로 소개해 드릴게요!',
      fallbackPitch: 1.14,
      fallbackRate: 1.03
    },
    female_40: {
      id: 'female_40',
      label: '신뢰감 있는 40대 여자 아나운서',
      shortLabel: '40대 여 아나운서',
      gender: 'female',
      ageGroup: '40s',
      openrouterVoice: 'sage',
      openrouterPrompt: 'You are a poised, warm, deeply trustworthy Korean female television announcer in her early 40s (신뢰감 있고 차분하며 품격 있는 40대 여성 교양·식품 전문 아나운서). Speak standard Seoul Korean with a calm, reassuring mezzo-alto voice, unhurried authoritative clarity, warm motherly care, and natural broadcast pacing. Read ONLY the exact Korean text provided by the user verbatim without adding or omitting any word.',
      prebuiltVoices: ['Kore', 'Erinome', 'Aoede'],
      designName: 'Ruah Korean 40s Trustworthy Female Announcer',
      designPrompt: 'A poised, warm, deeply trustworthy Korean female television broadcast announcer in her early 40s with a calm reassuring mezzo-alto voice, crisp standard Seoul Korean pronunciation, mature editorial storytelling warmth, and zero robotic tone.',
      style: 'calm, poised, deeply trustworthy Korean female broadcast announcer in her early 40s with warm mezzo-alto clarity, reassuring family-oriented sincerity, and refined pacing',
      scriptToneGuide: '신뢰감 있고 차분하며 품격 있는 40대 여성 아나운서 말투 (정성스럽고 안심되는 "~드립니다", "~챙겨보세요", "~자신 있게 권해드려요" 톤)',
      sampleLine: '안녕하세요, 밥상충전소입니다. 가족의 식탁에 매일 올라가는 먹거리인 만큼, 원재료부터 인증까지 깐깐하게 선별한 정직한 맛을 전해드립니다.',
      fallbackPitch: 0.96,
      fallbackRate: 0.95
    },
    male_20: {
      id: 'male_20',
      label: '활기찬 20대 남자 아나운서',
      shortLabel: '20대 남 아나운서',
      gender: 'male',
      ageGroup: '20s',
      openrouterVoice: 'echo',
      openrouterPrompt: 'You are an energetic, friendly, trendy Korean male broadcast announcer and food host in his mid-20s (활기차고 트렌디한 20대 남성 아나운서). Speak standard Seoul Korean with clear youthful tenor resonance, upbeat rhythm, engaging excitement, and crisp diction. Read ONLY the exact Korean text provided by the user verbatim without adding or omitting any word.',
      prebuiltVoices: ['Puck', 'Fenrir', 'Orus'],
      designName: 'Ruah Korean 20s Energetic Male Announcer',
      designPrompt: 'An energetic, friendly, trendy Korean male television announcer in his mid-20s with a clear youthful tenor voice, lively enthusiastic food-show cadence, crisp standard Seoul Korean pronunciation, and zero robotic tone.',
      style: 'energetic, friendly, upbeat Korean male announcer in his mid-20s with clear youthful resonance, snappy rhythm, and enthusiastic commercial storytelling',
      scriptToneGuide: '활기차고 친근하며 트렌디한 20대 남성 아나운서 말투 (시원시원하고 힘 있는 "~해보세요!", "~진짜 달라요!", "~지금 바로 만나보세요!" 톤)',
      sampleLine: '안녕하세요, 밥상충전소입니다! 한 번 맛보면 자꾸만 손이 가는 오늘의 핵심 메뉴, 지금 바로 생생하게 보여드릴게요!',
      fallbackPitch: 0.92,
      fallbackRate: 1.02
    },
    male_40: {
      id: 'male_40',
      label: '중후하고 신뢰감 있는 40대 남자 아나운서',
      shortLabel: '40대 남 아나운서',
      gender: 'male',
      ageGroup: '40s',
      openrouterVoice: 'onyx',
      openrouterPrompt: 'You are a dignified, deeply trustworthy, authoritative Korean male television documentary and premium brand announcer in his mid-40s (중후하고 묵직한 신뢰감을 주는 40대 남성 아나운서). Speak standard Seoul Korean with a rich warm low baritone voice, steady confident broadcast cadence, and dignified clarity. Read ONLY the exact Korean text provided by the user verbatim without adding or omitting any word.',
      prebuiltVoices: ['Charon', 'Orus', 'Alnilam'],
      designName: 'Ruah Korean 40s Authoritative Male Announcer',
      designPrompt: 'A calm, authoritative, dignified Korean male television documentary announcer in his mid-40s with a rich deep natural baritone voice, crisp standard Seoul Korean pronunciation, confident premium brand narration cadence, and zero robotic tone.',
      style: 'calm, dignified, authoritative Korean male broadcast announcer in his mid-40s with rich deep baritone resonance, crisp standard Seoul diction, and steady premium pacing',
      scriptToneGuide: '중후하고 묵직한 신뢰감의 40대 남성 아나운서 말투 (품격 있고 확신 있는 "~선보입니다", "~경험해 보십시오", "~다릅니다" 톤)',
      sampleLine: '안녕하세요, 밥상충전소입니다. 산지의 정성과 타협 없는 선별 기준으로 완성한 프리미엄 먹거리, 그 깊은 차이를 직접 확인해 보십시오.',
      fallbackPitch: 0.74,
      fallbackRate: 0.94
    },
    boy: {
      id: 'boy',
      label: '남자아이',
      shortLabel: '남자아이',
      gender: 'male',
      ageGroup: 'child',
      openrouterVoice: 'alloy',
      openrouterPrompt: 'You are a bright, cheerful 8-year-old Korean elementary school boy with a playful innocent high-pitched child voice. Speak natural standard Seoul Korean with genuine excitement. Read ONLY the exact Korean text provided verbatim.',
      prebuiltVoices: ['Puck', 'Fenrir'],
      designName: 'Ruah Korean Young Boy',
      designPrompt: 'An authentic, bright, cheerful 8-year-old Korean elementary school boy with a natural high-pitched young child voice, lively curious energy, innocent standard Seoul Korean pronunciation, sounding genuinely happy and excited about delicious food.',
      style: 'authentic, bright, cheerful 8-year-old Korean young boy voice, lively innocent childlike pitch and playful energy, natural Korean speaking rhythm',
      scriptToneGuide: '밝고 호기심 가득한 어린이 말투 ("우와, 진짜 맛있겠다!", "~너무 좋아요!")',
      sampleLine: '우와, 진짜 맛있겠다! 엄마, 오늘 저녁에는 이거로 맛있게 요리해 주세요!',
      fallbackPitch: 1.38,
      fallbackRate: 1.06
    },
    girl: {
      id: 'girl',
      label: '여자아이',
      shortLabel: '여자아이',
      gender: 'female',
      ageGroup: 'child',
      openrouterVoice: 'shimmer',
      openrouterPrompt: 'You are a sweet, adorable, cheerful 7-year-old Korean little girl with a bright high-pitched child voice. Speak natural standard Seoul Korean with warm smiling delight. Read ONLY the exact Korean text provided verbatim.',
      prebuiltVoices: ['Leda', 'Zephyr'],
      designName: 'Ruah Korean Young Girl',
      designPrompt: 'An authentic, sweet, adorable 7-year-old Korean little girl with a bright clear young child voice, innocent standard Seoul Korean pronunciation, warm smiling tone, and cheerful lively childlike delight.',
      style: 'authentic, sweet, adorable 7-year-old Korean young girl voice, bright cute childlike pitch and warm smiling energy, natural Korean speech',
      scriptToneGuide: '사랑스럽고 발랄한 어린이 말투 ("와아, 너무 고소해요!", "~정말 맛있어요!")',
      sampleLine: '와아, 너무 고소하고 맛있어요! 온 가족이 같이 먹으면 정말 행복해질 거예요!',
      fallbackPitch: 1.48,
      fallbackRate: 1.04
    }
  };

  function normalizeVoiceId(raw) {
    if (raw === 'auto') return 'auto';
    if (raw === 'female' || raw === 'female_announcer') return 'female_40';
    if (raw === 'male' || raw === 'male_announcer') return 'male_40';
    if (raw === 'mute' || VOICE_PROFILES[raw]) return raw;
    return 'auto';
  }

  function detectRecommendedVoice() {
    if (state.sourceMode === 'topic') {
      const cat = state.topic?.category || 'foodspot';
      if (cat === 'health') return { voice: 'female_40', reason: '제철·건강 정보에 신뢰감 높은 40대 여성 아나운서 추천' };
      if (cat === 'lifestyle') return { voice: 'female_40', reason: '살림·주방 노하우에 차분하고 친근한 40대 여성 아나운서 추천' };
      if (cat === 'travel') return { voice: 'female_20', reason: '국내 여행·코스 브이로그에 경쾌한 20대 여성 아나운서 추천' };
      return { voice: 'male_20', reason: '맛집 탐방·핫플 리뷰에 활기찬 20대 남성 아나운서 추천' };
    }

    const name = String(state.product?.productName || '').toLowerCase();
    const notes = String(state.product?.notes || '').toLowerCase();
    const tone = String(state.product?.tone || 'eco').toLowerCase();
    const text = `${name} ${notes}`;

    if (/어린이|키즈|유아|아기|이유식/.test(text)) {
      return { voice: 'girl', reason: '키즈·어린이 맞춤 먹거리 컨셉' };
    }
    if (tone === 'premium' || /한우|소고기|갈비|장어|전복|굴비|홍삼|인삼|녹용|보양|선물세트|명절|특선|프리미엄|고급/.test(text)) {
      return { voice: 'male_40', reason: '프리미엄·보양·선물 컨셉에 중후하고 신뢰감 있는 40대 남성 추천' };
    }
    if (/삼겹|한돈|목살|돈까스|닭갈비|떡갈비|만두|국밥|곰탕|육개장|밀키트|야식|라면|안주|특가|대용량/.test(text) || tone === 'deal') {
      return { voice: 'male_20', reason: '푸짐한 간편식·고기·특가 컨셉에 활기찬 20대 남성 추천' };
    }
    if (/과일|딸기|귤|감귤|한라봉|샤인머스캣|포도|복숭아|사과|배\b|블루베리|디저트|빵|베이커리|케이크|쿠키|커피|라떼|음료|청\b|유자청|요거트|샐러드|다이어트|간식|견과|땅콩/.test(text)) {
      return { voice: 'female_20', reason: '과일·간식·디저트·산뜻한 컨셉에 경쾌한 20대 여성 추천' };
    }
    if (/유기농|무농약|식초|발효|매실|된장|고추장|간장|참기름|들기름|김치|반찬|두부|유정란|계란|달걀|쌀|잡곡|우리밀|친환경|산지/.test(text)) {
      return { voice: 'female_40', reason: '유기농·발효·가족 건강 식재료에 신뢰감 있는 40대 여성 추천' };
    }
    return { voice: 'female_40', reason: '밥상충전소 건강 식탁 기본 신뢰 톤 추천' };
  }

  function resolveEffectiveVoice() {
    const v = normalizeVoiceId(state.voice);
    if (v === 'mute') return 'mute';
    if (v === 'auto') return detectRecommendedVoice().voice;
    return VOICE_PROFILES[v] ? v : 'female_40';
  }

  function getActiveVoiceProfile() {
    const eff = resolveEffectiveVoice();
    if (eff === 'mute') return null;
    return VOICE_PROFILES[eff] || VOICE_PROFILES.female_40;
  }

  const DURATION_SPLITS = {
    30: [6, 8, 9, 7],
    45: [9, 12, 14, 10],
    180: [35, 50, 55, 40],
    300: [55, 85, 95, 65]
  };

  function normalizeDuration(raw) {
    const n = Number(raw);
    if (n === 45 || n === 180 || n === 300) return n;
    return 30;
  }

  const ROLE_META = [
    { role: '후킹', badgeClass: 'bg-light-surface-container text-light-on-surface-variant' },
    { role: '인증 소구', badgeClass: 'bg-light-surface-container text-light-on-surface-variant' },
    { role: '신선도 강조', badgeClass: 'bg-light-secondary-container text-light-on-secondary-container' },
    { role: '구매 유도', badgeClass: 'bg-light-warning-container text-light-on-warning-container' }
  ];

  const DRAMA_ROLE_META = [
    { role: '기 · 공감 상황', badgeClass: 'bg-light-surface-container text-light-on-surface-variant' },
    { role: '승 · 제품 등장', badgeClass: 'bg-light-surface-container text-light-on-surface-variant' },
    { role: '전 · 요리·시식', badgeClass: 'bg-light-secondary-container text-light-on-secondary-container' },
    { role: '결 · 여운 PPL', badgeClass: 'bg-light-warning-container text-light-on-warning-container' }
  ];

  const DRAMA_THEMES = {
    healing_home: {
      id: 'healing_home',
      label: '퇴근 후 집밥 힐링',
      characterSheet: '30대 초반 한국 직장인 여성(단정한 아이보리 니트, 자연스러운 로우 포니테일), 따뜻한 저녁 노란 조명의 모던 한국 아파트 우드 주방 (Korean woman in her early 30s wearing a cozy ivory knit sweater in a warm sunlit/evening-lit modern Korean apartment wood kitchen)'
    },
    family_table: {
      id: 'family_table',
      label: '아이·가족 식탁 공감',
      characterSheet: '30대 후반 다정한 한국 엄마(따뜻한 베이지 앞치마와 편안한 홈웨어)와 7살 한국 아이, 햇살이 스며드는 깔끔한 한국 가정집 다이닝 테이블 (Warm Korean mother in her late 30s with a linen apron and cheerful 7-year-old Korean child at a cozy Korean home dining table)'
    },
    weekend_brunch: {
      id: 'weekend_brunch',
      label: '주말 홈카페·브런치 영화',
      characterSheet: '20대 후반 감성적인 한국 남녀 또는 1인 크리에이터(밝은 캐주얼 셔츠), 오전 자연광이 길게 들어오는 미니멀 우드 테이블과 세라믹 식기 (Korean young adult in casual cream shirt in a bright morning-sunlit minimalist Seoul apartment kitchen with ceramic tableware)'
    },
    warm_gift: {
      id: 'warm_gift',
      label: '부모님·소중한 선물 감동',
      characterSheet: '50대 따뜻한 인상의 한국 부모님과 30대 자녀(단정한 니트 캐주얼), 정갈하고 온기 가득한 한국 거실·식탁 (Warm Korean parents in their 50s and adult child in neat knitwear sharing a heartfelt home meal around a wooden Korean table)'
    }
  };

  function normalizeVideoStyle(raw) {
    return raw === 'drama' ? 'drama' : 'slideshow';
  }

  function normalizeDramaTheme(raw) {
    if (raw === 'auto' || DRAMA_THEMES[raw]) return raw;
    return 'auto';
  }

  function detectRecommendedDramaTheme() {
    if (state.sourceMode === 'topic') {
      const cat = state.topic?.category || 'foodspot';
      if (cat === 'travel' || cat === 'foodspot') return 'weekend_brunch';
      if (cat === 'health') return 'warm_gift';
      return 'healing_home';
    }
    const text = `${state.product?.productName || ''} ${state.product?.notes || ''} ${state.product?.tone || ''}`.toLowerCase();
    if (/선물|명절|부모님|프리미엄|한우|전복|홍삼|보양/.test(text)) return 'warm_gift';
    if (/아이|키즈|어린이|유정란|계란|달걀|간식|가족|반찬|두부/.test(text)) return 'family_table';
    if (/과일|딸기|귤|빵|베이커리|커피|청|샐러드|견과|땅콩|디저트/.test(text)) return 'weekend_brunch';
    return 'healing_home';
  }

  function resolveEffectiveDramaTheme() {
    const t = normalizeDramaTheme(state.dramaTheme);
    return t === 'auto' ? detectRecommendedDramaTheme() : t;
  }

  function buildDramaScenes(isTopic, product, topic) {
    const themeKey = resolveEffectiveDramaTheme();
    const theme = DRAMA_THEMES[themeKey] || DRAMA_THEMES.healing_home;
    const cleanName = isTopic
      ? (topic?.title || '오늘의 힐링 코스').trim()
      : (product?.productName || '밥상충전소 추천 상품').replace(/\[[^\]]*\]/g, '').trim();
    const cp = product?.checkpoints || defaultProduct().checkpoints;
    const pickedIndices = pickDiverseSceneIndices((isTopic ? topic?.images : product?.images) || [], 4);

    const captions = isTopic
      ? [
          `지친 한 주를 보내고, 문득 어디론가 훌쩍 떠나고 싶은 날이 있잖아요.`,
          `그래서 찾아낸 오늘의 공간, ${cleanName}에서 진짜 쉼표를 만났어요.`,
          `한 입, 한 장면마다 마음이 사르르 풀리는 순간이 이어지더라고요.`,
          `이번 주말엔 소중한 사람과 함께 다녀와 보세요. 자세한 코스는 프로필에 있어요.`
        ]
      : [
          `오늘 하루도 참 길었죠. 지친 저녁, 대충 때우려다 문득 따뜻한 집밥이 그리워졌어요.`,
          `그럴 때 주방에서 자연스럽게 손이 가는 ${cleanName}, ${cp[0]?.title || '정직한 원재료'}라 마음이 놓여요.`,
          `지글지글 익어가는 소리와 구수한 향이 퍼지는 순간, 오늘의 피로가 사르르 녹아내려요.`,
          `특별한 날이 아니어도 괜찮아요. 오늘 저녁 밥상충전소와 따뜻한 한 끼 챙겨보세요.`
        ];

    const visualActions = isTopic
      ? [
          `Single unbroken 6s cinematic handheld shot, 35mm film look: protagonist looking softly out a rain-or-sunlight window after a busy week, sighing gently with a warm hopeful expression, shallow depth of field, natural Korean lifestyle drama lighting.`,
          `Single unbroken 6s tracking shot: arriving at the inviting entrance and cozy sunlit interior of "${cleanName}", warm architectural depth, protagonist smiling naturally as they step inside, cinematic Korean indie film color grading.`,
          `Single unbroken 6s intimate medium close-up: protagonist savoring the signature highlight dish/moment of "${cleanName}", genuine delighted expression, rich atmospheric steam and golden sunlight, 50mm f/1.8 lens.`,
          `Single unbroken 6s serene golden-hour wide pull-back shot: peaceful smiling finale at "${cleanName}", gentle warm breeze, cinematic drama ending mood with clean upper frame for subtitles.`
        ]
      : [
          `Single unbroken 6s Korean drama opening shot, 35mm cinema lens: tired Korean protagonist returning to a warm evening-lit apartment kitchen, gently setting down their bag and opening the refrigerator/pantry with a quiet sigh, realistic lived-in Korean home atmosphere, warm tungsten practical lighting.`,
          `Single unbroken 6s smooth dolly-in medium shot: protagonist's hands naturally picking up the exact real "${cleanName}" shown in the reference product image from the wooden kitchen counter, calm appreciative look, natural product placement (not holding it awkwardly toward camera), faithful real product appearance.`,
          `Single unbroken 6s appetizing cinematic close-up into medium shot: freshly preparing and cooking with "${cleanName}" in a real Korean home kitchen, gentle rising steam, warm glistening food texture, then protagonist taking a real bite and closing eyes briefly with a genuine relieved smile.`,
          `Single unbroken 6s warm Korean drama ending shot: cozy dinner table lit by soft warm lamp light, protagonist enjoying the meal peacefully with the real "${cleanName}" sitting naturally nearby on the kitchen counter/side (never awkwardly staged), gentle slow camera push-out, heartwarming closing atmosphere.`
        ];

    const soundCues = [
      '은은한 저녁 실내 공기음, 잔잔한 어쿠스틱 피아노 도입부, 자연스러운 한숨 소리',
      '주방 식기 닿는 부드러운 소리, 따뜻한 기타 아르페지오가 잔잔하게 시작됨',
      '요리 익는 지글지글/보글보글 리얼 현장음, 맛있게 한 입 베어 무는 자연스러운 사운드',
      '따뜻하게 퍼지는 감성 스트링·피아노 여운, 포근하고 편안한 드라마 엔딩 분위기'
    ];

    return [0, 1, 2, 3].map(idx => ({
      role: DRAMA_ROLE_META[idx].role,
      badgeClass: DRAMA_ROLE_META[idx].badgeClass,
      duration: 6,
      caption: captions[idx],
      visualAction: visualActions[idx],
      soundCue: soundCues[idx],
      imgIdx: pickedIndices[idx] ?? -1
    }));
  }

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
      hashtags: [preset.name.replace(/[·\s]+/g, ''), '밥상충전소매거진', '네이버클립', '쇼츠추천'],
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
        const fallbackCheckpoints = isEgg
          ? def.checkpoints
          : [
              { title: '엄선된 원물', desc: '깐깐한 품질 선별' },
              { title: '위생 제조 관리', desc: '안심 품질 검수' },
              { title: '신선 안전 포장', desc: '꼼꼼한 안심 배송' }
            ];
        return {
          ...def,
          ...(isEgg ? {} : {
            freshnessTitle: `${raw.productName} 본연의 신선한 풍미`,
            freshnessBody: `${raw.productName}의 품질과 식감을 그대로 살렸습니다.`
          }),
          ...raw,
          images: isEgg ? (cleanImgs.length ? cleanImgs : def.images) : cleanImgs,
          checkpoints: Array.isArray(raw.checkpoints) && raw.checkpoints.length >= 3 ? raw.checkpoints : fallbackCheckpoints,
          isLinked: true
        };
      }
    } catch {
      // ignore
    }
    return defaultProduct();
  }

  /* ── Strict Unique & Visually Diverse 4-Scene Image Engine ── */
  function dedupeImageList(rawImages) {
    const list = Array.isArray(rawImages) ? rawImages : [];
    const seen = new Set();
    const unique = [];
    for (const im of list) {
      if (!im || !im.src) continue;
      const resolved = resolveSampleDataUrl(im.src);
      if (!resolved || seen.has(resolved)) continue;
      seen.add(resolved);
      unique.push({ ...im, src: resolved });
    }
    return unique;
  }

  function getImageVisualGroup(img, idx) {
    const slot = String(img?.slot || '').toLowerCase();
    const name = String(img?.name || '').toLowerCase();
    if (slot === 'freshness' || /질감|근접|원물|신선|노른자|단면/.test(name)) return 'freshness';
    if (slot === 'origin' || /산지|자연|농장|배경|제조/.test(name)) return 'origin';
    if (slot === 'recipe' || /레시피|조리|요리|식탁|상차림|완성/.test(name)) return 'recipe';
    if (slot === 'reviews' || /후기|가족|리뷰|먹방/.test(name)) return 'reviews';
    if (slot === 'shipping' || /배송|포장|패키지|박스/.test(name)) return 'shipping';
    if (slot === 'hero' || /대표|히어로|메인/.test(name)) return 'hero';
    if (slot === 'problem' || /공감|고민|주방/.test(name)) return 'problem';
    if (slot === 'shorts') return `shorts_${idx}`;
    return `other_${idx}`;
  }

  function pickDiverseSceneIndices(images, sceneCount = 4) {
    const uniqueImgs = dedupeImageList(images);
    if (!uniqueImgs.length) return Array(sceneCount).fill(-1);

    // Preferred visual diversity role per scene so 4 cuts look completely distinct (hero → macro/origin → cooking/recipe → dining/shipping)
    const sceneSlotPrefs = [
      ['hero', 'shorts_0', 'problem', 'recipe', 'freshness', 'origin', 'reviews', 'shipping'],
      ['freshness', 'origin', 'shorts_1', 'problem', 'reviews', 'recipe', 'shipping', 'hero'],
      ['recipe', 'reviews', 'shorts_2', 'freshness', 'origin', 'shipping', 'problem', 'hero'],
      ['shipping', 'reviews', 'origin', 'shorts_3', 'recipe', 'problem', 'freshness', 'hero']
    ];

    const usedIndices = new Set();
    const usedGroups = new Set();
    const picked = [];

    for (let s = 0; s < sceneCount; s++) {
      if (usedIndices.size >= uniqueImgs.length) {
        // Strictly DO NOT duplicate an already-used image! Mark as unassigned (-1) so user/AI fills a distinct cut.
        picked.push(-1);
        continue;
      }

      const prefs = sceneSlotPrefs[s] || [];
      let bestIdx = -1;
      let bestScore = -Infinity;

      for (let i = 0; i < uniqueImgs.length; i++) {
        if (usedIndices.has(i)) continue;
        const group = getImageVisualGroup(uniqueImgs[i], i);
        let score = 0;

        // Strong preference for matching this scene's intended visual angle
        const prefPos = prefs.indexOf(group);
        if (prefPos >= 0) score += (20 - prefPos * 2);

        // Strong penalty if another scene already used an image from the same visual family (e.g. hero upload + gen-hero)
        if (usedGroups.has(group)) score -= 30;
        // Also avoid pairing raw 'hero' and 'problem' (often same product silhouette on kitchen counter) when other categories exist
        if (group === 'problem' && usedGroups.has('hero')) score -= 12;
        if (group === 'hero' && usedGroups.has('problem')) score -= 12;

        // Prefer matching natural AI shorts cut index if user generated 4 AI 9:16 scenes
        if (uniqueImgs[i].slot === 'shorts' && i === s) score += 25;

        // Slight tie-breaker toward spreading across the list
        score -= Math.abs(i - s) * 0.1;

        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }

      if (bestIdx >= 0) {
        usedIndices.add(bestIdx);
        usedGroups.add(getImageVisualGroup(uniqueImgs[bestIdx], bestIdx));
      }
      picked.push(bestIdx);
    }

    return picked;
  }

  function enforceUniqueSceneImages(scenes, images) {
    if (!Array.isArray(scenes) || !scenes.length) return scenes;
    const uniqueImgs = dedupeImageList(images);
    const usedIndices = new Set();
    const usedSrcs = new Set();

    // Pass 1: Keep valid, unique assignments
    scenes.forEach(sc => {
      const idx = Number(sc.imgIdx);
      if (Number.isInteger(idx) && idx >= 0 && idx < uniqueImgs.length && !usedIndices.has(idx) && !usedSrcs.has(uniqueImgs[idx].src)) {
        usedIndices.add(idx);
        usedSrcs.add(uniqueImgs[idx].src);
      } else {
        sc.imgIdx = -1;
      }
    });

    // Pass 2: Fill unassigned scenes ONLY with unused unique images (diverse priority)
    const diverseFallback = pickDiverseSceneIndices(uniqueImgs, scenes.length);
    scenes.forEach((sc, sIdx) => {
      if (sc.imgIdx >= 0) return;
      const preferred = diverseFallback[sIdx];
      if (preferred >= 0 && !usedIndices.has(preferred) && !usedSrcs.has(uniqueImgs[preferred].src)) {
        sc.imgIdx = preferred;
        usedIndices.add(preferred);
        usedSrcs.add(uniqueImgs[preferred].src);
        return;
      }
      for (let i = 0; i < uniqueImgs.length; i++) {
        if (!usedIndices.has(i) && !usedSrcs.has(uniqueImgs[i].src)) {
          sc.imgIdx = i;
          usedIndices.add(i);
          usedSrcs.add(uniqueImgs[i].src);
          return;
        }
      }
      sc.imgIdx = -1;
    });

    return scenes;
  }

  function buildScenes(product, totalSec) {
    const safeDur = normalizeDuration(totalSec);
    const splits = DURATION_SPLITS[safeDur] || DURATION_SPLITS[30];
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
    const pickedIndices = pickDiverseSceneIndices(product.images || [], splits.length);

    let captions;
    if (safeDur === 45) {
      captions = [
        trendKw
          ? `요즘 인기 검색 '${trendKw}' 찾고 계셨나요? 매일 먹는 식재료인 만큼 제대로 고르는 기준, 오늘 ${mainKw} 핵심 포인트를 45초 안에 꼼꼼히 알려드릴게요.`
          : `오늘 우리 집 식탁 메뉴 고민 중이신가요? 매일 가족이 먹는 만큼 원재료부터 꼼꼼히 따져봐야 할 ${cleanName}, 실패 없는 선택 기준을 지금 바로 소개해 드립니다.`,
        `${cp[0].title}(${cp[0].desc})은 물론이고 ${cp[1].title}까지 깐깐하게 검증된 제품이라 온 가족이 매일 안심하고 즐길 수 있습니다. 인위적인 맛 없이 재료 본연의 깊은 풍미가 살아있어요.`,
        pairingHint
          ? `${freshTitle}! 여기에 ${pairingHint} 조합까지 곁들이면 평소 먹던 평범한 집밥도 순식간에 전문점 못지않은 든든하고 건강한 한 끼로 완성됩니다.`
          : `${freshTitle}! 복잡한 양념 없이 기본 재료만 살짝 더해도 바쁜 평일 저녁 온 가족이 맛있게 즐길 수 있는 든든하고 건강한 집밥 요리가 5분 만에 완성됩니다.`,
        `${cp[2].title}으로 집 앞까지 신선하고 안전하게 보내드려요. 지금 ${priceText} 혜택으로 준비했으니 프로필과 고정댓글의 밥상충전소 링크에서 바로 확인해 보세요!`
      ];
    } else {
      captions = [
        trendKw
          ? `요즘 많이 찾으시는 '${trendKw}', 아직도 아무거나 고르시나요? 오늘 ${mainKw} 추천 1위 비결을 지금 바로 알려드릴게요!`
          : `매일 우리 가족 식탁에 올라가는 식재료, ${cp[0].title}까지 꼼꼼히 따져보셨나요? 정직하게 만든 ${cleanName}을 소개합니다.`,
        `${cp[0].title}과 ${cp[1].title} 기준으로 깐깐하게 선별해 원재료 본연의 깊고 깔끔한 풍미가 그대로 살아있는 정직한 ${cleanName}입니다.`,
        recipeHint
          ? `${freshTitle}! 집에서도 간편하게 따라 하는 5단계 황금 레시피로 평소 반찬부터 따뜻한 한 끼 요리까지 훨씬 풍성하고 맛있게 즐겨보세요.`
          : `${freshTitle}! 복잡한 조리 없이 한 스푼, 한 접시만 더해도 온 가족 식탁의 깊이와 풍미가 확 달라지는 차이를 바로 느끼실 수 있어요.`,
        `${cp[2].title}으로 안전하게 배송해 드립니다. 지금 ${priceText}! 고정댓글과 프로필의 밥상충전소 링크에서 바로 만나보세요.`
      ];
    }

    return splits.map((dur, idx) => ({
      role: ROLE_META[idx].role,
      badgeClass: ROLE_META[idx].badgeClass,
      duration: dur,
      caption: captions[idx],
      imgIdx: pickedIndices[idx] ?? -1
    }));
  }

  function buildTopicScenes(topic, totalSec) {
    const safeDur = normalizeDuration(totalSec);
    const splits = DURATION_SPLITS[safeDur] || DURATION_SPLITS[30];
    const preset = SHORTS_TOPIC_PRESETS[topic.category] || SHORTS_TOPIC_PRESETS.foodspot;
    const title = (topic.title || preset.defaultTitle).trim();
    const notes = (topic.notes || preset.defaultNotes).trim();
    const step1 = (topic.steps?.[0] || '').trim();
    const pairing1 = (topic.pairings?.[0] || '').replace(/^[①②③④\d.\s]+/, '').trim();
    const pickedIndices = pickDiverseSceneIndices(topic.images || [], splits.length);

    let captions;
    if (safeDur === 45) {
      captions = [
        `아직도 고민 중이라면 저장 필수! ${title}, 실패 없는 핵심만 45초에 정리해 드려요.`,
        step1 ? `첫 번째 포인트! ${step1}. ${notes}까지 미리 체크하면 헛걸음 없어요.` : `핵심 포인트는 ${notes}! 알고 가면 만족도가 완전히 달라집니다.`,
        pairing1 ? `여기에 ${pairing1} 코스까지 묶어 가면 하루가 2배 더 알차고 풍성해져요.` : `현지 단골 꿀팁과 추천 조합까지 챙기면 실패 확률 제로입니다.`,
        `전체 정리와 상세 팁은 프로필 블로그에서! 지금 저장해두고 꼭 활용해 보세요.`
      ];
    } else {
      captions = [
        `요즘 인기 폭발 '${title}', 가기 전에 이것만 알고 가세요!`,
        step1 ? `핵심은 ${step1}! ${notes} 먼저 체크하세요.` : `${notes} — 직접 정리한 실패 없는 기준만 담았습니다.`,
        pairing1 ? `보너스 꿀팁: ${pairing1}까지 함께 즐기면 만족도 200%!` : `함께 즐기기 좋은 추천 코스까지 한 번에 챙겨 보세요.`,
        `저장해 두고 주말에 바로 써먹으세요! 자세한 글은 프로필 링크에 있어요.`
      ];
    }

    return splits.map((dur, idx) => ({
      role: preset.roles[idx] || ROLE_META[idx].role,
      badgeClass: ROLE_META[idx].badgeClass,
      duration: dur,
      caption: captions[idx],
      imgIdx: pickedIndices[idx] ?? -1
    }));
  }

  function buildActiveScenes() {
    if (state.videoStyle === 'drama') {
      return buildDramaScenes(state.sourceMode === 'topic', state.product, state.topic);
    }
    if (state.sourceMode === 'topic') {
      return buildTopicScenes(state.topic, state.duration);
    }
    return buildScenes(state.product, state.duration);
  }

  function sanitizeShortsCaption(rawText) {
    let text = String(rawText || '').trim();
    if (!text) return '';

    // If AI mistakenly output both [자막] ... and [내레이션(6초)] ... in one string, keep ONLY the clean natural spoken text
    const narSplit = text.match(/(?:\[\s*(?:내레이션|나레이션|음성|성우|멘트)[^\]]*\]|\(\s*(?:내레이션|나레이션|음성|성우|멘트)[^)]*\))\s*:?\s*([\s\S]+)$/);
    if (narSplit && narSplit[1] && narSplit[1].trim().length >= 8) {
      text = narSplit[1].trim();
    } else {
      const colonNar = text.match(/(?:^|\n|\s)(?:내레이션|나레이션|성우)\s*(?:\([^)]*\))?\s*:\s*([\s\S]+)$/);
      if (colonNar && colonNar[1] && colonNar[1].trim().length >= 8) {
        text = colonNar[1].trim();
      }
    }

    // Strip any bracketed or prefixed production labels ([자막], [내레이션(6초)], [1컷], 자막:, 1컷: 등) and stray leading ] or )
    text = text
      .replace(/(?:\[\s*(?:자막|내레이션|나레이션|음성|성우|멘트|화면|영상|장면|씬\s*\d*|scene\s*\d*|\d+컷|후킹|인증\s*소구|신선도\s*강조|구매\s*유도|CTA)[^\]]*\]|\(\s*(?:자막|내레이션|나레이션|음성|성우|멘트|화면|영상|장면|씬\s*\d*|scene\s*\d*|\d+컷|후킹|인증\s*소구|신선도\s*강조|구매\s*유도|CTA)[^)]*\))\s*:?\s*/gi, '')
      .replace(/^(?:자막|내레이션|나레이션|음성|성우|멘트|\d+컷|씬\s*\d*|scene\s*\d*)\s*(?:\([^)]*\))?\s*[:\-·]\s*/gi, '')
      .replace(/^[\]\)\s:·\-]+/, '')
      .replace(/^\s*["'“”]+|["'“”]+\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    return text;
  }

  function loadProductShortsState() {
    const product = loadSharedProduct();
    product.images = dedupeImageList(product.images);
    try {
      const saved = JSON.parse(localStorage.getItem(SHORTS_DRAFT_KEY));
      if (saved && saved.scenes && saved.linkedProductName === product.productName) {
        const dur = normalizeDuration(saved.duration);
        const wasLegacy15 = Number(saved.duration) === 15;
        const splits = DURATION_SPLITS[dur] || DURATION_SPLITS[30];
        const cleanedScenes = saved.scenes.map((s, idx) => {
          const hadLabel = /[\[(]\s*(?:자막|내레이션|나레이션)/.test(s.caption || '');
          return {
            ...s,
            caption: sanitizeShortsCaption(s.caption),
            duration: (hadLabel || wasLegacy15) ? (splits[idx] || s.duration) : s.duration
          };
        });
        const dedupedScenes = enforceUniqueSceneImages(cleanedScenes, product.images);
        return {
          product,
          videoStyle: normalizeVideoStyle(saved.videoStyle),
          dramaTheme: normalizeDramaTheme(saved.dramaTheme),
          characterSheet: String(saved.characterSheet || ''),
          duration: dur,
          voice: normalizeVoiceId(saved.voice),
          bgmMood: normalizeBgmMood(saved.bgmMood),
          bgmVolume: Number.isFinite(Number(saved.bgmVolume)) ? Number(saved.bgmVolume) : 24,
          scenes: dedupedScenes
        };
      }
    } catch {
      // ignore
    }
    return {
      product,
      videoStyle: 'slideshow',
      dramaTheme: 'auto',
      characterSheet: '',
      duration: 30,
      voice: 'auto',
      bgmMood: 'auto',
      bgmVolume: 24,
      scenes: buildScenes(product, 30)
    };
  }

  function loadTopicShortsState() {
    const sharedTopic = loadSharedTopic();
    sharedTopic.images = dedupeImageList(sharedTopic.images);
    try {
      const saved = JSON.parse(localStorage.getItem(TOPIC_SHORTS_DRAFT_KEY));
      if (saved && saved.topic && saved.scenes) {
        // Prefer fresher blog topic if transferred after saved shorts draft
        const sharedTime = sharedTopic.isBlogLinked ? (JSON.parse(localStorage.getItem(SHARED_TOPIC_KEY))?.savedAt || '') : '';
        if (!sharedTime || (saved.savedAt && saved.savedAt >= sharedTime)) {
          const mergedTopic = { ...defaultTopic(saved.topic.category), ...saved.topic };
          mergedTopic.images = dedupeImageList(mergedTopic.images);
          const dur = normalizeDuration(saved.duration);
          const wasLegacy15 = Number(saved.duration) === 15;
          const splits = DURATION_SPLITS[dur] || DURATION_SPLITS[30];
          const cleanedScenes = saved.scenes.map((s, idx) => {
            const hadLabel = /[\[(]\s*(?:자막|내레이션|나레이션)/.test(s.caption || '');
            return {
              ...s,
              caption: sanitizeShortsCaption(s.caption),
              duration: (hadLabel || wasLegacy15) ? (splits[idx] || s.duration) : s.duration
            };
          });
          const dedupedScenes = enforceUniqueSceneImages(cleanedScenes, mergedTopic.images);
          return {
            topic: mergedTopic,
            videoStyle: normalizeVideoStyle(saved.videoStyle),
            dramaTheme: normalizeDramaTheme(saved.dramaTheme),
            characterSheet: String(saved.characterSheet || ''),
            duration: dur,
            voice: normalizeVoiceId(saved.voice),
            bgmMood: normalizeBgmMood(saved.bgmMood),
            bgmVolume: Number.isFinite(Number(saved.bgmVolume)) ? Number(saved.bgmVolume) : 24,
            scenes: dedupedScenes
          };
        }
      }
    } catch {
      // ignore
    }
    return {
      topic: sharedTopic,
      videoStyle: 'slideshow',
      dramaTheme: 'auto',
      characterSheet: '',
      duration: 30,
      voice: 'auto',
      bgmMood: 'auto',
      bgmVolume: 24,
      scenes: buildTopicScenes(sharedTopic, 30)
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
        videoStyle: top.videoStyle,
        dramaTheme: top.dramaTheme,
        characterSheet: top.characterSheet,
        duration: top.duration,
        voice: top.voice,
        bgmMood: top.bgmMood,
        bgmVolume: top.bgmVolume,
        scenes: top.scenes
      };
    }

    return {
      sourceMode: 'product',
      product: prod.product,
      topic: top.topic,
      videoStyle: prod.videoStyle,
      dramaTheme: prod.dramaTheme,
      characterSheet: prod.characterSheet,
      duration: prod.duration,
      voice: prod.voice,
      bgmMood: prod.bgmMood,
      bgmVolume: prod.bgmVolume,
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
      state.videoStyle = top.videoStyle;
      state.dramaTheme = top.dramaTheme;
      state.characterSheet = top.characterSheet;
      state.duration = top.duration;
      state.voice = top.voice;
      state.bgmMood = top.bgmMood;
      state.bgmVolume = top.bgmVolume;
      state.scenes = top.scenes;
      activeSceneIdx = 0;
      showToast('독립 주제 숏폼 모드(맛집·여행·정보)로 전환했습니다!');
    } else {
      const prod = loadProductShortsState();
      state.sourceMode = 'product';
      state.product = prod.product;
      state.videoStyle = prod.videoStyle;
      state.dramaTheme = prod.dramaTheme;
      state.characterSheet = prod.characterSheet;
      state.duration = prod.duration;
      state.voice = prod.voice;
      state.bgmMood = prod.bgmMood;
      state.bgmVolume = prod.bgmVolume;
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
    return dedupeImageList(list);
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
    const idx = Number(scene?.imgIdx);
    if (Number.isInteger(idx) && idx >= 0 && imgs[idx]) {
      return { ...imgs[idx], missing: false };
    }
    return { src: '', name: '고유 이미지 미배정', missing: true };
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
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const cacheTasks = [];

    if (state.sourceMode === 'topic') {
      const topicDraft = {
        topic: state.topic,
        videoStyle: normalizeVideoStyle(state.videoStyle),
        dramaTheme: normalizeDramaTheme(state.dramaTheme),
        characterSheet: String(state.characterSheet || ''),
        duration: state.duration,
        voice: state.voice,
        bgmMood: state.bgmMood,
        bgmVolume: state.bgmVolume,
        scenes: state.scenes,
        savedAt: nowIso,
        savedAtMs: nowMs
      };
      if (window.RuahWorkCache) {
        cacheTasks.push(window.RuahWorkCache.saveDraft('shorts_topic', topicDraft, { productKey: state.topic?.title }));
      }
      try {
        localStorage.setItem(TOPIC_SHORTS_DRAFT_KEY, JSON.stringify(topicDraft));
      } catch {
        try {
          localStorage.setItem(TOPIC_SHORTS_DRAFT_KEY, JSON.stringify({
            ...topicDraft,
            topic: { ...state.topic, images: (state.topic?.images || []).slice(0, 2) }
          }));
        } catch { /* IndexedDB holds full copy */ }
      }
    } else {
      const shortsDraft = {
        linkedProductName: state.product.productName,
        videoStyle: normalizeVideoStyle(state.videoStyle),
        dramaTheme: normalizeDramaTheme(state.dramaTheme),
        characterSheet: String(state.characterSheet || ''),
        duration: state.duration,
        voice: state.voice,
        bgmMood: state.bgmMood,
        bgmVolume: state.bgmVolume,
        scenes: state.scenes,
        savedAt: nowIso,
        savedAtMs: nowMs
      };
      const sharedProductPayload = {
        ...state.product,
        shortsDuration: state.duration,
        shortsScenes: state.scenes,
        savedAt: nowIso,
        savedAtMs: nowMs
      };
      if (window.RuahWorkCache) {
        cacheTasks.push(window.RuahWorkCache.saveDraft('shorts_product', { ...shortsDraft, productImages: state.product.images }, { productKey: state.product.productName }));
        cacheTasks.push(window.RuahWorkCache.saveDraft('shared_product', sharedProductPayload, { productKey: state.product.productName }));
      }
      try {
        localStorage.setItem(SHORTS_DRAFT_KEY, JSON.stringify(shortsDraft));
      } catch { /* IndexedDB holds full copy */ }
      try {
        localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify(sharedProductPayload));
      } catch {
        try {
          localStorage.setItem(SHARED_PRODUCT_KEY, JSON.stringify({
            ...sharedProductPayload,
            images: (state.product.images || []).slice(0, 2)
          }));
        } catch { /* IndexedDB holds full copy */ }
      }
    }
    return Promise.all(cacheTasks).catch(() => false);
  }

  async function hydrateShortsFromWorkCache() {
    if (!window.RuahWorkCache) return;
    try {
      let changed = false;

      if (state.sourceMode === 'topic') {
        const [cachedTopicShared, cachedTopicShorts] = await Promise.all([
          window.RuahWorkCache.loadDraft('shared_topic'),
          window.RuahWorkCache.loadDraft('shorts_topic')
        ]);
        if (cachedTopicShared?.data?.images?.length > (state.topic?.images || []).length) {
          state.topic.images = dedupeImageList(cachedTopicShared.data.images);
          changed = true;
        }
        const localSaved = (() => { try { return JSON.parse(localStorage.getItem(TOPIC_SHORTS_DRAFT_KEY) || 'null'); } catch { return null; } })();
        const localMs = Number(localSaved?.savedAtMs) || Date.parse(localSaved?.savedAt || '') || 0;
        const cacheMs = Number(cachedTopicShorts?.data?.savedAtMs || cachedTopicShorts?.updatedAt) || 0;
        if (cachedTopicShorts?.data?.scenes && cacheMs >= localMs) {
          const mergedTopic = { ...defaultTopic(cachedTopicShorts.data.topic?.category), ...(cachedTopicShorts.data.topic || {}) };
          if ((state.topic?.images || []).length > (mergedTopic.images || []).length) {
            mergedTopic.images = state.topic.images;
          }
          mergedTopic.images = dedupeImageList(mergedTopic.images);
          state.topic = mergedTopic;
          state.videoStyle = normalizeVideoStyle(cachedTopicShorts.data.videoStyle);
          state.dramaTheme = normalizeDramaTheme(cachedTopicShorts.data.dramaTheme);
          state.characterSheet = String(cachedTopicShorts.data.characterSheet || '');
          state.duration = normalizeDuration(cachedTopicShorts.data.duration);
          state.voice = normalizeVoiceId(cachedTopicShorts.data.voice);
          state.bgmMood = normalizeBgmMood(cachedTopicShorts.data.bgmMood);
          state.bgmVolume = Number.isFinite(Number(cachedTopicShorts.data.bgmVolume)) ? Number(cachedTopicShorts.data.bgmVolume) : state.bgmVolume;
          state.scenes = enforceUniqueSceneImages(
            cachedTopicShorts.data.scenes.map(s => ({ ...s, caption: sanitizeShortsCaption(s.caption) })),
            state.topic.images
          );
          changed = true;
        }
      } else {
        const [cachedShared, cachedShorts] = await Promise.all([
          window.RuahWorkCache.loadDraft('shared_product'),
          window.RuahWorkCache.loadDraft('shorts_product')
        ]);

        // 1. Restore full image pool (detail AI photos + uploaded photos + 9:16 AI generated shorts scenes)
        if (cachedShared?.data?.productName) {
          const sameProd = String(cachedShared.data.productName).trim() === String(state.product.productName || '').trim();
          const localSharedMs = Date.parse(state.product.savedAt || '') || Number(state.product.savedAtMs) || 0;
          const cacheSharedMs = Number(cachedShared.data.savedAtMs || cachedShared.updatedAt) || 0;
          if (sameProd && Array.isArray(cachedShared.data.images)) {
            const mergedImgs = dedupeImageList([...(cachedShared.data.images || []), ...(state.product.images || [])]);
            if (mergedImgs.length > (state.product.images || []).length) {
              state.product = { ...state.product, images: mergedImgs };
              changed = true;
            }
          } else if (!sameProd && cacheSharedMs > localSharedMs) {
            state.product = { ...state.product, ...cachedShared.data, images: dedupeImageList(cachedShared.data.images || []) };
            changed = true;
          }
        }

        // 2. Restore saved scenes, voice, BGM settings & generated 9:16 images
        const localSaved = (() => { try { return JSON.parse(localStorage.getItem(SHORTS_DRAFT_KEY) || 'null'); } catch { return null; } })();
        const localMs = Number(localSaved?.savedAtMs) || Date.parse(localSaved?.savedAt || '') || 0;
        const cacheMs = Number(cachedShorts?.data?.savedAtMs || cachedShorts?.updatedAt) || 0;
        if (cachedShorts?.data?.scenes && String(cachedShorts.data.linkedProductName || '').trim() === String(state.product.productName || '').trim()) {
          if (Array.isArray(cachedShorts.data.productImages) && cachedShorts.data.productImages.length) {
            const mergedImgs = dedupeImageList([...(state.product.images || []), ...cachedShorts.data.productImages]);
            if (mergedImgs.length > (state.product.images || []).length) {
              state.product.images = mergedImgs;
              changed = true;
            }
          }
          if (cacheMs >= localMs) {
            state.videoStyle = normalizeVideoStyle(cachedShorts.data.videoStyle);
            state.dramaTheme = normalizeDramaTheme(cachedShorts.data.dramaTheme);
            state.characterSheet = String(cachedShorts.data.characterSheet || '');
            state.duration = normalizeDuration(cachedShorts.data.duration);
            state.voice = normalizeVoiceId(cachedShorts.data.voice);
            state.bgmMood = normalizeBgmMood(cachedShorts.data.bgmMood);
            state.bgmVolume = Number.isFinite(Number(cachedShorts.data.bgmVolume)) ? Number(cachedShorts.data.bgmVolume) : state.bgmVolume;
            state.scenes = enforceUniqueSceneImages(
              cachedShorts.data.scenes.map(s => ({ ...s, caption: sanitizeShortsCaption(s.caption) })),
              state.product.images
            );
            changed = true;
          } else if (changed) {
            state.scenes = enforceUniqueSceneImages(state.scenes, state.product.images);
          }
        } else if (changed) {
          state.scenes = enforceUniqueSceneImages(state.scenes, state.product.images);
        }
      }

      // 3. Restore cached AI TTS voices & AI-composed BGM audio Blobs from IndexedDB!
      const [ttsRecords, bgmRecords] = await Promise.all([
        window.RuahWorkCache.loadMediaByPrefix('tts::'),
        window.RuahWorkCache.loadMediaByPrefix('bgm::')
      ]);

      let restoredAudioCount = 0;
      for (const rec of ttsRecords) {
        if (!rec || !rec.blob || !(rec.blob instanceof Blob)) continue;
        const cacheKey = rec.meta?.cacheKey || String(rec.key || '').replace(/^tts::/, '');
        if (!cacheKey || sceneAudioCache.has(cacheKey)) continue;
        const leveledBlob = await normalizeWavBlobToTargetRms(rec.blob);
        const url = URL.createObjectURL(leveledBlob);
        sceneAudioCache.set(cacheKey, {
          blob: leveledBlob,
          url,
          duration: Number(rec.meta?.duration) || 0,
          voiceKey: rec.meta?.voiceKey || state.voice,
          designed: Boolean(rec.meta?.designed)
        });
        restoredAudioCount++;
      }

      let restoredBgmCount = 0;
      for (const rec of bgmRecords) {
        if (!rec || !rec.blob || !(rec.blob instanceof Blob)) continue;
        const bgmKey = rec.meta?.cacheKey || String(rec.key || '').replace(/^bgm::/, '');
        if (!bgmKey || aiBgmCache.has(bgmKey)) continue;
        const url = URL.createObjectURL(rec.blob);
        aiBgmCache.set(bgmKey, {
          blob: rec.blob,
          url,
          duration: Number(rec.meta?.duration) || 30,
          isAi: true,
          moodId: rec.meta?.moodId || 'auto',
          label: rec.meta?.label || 'AI 맞춤 작곡 BGM'
        });
        restoredBgmCount++;
      }

      if (changed || restoredAudioCount > 0 || restoredBgmCount > 0) {
        renderAll();
      }
    } catch {
      // ignore IndexedDB errors
    }
  }

  /* ── Multi-Agent Shorts Script Generation (ChatGPT GPT-4o via OpenRouter + Gemini Fallback) ── */
  async function callDramaStoryboardScript(apiKey) {
    const isTopic = state.sourceMode === 'topic';
    const themeKey = resolveEffectiveDramaTheme();
    const theme = DRAMA_THEMES[themeKey] || DRAMA_THEMES.healing_home;
    const subject = isTopic
      ? (state.topic.title || '오늘의 힐링 코스')
      : (state.product.productName || '밥상충전소 추천 상품').replace(/\[[^\]]*\]/g, '').trim();
    const notes = isTopic
      ? (state.topic.notes || '')
      : [
          state.product.productBrand ? `브랜드: ${state.product.productBrand}` : '',
          state.product.labelInfo?.ingredients ? `실제 원재료: ${state.product.labelInfo.ingredients}` : '',
          `가격: ${state.product.productPrice || '미입력'}`,
          `특징: ${(state.product.checkpoints || []).map(c => `${c.title}(${c.desc})`).join(', ')}`,
          state.product.freshnessTitle || ''
        ].filter(Boolean).join(' / ');

    const userPrompt = [
      '당신은 한국 감성 숏드라마·영화형 PPL(자연스러운 제품 노출) 전문 감독입니다.',
      '목표: 광고 티가 나지 않고 시청자가 끝까지 몰입하는 24초(6초×4컷 기·승·전·결) 한국 실사 미니 드라마 시나리오와 Gemini Omni 1.2 Flash 영상 연출 프롬프트를 작성하세요.',
      `주제/상품: ${subject}`,
      `참고 정보: ${notes}`,
      `드라마 테마: ${theme.label}`,
      state.characterSheet ? `기존 고정 캐릭터 시트(유지 권장): ${state.characterSheet}` : `추천 주인공·배경: ${theme.characterSheet}`,
      '',
      '절대 규칙:',
      '1. 4컷 구조: 1컷(기·공감 일상 상황) → 2컷(승·자연스러운 제품 등장) → 3컷(전·요리/시식 감탄) → 4컷(결·따뜻한 여운 & 은은한 밥상충전소 안내).',
      '2. [자막] 각 컷 caption은 6초에 알맞은 자연스러운 한국어 1~2문장(28~42자). [자막], [1컷] 같은 라벨 절대 금지. 광고 멘트처럼 딱딱하지 말고 드라마 대사/독백처럼 공감되게 쓰세요.',
      '3. [영상 연출 visualAction] Gemini Omni 1.2 Flash가 바로 실사 영상을 만들 수 있게 영어로 구체적인 1문단 연출 지시를 작성하세요. 반드시 "Single unbroken 6s shot"으로 시작하고, 4컷 모두 characterSheet의 동일 인물·의상·공간을 유지하세요.',
      '4. [제품 현실성 엄수] 식용유/콩기름 등을 식탁 위에 올려두고 식사하는 비현실적 장면, 손 없이 병이 공중에 뜨는 장면, 한국 주방과 무관한 엉뚱한 소품(예: 프랑스산 오일에 멧돌/항아리), 가짜 라벨/외부 브랜드명 생성은 절대 금지! 2컷과 4컷에서 실제 첨부된 상품 레퍼런스("the exact real product from the reference image")가 주방 카운터/조리 과정에서 자연스럽게 보이게 연출하세요.',
      '5. [현장음 soundCue] 각 컷에 어울리는 자연스러운 한국 일상 현장음·요리 소리·감성 음악 흐름을 1줄로 작성하세요.',
      '6. 법인명(루아에프앤비) 금지, 브랜드 언급은 마지막 4컷에만 "밥상충전소"로 은은하게 넣으세요.',
      '7. 현재 한국 계절에 어긋나는 표현(겨울에 포근한 봄날 등) 금지.',
      '',
      '반드시 아래 순수 JSON 객체만 출력하세요:',
      '{"characterSheet":"동일 주인공·의상·배경 묘사(한국어 + 영어)","scenes":[{"caption":"1컷 대사/자막","visualAction":"Single unbroken 6s shot ...","soundCue":"현장음·BGM"},{"caption":"2컷","visualAction":"Single unbroken 6s shot ...","soundCue":"..."},{"caption":"3컷","visualAction":"Single unbroken 6s shot ...","soundCue":"..."},{"caption":"4컷","visualAction":"Single unbroken 6s shot ...","soundCue":"..."}]}'
    ].join('\n');

    const parseDramaPayload = (obj) => {
      if (!obj || !Array.isArray(obj.scenes) || obj.scenes.length < 4) return null;
      if (obj.characterSheet && String(obj.characterSheet).trim()) {
        state.characterSheet = String(obj.characterSheet).trim();
      }
      const base = buildDramaScenes(isTopic, state.product, state.topic);
      return base.map((sc, i) => ({
        ...sc,
        duration: 6,
        caption: sanitizeShortsCaption(obj.scenes[i]?.caption) || sc.caption,
        visualAction: String(obj.scenes[i]?.visualAction || '').trim() || sc.visualAction,
        soundCue: String(obj.scenes[i]?.soundCue || '').trim() || sc.soundCue
      }));
    };

    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    if (orKey && window.RuahAiRouter?.callOpenRouterJson) {
      try {
        const orRes = await window.RuahAiRouter.callOpenRouterJson('shorts_creator', {
          systemPrompt: 'You are an award-winning Korean short-form cinema & subtle PPL director. Output ONLY valid JSON matching {"characterSheet":"...","scenes":[{"caption":"...","visualAction":"...","soundCue":"..."}]} with exactly 4 scenes.',
          userPrompt,
          temperature: 0.65,
          maxTokens: 2200
        });
        const built = parseDramaPayload(orRes?.parsed);
        if (built) return built;
      } catch (orErr) {
        if (!apiKey) throw orErr;
      }
    }

    if (!apiKey) throw new Error('드라마 시나리오 생성을 위해 OpenRouter 또는 Gemini API 키가 필요합니다.');
    for (const m of [{ name: 'gemini-3.6-flash', thinkingLevel: 'minimal' }, { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' }]) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${m.name}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: userPrompt }] }],
              generationConfig: { responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: m.thinkingLevel } }
            })
          }
        );
        if (!res.ok) continue;
        const data = await res.json();
        const rawText = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n');
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const built = parseDramaPayload(JSON.parse(jsonMatch[0]));
          if (built) return built;
        }
      } catch { /* next model */ }
    }
    throw new Error('드라마 시나리오 JSON 생성에 실패했습니다.');
  }

  async function callGeminiShortsScript(apiKey) {
    if (state.videoStyle === 'drama') {
      return await callDramaStoryboardScript(apiKey);
    }
    const safeDur = normalizeDuration(state.duration);
    const splits = DURATION_SPLITS[safeDur] || DURATION_SPLITS[30];
    const isTopic = state.sourceMode === 'topic';
    const preset = SHORTS_TOPIC_PRESETS[state.topic?.category] || SHORTS_TOPIC_PRESETS.foodspot;
    const voiceProf = getActiveVoiceProfile() || VOICE_PROFILES.female_40;
    const perSceneGuides = splits.map((sec, i) => {
      const minC = Math.round(sec * 5.0);
      const maxC = Math.round(sec * 6.8);
      return `${i + 1}컷(${sec}초): 반드시 공백 포함 ${minC}~${maxC}자 분량의 완성된 2문장 (너무 짧은 한 줄 금지!)`;
    });

    const strictFormatRules = [
      '작성 규칙 (반드시 100% 준수):',
      '1. [자막], [내레이션], [1컷], [후킹], 자막:, 내레이션: 같은 라벨·괄호·시간 표기를 절대 넣지 마세요.',
      '2. 자막과 내레이션을 나누지 말고, 화면에 표시되면서 성우가 그대로 낭독할 자연스러운 순수 한국어 대사만 작성하세요.',
      `3. [가장 중요 - 씬별 분량 엄수] 성우가 각 컷의 재생 시간(${splits.join('초 / ')}초)을 빈틈없이 자연스럽게 채워 읽을 수 있도록 아래 글자 수를 반드시 지키세요:`,
      ...perSceneGuides.map(g => `   - ${g}`),
      '   ※ 25자 미만의 지나치게 짧은 문장은 영상에 어색한 무음이 생기므로 절대 금지합니다.',
      `4. 담당 성우 톤앤매너: ${voiceProf.label} — ${voiceProf.scriptToneGuide}`,
      '5. 계절에 어긋나는 표현(예: 겨울에 "날씨가 포근해지면서", "시원한 여름 음료")은 절대 쓰지 말고 현재 한국 계절에 맞춰 자연스럽게 쓰세요.',
      '6. 코드블록이나 설명 없이 순수 JSON으로만 응답하세요.'
    ];

    const prompt = isTopic
      ? [
          '당신은 한국 네이버 클립·유튜브 숏츠·인스타 릴스 전문 콘텐츠 PD입니다.',
          `목적: '${preset.name}' 주제의 유입형 숏폼 영상을 만들어 높은 조회수·저장 수·블로그/채널 유입을 이끌어내는 4컷 대사를 작성하세요.`,
          `주제 카테고리: ${preset.name}`,
          `주제/장소: ${state.topic.title}`,
          `지역/핵심 포인트: ${state.topic.notes}`,
          `블로그 연동 핵심 순서: ${(state.topic.steps || []).slice(0, 3).join(' / ')}`,
          `추천 조합/코스: ${(state.topic.pairings || []).slice(0, 2).join(' / ')}`,
          `총 길이: ${state.duration}초 (4컷: ${splits.join('초 / ')}초)`,
          '',
          ...strictFormatRules,
          '응답 형식 예시: {"captions": ["시선 잡는 2문장 후킹 대사", "핵심 포인트 2문장 설명 대사", "꿀팁과 추천 조합을 구체적으로 풀어낸 2문장 대사", "저장 및 프로필 방문을 유도하는 2문장 마무리 대사"]}'
        ].join('\n')
      : [
          '당신은 한국 식품 브랜드 "밥상충전소"의 네이버 클립·유튜브 숏츠·인스타 릴스 전문 PD입니다. 대사와 해시태그에 법인명이나 회사명은 넣지 말고 필요 시 "밥상충전소"만 사용하세요.',
          '목적: 네이버 검색·클립·숏폼 상위노출로 시선을 끌고, 밥상충전소 쇼핑몰 유입 및 구매 전환율을 극대화하는 4컷 세로형 숏츠 대사를 풍성하고 맛깔나게 작성하세요.',
          state.product.productBrand ? `브랜드 / 제조사: ${state.product.productBrand}` : '',
          `상품명: ${state.product.productName}`,
          state.product.labelInfo?.ingredients ? `실제 원재료: ${state.product.labelInfo.ingredients}` : '',
          `대표 검색 키워드: ${state.product.blogMainKeyword || state.product.productName}`,
          `인기 트렌드 키워드: ${(state.product.blogTrendingKeywords || state.product.keywords || []).join(', ')}`,
          `연동 레시피: ${state.product.blogRecipeTitle || ''}`,
          `추천 식재료 조합: ${(state.product.blogPairings || []).slice(0, 2).join(' / ')}`,
          `가격: ${state.product.productPrice || '미입력'}`,
          `핵심 포인트: ${(state.product.checkpoints || []).map(c => `${c.title}(${c.desc})`).join(', ')}`,
          `품질 특징: ${state.product.freshnessTitle || ''} - ${state.product.freshnessBody || ''}`,
          `총 길이: ${state.duration}초 (4컷: ${splits.join('초 / ')}초)`,
          '',
          ...strictFormatRules,
          '응답 형식 예시: {"captions": ["공감과 계절감을 살려 시선을 확 잡는 2문장 후킹 대사", "원재료·인증·제조 방식의 차별점을 신뢰감 있게 설명하는 2문장 대사", "실제 집밥 활용법·레시피·풍미 차이를 생생하게 묘사하는 2문장 대사", "가격·배송 혜택과 밥상충전소 프로필·고정댓글 링크 클릭을 유도하는 2문장 마무리 대사"]}'
        ].filter(Boolean).join('\n');

    // 0. OpenRouter Unified Multi-Agent Router (shorts_creator -> ChatGPT GPT-4o by default!)
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    if (orKey && window.RuahAiRouter?.callOpenRouterJson) {
      try {
        const orRes = await window.RuahAiRouter.callOpenRouterJson('shorts_creator', {
          systemPrompt: `당신은 한국 숏폼(유튜브 숏츠·인스타 릴스·네이버 클립) 전문 PD입니다. 각 컷의 재생 시간(${splits.join('초/')}초)에 맞게 성우가 자연스럽게 낭독할 풍성한 2문장 대사를 작성하며, 반드시 {"captions":["1컷 대사","2컷 대사","3컷 대사","4컷 대사"]} 순수 JSON 객체만 출력하세요.`,
          userPrompt: prompt + '\n\n출력 형식: {"captions": ["1컷", "2컷", "3컷", "4컷"]}',
          temperature: 0.55,
          maxTokens: 1600
        });
        const caps = Array.isArray(orRes?.parsed?.captions) ? orRes.parsed.captions : null;
        if (caps && caps.length >= 4) {
          const base = buildActiveScenes();
          return base.map((sc, i) => ({ ...sc, caption: sanitizeShortsCaption(caps[i]) || sc.caption }));
        }
      } catch (orErr) {
        if (!apiKey) throw orErr;
      }
    }

    let data = null;
    const scriptModels = [
      { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
      { name: 'gemini-3.6-flash', thinkingLevel: 'minimal' },
      { name: 'gemini-4-hydrogen', thinkingLevel: 'low' }
    ];
    for (const m of scriptModels) {
      const model = m.name;
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                thinkingConfig: { thinkingLevel: m.thinkingLevel }
              }
            })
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
    return base.map((sc, i) => ({ ...sc, caption: sanitizeShortsCaption(captions[i]) || sc.caption }));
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

  async function callGeminiVerticalScenePhoto(apiKey, scenePrompt, refDataUrl = '') {
    const refMatch = String(refDataUrl || '').match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    const packagingRule = refMatch
      ? 'STRICT REAL-PRODUCT COMPOSITING FIDELITY: Composite the EXACT real product from the attached reference photo faithfully (exact shape, colors, and authentic appearance) into this vertical scene. NEVER invent a different package design or print fake logos on outer shipping boxes.'
      : 'NO FAKE PACKAGING RULE: Show ONLY freshly cooked food, raw fresh ingredients, or clean culinary scenes on tableware. NEVER draw or invent any commercial pouch, plastic bag, branded box, or product packaging with text or logos.';

    const fullPrompt = [
      'Photorealistic vertical 9:16 mobile short-form video still frame in Korea.',
      `Scene: ${scenePrompt}`,
      'Lighting: vibrant natural daylight, appetizing & inviting cinematic editorial composition, DSLR shallow depth of field.',
      packagingRule,
      refMatch
        ? 'STRICT REQUIREMENT: Pure photograph ONLY. Do NOT add captions, subtitles, watermarks, or fake printed logos on shipping boxes.'
        : 'STRICT REQUIREMENT: Pure photograph ONLY. Do NOT include any text, Korean/English letters, numbers, logos, signs, or watermarks.'
    ].join('\n');

    // 0. OpenRouter Unified Image Router (detail_designer -> Nano Banana 2.1 / OpenAI Image 2)
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    if (orKey && window.RuahAiRouter?.callOpenRouterImage) {
      try {
        const orImg = await window.RuahAiRouter.callOpenRouterImage('detail_designer', {
          prompt: fullPrompt,
          aspectRatio: '9:16',
          referenceImageDataUrl: refMatch ? refDataUrl : ''
        });
        return await fitPhotoTo9x16(orImg.dataUrl);
      } catch (orErr) {
        if (!apiKey) throw orErr;
      }
    }

    const models = [
      { name: 'gemini-nano-banana-2.1', withConfig: true },
      { name: 'gemini-3.1-flash-image', withConfig: true },
      { name: 'gemini-2.5-flash-image', withConfig: false },
      { name: 'gemini-3.1-flash-image-preview', withConfig: true }
    ];

    let lastErr = '';
    for (const m of models) {
      try {
        const reqParts = [{ text: fullPrompt }];
        if (refMatch) reqParts.push({ inlineData: { mimeType: refMatch[1], data: refMatch[2] } });
        const generationConfig = { responseModalities: ['TEXT', 'IMAGE'] };
        if (m.withConfig) generationConfig.imageConfig = { aspectRatio: '9:16' };
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${m.name}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: reqParts }], generationConfig })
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

  function buildDistinctScenePrompt(sceneIdx, scene) {
    const isTopic = state.sourceMode === 'topic';
    const subject = isTopic
      ? (state.topic.title || '한국 맛집 여행')
      : (state.product.productName || '프리미엄 식품').replace(/\[[^\]]*\]/g, '').trim();
    const notes = isTopic ? (state.topic.notes || '') : (state.product.notes || state.product.freshnessTitle || '');
    const caption = scene?.caption || '';

    if (isTopic) {
      const cat = state.topic?.category || 'foodspot';
      const topicDirectives = {
        foodspot: [
          `SHOT 1 (WIDE EXTERIOR & ATMOSPHERE): Sunlit inviting Korean restaurant entrance and cozy interior ambiance for "${subject}", warm architectural depth, wide vertical 24mm lens, morning sunlight. Do NOT shoot a close-up dish here.`,
          `SHOT 2 (TIGHT HERO FOOD CLOSE-UP): Mouthwatering 45-degree close-up of the signature Korean main dish at "${subject}" (${notes}), glistening sauce, crisp garnish, shallow bokeh background, 85mm food photography lens.`,
          `SHOT 3 (ACTION & COMPANION PAIRING): Dynamic chopsticks lifting a savory bite OR pouring rich broth/sauce, plus a charming nearby Korean cafe iced latte & dessert table, lively motion and totally different table setting from Shot 2.`,
          `SHOT 4 (OVERHEAD FULL SPREAD FINALE): Top-down 90-degree flat-lay of the complete colorful Korean table spread & serene golden-hour street mood after the meal, warm storytelling finale with clean lower area.`
        ],
        travel: [
          `SHOT 1 (WIDE SCENIC LANDMARK VISTA): Breathtaking wide vertical landscape panorama of "${subject}" in Korea under crisp blue morning sky and golden sunlight, sense of open adventure.`,
          `SHOT 2 (INTIMATE DETAIL & WALKWAY): Cozy street-level candid perspective walking along a scenic Korean path, coastal boardwalk, or traditional market alley in "${subject}" (${notes}), vibrant local colors.`,
          `SHOT 3 (LOCAL FOOD & CAFE BREAK): Inviting sunlit window-seat Korean local specialty dish and artisan coffee overlooking the view of "${subject}", 50mm editorial lifestyle lens, totally different indoor/table mood.`,
          `SHOT 4 (GOLDEN HOUR SUNSET FINALE): Magical warm sunset silhouette and glowing twilight horizon at "${subject}", peaceful unforgettable travel ending with calm lower third.`
        ],
        default: [
          `SHOT 1 (BRIGHT LIFESTYLE WIDE HOOK): Fresh bright modern Korean home/lifestyle wide editorial shot introducing "${subject}", clean sunlit space, inviting everyday atmosphere.`,
          `SHOT 2 (EXTREME MACRO TEXTURE): Crisp macro close-up highlighting the key fresh seasonal ingredients or core texture of "${subject}" (${notes}), vibrant natural colors, pure studio daylight.`,
          `SHOT 3 (HANDS-ON ACTION STEP): Overhead hands-in-frame practical demonstration showing how to prepare, organize, or pair "${subject}" cleanly, dynamic authentic movement.`,
          `SHOT 4 (SERENE COMPLETED FINALE): Neatly finished, aesthetically pleasing final result of "${subject}" styled on a warm wood table in soft afternoon sun, calm clean bottom space.`
        ]
      };
      const arr = topicDirectives[cat] || topicDirectives.default;
      return `${arr[sceneIdx % 4]}\nStory caption context: "${caption}".`;
    }

    // Product mode: 4 RADICALLY DISTINCT camera angles, environments, and subjects (zero lookalikes!)
    const productDirectives = [
      `SHOT 1 (HERO EDITORIAL 45-DEGREE): Hero editorial still life of "${subject}" styled on a warm sunlit oak kitchen counter with linen cloth, crisp morning window rim light, inviting appetite appeal. Leave clean space at bottom.`,
      `SHOT 2 (EXTREME MACRO INGREDIENT & ORIGIN — NO BOX/PACKAGE): Ultra-close macro detail of the pure raw natural texture and freshness of "${subject}" (or pristine sunlit Korean organic farm/artisan craft raw material scene, ${notes}), creamy 100mm macro bokeh, NO product box or packaging, completely different visual world from Shot 1.`,
      `SHOT 3 (OVERHEAD STEAMING COOKING ACTION): Dynamic 90-degree overhead flat-lay of a freshly cooked, steaming delicious Korean home-cooked meal made with "${subject}", chopsticks lifting appetizing food, vibrant fresh side garnishes and broth/sauce on ceramic tableware, energetic culinary moment completely different from Shots 1 & 2.`,
      `SHOT 4 (WARM FAMILY DINING & GIFT-READY PACKAGING): Warm cozy Korean family dining table moment with people's hands serving and enjoying "${subject}" in soft golden evening light, paired with neat clean eco-friendly kraft delivery packaging aesthetics, completely different angle and lighting from Shots 1–3.`
    ];

    return `${productDirectives[sceneIdx % 4]}\nStory caption context: "${caption}".`;
  }

  async function generateShortsVerticalPhotos(targetIndices = null) {
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    if (!orKey && !apiKey) {
      showToast('AI 9:16 씬 이미지 생성을 위해 좌측 [AI API 키 설정]에서 OpenRouter 또는 Gemini 키를 먼저 입력해 주세요.');
      const apiBtn = document.getElementById('sidebar-api-btn');
      if (apiBtn) apiBtn.click();
      return false;
    }

    const isPartial = Array.isArray(targetIndices) && targetIndices.length > 0;
    const indicesToGen = isPartial ? targetIndices : state.scenes.map((_, i) => i);

    const btn = $('#gen-shorts-photos-btn');
    const label = $('#gen-shorts-photos-label');
    const fillBtn = $('#fill-missing-scenes-btn');
    const fillLabel = $('#fill-missing-scenes-label');
    if (btn) btn.disabled = true;
    if (fillBtn) fillBtn.disabled = true;

    const isTopic = state.sourceMode === 'topic';
    const existingList = dedupeImageList(isTopic ? state.topic.images : state.product.images);
    const samples = window.RUAH_SAMPLE_IMAGES || {};
    const isEggProd = /유정란|계란|달걀|난각/.test(state.product?.productName || '');
    const realProductRef = isTopic
      ? null
      : (existingList.find(im => {
          if (im?.isDefaultSample) return false;
          const s = resolveSampleDataUrl(im.originalSrc || im.src);
          if (!/^data:image\//i.test(s)) return false;
          if (!isEggProd && (s === samples.eggsMain || s === samples.eggsYolk)) return false;
          return true;
        }) || null);

    // HARD LOCK: In product mode, never invent fake product shorts scenes when NO real product photo exists!
    if (!isTopic && !realProductRef) {
      if (btn) btn.disabled = false;
      if (fillBtn) fillBtn.disabled = false;
      showToast('⚠️ 실제 상품 이미지가 없어 가짜 상품 숏츠 이미지를 생성할 수 없습니다. 실제 상품 사진을 먼저 1장 이상 첨부해 주세요!');
      return false;
    }

    const newlyGenerated = [];

    try {
      for (let step = 0; step < indicesToGen.length; step++) {
        const sceneIdx = indicesToGen[step];
        const sc = state.scenes[sceneIdx];
        if (!sc) continue;
        const progressText = `9:16 생성 중 (${step + 1}/${indicesToGen.length})…`;
        if (label) label.textContent = progressText;
        if (fillLabel) fillLabel.textContent = progressText;

        try {
          const distinctPrompt = buildDistinctScenePrompt(sceneIdx, sc);
          // Use real product photo as faithful compositing reference on Hero(0) & Finale(3) cuts; pure food on macro/cooking cuts(1,2)
          const refForCut = (!isTopic && realProductRef && (sceneIdx === 0 || sceneIdx === 3))
            ? resolveSampleDataUrl(realProductRef.originalSrc || realProductRef.src)
            : '';
          const src = await callGeminiVerticalScenePhoto(apiKey, distinctPrompt, refForCut);
          newlyGenerated.push({
            sceneIdx,
            image: {
              id: `ai-shorts-${sceneIdx}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              name: `AI_씬0${sceneIdx + 1}_${sc.role}`,
              src,
              slot: 'shorts'
            }
          });
        } catch (err) {
          showToast(`AI 이미지 생성 오류 (씬 ${sceneIdx + 1}): ${err.message}`);
          if (step === 0 && !isPartial) break;
        }
      }

      if (newlyGenerated.length) {
        // ALWAYS preserve existing real product & detail-page images instead of wiping them out!
        const updatedList = [...existingList];
        for (const item of newlyGenerated) {
          updatedList.push(item.image);
          state.scenes[item.sceneIdx].imgIdx = updatedList.length - 1;
        }
        if (isTopic) state.topic.images = updatedList;
        else state.product.images = updatedList;
        enforceUniqueSceneImages(state.scenes, updatedList);
        renderAll();
        saveShortsDraft();
        showToast(
          isPartial
            ? `서로 다른 구도의 AI 9:16 씬 이미지 ${newlyGenerated.length}장을 생성해 중복 없이 배치했습니다!`
            : `구도·배경이 모두 다른 9:16 씬 이미지 ${newlyGenerated.length}장을 각 컷에 배치했습니다!`
        );
        return true;
      }
      return false;
    } finally {
      if (btn) btn.disabled = false;
      if (label) label.textContent = 'AI 9:16 씬 이미지 생성';
      if (fillBtn) fillBtn.disabled = false;
      if (fillLabel) fillLabel.textContent = '부족한 컷만 AI 9:16 채우기';
    }
  }

  /* ── Natural Korean Speech Preprocessor & Gemini 3.8 TTS Engine ── */
  function normalizeTextForNaturalSpeech(rawText) {
    let text = String(rawText || '').trim();
    if (!text) return '';
    // Keep natural Korean reading flow without stuttering on visual UI punctuation
    text = text
      .replace(/\[([^\]]+)\]/g, '$1, ')
      .replace(/#([가-힣A-Za-z0-9_]+)/g, '$1')
      .replace(/[①②③④⑤]/g, '')
      .replace(/[·•|｜/]/g, ', ')
      .replace(/→|➜|▶/g, ', ')
      .replace(/(\d+)\s*~\s*(\d+)/g, '$1에서 $2')
      .replace(/(\d+)\s*%/g, '$1퍼센트')
      .replace(/℃/g, '도')
      .replace(/HACCP/gi, '해썹')
      .replace(/\bCTA\b/gi, '')
      .replace(/\(([^)]+)\)/g, ', $1, ')
      .replace(/['"“”‘’]/g, '')
      .replace(/,\s*,+/g, ', ')
      .replace(/\s+/g, ' ')
      .replace(/^,\s*|\s*,\s*$/g, '')
      .trim();
    return text;
  }

  function base64ToUint8Array(b64) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function isWavBytes(bytes) {
    return bytes && bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
  }

  function trimPcm16Silence(pcmBytes, sampleRate = 24000) {
    if (!pcmBytes || pcmBytes.byteLength < sampleRate) return pcmBytes;
    const len = pcmBytes.byteLength - (pcmBytes.byteLength % 2);
    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, len);
    const frameSamples = Math.round(sampleRate * 0.02); // 20ms frame
    const frameBytes = frameSamples * 2;
    const totalFrames = Math.floor(len / frameBytes);
    const threshold = 240;

    const frameIsActive = (fIdx) => {
      const start = fIdx * frameBytes;
      let sumSq = 0;
      for (let off = start; off < start + frameBytes; off += 2) {
        const s = view.getInt16(off, true);
        sumSq += s * s;
      }
      return Math.sqrt(sumSq / frameSamples) >= threshold;
    };

    let first = 0;
    while (first < totalFrames && !frameIsActive(first)) first++;
    let last = totalFrames - 1;
    while (last > first && !frameIsActive(last)) last--;
    if (first >= last) return pcmBytes;

    const padLead = 3;  // 60ms
    const padTail = 8;  // 160ms
    const startByte = Math.max(0, first - padLead) * frameBytes;
    const endByte = Math.min(len, (last + 1 + padTail) * frameBytes);
    return pcmBytes.subarray(startByte, endByte);
  }

  // Broadcast Active-RMS Loudness Leveling + Soft Limiter:
  // Makes ALL voices (20s female coral, 40s female sage, 20s/40s male, kids) have IDENTICAL perceived loudness (-16 dBFS)
  // so 20s female never blasts over BGM and 40s female never sounds quieter than BGM!
  function normalizePcm16Bytes(pcmBytes, targetRms = 5200, maxGain = 4.2, minGain = 0.45) {
    if (!pcmBytes || pcmBytes.byteLength < 480) return pcmBytes;
    const len = pcmBytes.byteLength - (pcmBytes.byteLength % 2);
    const inView = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, len);
    const frameSamples = 480; // 20ms @ 24kHz
    const frameBytes = frameSamples * 2;
    const totalFrames = Math.floor(len / frameBytes);

    let activeSumSq = 0;
    let activeSamples = 0;
    for (let f = 0; f < totalFrames; f++) {
      const start = f * frameBytes;
      let fSumSq = 0;
      for (let off = start; off < start + frameBytes; off += 2) {
        const s = inView.getInt16(off, true);
        fSumSq += s * s;
      }
      const fRms = Math.sqrt(fSumSq / frameSamples);
      if (fRms >= 320) {
        activeSumSq += fSumSq;
        activeSamples += frameSamples;
      }
    }
    if (activeSamples < 480) return pcmBytes;

    const activeRms = Math.sqrt(activeSumSq / activeSamples);
    if (activeRms < 60) return pcmBytes;

    const gain = Math.max(minGain, Math.min(maxGain, targetRms / activeRms));
    const knee = 26214; // 0.80 * 32767 — smooth broadcast soft-knee limiter above 80%
    const headroom = 32000 - knee;
    const out = new Uint8Array(len);
    const outView = new DataView(out.buffer);
    for (let i = 0; i < len; i += 2) {
      let v = inView.getInt16(i, true) * gain;
      const absV = Math.abs(v);
      if (absV > knee) {
        const excess = (absV - knee) / headroom;
        const limited = knee + headroom * Math.tanh(excess);
        v = v < 0 ? -limited : limited;
      }
      outView.setInt16(i, Math.max(-32768, Math.min(32767, Math.round(v))), true);
    }
    return out;
  }

  async function normalizeWavBlobToTargetRms(blob) {
    try {
      if (!blob || blob.size <= 48) return blob;
      const ab = await blob.arrayBuffer();
      const u8 = new Uint8Array(ab);
      if (!isWavBytes(u8)) return blob;
      const dv = new DataView(ab);
      const numChannels = dv.getUint16(22, true) || 1;
      const sampleRate = dv.getUint32(24, true) || 24000;
      const bitsPerSample = dv.getUint16(34, true) || 16;
      if (bitsPerSample !== 16 || numChannels !== 1) return blob;
      const pcm = u8.subarray(44);
      const leveled = normalizePcm16Bytes(pcm, 5200, 4.2, 0.45);
      const outBuf = new ArrayBuffer(44 + leveled.byteLength);
      new Uint8Array(outBuf, 0, 44).set(u8.subarray(0, 44));
      new DataView(outBuf).setUint32(4, 36 + leveled.byteLength, true);
      new DataView(outBuf).setUint32(40, leveled.byteLength, true);
      new Uint8Array(outBuf, 44).set(leveled);
      return new Blob([outBuf], { type: 'audio/wav' });
    } catch {
      return blob;
    }
  }

  function pcm16BytesToWavBlob(pcmBytes, sampleRate = 24000, numChannels = 1) {
    const trimmedPcm = trimPcm16Silence(pcmBytes, sampleRate);
    const normalizedPcm = normalizePcm16Bytes(trimmedPcm, 5200, 4.2, 0.45);
    const bitsPerSample = 16;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const byteRate = sampleRate * blockAlign;
    const dataSize = normalizedPcm.byteLength;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    new Uint8Array(buffer, 44).set(normalizedPcm);
    return new Blob([buffer], { type: 'audio/wav' });
  }

  function decodeAudioBlobFromGeminiResponse(data) {
    let b64 = null;
    let mime = '';

    if (data?.output_audio?.data) {
      b64 = data.output_audio.data;
      mime = data.output_audio.mime_type || '';
    }
    if (!b64 && Array.isArray(data?.steps)) {
      for (const step of [...data.steps].reverse()) {
        if (step.type === 'audio' && step.data) {
          b64 = step.data;
          mime = step.mime_type || '';
          break;
        }
        for (const c of [...(step.content || [])].reverse()) {
          if (c.type === 'audio' && c.data) {
            b64 = c.data;
            mime = c.mime_type || '';
            break;
          }
        }
        if (b64) break;
      }
    }
    if (!b64 && Array.isArray(data?.outputs)) {
      const found = [...data.outputs].reverse().find(o => o.type === 'audio' && o.data);
      if (found) {
        b64 = found.data;
        mime = found.mime_type || '';
      }
    }
    if (!b64 && Array.isArray(data?.candidates)) {
      for (const cand of data.candidates) {
        for (const p of [...(cand?.content?.parts || [])].reverse()) {
          const inline = p.inlineData || p.inline_data;
          if (inline && inline.data) {
            b64 = inline.data;
            mime = inline.mimeType || inline.mime_type || '';
            break;
          }
        }
        if (b64) break;
      }
    }
    if (!b64) return null;

    const bytes = base64ToUint8Array(b64);
    if (isWavBytes(bytes)) {
      return new Blob([bytes], { type: 'audio/wav' });
    }
    if (/audio\/(mpeg|mp3|ogg|webm|mp4)/i.test(mime)) {
      return new Blob([bytes], { type: mime.split(';')[0] });
    }
    const rateMatch = String(mime).match(/rate=(\d+)/i);
    const rate = rateMatch ? Number(rateMatch[1]) : 24000;
    return pcm16BytesToWavBlob(bytes, rate, 1);
  }

  function measureAudioBlobDuration(blob) {
    return new Promise(resolve => {
      const url = URL.createObjectURL(blob);
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
        resolve({ url, duration: dur });
      };
      audio.onerror = () => resolve({ url, duration: 0 });
      audio.src = url;
    });
  }

  function apiKeyFingerprint(apiKey) {
    return String(apiKey || '').slice(-8);
  }

  function loadDesignedVoiceMap() {
    try {
      return JSON.parse(localStorage.getItem(DESIGNED_VOICES_STORAGE) || '{}') || {};
    } catch {
      return {};
    }
  }

  function saveDesignedVoiceMap(map) {
    try {
      localStorage.setItem(DESIGNED_VOICES_STORAGE, JSON.stringify(map));
    } catch {
      // ignore
    }
  }

  async function getOrCreateDesignedVoiceId(apiKey, voiceKey) {
    const profile = VOICE_PROFILES[voiceKey];
    if (!profile) return null;
    const cacheKey = `${apiKeyFingerprint(apiKey)}:${voiceKey}`;
    const map = loadDesignedVoiceMap();
    if (map[cacheKey]) return map[cacheKey];

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/voices?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            store: true,
            voice: {
              model: 'gemini-3.8-flash-tts',
              type: 'prompted',
              display_name: profile.designName,
              gender: profile.gender,
              language_code: 'ko-KR',
              prompted: {
                input: profile.designPrompt
              }
            }
          })
        }
      );
      if (res.ok) {
        const data = await res.json();
        const vid = data?.id || data?.voice?.id || '';
        if (vid && /^voice_/i.test(vid)) {
          map[cacheKey] = vid;
          saveDesignedVoiceMap(map);
          return vid;
        }
      }
    } catch {
      // Gracefully fall back to studio prebuilt voice + speech_metadata style
    }
    return null;
  }

  function audioCacheKey(voiceKey, caption) {
    return `v3::${voiceKey}::${normalizeTextForNaturalSpeech(caption)}`;
  }

  function getCachedSceneAudio(voiceKey, caption) {
    return sceneAudioCache.get(audioCacheKey(voiceKey, caption)) || null;
  }

  async function synthesizeOpenRouterTts(orKey, spokenText, profile) {
    const models = ['openai/gpt-audio-mini', 'openai/gpt-audio'];
    let lastErr = '';
    const maxTokens = Math.min(960, Math.max(240, Math.round(spokenText.length * 9 + 180)));
    const maxAllowedSec = Math.max(14, Math.ceil(spokenText.length * 0.30 + 4));
    const strictSystem = [
      profile.openrouterPrompt || 'You are a natural Korean television broadcast announcer.',
      'CRITICAL STRICT TTS ENGINE RULES:',
      '- You are a pure Text-to-Speech narrator, NOT a conversational chatbot.',
      '- NEVER answer questions, NEVER explain, NEVER add greetings, NEVER add filler words, and NEVER improvise.',
      '- Read ONLY the exact Korean text inside <speak>...</speak> once, word-for-word verbatim, with clear loud broadcast projection, then STOP IMMEDIATELY without trailing silence.'
    ].join('\n');
    for (const model of models) {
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
            stream: true,
            temperature: 0.35,
            max_tokens: maxTokens,
            modalities: ['text', 'audio'],
            audio: { voice: profile.openrouterVoice || 'sage', format: 'pcm16' },
            messages: [
              { role: 'system', content: strictSystem },
              { role: 'user', content: `Read verbatim ONLY the exact text inside <speak> tags. Do NOT answer or add anything:\n<speak>${spokenText}</speak>` }
            ]
          })
        });
        if (!res.ok) {
          const errTxt = await res.text().catch(() => '');
          lastErr = `${model} HTTP ${res.status}${errTxt ? ` (${errTxt.slice(0, 80)})` : ''}`;
          continue;
        }
        const sseText = await res.text();
        const chunks = [];
        let totalLen = 0;
        for (const line of sseText.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const j = JSON.parse(payload);
            const b64 = j?.choices?.[0]?.delta?.audio?.data;
            if (b64) {
              const u8 = base64ToUint8Array(b64);
              chunks.push(u8);
              totalLen += u8.length;
            }
          } catch { /* ignore non-json SSE lines */ }
        }
        if (totalLen > 200) {
          const merged = new Uint8Array(totalLen);
          let offset = 0;
          for (const c of chunks) {
            merged.set(c, offset);
            offset += c.length;
          }
          const maxBytes = maxAllowedSec * 24000 * 2;
          const safeMerged = merged.byteLength > maxBytes ? merged.subarray(0, maxBytes) : merged;
          const wavBlob = pcm16BytesToWavBlob(safeMerged, 24000, 1);
          const estSec = Math.max(0, wavBlob.size - 44) / 48000;
          if (estSec > maxAllowedSec + 1) {
            lastErr = `${model}: 비정상 길이 감지(${estSec.toFixed(1)}초)`;
            continue;
          }
          return wavBlob;
        }
        lastErr = `${model}: 오디오 스트림 비어 있음`;
      } catch (err) {
        lastErr = `${model}: ${err?.message || '호출 오류'}`;
      }
    }
    throw new Error(lastErr || 'OpenRouter AI 성우 생성 실패');
  }

  async function synthesizeGeminiTts(apiKey, rawCaption, voiceKey) {
    const resolvedKey = voiceKey === 'auto' ? resolveEffectiveVoice() : voiceKey;
    const profile = VOICE_PROFILES[resolvedKey] || VOICE_PROFILES.female_40;
    const spokenText = normalizeTextForNaturalSpeech(rawCaption);
    if (!spokenText) throw new Error('읽을 자막 문구가 비어 있습니다.');

    const key = audioCacheKey(profile.id, rawCaption);
    if (sceneAudioCache.has(key)) return sceneAudioCache.get(key);

    const attempts = [];
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';

    // 1순위: OpenRouter AI 성우 (openai/gpt-audio-mini · 20대/40대 남녀 아나운서 자연스러운 한국어!)
    if (orKey) {
      attempts.push({
        label: 'openrouter/gpt-audio-mini',
        run: () => synthesizeOpenRouterTts(orKey, spokenText, profile)
      });
    }

    // 2순위: 직접 Gemini API 키가 설정된 경우 Gemini 3.8 Flash TTS
    const designedVoiceId = apiKey ? await getOrCreateDesignedVoiceId(apiKey, profile.id) : '';
    const primaryPrebuilt = profile.prebuiltVoices[0];

    // Attempt A: Gemini 3.8 Flash TTS via generateContent (CORS-safe, supports designed voice_id & speech_metadata)
    if (apiKey && designedVoiceId) {
      attempts.push({
        label: '3.8-flash-tts(designed)',
        run: async () => {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{
                  parts: [{
                    text: spokenText,
                    speech_metadata: { style: profile.style }
                  }]
                }],
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: { voice: designedVoiceId }
                  }
                }
              })
            }
          );
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return decodeAudioBlobFromGeminiResponse(await res.json());
        }
      });

      // Attempt B: Gemini 3.8 Flash TTS via Interactions API with designed voice_id
      attempts.push({
        label: 'interactions/3.8-flash-tts(designed)',
        run: async () => {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: 'gemini-3.8-flash-tts',
                input: [{
                  type: 'user_input',
                  content: [{
                    type: 'text',
                    text: spokenText,
                    annotations: [{
                      type: 'speech_metadata',
                      style: profile.style
                    }]
                  }]
                }],
                response_format: { type: 'audio' },
                generation_config: {
                  speech_config: [{ voice: designedVoiceId }]
                }
              })
            }
          );
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return decodeAudioBlobFromGeminiResponse(await res.json());
        }
      });
    }

    // Attempt C: Gemini 3.8 Flash TTS & Flash-Lite TTS with studio prebuilt voice + rich Korean persona style
    if (apiKey) {
      for (const model of ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts']) {
      attempts.push({
        label: `${model}(generateContent)`,
        run: async () => {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{
                  parts: [{
                    text: spokenText,
                    speech_metadata: { style: profile.style }
                  }]
                }],
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: {
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: primaryPrebuilt }
                    }
                  }
                }
              })
            }
          );
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return decodeAudioBlobFromGeminiResponse(await res.json());
        }
      });
    }

    // Attempt D: Interactions API with studio prebuilt voice
    attempts.push({
      label: 'interactions/3.8-flash-tts(prebuilt)',
      run: async () => {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'gemini-3.8-flash-tts',
              input: [{
                type: 'user_input',
                content: [{
                  type: 'text',
                  text: spokenText,
                  annotations: [{
                    type: 'speech_metadata',
                    style: profile.style
                  }]
                }]
              }],
              response_format: { type: 'audio' },
              generation_config: {
                speech_config: [{ voice: primaryPrebuilt }]
              }
            })
          }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return decodeAudioBlobFromGeminiResponse(await res.json());
      }
    });

      // Attempt E: Fallback TTS models with inline Korean persona direction
      for (const model of ['gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']) {
        attempts.push({
          label: model,
          run: async () => {
            const directedPrompt = `Read the following Korean sentence naturally in a ${profile.style}. Speak ONLY the Korean sentence verbatim:\n${spokenText}`;
            const res = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [{ parts: [{ text: directedPrompt }] }],
                  generationConfig: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName: primaryPrebuilt }
                      }
                    }
                  }
                })
              }
            );
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return decodeAudioBlobFromGeminiResponse(await res.json());
          }
        });
      }
    }

    const errs = [];
    for (const att of attempts) {
      try {
        const blob = await att.run();
        if (blob && blob.size > 100) {
          const { url, duration } = await measureAudioBlobDuration(blob);
          const entry = { blob, url, duration: duration || 0, voiceKey: profile.id, designed: Boolean(designedVoiceId && att.label.includes('designed')) };
          sceneAudioCache.set(key, entry);
          if (window.RuahWorkCache) {
            const activeProdKey = state.sourceMode === 'topic' ? (state.topic?.title || '') : (state.product?.productName || '');
            window.RuahWorkCache.saveMedia(`tts::${key}`, blob, {
              cacheKey: key,
              duration: entry.duration,
              voiceKey: entry.voiceKey,
              designed: entry.designed,
              productKey: activeProdKey
            });
          }
          return entry;
        }
      } catch (err) {
        errs.push(`${att.label}: ${err.message}`);
      }
    }

    throw new Error(`AI 성우 음성 생성 실패 (${errs.slice(0, 3).join(' / ')})`);
  }

  function updateVoiceStatusUI(customMsg = '') {
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    const hasAiVoiceKey = Boolean(orKey || apiKey);
    const effVoice = resolveEffectiveVoice();
    const rec = detectRecommendedVoice();
    const recProfile = VOICE_PROFILES[rec.voice] || VOICE_PROFILES.female_40;
    const activeProfile = getActiveVoiceProfile();
    const badge = $('#voice-engine-badge');
    const recBadge = $('#voice-recommend-badge');
    const statusEl = $('#voice-status-text');
    const previewBtn = $('#preview-voice-btn');
    const genAllBtn = $('#gen-all-voice-btn');

    if (recBadge) {
      recBadge.textContent = `자동 추천: ${recProfile.shortLabel}`;
      recBadge.title = rec.reason;
    }

    if (badge) {
      if (effVoice === 'mute') {
        badge.textContent = '자막 전용';
        badge.className = 'px-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm';
      } else if (orKey) {
        badge.textContent = 'OpenRouter AI 성우 활성';
        badge.className = 'px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm';
      } else if (apiKey) {
        badge.textContent = 'Gemini AI 자연 성우';
        badge.className = 'px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm';
      } else {
        badge.textContent = 'API 키 필요 (기본음성)';
        badge.className = 'px-sm py-0.5 rounded-full bg-light-warning-container text-light-on-warning-container font-label text-label-sm';
      }
    }

    if (previewBtn) previewBtn.disabled = isGeneratingVoice || effVoice === 'mute';
    if (genAllBtn) genAllBtn.disabled = isGeneratingVoice || effVoice === 'mute';

    if (statusEl) {
      if (customMsg) {
        statusEl.textContent = customMsg;
      } else if (effVoice === 'mute') {
        statusEl.textContent = '내레이션 없이 깔끔한 자막 전용 숏츠로 재생 및 렌더링합니다.';
      } else if (!hasAiVoiceKey) {
        statusEl.textContent = '좌측 [AI API 키 설정]에서 OpenRouter 또는 Gemini 키를 넣으면 20대·40대 남녀 아나운서 자연스러운 AI 성우 음성이 생성됩니다.';
      } else {
        const readyCount = state.scenes.filter(sc => Boolean(getCachedSceneAudio(effVoice, sc.caption))).length;
        const pLabel = activeProfile?.label || 'AI 성우';
        const autoNote = state.voice === 'auto' ? ` · ${rec.reason}` : '';
        statusEl.textContent = readyCount === state.scenes.length
          ? `${pLabel}${autoNote} · AI 음성 4컷 모두 준비 완료! 재생 및 영상 렌더링에 자연스러운 음성이 자동 반영됩니다.`
          : `${pLabel}${autoNote} · [목소리 미리듣기] 또는 [전 컷 AI 음성 생성]으로 성우 음성을 입혀보세요. (준비 ${readyCount}/${state.scenes.length}컷)`;
      }
    }
  }

  function stopSpeech() {
    if (activeAudioEl) {
      try {
        activeAudioEl.pause();
        activeAudioEl.currentTime = 0;
      } catch {
        // ignore
      }
      activeAudioEl = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  function playAudioEntry(entry) {
    stopSpeech();
    if (!entry || !entry.url) return;
    const audio = new Audio(entry.url);
    activeAudioEl = audio;
    audio.play().catch(() => {});
  }

  function speakFallbackBrowserTts(text) {
    const effVoice = resolveEffectiveVoice();
    if (effVoice === 'mute' || !('speechSynthesis' in window)) return;
    stopSpeech();
    const spoken = normalizeTextForNaturalSpeech(text);
    if (!spoken) return;
    const profile = VOICE_PROFILES[effVoice] || VOICE_PROFILES.female_40;
    const utter = new SpeechSynthesisUtterance(spoken);
    utter.lang = 'ko-KR';
    utter.rate = profile.fallbackRate;
    utter.pitch = profile.fallbackPitch;

    const koVoices = (window.speechSynthesis.getVoices() || []).filter(v => /ko/i.test(v.lang));
    if (koVoices.length > 1) {
      const maleVoice = koVoices.find(v => /injoon|hyunsu|male|남|minsu|bongjin/i.test(v.name));
      const femaleVoice = koVoices.find(v => /sunhi|yujin|ji-?min|female|여|heami|sora/i.test(v.name));
      if (profile.gender === 'male' && maleVoice) {
        utter.voice = maleVoice;
      } else if (profile.gender === 'female' && femaleVoice) {
        utter.voice = femaleVoice;
      }
    }
    window.speechSynthesis.speak(utter);
  }

  function speakCaption(text) {
    const effVoice = resolveEffectiveVoice();
    if (effVoice === 'mute') return;
    const cached = getCachedSceneAudio(effVoice, text);
    if (cached) {
      playAudioEntry(cached);
      return;
    }
    speakFallbackBrowserTts(text);
  }

  async function previewSelectedVoice(customText = null) {
    const effVoice = resolveEffectiveVoice();
    if (effVoice === 'mute' || isGeneratingVoice) return;
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    const profile = VOICE_PROFILES[effVoice] || VOICE_PROFILES.female_40;
    const targetText = (customText || state.scenes[activeSceneIdx]?.caption || profile.sampleLine).trim();

    if (!orKey && !apiKey) {
      speakFallbackBrowserTts(targetText);
      showToast('API 키가 없어 브라우저 기본 음성으로 재생합니다. 자연스러운 성우 목소리는 좌측 [AI API 키 설정]에서 OpenRouter 키를 입력해 주세요.');
      return;
    }

    isGeneratingVoice = true;
    const labelEl = $('#preview-voice-label');
    if (labelEl) labelEl.textContent = '성우 생성 중…';
    updateVoiceStatusUI(`${profile.label} AI 성우 음성을 자연스럽게 합성하는 중입니다…`);

    try {
      const entry = await synthesizeGeminiTts(apiKey, targetText, effVoice);
      playAudioEntry(entry);
      renderScenes();
      showToast(`${profile.label} AI 성우 미리듣기를 재생합니다.`);
    } catch (err) {
      showToast(`AI 음성 생성 오류: ${err.message}`);
      speakFallbackBrowserTts(targetText);
    } finally {
      isGeneratingVoice = false;
      if (labelEl) labelEl.textContent = '목소리 미리듣기';
      updateVoiceStatusUI();
    }
  }

  async function ensureAllScenesAudio(silent = false) {
    const effVoice = resolveEffectiveVoice();
    if (effVoice === 'mute') return [];
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    if (!orKey && !apiKey) return [];

    const profile = VOICE_PROFILES[effVoice] || VOICE_PROFILES.female_40;
    const results = [];
    let generatedNew = 0;

    for (let i = 0; i < state.scenes.length; i++) {
      const sc = state.scenes[i];
      const existing = getCachedSceneAudio(effVoice, sc.caption);
      if (existing) {
        results.push(existing);
        continue;
      }
      updateVoiceStatusUI(`${profile.label} AI 음성 생성 중 (${i + 1}/${state.scenes.length}컷)…`);
      const labelEl = $('#gen-all-voice-label');
      if (labelEl && !silent) labelEl.textContent = `음성 생성 (${i + 1}/${state.scenes.length})…`;
      const entry = await synthesizeGeminiTts(apiKey, sc.caption, effVoice);
      results.push(entry);
      generatedNew++;
    }

    // Reset base durations to standard split first (prevents stale 67s inflation), then fit natural spoken audio cleanly
    const baseSplits = DURATION_SPLITS[normalizeDuration(state.duration)] || DURATION_SPLITS[30];
    let adjusted = false;
    state.scenes.forEach((sc, idx) => {
      const baseDur = baseSplits[idx] || 7;
      const audio = results[idx];
      let targetDur = baseDur;
      if (audio && audio.duration > 0) {
        const needed = Math.ceil((audio.duration + 0.35) * 2) / 2; // round up to 0.5s
        targetDur = Math.max(baseDur, Math.min(18, needed));
      }
      if (sc.duration !== targetDur) {
        sc.duration = targetDur;
        adjusted = true;
      }
    });

    if (adjusted) {
      $('#total-duration-label').textContent = `총 ${getTotalDuration().toFixed(1)}초`;
      saveShortsDraft();
    }

    if (generatedNew > 0) {
      renderScenes();
      updateVoiceStatusUI();
    }
    return results;
  }

  async function generateAllSceneVoicesAction() {
    const effVoice = resolveEffectiveVoice();
    if (effVoice === 'mute' || isGeneratingVoice) return;
    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    if (!orKey && !apiKey) {
      showToast('자연스러운 AI 성우 음성을 생성하려면 좌측 하단 [AI API 키 설정]에서 OpenRouter 또는 Gemini 키를 먼저 입력해 주세요.');
      const apiBtn = document.getElementById('sidebar-api-btn');
      if (apiBtn) apiBtn.click();
      return;
    }

    stopPlayback();
    isGeneratingVoice = true;
    const labelEl = $('#gen-all-voice-label');
    updateVoiceStatusUI();

    try {
      const entries = await ensureAllScenesAudio(false);
      const pLabel = getActiveVoiceProfile()?.label || 'AI 성우';
      showToast(`${pLabel} 목소리로 ${entries.length}컷 전체 자연스러운 내레이션을 생성했습니다! 지금 재생해 보세요.`);
    } catch (err) {
      showToast(`AI 음성 생성 실패: ${err.message}`);
    } finally {
      isGeneratingVoice = false;
      if (labelEl) labelEl.textContent = '전 컷 AI 음성 생성';
      updateVoiceStatusUI();
    }
  }

  /* ── Concept-Matched Royalty-Free BGM Engine (Studio Synth + Lyria AI) ── */
  function detectRecommendedBgmMood() {
    if (state.sourceMode === 'topic') {
      const cat = state.topic?.category || 'foodspot';
      if (cat === 'health') return { mood: 'acoustic_warm', reason: '제철·건강 컨셉' };
      if (cat === 'lifestyle') return { mood: 'bright_cooking', reason: '살림·주방 꿀팁 컨셉' };
      return { mood: 'vlog_lofi', reason: '맛집·여행 브이로그 컨셉' };
    }

    const name = String(state.product?.productName || '').toLowerCase();
    const notes = String(state.product?.notes || '').toLowerCase();
    const tone = String(state.product?.tone || 'eco').toLowerCase();
    const text = `${name} ${notes}`;

    if (tone === 'premium' || /한우|선물|프리미엄|명절|전복|특선|고급|갈비/.test(text)) {
      return { mood: 'premium_jazz', reason: '프리미엄·선물 컨셉' };
    }
    if (state.voice === 'boy' || state.voice === 'girl' || /유정란|계란|달걀|아이|유아|간식|쿠키|팬케이크|어린이/.test(text)) {
      return { mood: 'cozy_kids', reason: '아이·가족·신선식품 컨셉' };
    }
    if (tone === 'deal' || /떡국|떡볶이|간편식|밀키트|만두|칼국수|라면|특가|레시피/.test(text)) {
      return { mood: 'bright_cooking', reason: '레시피·간편식 컨셉' };
    }
    if (/유기농|우리밀|밀가루|백밀|통밀|친환경|산지|농산물|쌀|채소|과일|두부|고구마|사과|버섯/.test(text)) {
      return { mood: 'acoustic_warm', reason: '유기농·친환경 컨셉' };
    }
    return { mood: 'acoustic_warm', reason: '밥상충전소 자연 컨셉' };
  }

  function resolveEffectiveBgmMood() {
    if (state.bgmMood === 'none') return 'none';
    if (state.bgmMood === 'auto') return detectRecommendedBgmMood().mood;
    return BGM_MOODS[state.bgmMood] ? state.bgmMood : detectRecommendedBgmMood().mood;
  }

  function getActiveBgmSubject() {
    if (state.sourceMode === 'topic') return (state.topic?.title || '브이로그').trim();
    return (state.product?.productName || '밥상충전소').replace(/\[[^\]]*\]/g, '').trim();
  }

  function getActiveAiBgm(moodId) {
    return aiBgmCache.get(`${moodId}::${getActiveBgmSubject()}`) || null;
  }

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function audioBufferToWavBlob(buffer) {
    const numCh = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const length = buffer.length;
    const bytesPerSample = 2;
    const blockAlign = numCh * bytesPerSample;
    const dataSize = length * blockAlign;
    const ab = new ArrayBuffer(44 + dataSize);
    const view = new DataView(ab);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    const channels = [];
    for (let ch = 0; ch < numCh; ch++) channels.push(buffer.getChannelData(ch));

    let offset = 44;
    for (let i = 0; i < length; i++) {
      for (let ch = 0; ch < numCh; ch++) {
        const s = Math.max(-1, Math.min(1, channels[ch][i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
        offset += 2;
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  async function renderProceduralBgmTrack(moodId, durationSec) {
    const mood = BGM_MOODS[moodId] || BGM_MOODS.acoustic_warm;
    const dur = Math.max(8, Math.ceil(durationSec + 1.5));
    const cacheKey = `v2::${mood.id}::${dur}`;
    if (proceduralBgmCache.has(cacheKey)) return proceduralBgmCache.get(cacheKey);

    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineCtx) throw new Error('현재 브라우저에서 오디오 합성을 지원하지 않습니다.');

    const sampleRate = 44100;
    const ctx = new OfflineCtx(2, sampleRate * dur, sampleRate);

    // Master bus with smooth fade-in / fade-out + subtle stereo ambience
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, 0);
    masterGain.gain.linearRampToValueAtTime(0.82, 0.45);
    masterGain.gain.setValueAtTime(0.82, Math.max(0.55, dur - 1.3));
    masterGain.gain.linearRampToValueAtTime(0.0001, dur);

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = mood.style === 'lofi' ? 2400 : (mood.style === 'jazz' ? 4200 : 7500);
    toneFilter.Q.value = 0.5;

    const delayL = ctx.createDelay(0.6);
    const delayR = ctx.createDelay(0.6);
    delayL.delayTime.value = mood.style === 'lofi' ? 0.28 : 0.17;
    delayR.delayTime.value = mood.style === 'lofi' ? 0.41 : 0.24;
    const wetGain = ctx.createGain();
    wetGain.gain.value = mood.style === 'acoustic' || mood.style === 'lofi' ? 0.24 : 0.16;
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    fbL.gain.value = 0.22;
    fbR.gain.value = 0.22;
    const merger = ctx.createChannelMerger(2);

    toneFilter.connect(masterGain);
    toneFilter.connect(delayL);
    toneFilter.connect(delayR);
    delayL.connect(fbL); fbL.connect(delayR);
    delayR.connect(fbR); fbR.connect(delayL);
    delayL.connect(merger, 0, 0);
    delayR.connect(merger, 0, 1);
    merger.connect(wetGain);
    wetGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Reusable noise buffer
    const shortNoiseBuf = ctx.createBuffer(1, Math.floor(sampleRate * 0.25), sampleRate);
    const sn = shortNoiseBuf.getChannelData(0);
    for (let i = 0; i < sn.length; i++) sn[i] = Math.random() * 2 - 1;

    function connectWithPan(node, panVal) {
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-0.85, Math.min(0.85, panVal || 0));
        node.connect(p);
        p.connect(toneFilter);
      } else {
        node.connect(toneFilter);
      }
    }

    // Physical-modeling Karplus-Strong plucked string (genuine Acoustic Guitar / Ukulele sound!)
    const stringBufCache = new Map();
    function playPluckedString(midi, startTime, len, vel = 0.22, damping = 0.996, brightness = 0.5, pan = 0) {
      const freq = midiToFreq(midi);
      const cacheId = `${midi}:${len.toFixed(2)}:${damping}:${brightness}`;
      let buf = stringBufCache.get(cacheId);
      if (!buf) {
        const totalSamples = Math.max(1024, Math.floor(sampleRate * len));
        const period = Math.max(8, Math.round(sampleRate / freq));
        buf = ctx.createBuffer(1, totalSamples, sampleRate);
        const out = buf.getChannelData(0);
        // Exciter: warm filtered pluck burst
        let prev = 0;
        for (let i = 0; i < period; i++) {
          const raw = Math.random() * 2 - 1;
          prev = prev * (1 - brightness) + raw * brightness;
          out[i] = prev;
        }
        // Karplus-Strong waveguide decay
        for (let i = period; i < totalSamples; i++) {
          out[i] = damping * 0.5 * (out[i - period] + out[i - period + 1]);
        }
        stringBufCache.set(cacheId, buf);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel, startTime);
      g.gain.setValueAtTime(vel, startTime + Math.max(0.05, len - 0.12));
      g.gain.linearRampToValueAtTime(0.0001, startTime + len);
      src.connect(g);
      connectWithPan(g, pan);
      src.start(startTime);
    }

    // Bowed warm cello / string pad
    function playWarmStrings(midi, startTime, len, vel = 0.065, pan = 0) {
      const freq = midiToFreq(midi);
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'sawtooth';
      o1.frequency.setValueAtTime(freq, startTime);
      o2.frequency.setValueAtTime(freq * 1.004, startTime);
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 680;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(vel, startTime + Math.min(0.65, len * 0.35));
      g.gain.setValueAtTime(vel, startTime + Math.max(0.7, len - 0.5));
      g.gain.linearRampToValueAtTime(0.0001, startTime + len);
      o1.connect(flt); o2.connect(flt); flt.connect(g);
      connectWithPan(g, pan);
      o1.start(startTime); o2.start(startTime);
      o1.stop(startTime + len + 0.04); o2.stop(startTime + len + 0.04);
    }

    // Woody Marimba (crisp FM mallet hit + resonant wooden bar fundamental)
    function playMarimba(midi, startTime, vel = 0.24, pan = 0) {
      const freq = midiToFreq(midi);
      const body = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      body.type = 'sine';
      overtone.type = 'sine';
      body.frequency.setValueAtTime(freq, startTime);
      overtone.frequency.setValueAtTime(freq * 3.98, startTime); // authentic rosewood bar 4th harmonic
      const gBody = ctx.createGain();
      const gOver = ctx.createGain();
      gBody.gain.setValueAtTime(0.0001, startTime);
      gBody.gain.linearRampToValueAtTime(vel, startTime + 0.004);
      gBody.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.34);
      gOver.gain.setValueAtTime(vel * 0.35, startTime);
      gOver.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);
      body.connect(gBody); overtone.connect(gOver);
      connectWithPan(gBody, pan); connectWithPan(gOver, pan);
      body.start(startTime); overtone.start(startTime);
      body.stop(startTime + 0.38); overtone.stop(startTime + 0.08);
    }

    // Crystalline Music-Box / Glockenspiel Bell
    function playMusicBox(midi, startTime, vel = 0.14, pan = 0) {
      const freq = midiToFreq(midi);
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(freq, startTime);
      o2.frequency.setValueAtTime(freq * 2.756, startTime);
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      g1.gain.setValueAtTime(0.0001, startTime);
      g1.gain.linearRampToValueAtTime(vel, startTime + 0.003);
      g1.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.15);
      g2.gain.setValueAtTime(vel * 0.25, startTime);
      g2.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);
      o1.connect(g1); o2.connect(g2);
      connectWithPan(g1, pan); connectWithPan(g2, pan);
      o1.start(startTime); o2.start(startTime);
      o1.stop(startTime + 1.2); o2.stop(startTime + 0.25);
    }

    // Warm Rhodes Electric Piano (optional cassette tape wobble for Lo-Fi!)
    function playRhodes(midi, startTime, len, vel = 0.11, pan = 0, wobble = false) {
      const freq = midiToFreq(midi);
      const osc = ctx.createOscillator();
      const tine = ctx.createOscillator();
      osc.type = 'sine';
      tine.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      tine.frequency.setValueAtTime(freq * 2, startTime);
      if (wobble) {
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.value = 2.6;
        lfoGain.gain.value = freq * 0.0065;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(startTime);
        lfo.stop(startTime + len + 0.05);
      }
      const g = ctx.createGain();
      const gTine = ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(vel, startTime + 0.018);
      g.gain.exponentialRampToValueAtTime(vel * 0.45, startTime + Math.min(0.5, len * 0.55));
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + len);
      gTine.gain.setValueAtTime(vel * 0.14, startTime);
      gTine.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.12);
      osc.connect(g); tine.connect(gTine);
      connectWithPan(g, pan); connectWithPan(gTine, pan);
      osc.start(startTime); tine.start(startTime);
      osc.stop(startTime + len + 0.04); tine.stop(startTime + 0.15);
    }

    // Jazz Warm Muted Reed / Soft Sax Lead
    function playJazzLead(midi, startTime, len, vel = 0.11, pan = 0.15) {
      const freq = midiToFreq(midi);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.985, startTime);
      osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.06);
      const vib = ctx.createOscillator();
      const vibG = ctx.createGain();
      vib.frequency.value = 5.2;
      vibG.gain.value = freq * 0.007;
      vib.connect(vibG); vibG.connect(osc.frequency);

      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = Math.min(1800, freq * 2.2);
      flt.Q.value = 1.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(vel, startTime + 0.07);
      g.gain.setValueAtTime(vel * 0.85, startTime + Math.max(0.1, len - 0.12));
      g.gain.linearRampToValueAtTime(0.0001, startTime + len);

      osc.connect(flt); flt.connect(g);
      connectWithPan(g, pan);
      osc.start(startTime); vib.start(startTime);
      osc.stop(startTime + len + 0.05); vib.stop(startTime + len + 0.05);
    }

    // Basses (Upright Walking / Funky Pop / Deep Lo-Fi Sub)
    function playBass(midi, startTime, len, vel = 0.25, style = 'upright') {
      const freq = midiToFreq(midi);
      const osc = ctx.createOscillator();
      osc.type = style === 'funk' ? 'sawtooth' : (style === 'sub' ? 'sine' : 'triangle');
      osc.frequency.setValueAtTime(freq, startTime);
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(style === 'funk' ? 950 : (style === 'sub' ? 180 : 420), startTime);
      if (style === 'funk') flt.frequency.exponentialRampToValueAtTime(260, startTime + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(vel, startTime + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + len);
      osc.connect(flt); flt.connect(g); g.connect(toneFilter);
      osc.start(startTime); osc.stop(startTime + len + 0.03);
    }

    // Genre-Specific Drums & Percussion
    function playKick(startTime, vel = 0.24, pitchStart = 120, pitchEnd = 42, decay = 0.16) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitchStart, startTime);
      osc.frequency.exponentialRampToValueAtTime(pitchEnd, startTime + 0.075);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel, startTime);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);
      osc.connect(g); g.connect(toneFilter);
      osc.start(startTime); osc.stop(startTime + decay + 0.03);
    }

    function playClapOrSnare(startTime, vel = 0.12, type = 'clap') {
      const bursts = type === 'clap' ? [0, 0.011, 0.022] : [0];
      bursts.forEach((off, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = shortNoiseBuf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = type === 'clap' ? 1650 : (type === 'lofi' ? 1150 : 3200);
        flt.Q.value = type === 'clap' ? 1.8 : 0.9;
        const g = ctx.createGain();
        const durBurst = type === 'clap' && idx < 2 ? 0.025 : (type === 'lofi' ? 0.13 : 0.09);
        g.gain.setValueAtTime(vel, startTime + off);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + off + durBurst);
        src.connect(flt); flt.connect(g); g.connect(toneFilter);
        src.start(startTime + off);
      });
    }

    function playRideOrHat(startTime, vel = 0.04, freq = 6800, decay = 0.06, pan = 0.25) {
      const src = ctx.createBufferSource();
      src.buffer = shortNoiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel, startTime);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);
      src.connect(hp); hp.connect(g);
      connectWithPan(g, pan);
      src.start(startTime);
    }

    function playWoodblock(startTime, midi = 81, vel = 0.14, pan = -0.2) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), startTime);
      osc.frequency.exponentialRampToValueAtTime(midiToFreq(midi - 3), startTime + 0.035);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel, startTime);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);
      osc.connect(g);
      connectWithPan(g, pan);
      osc.start(startTime); osc.stop(startTime + 0.07);
    }

    const beatSec = 60 / mood.bpm;

    // ═══════════════════════════════════════════════════════════
    // GENRE 1: ACOUSTIC WARM — Pure Fingerpicked Guitar + Warm Cello (NO DRUMS!)
    // ═══════════════════════════════════════════════════════════
    if (mood.style === 'acoustic') {
      const barSec = beatSec * 3; // Warm 3/4 waltz-folk feel!
      const chords = [
        [50, 57, 62, 66, 69], // D major
        [49, 57, 61, 64, 69], // A/C#
        [47, 54, 59, 62, 66], // Bm7
        [43, 50, 55, 59, 66]  // Gmaj7
      ];
      const leadNotes = [
        [74, 73, 71], [69, 66, 69], [71, 74, 73], [71, 69, 66]
      ];
      const totalBars = Math.ceil(dur / barSec);
      for (let bar = 0; bar < totalBars; bar++) {
        const bs = bar * barSec;
        if (bs >= dur) break;
        const ch = chords[bar % chords.length];
        // Warm bowed cello sustaining root & fifth
        playWarmStrings(ch[0], bs, barSec * 1.02, 0.08, -0.35);
        playWarmStrings(ch[1], bs, barSec * 1.02, 0.045, 0.35);

        // Authentic 6-eighth-note acoustic guitar fingerpicking pattern (p-i-m-a-m-i)
        const pattern = [0, 1, 2, 4, 3, 2];
        pattern.forEach((ci, step) => {
          const t = bs + step * (beatSec / 2);
          if (t < dur) {
            playPluckedString(ch[ci], t, beatSec * 1.9, step === 0 ? 0.26 : 0.17, 0.9965, 0.35, step % 2 === 0 ? -0.25 : 0.25);
          }
        });
        // Gentle lyrical upper guitar melody
        const lBar = leadNotes[bar % leadNotes.length];
        lBar.forEach((n, bi) => {
          const t = bs + bi * beatSec;
          if (t < dur && (bi !== 1 || bar % 2 === 0)) {
            playPluckedString(n, t, beatSec * 1.5, 0.15, 0.996, 0.45, 0.18);
          }
        });
      }
    }

    // ═══════════════════════════════════════════════════════════
    // GENRE 2: BRIGHT COOKING POP — Fast 124 BPM Marimba + Funk Bass + Claps!
    // ═══════════════════════════════════════════════════════════
    else if (mood.style === 'marimba') {
      const barSec = beatSec * 4;
      const chords = [
        [60, 64, 67], // C
        [55, 59, 62], // G
        [57, 60, 64], // Am
        [53, 57, 60]  // F
      ];
      const riff = [
        [72, null, 76, 79, null, 76, 74, 72],
        [71, null, 74, 79, null, 76, 74, null],
        [72, null, 76, 81, null, 79, 76, 72],
        [74, 76, 77, null, 76, 74, 72, null]
      ];
      const totalBars = Math.ceil(dur / barSec);
      for (let bar = 0; bar < totalBars; bar++) {
        const bs = bar * barSec;
        if (bs >= dur) break;
        const ch = chords[bar % chords.length];
        const root = ch[0] - 12;

        // Off-beat bouncy staccato piano chops
        [0.5, 1.5, 2.5, 3.5].forEach(bOff => {
          const t = bs + bOff * beatSec;
          if (t < dur) {
            ch.forEach((n, i) => playRhodes(n, t, beatSec * 0.32, 0.065, (i - 1) * 0.3, false));
          }
        });

        // Octave-jumping funky pop bassline
        [
          [0, root, 0.4], [0.75, root + 12, 0.25], [1.5, root, 0.35],
          [2, root + 7, 0.4], [2.75, root + 12, 0.25], [3.5, root + 5, 0.35]
        ].forEach(([bOff, n, l]) => {
          const t = bs + bOff * beatSec;
          if (t < dur) playBass(n, t, beatSec * l, 0.23, 'funk');
        });

        // Catchy syncopated wooden marimba melody
        const barRiff = riff[bar % riff.length];
        barRiff.forEach((n, idx) => {
          const t = bs + idx * (beatSec / 2);
          if (n && t < dur) playMarimba(n, t, idx % 2 === 0 ? 0.26 : 0.2, (idx % 2 === 0 ? -0.22 : 0.22));
        });

        // Upbeat cooking-show pop drums (kick + crisp handclap on 2 & 4 + 8th hi-hat)
        [0, 1.5, 2].forEach(bOff => {
          if (bs + bOff * beatSec < dur) playKick(bs + bOff * beatSec, 0.25, 135, 48, 0.14);
        });
        [1, 3].forEach(bOff => {
          if (bs + bOff * beatSec < dur) playClapOrSnare(bs + bOff * beatSec, 0.14, 'clap');
        });
        for (let s = 0; s < 8; s++) {
          const t = bs + s * (beatSec / 2);
          if (t < dur) playRideOrHat(t, s % 2 === 1 ? 0.045 : 0.025, 7800, 0.04, 0.28);
        }
      }
    }

    // ═══════════════════════════════════════════════════════════
    // GENRE 3: COZY KIDS — Island-Strummed Ukulele + Sparkling Music-Box + Woodblock!
    // ═══════════════════════════════════════════════════════════
    else if (mood.style === 'ukulele') {
      const barSec = beatSec * 4;
      const ukeChords = [
        [67, 71, 74, 79], // G (high re-entrant ukulele voicing!)
        [69, 74, 78, 81], // D
        [67, 71, 76, 79], // Em
        [67, 72, 76, 79]  // C
      ];
      const bassRoots = [43, 50, 40, 48];
      const bells = [
        [79, 83, 86, 83], [81, 86, 85, 81], [83, 86, 88, 86], [84, 83, 81, 79]
      ];
      // Classic cheerful D - D U - U D U ukulele strum timings (in beats)
      const strums = [
        { b: 0, dir: 1, vel: 0.16 },
        { b: 1, dir: 1, vel: 0.14 },
        { b: 1.5, dir: -1, vel: 0.12 },
        { b: 2.5, dir: -1, vel: 0.13 },
        { b: 3, dir: 1, vel: 0.15 },
        { b: 3.5, dir: -1, vel: 0.12 }
      ];
      const totalBars = Math.ceil(dur / barSec);
      for (let bar = 0; bar < totalBars; bar++) {
        const bs = bar * barSec;
        if (bs >= dur) break;
        const ch = ukeChords[bar % ukeChords.length];
        const bRoot = bassRoots[bar % bassRoots.length];

        // Ukulele island strumming
        strums.forEach(st => {
          const t = bs + st.b * beatSec;
          if (t >= dur) return;
          const ordered = st.dir > 0 ? ch : [...ch].reverse();
          ordered.forEach((n, ni) => {
            playPluckedString(n, t + ni * 0.014, beatSec * 0.75, st.vel, 0.992, 0.75, -0.2 + ni * 0.12);
          });
        });

        // Sparkling glockenspiel / music-box kids melody
        const bBar = bells[bar % bells.length];
        bBar.forEach((n, bi) => {
          const t = bs + bi * beatSec;
          if (t < dur) playMusicBox(n, t, 0.14, 0.25);
        });

        // Bouncy pizzicato bass + playful woodblock "tok-tok"
        playBass(bRoot, bs, beatSec * 0.6, 0.18, 'upright');
        playBass(bRoot + 7, bs + beatSec * 2, beatSec * 0.6, 0.16, 'upright');
        if (bs + beatSec < dur) playWoodblock(bs + beatSec, 84, 0.14, -0.25);
        if (bs + beatSec * 3 < dur) playWoodblock(bs + beatSec * 3, 81, 0.14, 0.25);
      }
    }

    // ═══════════════════════════════════════════════════════════
    // GENRE 4: PREMIUM JAZZ — 78 BPM Triplet Swing + Walking Bass + Ride + Muted Sax!
    // ═══════════════════════════════════════════════════════════
    else if (mood.style === 'jazz') {
      const barSec = beatSec * 4;
      const swingOff = beatSec * 0.67; // true jazz triplet swing!
      const chords = [
        [50, 53, 57, 60, 64], // Dm9
        [55, 59, 64, 65, 69], // G13
        [48, 52, 55, 59, 62], // Cmaj9
        [45, 49, 55, 58, 60]  // A7b9
      ];
      const walkBass = [
        [38, 41, 45, 44], // D F A Ab
        [43, 47, 50, 49], // G B D Db
        [36, 40, 43, 46], // C E G Bb
        [45, 43, 41, 40]  // A G F E
      ];
      const saxLicks = [
        [{ b: 0.67, n: 69, l: 1.1 }, { b: 2, n: 72, l: 0.7 }, { b: 2.67, n: 76, l: 1.2 }],
        [{ b: 0, n: 74, l: 1.5 }, { b: 2, n: 71, l: 0.8 }, { b: 3, n: 67, l: 0.9 }],
        [{ b: 0.67, n: 71, l: 1.2 }, { b: 2, n: 74, l: 1.8 }],
        [{ b: 0, n: 73, l: 1.1 }, { b: 1.67, n: 69, l: 1.0 }, { b: 3, n: 64, l: 0.9 }]
      ];
      const totalBars = Math.ceil(dur / barSec);
      for (let bar = 0; bar < totalBars; bar++) {
        const bs = bar * barSec;
        if (bs >= dur) break;
        const ch = chords[bar % chords.length];
        const wb = walkBass[bar % walkBass.length];

        // Jazz piano syncopated swing comping
        [0, 1 + 0.67, 3].forEach((bOff, ci) => {
          const t = bs + bOff * beatSec;
          if (t < dur) {
            ch.forEach((n, ni) => playRhodes(n, t + ni * 0.015, beatSec * (ci === 1 ? 1.1 : 0.85), 0.068, -0.3 + ni * 0.14, false));
          }
        });

        // Walking upright bass on every quarter beat
        wb.forEach((n, bi) => {
          const t = bs + bi * beatSec;
          if (t < dur) playBass(n, t, beatSec * 0.92, 0.28, 'upright');
        });

        // Classic Jazz Ride Cymbal Swing ("Ding, Ding-a, Ding, Ding-a") + Brushed Snare on 2 & 4
        for (let b = 0; b < 4; b++) {
          const bt = bs + b * beatSec;
          if (bt < dur) playRideOrHat(bt, 0.045, 5800, 0.14, 0.35);
          if ((b === 1 || b === 3) && bt + swingOff < dur) {
            playRideOrHat(bt + swingOff, 0.032, 6200, 0.09, 0.35);
            playClapOrSnare(bt, 0.065, 'brush');
          }
        }

        // Smooth Muted Sax Lead floating over the trio
        const lick = saxLicks[bar % saxLicks.length];
        lick.forEach(item => {
          const t = bs + item.b * beatSec;
          if (t < dur) playJazzLead(item.n, t, beatSec * item.l, 0.1, 0.15);
        });
      }
    }

    // ═══════════════════════════════════════════════════════════
    // GENRE 5: VLOG LO-FI — 84 BPM Boom-Bap Beat + Vinyl Crackle + Tape-Wobble Rhodes!
    // ═══════════════════════════════════════════════════════════
    else {
      const barSec = beatSec * 4;
      // Subtle warm vinyl crackle bed across the whole track
      const vinylBuf = ctx.createBuffer(2, sampleRate * dur, sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const vd = vinylBuf.getChannelData(ch);
        for (let i = 0; i < vd.length; i++) {
          const hiss = (Math.random() * 2 - 1) * 0.008;
          const pop = Math.random() < 0.00018 ? (Math.random() * 2 - 1) * 0.16 : 0;
          vd[i] = hiss + pop;
        }
      }
      const vinylSrc = ctx.createBufferSource();
      vinylSrc.buffer = vinylBuf;
      const vinylFlt = ctx.createBiquadFilter();
      vinylFlt.type = 'bandpass';
      vinylFlt.frequency.value = 1800;
      const vinylG = ctx.createGain();
      vinylG.gain.value = 0.45;
      vinylSrc.connect(vinylFlt); vinylFlt.connect(vinylG); vinylG.connect(masterGain);
      vinylSrc.start(0);

      const chords = [
        [51, 55, 58, 62, 65], // Ebmaj9
        [48, 51, 55, 58, 62], // Cm9
        [53, 56, 60, 63, 67], // Fm9
        [46, 50, 56, 60, 62]  // Bb13
      ];
      const subRoots = [39, 36, 41, 34];
      const lofiGuitar = [
        [{ b: 1.5, n: 70 }, { b: 2.25, n: 74 }, { b: 3, n: 75 }],
        [{ b: 1.5, n: 72 }, { b: 2.5, n: 70 }, { b: 3.25, n: 67 }],
        [{ b: 1, n: 72 }, { b: 2.25, n: 75 }, { b: 3, n: 72 }],
        [{ b: 1.5, n: 70 }, { b: 2.75, n: 65 }, { b: 3.5, n: 68 }]
      ];
      const totalBars = Math.ceil(dur / barSec);
      for (let bar = 0; bar < totalBars; bar++) {
        const bs = bar * barSec;
        if (bs >= dur) break;
        const ch = chords[bar % chords.length];
        const sub = subRoots[bar % subRoots.length];

        // Tape-wobble warm dreamy Rhodes chords
        ch.forEach((n, ni) => {
          playRhodes(n, bs + ni * 0.032, barSec * 0.96, 0.085, (ni - 2) * 0.18, true);
        });

        // Deep warm sub-bass sustaining low end
        playBass(sub, bs, barSec * 0.9, 0.34, 'sub');

        // Chill Boom-Bap hip-hop beat (deep lazy kick + dusty lo-fi snare on 2 & 4)
        [0, 1.75, 2.5].forEach(bOff => {
          if (bs + bOff * beatSec < dur) playKick(bs + bOff * beatSec, 0.32, 95, 36, 0.24);
        });
        [1, 3].forEach(bOff => {
          if (bs + bOff * beatSec < dur) playClapOrSnare(bs + bOff * beatSec, 0.14, 'lofi');
        });
        for (let s = 0; s < 8; s++) {
          const swingDelay = s % 2 === 1 ? 0.035 : 0;
          const t = bs + s * (beatSec / 2) + swingDelay;
          if (t < dur) playRideOrHat(t, s % 2 === 1 ? 0.025 : 0.038, 5000, 0.055, -0.2);
        }

        // Laid-back clean muted guitar licks
        const gBar = lofiGuitar[bar % lofiGuitar.length];
        gBar.forEach(item => {
          const t = bs + item.b * beatSec;
          if (t < dur) playPluckedString(item.n, t, beatSec * 1.1, 0.14, 0.992, 0.25, 0.32);
        });
      }
    }

    const rendered = await ctx.startRendering();
    const blob = audioBufferToWavBlob(rendered);
    const url = URL.createObjectURL(blob);
    const entry = { blob, url, duration: rendered.duration, isAi: false, moodId: mood.id, label: mood.label };
    proceduralBgmCache.set(cacheKey, entry);
    return entry;
  }

  async function ensureBgmTrack(durationSec) {
    const moodId = resolveEffectiveBgmMood();
    if (moodId === 'none') return null;
    const aiTrack = getActiveAiBgm(moodId);
    if (aiTrack) return aiTrack;
    return await renderProceduralBgmTrack(moodId, durationSec);
  }

  async function generateAiBgmWithLyria() {
    if (isGeneratingBgm) return;
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    if (!apiKey) {
      showToast('AI 맞춤 BGM 작곡(Lyria)을 사용하려면 좌측 [Gemini API 키 설정]에 키를 입력해 주세요. (기본 내장 오리지널 BGM은 키 없이도 무료로 바로 사용 가능합니다!)');
      const apiBtn = document.getElementById('sidebar-api-btn');
      if (apiBtn) apiBtn.click();
      return;
    }

    const moodId = resolveEffectiveBgmMood();
    if (moodId === 'none') {
      state.bgmMood = 'auto';
      renderTopSettings();
    }
    const targetMoodId = resolveEffectiveBgmMood();
    const mood = BGM_MOODS[targetMoodId] || BGM_MOODS.acoustic_warm;
    const subject = getActiveBgmSubject();

    isGeneratingBgm = true;
    stopBgmPreview();
    const labelEl = $('#gen-ai-bgm-label');
    if (labelEl) labelEl.textContent = 'AI BGM 작곡 중…';
    updateBgmStatusUI(`"${subject}" 컨셉에 맞춘 저작권 무료 AI BGM을 작곡하고 있습니다…`);

    const prompt = `Background music for a Korean short-form video featuring "${subject}". ${mood.lyriaPrompt}`;

    try {
      let blob = null;
      const errs = [];
      for (const model of ['lyria-3-clip-preview', 'lyria-3.5']) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ model, input: prompt })
            }
          );
          if (!res.ok) {
            errs.push(`${model}: HTTP ${res.status}`);
            continue;
          }
          const data = await res.json();
          blob = decodeAudioBlobFromGeminiResponse(data);
          if (blob && blob.size > 500) break;
        } catch (err) {
          errs.push(`${model}: ${err.message}`);
        }
      }

      if (!blob) {
        throw new Error(errs.join(' / ') || 'Lyria 응답에 오디오 없음');
      }

      const { url, duration } = await measureAudioBlobDuration(blob);
      const entry = {
        blob,
        url,
        duration: duration || 30,
        isAi: true,
        moodId: targetMoodId,
        label: `AI 맞춤 작곡 (${mood.label})`
      };
      const bgmCacheKey = `${targetMoodId}::${subject}`;
      aiBgmCache.set(bgmCacheKey, entry);
      if (window.RuahWorkCache) {
        const activeProdKey = state.sourceMode === 'topic' ? (state.topic?.title || '') : (state.product?.productName || '');
        window.RuahWorkCache.saveMedia(`bgm::${bgmCacheKey}`, blob, {
          cacheKey: bgmCacheKey,
          duration: entry.duration,
          isAi: true,
          moodId: targetMoodId,
          label: entry.label,
          productKey: activeProdKey
        });
      }
      updateBgmStatusUI();
      await startBgmPreview();
      showToast(`"${subject}" 맞춤 저작권 무료 AI BGM 작곡을 완료했습니다!`);
    } catch (err) {
      updateBgmStatusUI();
      showToast(`AI 작곡(Lyria) 호출이 제한되어 내장 오리지널 스튜디오 BGM(저작권 100% 무료)을 사용합니다. (${err.message.slice(0, 70)})`);
      await startBgmPreview();
    } finally {
      isGeneratingBgm = false;
      if (labelEl) labelEl.textContent = 'AI 맞춤 BGM 작곡';
      updateBgmStatusUI();
    }
  }

  function stopBgmPlayback() {
    if (bgmPreviewTimer) {
      clearTimeout(bgmPreviewTimer);
      bgmPreviewTimer = null;
    }
    if (activeBgmAudioEl) {
      try {
        activeBgmAudioEl.pause();
        activeBgmAudioEl.currentTime = 0;
      } catch {
        // ignore
      }
      activeBgmAudioEl = null;
    }
    if (isPreviewingBgm) {
      isPreviewingBgm = false;
      const lbl = $('#preview-bgm-label');
      if (lbl) lbl.textContent = 'BGM 미리듣기';
    }
  }

  function stopBgmPreview() {
    stopBgmPlayback();
  }

  function getEffectiveBgmGain(isVoiceSpeaking = false) {
    const base = Math.max(0.05, Math.min(0.65, (Number(state.bgmVolume) || 24) / 100));
    // Balanced broadcast bed underneath uniform -16 dBFS voice:
    // Audible & warm (11%~25% following slider) while keeping every announcer voice crisp & dominant!
    return isVoiceSpeaking ? Math.min(0.25, Math.max(0.09, base * 0.44)) : Math.min(0.46, base * 0.76);
  }

  async function startBgmForPlayback(offsetSec = 0) {
    stopBgmPlayback();
    const moodId = resolveEffectiveBgmMood();
    if (moodId === 'none') return;
    try {
      const track = await ensureBgmTrack(Math.max(15, getTotalDuration()));
      if (!track || !track.url || !isPlaying) return;
      const audio = new Audio(track.url);
      audio.loop = true;
      audio.volume = getEffectiveBgmGain(resolveEffectiveVoice() !== 'mute');
      if (offsetSec > 0 && track.duration > 0) {
        audio.currentTime = offsetSec % track.duration;
      }
      activeBgmAudioEl = audio;
      audio.play().catch(() => {});
    } catch {
      // ignore
    }
  }

  async function startBgmPreview() {
    if (isPreviewingBgm) {
      stopBgmPreview();
      return;
    }
    const moodId = resolveEffectiveBgmMood();
    if (moodId === 'none') {
      showToast('배경음악 없음 상태입니다. 원하는 BGM 분위기를 선택해 주세요.');
      return;
    }
    stopPlayback();
    const lbl = $('#preview-bgm-label');
    if (lbl) lbl.textContent = 'BGM 준비 중…';
    try {
      const track = await ensureBgmTrack(12);
      if (!track || !track.url) return;
      const audio = new Audio(track.url);
      audio.volume = Math.min(0.65, Math.max(0.18, (Number(state.bgmVolume) || 24) / 100 * 1.35));
      activeBgmAudioEl = audio;
      isPreviewingBgm = true;
      if (lbl) lbl.textContent = 'BGM 정지';
      audio.onended = () => stopBgmPreview();
      await audio.play();
      bgmPreviewTimer = setTimeout(() => stopBgmPreview(), 8000);
    } catch (err) {
      stopBgmPreview();
      showToast(`BGM 미리듣기 오류: ${err.message}`);
    }
  }

  function updateBgmStatusUI(customMsg = '') {
    const rec = detectRecommendedBgmMood();
    const effMood = resolveEffectiveBgmMood();
    const badge = $('#bgm-match-badge');
    const statusEl = $('#bgm-status-text');
    const previewBtn = $('#preview-bgm-btn');
    const aiBtn = $('#gen-ai-bgm-btn');
    const volInput = $('#bgm-volume');
    const volLabel = $('#bgm-volume-label');

    if (volInput) volInput.value = String(state.bgmVolume ?? 24);
    if (volLabel) volLabel.textContent = `${state.bgmVolume ?? 24}%`;
    if (previewBtn) previewBtn.disabled = isGeneratingBgm || effMood === 'none';
    if (aiBtn) aiBtn.disabled = isGeneratingBgm;

    if (badge) {
      if (effMood === 'none') {
        badge.textContent = 'BGM 꺼짐';
        badge.className = 'px-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm';
      } else if (getActiveAiBgm(effMood)) {
        badge.textContent = `AI 맞춤 작곡 · ${BGM_MOODS[effMood]?.label || ''}`;
        badge.className = 'px-sm py-0.5 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-sm';
      } else if (state.bgmMood === 'auto') {
        badge.textContent = `자동 추천: ${BGM_MOODS[rec.mood]?.label || ''}`;
        badge.className = 'px-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm';
      } else {
        badge.textContent = `선택됨 · ${BGM_MOODS[effMood]?.label || ''}`;
        badge.className = 'px-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm';
      }
    }

    if (statusEl) {
      if (customMsg) {
        statusEl.textContent = customMsg;
      } else if (effMood === 'none') {
        statusEl.textContent = '배경음악 없이 AI 성우 음성 및 자막만으로 렌더링합니다.';
      } else if (getActiveAiBgm(effMood)) {
        statusEl.textContent = 'AI 맞춤 작곡 BGM 적용됨 · 성우 음성 재생 시 자동 볼륨 조절(덕킹)';
      } else if (state.bgmMood === 'auto') {
        statusEl.textContent = `${rec.reason} 자동 매칭 · 저작권 100% 무료 오리지널 BGM`;
      } else {
        statusEl.textContent = '오리지널 자체 합성 BGM · 유튜브·릴스·클립 저작권 걱정 없음';
      }
    }
  }

  /* ── Playback Engine ─────────────────────────────────────── */
  function stopPlayback() {
    isPlaying = false;
    if (playRafId) cancelAnimationFrame(playRafId);
    playRafId = null;
    lastSpokenScene = -1;
    stopSpeech();
    stopBgmPlayback();
    $('#player-play-icon').textContent = 'play_arrow';
    $('#player-img').style.transform = 'scale(1)';
  }

  async function startPlayback() {
    const totalBefore = getTotalDuration();
    if (totalBefore <= 0) return;

    stopBgmPreview();

    const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
    const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    const effVoice = resolveEffectiveVoice();
    if ((orKey || apiKey) && effVoice !== 'mute') {
      const missingAny = state.scenes.some(sc => !getCachedSceneAudio(effVoice, sc.caption));
      if (missingAny && !isGeneratingVoice) {
        isGeneratingVoice = true;
        $('#player-play-icon').textContent = 'hourglass_top';
        updateVoiceStatusUI();
        try {
          await ensureAllScenesAudio(false);
        } catch (err) {
          showToast(`AI 음성 생성 오류로 기본 음성으로 재생합니다: ${err.message}`);
        } finally {
          isGeneratingVoice = false;
          const labelEl = $('#gen-all-voice-label');
          if (labelEl) labelEl.textContent = '전 컷 AI 음성 생성';
          updateVoiceStatusUI();
        }
      }
    }

    const total = getTotalDuration();
    isPlaying = true;
    $('#player-play-icon').textContent = 'pause';
    const ranges = getSceneRanges();
    if (currentElapsed >= total - 0.1) {
      currentElapsed = 0;
      activeSceneIdx = 0;
    }
    playStartTime = performance.now() - currentElapsed * 1000;
    lastSpokenScene = -1;

    // Start concept-matched royalty-free BGM synced with preview playback
    startBgmForPlayback(currentElapsed);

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

    $('#ai-voice').value = normalizeVoiceId(state.voice);
    if ($('#bgm-mood')) $('#bgm-mood').value = normalizeBgmMood(state.bgmMood);
    $('#player-mute-icon').textContent = state.voice === 'mute' ? 'volume_off' : 'volume_up';
    const isDrama = state.videoStyle === 'drama';
    $('#total-duration-label').textContent = isDrama
      ? `총 ${getTotalDuration().toFixed(1)}초 · 🎬 드라마 실사 (6초×4컷)`
      : `총 ${getTotalDuration().toFixed(1)}초`;

    // Video production style UI (Drama Live-Action vs Slideshow)
    const styleBadge = $('#video-style-badge');
    if (styleBadge) {
      styleBadge.textContent = isDrama ? '🎬 풀 실사 드라마 (6초×4컷 · 24초)' : '📸 기존 슬라이드형';
      styleBadge.className = isDrama
        ? 'px-sm py-0.5 rounded-full bg-light-primary text-light-on-primary font-label text-label-sm'
        : 'px-sm py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm';
    }
    document.querySelectorAll('.video-style-btn').forEach(btn => {
      const active = btn.dataset.videoStyle === (isDrama ? 'drama' : 'slideshow');
      btn.classList.toggle('border-2', active);
      btn.classList.toggle('border-light-primary', active);
      btn.classList.toggle('bg-light-surface-container', active);
      btn.classList.toggle('border', !active);
      btn.classList.toggle('border-light-outline-variant', !active);
      btn.classList.toggle('bg-light-surface-container-lowest', !active);
    });
    const dramaPanel = $('#dramaDirectorPanel');
    if (dramaPanel) dramaPanel.classList.toggle('hidden', !isDrama);
    if ($('#drama-theme')) $('#drama-theme').value = normalizeDramaTheme(state.dramaTheme);
    if ($('#drama-character-sheet') && document.activeElement !== $('#drama-character-sheet')) {
      const themeDef = DRAMA_THEMES[resolveEffectiveDramaTheme()] || DRAMA_THEMES.healing_home;
      $('#drama-character-sheet').value = state.characterSheet || themeDef.characterSheet;
    }

    updateVoiceStatusUI();
    updateBgmStatusUI();

    document.querySelectorAll('.dur-chip').forEach(chip => {
      const active = !isDrama && Number(chip.dataset.dur) === Number(state.duration);
      chip.disabled = isDrama;
      chip.classList.toggle('opacity-50', isDrama);
      chip.classList.toggle('bg-light-primary', active);
      chip.classList.toggle('text-light-on-primary', active);
      chip.classList.toggle('bg-light-surface-container-low', !active);
      chip.classList.toggle('text-light-on-surface-variant', !active);
      chip.classList.toggle('border', !active);
      chip.classList.toggle('border-light-outline-variant', !active);
    });

    const curComm = state.commissionType === 'dephos' ? 'dephos' : 'babsang';
    document.querySelectorAll('.commission-chip').forEach(chip => {
      const active = chip.dataset.commission === curComm;
      chip.classList.toggle('bg-light-primary', active);
      chip.classList.toggle('text-light-on-primary', active);
      chip.classList.toggle('bg-light-surface-container-lowest', !active);
      chip.classList.toggle('text-light-on-surface-variant', !active);
      chip.classList.toggle('border', !active);
      chip.classList.toggle('border-light-outline-variant', !active);
    });
    const commBadge = $('#commission-badge');
    if (commBadge) {
      commBadge.textContent = curComm === 'dephos' ? '외부 제휴 (De Phos · 수수료 수령)' : '밥상충전소 자사 상품 (기본)';
    }

    const ctaEl = $('#player-cta');
    if (ctaEl) {
      if (isTopic) {
        ctaEl.textContent = (state.topic?.cta || '저장해두고 주말에 가보세요 · 밥상충전소').trim();
      } else {
        const cleanShortName = (state.product.productName || '').replace(/\[[^\]]*\]/g, '').trim().slice(0, 18);
        const shortPrice = (state.product.productPrice || '').split('(')[0].trim();
        ctaEl.textContent = `밥상충전소 · ${cleanShortName}${shortPrice ? ` ${shortPrice}` : ''}`;
      }
    }
  }

  function renderScenes() {
    const list = $('#sceneList');
    const ranges = getSceneRanges();
    const imgs = getActiveImages();
    enforceUniqueSceneImages(state.scenes, imgs);

    const missingIndices = state.scenes
      .map((sc, i) => (sc.imgIdx < 0 || !imgs[sc.imgIdx] ? i : -1))
      .filter(i => i >= 0);

    const divBanner = $('#sceneDiversityBanner');
    const divText = $('#sceneDiversityText');
    if (divBanner && divText) {
      if (missingIndices.length > 0) {
        divBanner.classList.remove('hidden');
        divText.textContent = `동일 이미지 중복 방지를 위해 고유 이미지가 없는 ${missingIndices.map(i => `씬 ${i + 1}`).join(', ')}은 비워 두었습니다. 사진을 추가하거나 부족한 ${missingIndices.length}컷만 AI로 생성해 보세요.`;
      } else {
        divBanner.classList.add('hidden');
      }
    }

    // Track which scene currently owns each image index so dropdowns show usage & auto-swap cleanly
    const ownerByImgIdx = new Map();
    state.scenes.forEach((sc, sIdx) => {
      if (sc.imgIdx >= 0) ownerByImgIdx.set(sc.imgIdx, sIdx);
    });

    const effVoice = resolveEffectiveVoice();
    list.innerHTML = state.scenes.map((sc, idx) => {
      const range = ranges[idx];
      const img = getSceneImage(sc);
      const isActive = idx === activeSceneIdx;
      const cachedAudio = effVoice !== 'mute' ? getCachedSceneAudio(effVoice, sc.caption) : null;
      const recMin = Math.round((sc.duration || 6) * 5.0);
      const recMax = Math.round((sc.duration || 6) * 6.8);
      const curLen = (sc.caption || '').trim().length;
      return `
        <div data-scene-card="${idx}" class="scene-card p-md rounded transition-colors duration-state-change flex flex-col sm:flex-row sm:items-center gap-md cursor-pointer ${isActive ? 'bg-light-surface-container border-2 border-light-primary' : 'bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary'}">
          ${img.missing
            ? `<div class="w-14 h-14 rounded-sm shrink-0 border border-dashed border-light-warning bg-light-warning-container/40 flex flex-col items-center justify-center text-light-on-warning-container text-center p-1">
                 <span class="material-symbols-outlined text-title-md" aria-hidden="true">add_photo_alternate</span>
                 <span class="font-label text-[9px] leading-tight">고유컷 필요</span>
               </div>`
            : `<img src="${safeText(img.src)}" alt="씬 ${idx + 1} 썸네일" class="w-14 h-14 rounded-sm object-cover shrink-0 border border-light-outline-variant">`}
          <div class="flex flex-col gap-xs min-w-0 flex-1">
            <div class="flex flex-wrap items-center justify-between gap-xs">
              <div class="flex items-center gap-sm flex-wrap">
                <span class="font-mono text-mono-md text-light-primary tabular-nums">SCENE 0${idx + 1} · ${fmtSec(range.start)}–${fmtSec(range.end)}</span>
                <span class="px-sm py-0.5 rounded-full font-label text-label-sm ${sc.badgeClass}">${safeText(sc.role)}</span>
                ${img.missing
                  ? `<span class="px-sm py-0.5 rounded-full font-label text-label-sm bg-light-warning-container text-light-on-warning-container">중복 방지 · 새 이미지 필요</span>`
                  : ''}
                ${state.voice !== 'mute' ? `
                  <button type="button" data-scene-speak="${idx}" title="이 컷만 AI 성우로 들어보기" class="inline-flex items-center gap-1 px-sm py-0.5 rounded-full font-label text-label-sm ${cachedAudio ? 'bg-light-success-container text-light-on-success-container' : 'bg-light-surface-container-lowest text-light-secondary border border-light-outline-variant hover:border-light-secondary'}">
                    <span class="material-symbols-outlined text-label-md" aria-hidden="true">volume_up</span>
                    <span>${cachedAudio ? `AI 음성 ${cachedAudio.duration ? `${cachedAudio.duration.toFixed(1)}초` : '준비됨'}` : '음성 듣기'}</span>
                  </button>` : ''}
              </div>
              <div class="flex items-center gap-xs flex-wrap">
                ${imgs.length > 0 ? `
                  <select data-scene-img="${idx}" aria-label="씬 ${idx + 1} 이미지 선택" class="text-label-sm font-label rounded bg-light-surface-container-lowest border border-light-outline-variant py-0.5 pl-sm pr-6 text-light-on-surface-variant focus:border-light-primary focus:ring-0">
                    ${img.missing ? `<option value="-1" selected>고유 이미지 선택 필요</option>` : ''}
                    ${imgs.map((im, i) => {
                      const usedBy = ownerByImgIdx.has(i) ? ownerByImgIdx.get(i) : -1;
                      const usedHint = usedBy >= 0 && usedBy !== idx ? ` (씬 ${usedBy + 1} 사용중·맞교환)` : '';
                      return `<option value="${i}" ${sc.imgIdx === i ? 'selected' : ''}>이미지 ${i + 1}: ${safeText((im.name || '').slice(0, 10))}${usedHint}</option>`;
                    }).join('')}
                  </select>` : ''}
                <button type="button" data-scene-gen-img="${idx}" title="이 컷만 다른 구도의 새 9:16 AI 이미지로 생성" class="inline-flex items-center gap-1 px-sm py-0.5 rounded bg-light-surface-container-lowest text-light-secondary border border-light-outline-variant hover:border-light-secondary font-label text-label-sm">
                  <span class="material-symbols-outlined text-label-md" aria-hidden="true">auto_awesome</span>
                  <span>${img.missing ? '이 컷 AI 생성' : '다른 장면 생성'}</span>
                </button>
              </div>
            </div>
            <textarea rows="2" data-scene-caption="${idx}" aria-label="씬 ${idx + 1} 자막" class="w-full px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md leading-snug resize-y focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary">${safeText(sc.caption)}</textarea>
            <div class="flex items-center justify-between text-[11px] font-label text-light-on-surface-variant">
              <span>${sc.duration}초 권장 분량: ${recMin}~${recMax}자</span>
              <span class="${curLen < recMin ? 'text-light-tertiary font-bold' : 'text-light-primary'}">현재 ${curLen}자</span>
            </div>
            ${state.videoStyle === 'drama' ? `
              <div class="mt-1 pt-1.5 border-t border-light-outline-variant/60 flex flex-col gap-1">
                <label class="font-label text-[11px] text-light-primary">🎬 실사 연출 · 카메라 지시 (Gemini Omni 1.2 Flash 6초 컷)</label>
                <textarea rows="2" data-scene-visual="${idx}" aria-label="씬 ${idx + 1} 영상 연출 지시" class="w-full px-sm py-xs rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant font-body text-[12px] leading-snug resize-y focus:outline-none focus:border-light-primary">${safeText(sc.visualAction || '')}</textarea>
                <input type="text" data-scene-sound="${idx}" value="${safeText(sc.soundCue || '')}" placeholder="🔊 현장음·효과음·분위기 (예: 지글지글 요리 소리, 잔잔한 피아노)" aria-label="씬 ${idx + 1} 현장음" class="w-full px-sm py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant font-body text-[11px] focus:outline-none focus:border-light-primary">
              </div>` : ''}
          </div>
        </div>`;
    }).join('');

    list.querySelectorAll('[data-scene-speak]').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        const idx = Number(btn.dataset.sceneSpeak);
        activeSceneIdx = idx;
        highlightActiveScene();
        syncPlayerToActiveScene();
        await previewSelectedVoice(state.scenes[idx]?.caption || '');
      });
    });

    list.querySelectorAll('[data-scene-gen-img]').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        const idx = Number(btn.dataset.sceneGenImg);
        activeSceneIdx = idx;
        highlightActiveScene();
        await generateShortsVerticalPhotos([idx]);
      });
    });

    list.querySelectorAll('[data-scene-card]').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('button') || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') {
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

    list.querySelectorAll('[data-scene-visual]').forEach(input => {
      input.addEventListener('input', () => {
        const idx = Number(input.dataset.sceneVisual);
        state.scenes[idx].visualAction = input.value;
        saveShortsDraft();
      });
    });

    list.querySelectorAll('[data-scene-sound]').forEach(input => {
      input.addEventListener('input', () => {
        const idx = Number(input.dataset.sceneSound);
        state.scenes[idx].soundCue = input.value;
        saveShortsDraft();
      });
    });

    list.querySelectorAll('[data-scene-img]').forEach(sel => {
      sel.addEventListener('change', () => {
        const idx = Number(sel.dataset.sceneImg);
        const nextImgIdx = Number(sel.value);
        if (nextImgIdx < 0) return;

        const prevImgIdx = state.scenes[idx].imgIdx;
        // Strictly prevent duplicate images across the 4 scenes: auto-swap if another scene uses nextImgIdx!
        const conflictIdx = state.scenes.findIndex((other, sIdx) => sIdx !== idx && other.imgIdx === nextImgIdx);
        state.scenes[idx].imgIdx = nextImgIdx;
        if (conflictIdx >= 0) {
          state.scenes[conflictIdx].imgIdx = prevImgIdx;
          showToast(`중복 방지를 위해 씬 ${idx + 1}과 씬 ${conflictIdx + 1}의 이미지를 서로 맞바꿨습니다.`);
        }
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
    if (img.missing || !img.src) {
      playerImg.classList.add('opacity-0');
      playerImg.dataset.currentSrc = '';
    } else {
      playerImg.classList.remove('opacity-0');
      if (playerImg.dataset.currentSrc !== img.src) {
        playerImg.src = img.src;
        playerImg.dataset.currentSrc = img.src;
      }
    }
    const scale = isPlaying ? (1 + sceneProgress * 0.08) : 1.02;
    playerImg.style.transform = `scale(${scale.toFixed(3)})`;

    $('#player-time').textContent = `${fmtSec(elapsedSec)} / ${fmtSec(total)}`;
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
      ? (state.topic.hashtags || ['밥상충전소매거진'])
      : (state.product.blogHashtags || state.product.keywords || ['밥상충전소']);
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
    const ctaVal = $('#player-cta')?.textContent || '';
    if (ctaVal) lines.push(`하단 CTA: ${ctaVal}`);
    lines.push(`추천 해시태그: ${tags} #릴스 #네이버클립`);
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

      // Ensure all 4 scenes use strictly unique images before rendering!
      enforceUniqueSceneImages(state.scenes, getActiveImages());
      const missingBeforeRender = state.scenes
        .map((sc, i) => (getSceneImage(sc).missing ? i : -1))
        .filter(i => i >= 0);

      const apiKeyForImages = (window.RuahAiRouter?.getOpenRouterKey() || (localStorage.getItem(API_KEY_STORAGE) || '').trim());
      if (missingBeforeRender.length > 0 && apiKeyForImages) {
        progText.textContent = `중복 방지를 위해 부족한 ${missingBeforeRender.length}컷의 9:16 고유 이미지를 AI로 자동 생성 중…`;
        progPct.textContent = '3%';
        progBar.style.width = '3%';
        await generateShortsVerticalPhotos(missingBeforeRender);
      } else if (missingBeforeRender.length > 0) {
        showToast(`고유 이미지가 부족한 ${missingBeforeRender.length}컷은 중복 사진 대신 브랜드 배경 카드로 렌더링됩니다.`);
      }

      const loadedImgs = await Promise.all(state.scenes.map(sc => {
        const im = getSceneImage(sc);
        return im.missing || !im.src ? Promise.resolve(null) : loadSafeCanvasImage(im.src);
      }));
      const usedFallbackBg = loadedImgs.some(im => im === null);

      // Prepare natural AI voice (OpenRouter / Gemini) + concept-matched royalty-free BGM audio tracks!
      const orKeyForVoice = window.RuahAiRouter?.getOpenRouterKey() || '';
      const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
      const hasVoiceKey = Boolean(orKeyForVoice || apiKey);
      const effVoice = resolveEffectiveVoice();
      const activeProf = getActiveVoiceProfile();
      const effBgmMood = resolveEffectiveBgmMood();
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      let audioCtx = null;
      let audioDest = null;
      let decodedAudioBuffers = [];
      let decodedBgmBuffer = null;
      let hasVoiceAudioTrack = false;
      let hasBgmAudioTrack = false;

      if (AudioCtxClass && ((effVoice !== 'mute' && hasVoiceKey) || effBgmMood !== 'none')) {
        audioCtx = new AudioCtxClass();
        if (audioCtx.state === 'suspended') await audioCtx.resume();
        audioDest = audioCtx.createMediaStreamDestination();
      }

      if (effVoice !== 'mute' && hasVoiceKey && audioCtx) {
        progText.textContent = `${activeProf?.label || 'AI 성우'} 음성 합성 및 오디오 트랙 준비 중…`;
        progPct.textContent = '5%';
        progBar.style.width = '5%';
        try {
          const audioEntries = await ensureAllScenesAudio(true);
          if (audioEntries.length) {
            decodedAudioBuffers = await Promise.all(audioEntries.map(async entry => {
              if (!entry || !entry.blob) return null;
              try {
                const ab = await entry.blob.arrayBuffer();
                return await audioCtx.decodeAudioData(ab.slice(0));
              } catch {
                return null;
              }
            }));
            hasVoiceAudioTrack = decodedAudioBuffers.some(Boolean);
          }
        } catch {
          hasVoiceAudioTrack = false;
        }
      }

      const ranges = getSceneRanges();
      const totalSec = getTotalDuration();

      if (effBgmMood !== 'none' && audioCtx) {
        progText.textContent = `${BGM_MOODS[effBgmMood]?.label || '컨셉 맞춤'} 저작권 무료 BGM 합성 중…`;
        progPct.textContent = '10%';
        progBar.style.width = '10%';
        try {
          const bgmTrack = await ensureBgmTrack(totalSec);
          if (bgmTrack && bgmTrack.blob) {
            const ab = await bgmTrack.blob.arrayBuffer();
            decodedBgmBuffer = await audioCtx.decodeAudioData(ab.slice(0));
            hasBgmAudioTrack = Boolean(decodedBgmBuffer);
          }
        } catch {
          hasBgmAudioTrack = false;
        }
      }

      const hasAnyAudioTrack = hasVoiceAudioTrack || hasBgmAudioTrack;
      const mimeCandidates = hasAnyAudioTrack
        ? [
            'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm',
            'video/mp4'
          ]
        : [
            'video/mp4;codecs=avc1.42E01E',
            'video/mp4',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
          ];
      const mimeType = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m)) || '';
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

      const videoStream = canvas.captureStream(24);
      const combinedTracks = [...videoStream.getVideoTracks()];
      if (hasAnyAudioTrack && audioDest) {
        combinedTracks.push(...audioDest.stream.getAudioTracks());
      }
      const stream = new MediaStream(combinedTracks);
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, videoBitsPerSecond: 4000000, audioBitsPerSecond: 128000 } : undefined
      );
      const chunks = [];
      recorder.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };

      const donePromise = new Promise(resolve => { recorder.onstop = resolve; });

      recorder.start();
      const startMs = performance.now();

      // Mix concept-matched BGM (with smooth fade-in/out & automatic voice ducking!) + 4-scene AI voiceover
      if (hasAnyAudioTrack && audioCtx && audioDest) {
        const baseAudioTime = audioCtx.currentTime + 0.05;

        if (hasBgmAudioTrack && decodedBgmBuffer) {
          const bgmSrc = audioCtx.createBufferSource();
          bgmSrc.buffer = decodedBgmBuffer;
          bgmSrc.loop = true;

          const bgmGain = audioCtx.createGain();
          const fullVol = getEffectiveBgmGain(false);
          const duckedVol = getEffectiveBgmGain(true);
          bgmGain.gain.setValueAtTime(0.0001, baseAudioTime);
          bgmGain.gain.linearRampToValueAtTime(hasVoiceAudioTrack ? duckedVol : fullVol, baseAudioTime + 0.5);

          // Gently swell BGM between spoken clips and duck cleanly whenever voice is speaking
          if (hasVoiceAudioTrack) {
            decodedAudioBuffers.forEach((buf, i) => {
              if (!buf || !ranges[i]) return;
              const sStart = baseAudioTime + ranges[i].start;
              const sEnd = Math.min(baseAudioTime + totalSec - 0.8, sStart + buf.duration);
              bgmGain.gain.setTargetAtTime(duckedVol, Math.max(baseAudioTime + 0.05, sStart - 0.08), 0.08);
              if (sEnd > sStart + 0.2 && sEnd < baseAudioTime + totalSec - 1.2) {
                bgmGain.gain.setTargetAtTime(fullVol * 0.9, sEnd + 0.08, 0.14);
              }
            });
          }

          // Smooth fade out at video end
          const fadeStart = Math.max(baseAudioTime + 0.6, baseAudioTime + totalSec - 1.2);
          bgmGain.gain.setValueAtTime(hasVoiceAudioTrack ? duckedVol : fullVol, fadeStart);
          bgmGain.gain.linearRampToValueAtTime(0.0001, baseAudioTime + totalSec);

          bgmSrc.connect(bgmGain);
          bgmGain.connect(audioDest);
          bgmSrc.start(baseAudioTime);
          bgmSrc.stop(baseAudioTime + totalSec + 0.1);
        }

        if (hasVoiceAudioTrack) {
          decodedAudioBuffers.forEach((buf, i) => {
            if (!buf || !ranges[i]) return;
            const voiceSrc = audioCtx.createBufferSource();
            voiceSrc.buffer = buf;
            const voiceGain = audioCtx.createGain();
            // All voices are already Active-RMS leveled to uniform -16 dBFS; keep clean unity gain
            voiceGain.gain.value = 1.02;
            voiceSrc.connect(voiceGain);
            voiceGain.connect(audioDest);
            voiceSrc.start(baseAudioTime + ranges[i].start);
          });
        }
      }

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
            const fallbackBrand = String(state.product?.brand || '밥상충전소').trim();
            const isRuahPick = /루아픽|ruah\s*pick/i.test(fallbackBrand);
            const bgGrad = ctx.createLinearGradient(0, 0, W, H);
            if (isRuahPick) {
              bgGrad.addColorStop(0, '#0F172A');
              bgGrad.addColorStop(0.55, '#1E293B');
              bgGrad.addColorStop(1, '#090D16');
            } else {
              bgGrad.addColorStop(0, '#1E3521');
              bgGrad.addColorStop(0.55, '#335337');
              bgGrad.addColorStop(1, '#0F1A11');
            }
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, W, H);

            ctx.fillStyle = isRuahPick ? 'rgba(56, 189, 248, 0.16)' : 'rgba(196, 234, 196, 0.14)';
            ctx.beginPath();
            ctx.arc(W * 0.5, H * 0.48, 180 + localP * 30, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = isRuahPick ? '#E0F2FE' : '#ECF3EA';
            ctx.font = '700 34px "Noto Sans KR", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(fallbackBrand, W / 2, H * 0.47);

            const prodTitle = String(state.product?.productName || '').trim().slice(0, 26);
            if (prodTitle) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
              ctx.font = '600 24px "Noto Sans KR", sans-serif';
              ctx.fillText(prodTitle, W / 2, H * 0.53);
            }
          }

          // 2. Gradient scrim (stronger top for upper-safe captions, clean middle for product, soft bottom for platform UI)
          const scrim = ctx.createLinearGradient(0, 0, 0, H);
          scrim.addColorStop(0, 'rgba(23, 29, 24, 0.74)');
          scrim.addColorStop(0.34, 'rgba(23, 29, 24, 0.16)');
          scrim.addColorStop(0.72, 'rgba(23, 29, 24, 0.10)');
          scrim.addColorStop(1, 'rgba(23, 29, 24, 0.48)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, 0, W, H);

          // 4-Platform Safe Zone (TikTok / Facebook Reels / Instagram Reels / YouTube Shorts):
          // Top platform bars occupy y: 0~115px; bottom captions occupy y: 940~1280px; right action buttons y: 580~1160px.
          // Placing our progress bar + brand CTA pill + subtitle box in y: 122~380px guarantees ZERO overlap on all 4 channels!

          // 3. Safe-Zone Progress Bars (y = 122, safely below TikTok search bar & Shorts/Reels headers)
          const barGap = 10;
          const barW = (W - 72 - barGap * 3) / 4;
          for (let i = 0; i < 4; i++) {
            const bx = 36 + i * (barW + barGap);
            ctx.fillStyle = 'rgba(255,255,255,0.34)';
            drawRoundedRect(ctx, bx, 122, barW, 6, 3);
            ctx.fill();
            const fillRatio = i < sIdx ? 1 : (i === sIdx ? localP : 0);
            if (fillRatio > 0) {
              ctx.fillStyle = '#ABD0AC';
              drawRoundedRect(ctx, bx, 122, Math.max(6, barW * fillRatio), 6, 3);
              ctx.fill();
            }
          }

          // 4. Upper-Safe Narration Caption Box ONLY (y = 144+, clean without brand pill, clear of all 4 platforms' UI!)
          const capText = String(sc.caption || '').trim();
          const capFontSize = capText.length > 62 ? 24 : capText.length > 42 ? 27 : 30;
          const lineH = Math.round(capFontSize * 1.42);
          ctx.font = `700 ${capFontSize}px "Noto Sans KR", sans-serif`;
          const lines = wrapCanvasText(ctx, capText, W - 120);
          const padY = 20;
          const boxH = Math.max(82, padY * 2 + lines.length * lineH);
          const boxY = 144;
          ctx.fillStyle = 'rgba(20, 26, 21, 0.84)';
          drawRoundedRect(ctx, 36, boxY, W - 72, boxH, 18);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = `700 ${capFontSize}px "Noto Sans KR", sans-serif`;
          ctx.textAlign = 'center';
          const firstLineY = boxY + padY + capFontSize;
          lines.forEach((line, li) => {
            ctx.fillText(line, W / 2, firstLineY + li * lineH);
          });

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
      if (audioCtx) {
        try { await audioCtx.close(); } catch {}
      }

      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (state.sourceMode === 'topic' ? state.topic.title : state.product.productName || '루아숏츠').replace(/[\\/:*?"<>|]/g, '').slice(0, 32);
      const videoFileName = `루아숏츠_${safeName}_${state.duration}초.${ext}`;
      a.href = url;
      a.download = videoFileName;
      a.click();
      URL.revokeObjectURL(url);

      const audioSummaryParts = [];
      if (hasVoiceAudioTrack) audioSummaryParts.push(`${getActiveVoiceProfile()?.label || 'AI 성우'} 음성`);
      if (hasBgmAudioTrack) audioSummaryParts.push(`${BGM_MOODS[effBgmMood]?.label || '컨셉 BGM'}`);
      const audioSummary = audioSummaryParts.length ? ` · ${audioSummaryParts.join(' + ')} 포함` : '';

      showToast(
        usedFallbackBg
          ? `숏츠 영상(.${ext}${audioSummary})을 저장했습니다.`
          : `9:16 숏츠 영상(.${ext}${audioSummary}) 렌더링과 다운로드를 완료했습니다!`
      );

      // Auto-archive Shorts draft to Firestore permanent DB + upload video to Google Drive
      if (window.RuahArchiveHub && typeof window.RuahArchiveHub.archiveCurrentWork === 'function') {
        const isTopic = state.sourceMode === 'topic';
        const itemTitle = isTopic ? (state.topic?.title || '독립 주제 숏츠') : (state.product?.productName || '상품 숏츠');
        window.RuahArchiveHub.archiveCurrentWork({
          kind: 'shorts',
          title: itemTitle,
          brand: isTopic ? '독립 주제' : (state.product?.productBrand || ''),
          category: isTopic ? (state.topic?.category || '') : (state.product?.category || ''),
          summary: `9:16 숏츠(${state.duration}초${audioSummary}) · ${(state.scenes?.[0]?.caption || '').slice(0, 60)}`.slice(0, 180),
          tags: isTopic ? (state.topic?.hashtags || []) : (state.product?.keywords || []),
          payloadObj: isTopic
            ? { isTopic: true, topic_shorts_draft: JSON.parse(localStorage.getItem(TOPIC_SHORTS_DRAFT_KEY) || 'null') }
            : { isTopic: false, shorts_draft: JSON.parse(localStorage.getItem(SHORTS_DRAFT_KEY) || 'null') },
          fileBlob: blob,
          fileName: videoFileName,
          mimeType: mimeType || 'video/webm',
          folderName: itemTitle
        }).then(() => {
          if (window.RuahWorkCache) window.RuahWorkCache.markCompleted(isTopic ? 'shorts_topic' : 'shorts_product', itemTitle);
        }).catch(() => {});
      }
    } catch (err) {
      showToast(`영상 렌더링 중 오류가 발생했습니다: ${err.message}`);
    } finally {
      isRendering = false;
      btn.disabled = false;
      btnLabel.textContent = '영상 렌더링';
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
        const ctaEl = $('#player-cta');
        if (ctaEl) ctaEl.textContent = e.target.value || '저장해두고 활용해 보세요';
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

    // Generate 4 vertical 9:16 AI scene photos (full 4 distinct cuts)
    if ($('#gen-shorts-photos-btn')) {
      $('#gen-shorts-photos-btn').addEventListener('click', () => generateShortsVerticalPhotos());
    }

    // Fill ONLY missing unique scene cuts with distinct 9:16 AI scenes
    if ($('#fill-missing-scenes-btn')) {
      $('#fill-missing-scenes-btn').addEventListener('click', () => {
        const imgs = getActiveImages();
        const missing = state.scenes
          .map((sc, i) => (sc.imgIdx < 0 || !imgs[sc.imgIdx] ? i : -1))
          .filter(i => i >= 0);
        if (missing.length) generateShortsVerticalPhotos(missing);
      });
    }

    // Sync latest product from Module 2 & 3
    $('#sync-shorts-btn').addEventListener('click', () => {
      stopPlayback();
      state.product = loadSharedProduct();
      state.product.images = dedupeImageList(state.product.images);
      state.scenes = buildScenes(state.product, state.duration);
      activeSceneIdx = 0;
      renderAll();
      saveShortsDraft();
      showToast('최신 상세페이지·블로그 데이터를 동기화해 4컷에 서로 다른 이미지를 배치했습니다.');
    });

    // Add extra scene images (strictly skips exact duplicates & fills unassigned scenes first!)
    $('#shorts-image-input').addEventListener('change', async e => {
      const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('image/'));
      if (!files.length) return;
      const targetImages = dedupeImageList(state.sourceMode === 'topic' ? state.topic.images : state.product.images);
      const existingSrcs = new Set(targetImages.map(im => im.src));
      const addedIndices = [];
      let skippedDup = 0;

      for (const f of files) {
        try {
          const src = await readImageAsDataUrl(f);
          if (existingSrcs.has(src)) {
            skippedDup++;
            continue;
          }
          existingSrcs.add(src);
          targetImages.push({
            id: `simg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: f.name.replace(/\.[^.]+$/, ''),
            src,
            slot: 'shorts'
          });
          addedIndices.push(targetImages.length - 1);
        } catch {
          // skip failed image
        }
      }

      if (state.sourceMode === 'topic') state.topic.images = targetImages;
      else state.product.images = targetImages;

      // Assign newly uploaded unique images to unassigned cuts first, then activeSceneIdx
      const remainingToAssign = [...addedIndices];
      for (let i = 0; i < state.scenes.length && remainingToAssign.length; i++) {
        if (state.scenes[i].imgIdx < 0) {
          state.scenes[i].imgIdx = remainingToAssign.shift();
        }
      }
      if (remainingToAssign.length) {
        state.scenes[activeSceneIdx].imgIdx = remainingToAssign.shift();
      }
      enforceUniqueSceneImages(state.scenes, targetImages);

      e.target.value = '';
      renderAll();
      saveShortsDraft();
      if (addedIndices.length) {
        showToast(
          skippedDup
            ? `새 씬 이미지 ${addedIndices.length}장을 배치했습니다. (중복 이미지 ${skippedDup}장 제외)`
            : `새 씬 이미지 ${addedIndices.length}장을 중복 없이 각 컷에 배치했습니다.`
        );
      } else if (skippedDup) {
        showToast('이미 등록된 동일한 이미지는 중복 방지를 위해 제외했습니다.');
      }
    });

    // Video style switcher (Drama Live-Action PPL vs Slideshow)
    document.querySelectorAll('.video-style-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextStyle = normalizeVideoStyle(btn.dataset.videoStyle);
        if (state.videoStyle === nextStyle) return;
        stopPlayback();
        state.videoStyle = nextStyle;
        if (nextStyle === 'drama') {
          const themeDef = DRAMA_THEMES[resolveEffectiveDramaTheme()] || DRAMA_THEMES.healing_home;
          if (!state.characterSheet) state.characterSheet = themeDef.characterSheet;
          state.scenes = buildDramaScenes(state.sourceMode === 'topic', state.product, state.topic);
          showToast('🎬 드라마·영화 실사형(6초×4컷 · 24초)으로 전환했습니다! [대본·컷 구성 다시 생성]을 누르면 AI 드라마 시나리오를 새로 씁니다.');
        } else {
          state.scenes = buildActiveScenes();
          showToast('📸 기존 상품 소개 슬라이드형으로 전환했습니다.');
        }
        currentElapsed = 0;
        activeSceneIdx = 0;
        renderAll();
        saveShortsDraft();
      });
    });

    if ($('#drama-theme')) {
      $('#drama-theme').addEventListener('change', e => {
        state.dramaTheme = normalizeDramaTheme(e.target.value);
        const themeDef = DRAMA_THEMES[resolveEffectiveDramaTheme()] || DRAMA_THEMES.healing_home;
        state.characterSheet = themeDef.characterSheet;
        if (state.videoStyle === 'drama') {
          state.scenes = buildDramaScenes(state.sourceMode === 'topic', state.product, state.topic);
        }
        renderAll();
        saveShortsDraft();
        showToast(`드라마 테마를 '${themeDef.label}'(으)로 변경했습니다.`);
      });
    }

    if ($('#drama-character-sheet')) {
      $('#drama-character-sheet').addEventListener('input', e => {
        state.characterSheet = e.target.value;
        saveShortsDraft();
      });
    }

    // Duration chips
    document.querySelectorAll('.dur-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        if (state.videoStyle === 'drama') return;
        stopPlayback();
        state.duration = Number(chip.dataset.dur);
        state.scenes = buildActiveScenes();
        currentElapsed = 0;
        renderAll();
        saveShortsDraft();
      });
    });

    // Commission channel chips (밥상충전소 vs 외부 제휴 De Phos)
    document.querySelectorAll('.commission-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        state.commissionType = chip.dataset.commission === 'dephos' ? 'dephos' : 'babsang';
        renderTopSettings();
        saveShortsDraft();
        showToast(
          state.commissionType === 'dephos'
            ? '💎 외부 제휴(De Phos · 수수료 수령 가능) 영상으로 구분했습니다.'
            : '🍚 밥상충전소 자사 상품 영상(기본)으로 설정했습니다.'
        );
      });
    });

    // Voice selector, audition button, batch AI voice button & player mute button
    $('#ai-voice').addEventListener('change', e => {
      stopPlayback();
      state.voice = normalizeVoiceId(e.target.value);
      if (state.voice !== 'mute') lastVoiceBeforeMute = state.voice;
      renderTopSettings();
      renderScenes();
      saveShortsDraft();
    });

    if ($('#preview-voice-btn')) {
      $('#preview-voice-btn').addEventListener('click', () => previewSelectedVoice());
    }

    if ($('#gen-all-voice-btn')) {
      $('#gen-all-voice-btn').addEventListener('click', generateAllSceneVoicesAction);
    }

    $('#player-mute-btn').addEventListener('click', () => {
      if (state.voice === 'mute') {
        state.voice = lastVoiceBeforeMute || 'auto';
      } else {
        lastVoiceBeforeMute = state.voice;
        state.voice = 'mute';
        stopSpeech();
      }
      renderTopSettings();
      renderScenes();
      saveShortsDraft();
    });

    window.addEventListener('ruah:apikey-changed', () => updateVoiceStatusUI());

    // BGM mood selector, volume slider, preview & AI Lyria composer
    if ($('#bgm-mood')) {
      $('#bgm-mood').addEventListener('change', e => {
        const wasPreviewing = isPreviewingBgm;
        stopBgmPreview();
        state.bgmMood = normalizeBgmMood(e.target.value);
        updateBgmStatusUI();
        saveShortsDraft();
        if (isPlaying) {
          startBgmForPlayback(currentElapsed);
        } else if (wasPreviewing && resolveEffectiveBgmMood() !== 'none') {
          startBgmPreview();
        }
      });
    }

    if ($('#bgm-volume')) {
      $('#bgm-volume').addEventListener('input', e => {
        state.bgmVolume = Number(e.target.value) || 24;
        if ($('#bgm-volume-label')) $('#bgm-volume-label').textContent = `${state.bgmVolume}%`;
        if (activeBgmAudioEl) {
          activeBgmAudioEl.volume = isPreviewingBgm
            ? Math.min(0.55, Math.max(0.14, (state.bgmVolume / 100) * 1.1))
            : getEffectiveBgmGain(resolveEffectiveVoice() !== 'mute');
        }
        saveShortsDraft();
      });
    }

    if ($('#preview-bgm-btn')) {
      $('#preview-bgm-btn').addEventListener('click', startBgmPreview);
    }

    if ($('#gen-ai-bgm-btn')) {
      $('#gen-ai-bgm-btn').addEventListener('click', generateAiBgmWithLyria);
    }

    // Play / Pause
    $('#player-play-btn').addEventListener('click', () => {
      if (isPlaying) stopPlayback();
      else startPlayback();
    });

    // Regenerate script & scenes (OpenRouter ChatGPT GPT-4o first, then Gemini fallback)
    $('#regenerate-scenes-btn').addEventListener('click', async () => {
      stopPlayback();
      const btn = $('#regenerate-scenes-btn');
      const label = $('#regenerate-scenes-label');
      const orKey = window.RuahAiRouter?.getOpenRouterKey() || '';
      const apiKey = (localStorage.getItem(API_KEY_STORAGE) || '').trim();
      const hasAiKey = Boolean(orKey || apiKey);
      const modelLabel = orKey
        ? `숏츠 기획 에이전트(${window.RuahAiRouter.getModelMeta(window.RuahAiRouter.getAgentModel('shorts_creator')).label})`
        : 'Gemini AI';

      btn.disabled = true;
      label.textContent = hasAiKey ? `${modelLabel} 4컷 풍성한 대본 생성 중…` : '4컷 대본 재구성 중…';

      try {
        if (hasAiKey) {
          try {
            state.scenes = await callGeminiShortsScript(apiKey);
            showToast(`${modelLabel}로 씬별 시간에 맞춘 풍성한 4컷 대본을 새로 구성했습니다.`);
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

    $('#sync-shorts-to-review-btn')?.addEventListener('click', async () => {
      const btn = $('#sync-shorts-to-review-btn');
      const lbl = $('#sync-shorts-to-review-label');
      if (btn) btn.disabled = true;
      if (lbl) lbl.textContent = '검수실 반영 중…';
      try {
        saveShortsDraft();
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
        const sp = JSON.parse(localStorage.getItem('ruah_shared_product_v1') || '{}') || {};
        const curName = String(state.linkedProductName || sp.productName || state.topic?.title || '수정 숏츠').trim();
        const firstCaption = String(state.scenes?.[0]?.caption || curName).replace(/\n/g, ' ').trim();
        const rawTags = (sp.blogHashtags || sp.keywords || ['밥상충전소']).slice(0, 8).map(t => `#${String(t).replace(/^#/, '')}`);
        const cleanTags = Array.from(new Set([...rawTags, '#밥상충전소']))
          .filter(t => !/^#(shorts|쇼츠|숏츠)$/i.test(t))
          .join(' ');

        const editedDraft = {
          linkedProductName: curName,
          videoStyle: normalizeVideoStyle(state.videoStyle),
          dramaTheme: normalizeDramaTheme(state.dramaTheme),
          characterSheet: String(state.characterSheet || '').trim(),
          duration: state.videoStyle === 'drama' ? 24 : (Number(state.duration) || 30),
          voice: state.voice || 'female_announcer',
          bgmMood: state.bgmMood || 'auto',
          bgmVolume: Number(state.bgmVolume ?? 24),
          scenes: (state.scenes || []).map(sc => ({
            role: sc.role || '',
            badgeClass: sc.badgeClass || '',
            duration: state.videoStyle === 'drama' ? 6 : (Number(sc.duration) || 7),
            caption: String(sc.caption || '').trim(),
            visualAction: String(sc.visualAction || '').trim(),
            soundCue: String(sc.soundCue || '').trim(),
            imgIdx: Number.isInteger(sc.imgIdx) ? sc.imgIdx : -1
          }))
        };

        const autoPublish = window.confirm(
          state.videoStyle === 'drama'
            ? '🎬 [드라마·영화 실사형 6초×4컷]으로 PC 워커가 Gemini Omni 1.2 Flash 실사 영상을 자동 제작합니다.\n(Google AI Studio 유료 결제 미연동 시 기존 시네마 슬라이드 영상으로 안전 자동 전환됩니다)\n\n' +
              '[확인] = 실사 영상 완성 후 4채널 일괄 발행까지 자동 진행\n' +
              '[취소] = 실사 영상 완성 후 최종 검수실에 대기만 하기'
            : '수정한 숏츠 대사·성우·BGM으로 PC 워커가 새 MP4를 자동 재렌더링합니다.\n\n' +
              '[확인] = 재렌더링 끝나자마자 4채널 일괄 발행까지 자동 진행\n' +
              '[취소] = 재렌더링 후 최종 검수실에 대기만 하기'
        );

        const metaRaw = JSON.parse(localStorage.getItem('ruah_workspace_meta_v1') || '{}') || {};
        if (!Array.isArray(metaRaw.reviewQueue)) metaRaw.reviewQueue = [];
        if (!Array.isArray(metaRaw.agentLogs)) metaRaw.agentLogs = [];

        let target = reviewIdParam ? metaRaw.reviewQueue.find(r => r.id === reviewIdParam) : null;
        if (!target && curName) {
          const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
          target = metaRaw.reviewQueue.find(r => norm(r.productName) === norm(curName) || norm(r.productName).includes(norm(curName)));
        }
        if (!target && metaRaw.reviewQueue.length) {
          target = metaRaw.reviewQueue.find(r => r.status === 'pending_review') || metaRaw.reviewQueue[0];
        }
        if (!target) {
          target = {
            id: `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            productName: curName,
            productBrand: sp.productBrand || '',
            createdAt: nowIso,
            createdLabel: nowLbl,
            privacy: 'public',
            selectedChannels: ['youtube', 'instagram', 'tiktok', 'facebook'],
            files: {},
            publishResults: {}
          };
          metaRaw.reviewQueue.unshift(target);
        }

        target.publishTitle = `${curName} | ${firstCaption.slice(0, 32)}`.trim();
        target.publishDesc = `${curName}\n${firstCaption}\n\n밥상충전소 자사몰 바로가기: https://ruahfnb848.flexg.shop/`;
        target.publishTags = cleanTags;
        target.editedShortsDraft = editedDraft;
        target.autoPublishAfterRebuild = Boolean(autoPublish);
        target.status = 'rebuilding_shorts';
        target.shortsRebuildRequestedLabel = nowLbl;
        target.shortsUpdatedLabel = '';
        target.summary = autoPublish
          ? `숏츠 수정본 MP4 재렌더링 중 (완료 후 4채널 자동 발행 · 약 1~2분 소요)`
          : `숏츠 수정본 MP4 재렌더링 중 (약 1~2분 뒤 새 영상 링크로 교체됩니다)`;

        const maxT = (metaRaw.tasks || []).reduce((mx, t) => Math.max(mx, Number(t.no) || 0), 0);
        const maxL = (metaRaw.agentLogs || []).reduce((mx, l) => Math.max(mx, Number(l.no) || 0), 0);
        const seqNo = Math.max(Number(metaRaw.lastSeqNo) || 0, maxT, maxL) + 1;
        metaRaw.lastSeqNo = seqNo;
        metaRaw.agentLogs.unshift({
          id: `shorts_sync_${Date.now().toString(36)}`,
          no: seqNo,
          kind: 'shorts',
          status: 'running',
          summary: `[숏츠 수정 → 검수실 반영] ${curName} — PC 워커 MP4 재렌더링 요청${autoPublish ? ' (+완료 시 자동 발행)' : ''}`,
          links: [{ label: '검수·발행실', href: 'review.html' }],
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

        showToast(autoPublish
          ? '🚀 숏츠 수정사항을 검수실에 반영했습니다! PC 워커가 새 MP4 제작 후 4채널에 자동 발행합니다.'
          : '✅ 숏츠 수정사항을 검수실에 반영했습니다! PC 워커가 1분 내 새 MP4로 교체합니다.');
        setTimeout(() => { window.location.href = './review.html'; }, 1200);
      } catch (err) {
        showToast(`검수실 반영 오류: ${err?.message || err}`);
      } finally {
        if (btn) btn.disabled = false;
        if (lbl) lbl.textContent = '수정사항 검수실 반영';
      }
    });
  }

  bindEvents();
  renderAll();
  hydrateShortsFromWorkCache();
})();
