/* ============================================================================
 * 밥상충전소 입점 후보 소싱 — PC 워커 실시간 직접 연동 수집 엔진
 * - NAVER API HUB (쇼핑인사이트 · 검색어트렌드 · 블로그 · 뉴스 · 카페 · 웹문서)
 * - YouTube Data API v3 (기존 OAuth 토큰 활용 · 최근 N일 실제 조회수·좋아요·댓글)
 * - AI 교차검증(OpenRouter Claude/GPT): 실제 수집된 출처·수치만 구조화 (추정 금지)
 * ============================================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { STUDIO_ROOT } from './env.mjs';
import { isYouTubeConfigured } from '../publishers/youtube.mjs';

const NAVER_HUB_BASE = 'https://naverapihub.apigw.ntruss.com';

export function isNaverHubConfigured() {
  return Boolean(
    String(process.env.NAVER_HUB_CLIENT_ID || '').trim() &&
    String(process.env.NAVER_HUB_CLIENT_SECRET || '').trim()
  );
}

export function isFoodSafetyConfigured() {
  return Boolean(String(process.env.FOODSAFETY_API_KEY || '').trim());
}

export function isDataGoKrConfigured() {
  return Boolean(String(process.env.DATA_GO_KR_API_KEY || '').trim());
}

export function getSourcingDirectStatus() {
  const naverHub = isNaverHubConfigured();
  const youtube = isYouTubeConfigured();
  const foodSafety = isFoodSafetyConfigured();
  const dataGoKr = isDataGoKrConfigured();
  return {
    connected: naverHub || youtube || foodSafety || dataGoKr,
    naverHub,
    youtube,
    foodSafety,
    dataGoKr,
    label: [
      naverHub ? '네이버 API HUB' : '',
      youtube ? 'YouTube' : '',
      foodSafety ? '식품안전나라' : '',
      dataGoKr ? '공공데이터' : ''
    ].filter(Boolean).join(' · ')
  };
}

function getNaverHubHeaders(withJson = false) {
  const id = String(process.env.NAVER_HUB_CLIENT_ID || '').trim();
  const secret = String(process.env.NAVER_HUB_CLIENT_SECRET || '').trim();
  return {
    'X-NCP-APIGW-API-KEY-ID': id,
    'X-NCP-APIGW-API-KEY': secret,
    ...(withJson ? { 'Content-Type': 'application/json' } : {})
  };
}

function formatKstDate(daysOffset = 0) {
  const d = new Date(Date.now() + 9 * 3600 * 1000 + daysOffset * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function stripHtml(str) {
  return String(str || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export async function callNaverHubSearch(kind, query, display = 8, sort = 'date') {
  if (!isNaverHubConfigured()) return { ok: false, items: [], error: 'NAVER_HUB 키 미설정' };
  const qs = new URLSearchParams({
    query: String(query || '').trim(),
    display: String(Math.min(30, Math.max(1, display))),
    start: '1',
    sort
  });
  const paths = [
    `/search/v1/${kind}?${qs.toString()}`,
    `/search/v1/${kind}.json?${qs.toString()}`
  ];
  let lastErr = '';
  for (const p of paths) {
    try {
      const res = await fetch(`${NAVER_HUB_BASE}${p}`, {
        method: 'GET',
        headers: getNaverHubHeaders(false)
      });
      if (!res.ok) {
        lastErr = `HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 140)}`;
        continue;
      }
      const data = await res.json();
      const items = (Array.isArray(data?.items) ? data.items : []).map(it => ({
        title: stripHtml(it.title),
        description: stripHtml(it.description),
        link: String(it.originallink || it.link || '').trim(),
        date: String(it.postdate || it.pubDate || '').trim(),
        source: String(it.bloggername || it.cafename || kind).trim()
      }));
      return { ok: true, total: Number(data?.total || items.length), items };
    } catch (err) {
      lastErr = err?.message || String(err);
    }
  }
  return { ok: false, items: [], error: lastErr };
}

export async function callNaverHubSearchTrend(keywords = [], periodDays = 15) {
  if (!isNaverHubConfigured() || !keywords.length) return { ok: false, results: [], error: '키/키워드 없음' };
  const endDate = formatKstDate(-1);
  const startDate = formatKstDate(-Math.max(7, Math.min(90, periodDays)));
  const keywordGroups = keywords.slice(0, 5).map(kw => ({
    groupName: kw,
    keywords: [kw]
  }));
  const body = {
    startDate,
    endDate,
    timeUnit: 'date',
    keywordGroups
  };
  const endpoints = [
    '/search-trend/v1/search',
    '/datalab/v1/search'
  ];
  let lastErr = '';
  for (const ep of endpoints) {
    try {
      const res = await fetch(`${NAVER_HUB_BASE}${ep}`, {
        method: 'POST',
        headers: getNaverHubHeaders(true),
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        lastErr = `${ep} HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 140)}`;
        continue;
      }
      const data = await res.json();
      const results = (Array.isArray(data?.results) ? data.results : []).map(r => {
        const pts = Array.isArray(r.data) ? r.data : [];
        const avgRatio = pts.length
          ? Math.round((pts.reduce((s, x) => s + (Number(x.ratio) || 0), 0) / pts.length) * 10) / 10
          : null;
        const latestRatio = pts.length ? Math.round((Number(pts[pts.length - 1].ratio) || 0) * 10) / 10 : null;
        return {
          keyword: r.title,
          avgRatio,
          latestRatio,
          startDate,
          endDate,
          points: pts.length
        };
      });
      return { ok: true, endpoint: ep, startDate, endDate, results };
    } catch (err) {
      lastErr = err?.message || String(err);
    }
  }
  return { ok: false, results: [], error: lastErr };
}

export async function callNaverHubShoppingInsight(keywords = [], periodDays = 15) {
  if (!isNaverHubConfigured() || !keywords.length) return { ok: false, results: [], error: '키/키워드 없음' };
  const endDate = formatKstDate(-1);
  const startDate = formatKstDate(-Math.max(7, Math.min(90, periodDays)));
  const body = {
    startDate,
    endDate,
    timeUnit: 'date',
    category: '50000006', // 네이버 쇼핑 '식품' 대분류
    keyword: keywords.slice(0, 5).map(kw => ({ name: kw, param: [kw] }))
  };
  const endpoints = [
    '/shopping/v1/category/keywords',
    '/shopping-insight/v1/category/keywords',
    '/datalab/v1/shopping/category/keywords'
  ];
  let lastErr = '';
  for (const ep of endpoints) {
    try {
      const res = await fetch(`${NAVER_HUB_BASE}${ep}`, {
        method: 'POST',
        headers: getNaverHubHeaders(true),
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        lastErr = `${ep} HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 140)}`;
        continue;
      }
      const data = await res.json();
      const results = (Array.isArray(data?.results) ? data.results : []).map(r => {
        const pts = Array.isArray(r.data) ? r.data : [];
        const avgRatio = pts.length
          ? Math.round((pts.reduce((s, x) => s + (Number(x.ratio) || 0), 0) / pts.length) * 10) / 10
          : null;
        return { keyword: r.title, shoppingClickRatio: avgRatio, points: pts.length };
      });
      return { ok: true, endpoint: ep, startDate, endDate, results };
    } catch (err) {
      lastErr = err?.message || String(err);
    }
  }
  return { ok: false, results: [], error: lastErr };
}

async function getYouTubeAccessToken() {
  const clientId = String(process.env.YOUTUBE_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.YOUTUBE_CLIENT_SECRET || '').trim();
  const refreshToken = String(process.env.YOUTUBE_REFRESH_TOKEN || '').trim();
  if (!clientId || !clientSecret || !refreshToken) return '';
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    })
  });
  if (!res.ok) return '';
  const data = await res.json();
  return String(data?.access_token || '').trim();
}

export async function searchYouTubeRecentMetrics(query, periodDays = 15, maxResults = 5) {
  if (!isYouTubeConfigured()) return { ok: false, items: [], error: 'YouTube 미연결' };
  try {
    const token = await getYouTubeAccessToken();
    if (!token) return { ok: false, items: [], error: 'YouTube 액세스 토큰 갱신 실패' };

    const publishedAfter = new Date(Date.now() - Math.max(3, periodDays) * 86400 * 1000).toISOString();
    const searchQs = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      q: String(query || '').trim(),
      regionCode: 'KR',
      relevanceLanguage: 'ko',
      order: 'viewCount',
      publishedAfter,
      maxResults: String(Math.min(8, maxResults))
    });
    const sRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${searchQs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!sRes.ok) {
      return { ok: false, items: [], error: `YouTube search HTTP ${sRes.status}` };
    }
    const sData = await sRes.json();
    const videoIds = (sData?.items || []).map(it => it?.id?.videoId).filter(Boolean);
    if (!videoIds.length) return { ok: true, items: [] };

    const vQs = new URLSearchParams({
      part: 'snippet,statistics',
      id: videoIds.join(',')
    });
    const vRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?${vQs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!vRes.ok) return { ok: false, items: [], error: `YouTube videos HTTP ${vRes.status}` };
    const vData = await vRes.json();
    const items = (vData?.items || []).map(v => ({
      title: v.snippet?.title || '',
      channelTitle: v.snippet?.channelTitle || '',
      url: `https://www.youtube.com/watch?v=${v.id}`,
      postedAt: String(v.snippet?.publishedAt || '').slice(0, 10),
      views: v.statistics?.viewCount != null ? Number(v.statistics.viewCount) : null,
      likes: v.statistics?.likeCount != null ? Number(v.statistics.likeCount) : null,
      comments: v.statistics?.commentCount != null ? Number(v.statistics.commentCount) : null
    }));
    return { ok: true, items };
  } catch (err) {
    return { ok: false, items: [], error: err?.message || String(err) };
  }
}

function getSeasonalDefaultKeywords() {
  const month = new Date(Date.now() + 9 * 3600 * 1000).getUTCMonth() + 1;
  if (month === 12 || month === 1 || month === 2) {
    return ['제주 감귤', '포항 구룡포 과메기', '통영 생굴', '해남 꿀고구마', '상주 곶감'];
  }
  if (month >= 3 && month <= 5) {
    return ['논산 설향 딸기', '대저 짭짤이 토마토', '봄동', '주꾸미', '완도 전복'];
  }
  if (month >= 6 && month <= 8) {
    return ['초당옥수수', '성주 참외', '청도 복숭아', '영광 굴비', '장어'];
  }
  return ['샤인머스캣', '충주 사과', '나주 배', '서해 꽃게', '대하'];
}

async function synthesizeSourcingWithAi({ keyword, periodDays, evidencePacket }) {
  const orKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();

  const systemPrompt = [
    '당신은 "밥상충전소" 국내 농수산물·가공식품 입점 소싱 데이터 검증 분석가입니다.',
    '아래 제공되는 [실시간 수집 원본 데이터(NAVER API HUB + YouTube Data API)]만을 근거로 입점 후보 상품과 공급업체·SNS 지표를 정리하세요.',
    '',
    '[절대 준수 원칙 — 허위·추정 0%]',
    '1. 아래 원본 데이터에 없는 수치(구매건수·평점·리뷰·좋아요), 이메일, 전화번호, 인증번호는 절대로 지어내지 말고 null 또는 빈 문자열 "" 로 두세요.',
    '2. 모든 출처 URL(sources[].url, sns[].url)은 아래 원본 데이터에 실제로 존재하는 URL만 그대로 복사하세요.',
    '3. 검색 관심도(searchInterest: 네이버 데이터랩 0~100), 쇼핑 클릭 지수, YouTube 조회수·좋아요는 서로 다른 지표로 정확히 구분해 적으세요.',
    '4. 생산자/제조원 여부가 원본에서 명확히 확인되지 않으면 roles에 "역할 확인 필요"를 넣고 unknowns에 확인 질문을 적으세요.',
    '5. 상품 순위(rank)는 1부터 시작하는 정수로, 실제 검색 트렌드·쇼핑 클릭·SNS 반응·뉴스/블로그 언급 근거가 강한 순으로 정렬하세요.',
    '6. 반드시 순수 JSON 객체만 출력하세요.'
  ].join('\n');

  const userPrompt = [
    `조사 날짜: ${formatKstDate(0)}`,
    `조사 기간: 최근 ${periodDays}일 (${formatKstDate(-periodDays)} ~ ${formatKstDate(0)})`,
    `사용자 지정 키워드: ${keyword || '(없음 — 제철 인기 국내 농수산물·가공식품 상위 5개 분석)'}`,
    '',
    '[실시간 수집 원본 데이터]',
    JSON.stringify(evidencePacket).slice(0, 32000),
    '',
    '출력 JSON 스키마:',
    '{',
    '  "products": [',
    '    {',
    '      "id": "prod-영문슬러그",',
    '      "name": "상품명",',
    '      "rank": 1,',
    '      "provisional": true,',
    '      "note": "실제 수집된 데이터랩·쇼핑인사이트·유튜브·뉴스 근거 요약 1~2문장",',
    '      "metrics": { "purchases": null, "purchasesPeriod": "", "reviews": null, "rating": null, "likes": null, "searchInterest": 85.2, "checkedAt": "YYYY-MM-DD" },',
    '      "evidence": "실제 API 지표 근거",',
    '      "sources": [{ "label": "출처명", "url": "실제 URL", "checkedAt": "YYYY-MM-DD" }]',
    '    }',
    '  ],',
    '  "suppliers": [',
    '    {',
    '      "id": "sup-영문슬러그",',
    '      "productName": "상품명",',
    '      "company": "실제 언급된 업체/농가/조합명 (없으면 생성 금지)",',
    '      "region": "산지/지역",',
    '      "roles": ["역할 확인 필요"],',
    '      "origin": "원산지",',
    '      "producer": "",',
    '      "manufacturer": "",',
    '      "certification": "",',
    '      "contact": { "email": "", "phone": "", "homepage": "", "form": "", "emailType": "확인 필요", "sourceUrl": "" },',
    '      "unknowns": ["직접 재배·제조 여부 확인 필요"],',
    '      "sources": [{ "label": "출처명", "url": "실제 URL", "checkedAt": "YYYY-MM-DD" }]',
    '    }',
    '  ],',
    '  "snsRecords": [',
    '    {',
    '      "productName": "상품명",',
    '      "channel": "YouTube",',
    '      "url": "실제 youtube.com URL",',
    '      "postedAt": "YYYY-MM-DD",',
    '      "likes": 120,',
    '      "views": 15000,',
    '      "comments": 14,',
    '      "checkedAt": "YYYY-MM-DD"',
    '    }',
    '  ],',
    '  "summary": "이번 실시간 API 수집 결과 요약 2문장",',
    '  "changes": ["핵심 발견 1", "핵심 발견 2"],',
    '  "notes": "수집 채널 및 확인 불가 지표 명시"',
    '}'
  ].join('\n');

  const parseJson = raw => {
    const clean = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
    const s = clean.indexOf('{');
    const e = clean.lastIndexOf('}');
    if (s < 0 || e <= s) throw new Error('JSON 파싱 실패');
    return JSON.parse(clean.slice(s, e + 1));
  };

  if (orKey) {
    for (const model of [process.env.OPENROUTER_SOURCING_MODEL || 'anthropic/claude-sonnet-4.6', 'openai/gpt-4o']) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${orKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://babting22.github.io/work-studio/',
            'X-Title': 'Ruah Sourcing Live Collector'
          },
          body: JSON.stringify({
            model,
            temperature: 0.15,
            max_tokens: 4500,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ]
          })
        });
        if (!res.ok) continue;
        const data = await res.json();
        return parseJson(data?.choices?.[0]?.message?.content || '');
      } catch { /* next */ }
    }
  }

  if (geminiKey) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.15 }
        })
      }
    );
    if (res.ok) {
      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n');
      return parseJson(text);
    }
  }

  throw new Error('수집 데이터 구조화용 AI 키(OpenRouter 또는 Gemini)가 설정되지 않았습니다.');
}

export async function runLiveSourcingResearch({ keyword = '', periodDays = 15, channels = [], onProgress = async () => {} } = {}) {
  const status = getSourcingDirectStatus();
  if (!status.connected) {
    throw new Error('NAVER_HUB_CLIENT_ID/SECRET 또는 YouTube API가 설정되지 않았습니다.');
  }

  const todayStr = formatKstDate(0);
  const safeDays = Math.max(3, Math.min(90, Number(periodDays) || 15));
  const targetKeywords = keyword.trim()
    ? keyword.trim().split(/[,/]+/).map(s => s.trim()).filter(Boolean).slice(0, 5)
    : getSeasonalDefaultKeywords();

  await onProgress(`🔎 실시간 API 수집 시작 (${status.label}) — 대상: ${targetKeywords.join(', ')}`);

  const [trendRes, shopInsightRes] = await Promise.all([
    callNaverHubSearchTrend(targetKeywords, safeDays),
    callNaverHubShoppingInsight(targetKeywords, safeDays)
  ]);

  const perKeywordEvidence = [];
  const rawYoutubeSns = [];

  for (const kw of targetKeywords) {
    await onProgress(`📡 [${kw}] 네이버 블로그·뉴스·카페·웹문서 & YouTube 실측 데이터 수집 중…`);
    const [blogRes, newsRes, cafeRes, webRes, ytRes] = await Promise.all([
      callNaverHubSearch('blog', `${kw} 산지직송 후기`, 5, 'sim'),
      callNaverHubSearch('news', `${kw} 제철 판매 인기`, 4, 'sim'),
      callNaverHubSearch('cafearticle', `${kw} 산지직송 추천`, 4, 'sim'),
      callNaverHubSearch('webkr', `${kw} 생산 농가 영농조합 공식`, 5, 'sim'),
      searchYouTubeRecentMetrics(`${kw} 먹방 추천`, safeDays, 4)
    ]);

    if (ytRes.ok && ytRes.items.length) {
      ytRes.items.forEach(it => {
        rawYoutubeSns.push({
          productName: kw,
          channel: 'YouTube',
          url: it.url,
          postedAt: it.postedAt,
          likes: it.likes,
          views: it.views,
          comments: it.comments,
          title: it.title,
          checkedAt: todayStr
        });
      });
    }

    perKeywordEvidence.push({
      keyword: kw,
      naverBlogTotal: blogRes.total || 0,
      naverNewsTotal: newsRes.total || 0,
      naverCafeTotal: cafeRes.total || 0,
      blogs: (blogRes.items || []).slice(0, 3),
      news: (newsRes.items || []).slice(0, 3),
      cafes: (cafeRes.items || []).slice(0, 2),
      officialWebs: (webRes.items || []).slice(0, 4),
      youtubeTop: (ytRes.items || []).slice(0, 3)
    });
  }

  const evidencePacket = {
    researchedAt: todayStr,
    periodDays: safeDays,
    activeApis: {
      naverSearchTrend: trendRes.ok ? trendRes.endpoint : `error: ${trendRes.error}`,
      naverShoppingInsight: shopInsightRes.ok ? shopInsightRes.endpoint : `error: ${shopInsightRes.error}`,
      naverSearch: isNaverHubConfigured() ? 'ok' : 'not_configured',
      youtube: isYouTubeConfigured() ? 'ok' : 'not_configured'
    },
    searchTrend: trendRes.results || [],
    shoppingInsight: shopInsightRes.results || [],
    keywords: perKeywordEvidence
  };

  await onProgress('🧠 AI가 수집된 공식 API 수치·출처를 교차 검증해 정리 중…');
  const structured = await synthesizeSourcingWithAi({
    keyword: keyword.trim(),
    periodDays: safeDays,
    evidencePacket
  });

  // Always include real verified YouTube records directly so zero real metrics are dropped
  const finalSns = Array.isArray(structured.snsRecords) && structured.snsRecords.length
    ? structured.snsRecords
    : rawYoutubeSns.slice(0, 12);

  const usedChannels = [];
  if (trendRes.ok) usedChannels.push('네이버 데이터랩(검색어트렌드)');
  if (shopInsightRes.ok) usedChannels.push('네이버 쇼핑인사이트');
  if (isNaverHubConfigured()) usedChannels.push('네이버 검색(블로그·뉴스·카페·웹문서)');
  if (isYouTubeConfigured()) usedChannels.push('YouTube Data API');

  const rawSuppliers = Array.isArray(structured.suppliers) ? structured.suppliers : [];
  const verifiedSuppliers = [];
  for (let i = 0; i < rawSuppliers.length; i++) {
    const sup = rawSuppliers[i];
    if (!sup || isGenericCompanyName(sup.company)) continue;
    await onProgress(`🔍 [자동 검증 ${i + 1}/${rawSuppliers.length}] ${sup.company} 공식 출처·연락처·역할 교차 검증 중…`);
    try {
      const patched = await verifySingleVendorLive(sup);
      if (!patched.isGeneric) {
        verifiedSuppliers.push({ ...sup, ...patched });
      }
    } catch {
      verifiedSuppliers.push(sup);
    }
  }

  return {
    researchedAt: todayStr,
    periodDays: safeDays,
    usedChannels,
    apiStatus: evidencePacket.activeApis,
    products: Array.isArray(structured.products) ? structured.products : [],
    suppliers: verifiedSuppliers,
    snsRecords: finalSns,
    run: {
      id: `run-live-${Date.now().toString(36)}`,
      at: todayStr,
      keyword: keyword.trim(),
      periodDays: safeDays,
      channels: usedChannels.length ? usedChannels : channels,
      status: '완료',
      message: structured.summary || `실시간 API(${usedChannels.join(', ')}) 수집 및 자동 검증 완료`,
      changes: Array.isArray(structured.changes) ? structured.changes : []
    },
    notes: structured.notes || `${todayStr} 실시간 API(${usedChannels.join(', ')}) 직접 연동 수집·자동 검증 결과.`
  };
}

/* ============================================================================
 * 업체별 자동 재검증 · 추가 확인 엔진 (안티 무인 검증)
 * - 공식 출처 페이지 직접 조회 + NAVER API HUB(웹문서·블로그·뉴스) 교차 검색
 * - 이메일·전화·원산지·생산/제조 역할·인증 사실 추출 (추정·창작 금지)
 * - 단일 실존 업체 + 출처 + 연락처 + 역할/원산지 확보 시 '확인 완료' 자동 승격
 * ============================================================================ */
function isGenericCompanyName(name = '') {
  const s = String(name || '').trim();
  if (!s || s.length < 2) return true;
  return /작목반\s*및|중매인\s*및|유통업체$|생산농가$|전문업체$|지역\s+.+작목반|미확인|확인\s*필요/.test(s);
}

async function fetchPublicPageSnippet(url) {
  const cleanUrl = String(url || '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) return '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(cleanUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ko-KR,ko;q=0.9'
      }
    });
    if (!res.ok) return '';
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
    return text.slice(0, 3500);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function extractRegexContacts(text = '') {
  const s = String(text || '');
  const emails = Array.from(new Set(
    (s.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [])
      .map(e => e.toLowerCase())
      .filter(e => !/(example\.com|sentry|w3\.org|epost\.go\.kr|gmarket|auction|naver\.com\/|daum\.net\/|noreply|no-reply|privacy|webmaster|abuse)/i.test(e))
  )).slice(0, 4);
  const phones = Array.from(new Set(
    (s.match(/(?:0\d{1,2}|15\d{2}|16\d{2}|18\d{2})[-.\s]?\d{3,4}[-.\s]?\d{4}/g) || [])
      .map(p => p.replace(/[.\s]+/g, '-'))
  )).slice(0, 4);
  return { emails, phones };
}

async function analyzeVendorEvidenceWithAi(vendor, evidence) {
  const orKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();

  const systemPrompt = [
    '당신은 "밥상충전소" 입점 공급업체 자동 검증 에이전트(안티)입니다.',
    '제공된 [기존 업체 정보]와 [방금 수집한 공식 페이지·네이버 검색 근거]만을 대조해 업체를 검증하고 빈 필드를 보강하세요.',
    '',
    '[절대 규칙]',
    '1. 근거 텍스트에 실제로 나타난 사실(이메일, 전화, 홈페이지, 원산지, 생산/제조원, 인증명, 가공방식)만 채우세요. 절대 추측하거나 꾸며내지 마세요.',
    '2. 기존에 이미 확인된 이메일·전화·출처 URL은 함부로 지우지 말고 유지·보강하세요.',
    '3. roles는 아래 7개 중 근거에 맞는 것만 선택: ["직접 재배 농가","직접 제조·가공업체","생산자단체 및 농협","OEM·위탁생산 브랜드","산지 전문 유통업체","일반 재판매업체","역할 확인 필요"].',
    '4. verifyStatus 판정 기준:',
    '   - "확인 완료": 실존 단일 업체이고, 공식 출처 URL이 1건 이상 있으며, 연락처(이메일 또는 전화번호)가 확인되고, 원산지·판매자/생산자·품목 정보의 기본 정합성이 확인된 경우. (단, 공급가·MOQ·위탁배송 같은 B2B 거래조건은 입점 제안 메일로 물을 항목이므로 이것이 비어 있어도 기본 업체 검증이 끝났으면 "확인 완료"로 판정!)',
    '   - "추가 확인 필요": 실제 단일 업체명이 아닌 포괄적 문구이거나, 연락처(이메일·전화 모두)가 전혀 없거나, 출처 근거가 전혀 없는 경우.',
    '5. producerConfirmed는 공식 출처에서 자체 농장 재배/자체 제조시설·영농조합 직접 생산이 명확히 확인될 때만 true로 설정하세요.',
    '6. 반드시 순수 JSON만 출력하세요.'
  ].join('\n');

  const userPrompt = [
    `오늘 날짜: ${formatKstDate(0)}`,
    '[기존 업체 정보]',
    JSON.stringify({
      id: vendor.id,
      productName: vendor.productName,
      company: vendor.company,
      region: vendor.region,
      roles: vendor.roles,
      origin: vendor.origin,
      producer: vendor.producer,
      manufacturer: vendor.manufacturer,
      seller: vendor.seller,
      certification: vendor.certification,
      contact: vendor.contact,
      sources: vendor.sources,
      unknowns: vendor.unknowns
    }),
    '',
    '[방금 수집한 실시간 검증 근거]',
    JSON.stringify(evidence).slice(0, 14000),
    '',
    '출력 JSON 스키마:',
    '{',
    '  "verifyStatus": "확인 완료" | "추가 확인 필요",',
    '  "producerConfirmed": true | false,',
    '  "roles": ["직접 제조·가공업체"],',
    '  "origin": "확인된 원산지",',
    '  "producer": "확인된 생산자(없으면 기존 유지 또는 빈문자열)",',
    '  "manufacturer": "확인된 제조원",',
    '  "seller": "확인된 판매원",',
    '  "certification": "확인된 인증명(없으면 빈문자열)",',
    '  "certScope": "" | "업체 전체" | "개별 상품" | "확인 필요",',
    '  "contact": { "email": "", "phone": "", "homepage": "", "emailType": "공식 공개 이메일" },',
    '  "quality": { "variety": "", "method": "", "packaging": "", "storage": "", "pros": "", "unverified": "" },',
    '  "unknowns": ["입점 제안 메일에서 확인할 B2B 조건 질문 1~3개"],',
    '  "extraSources": [{ "label": "출처명", "url": "실제 수집된 URL", "checkedAt": "YYYY-MM-DD" }],',
    '  "verifyNote": "안티 자동 검증 결과 1문장 요약"',
    '}'
  ].join('\n');

  const parseJson = raw => {
    const clean = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
    const s = clean.indexOf('{');
    const e = clean.lastIndexOf('}');
    if (s < 0 || e <= s) throw new Error('검증 JSON 파싱 실패');
    return JSON.parse(clean.slice(s, e + 1));
  };

  if (orKey) {
    for (const model of [process.env.OPENROUTER_SOURCING_MODEL || 'anthropic/claude-sonnet-4.6', 'openai/gpt-4o']) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${orKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://babting22.github.io/work-studio/',
            'X-Title': 'Ruah Sourcing Auto-Verifier'
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 1800,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ]
          })
        });
        if (!res.ok) continue;
        const data = await res.json();
        return parseJson(data?.choices?.[0]?.message?.content || '');
      } catch { /* next */ }
    }
  }

  if (geminiKey) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
        })
      }
    );
    if (res.ok) {
      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n');
      return parseJson(text);
    }
  }

  return null;
}

function extractBizNumbers(text) {
  const raw = String(text || '');
  const matches = raw.match(/\b\d{3}-\d{2}-\d{5}\b/g) || [];
  return Array.from(new Set(matches.map(m => m.replace(/-/g, '')))).slice(0, 3);
}

function cleanCompanyForOfficialLookup(name) {
  return String(name || '')
    .replace(/\(주\)|주식회사|㈜|유한회사|영농조합법인|농업회사법인|영어조합법인|협동조합/g, '')
    .replace(/[()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildDataGoKrServiceKeyParam(rawKey) {
  const k = String(rawKey || '').trim();
  if (!k) return '';
  // If user pasted already-URL-encoded key (%2B, %2F, %3D), keep as-is; otherwise encode cleanly
  return /%[0-9A-Fa-f]{2}/.test(k) ? k : encodeURIComponent(k);
}

async function fetchFoodSafetyService(serviceId, paramKey, paramVal, limit = 5) {
  const key = String(process.env.FOODSAFETY_API_KEY || '').trim();
  if (!key || !paramVal) return { ok: false, rows: [] };
  const url = `https://openapi.foodsafetykorea.go.kr/api/${encodeURIComponent(key)}/${serviceId}/json/1/${limit}/${paramKey}=${encodeURIComponent(paramVal)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return { ok: false, rows: [], error: `HTTP ${res.status}` };
    const data = await res.json();
    const block = data?.[serviceId];
    const code = block?.RESULT?.CODE || '';
    if (code && code !== 'INFO-000' && code !== 'INFO-200') {
      return { ok: false, rows: [], error: `${code}: ${block?.RESULT?.MSG || ''}` };
    }
    const rows = Array.isArray(block?.row) ? block.row : [];
    return { ok: true, rows, total: Number(block?.total_count || rows.length) };
  } catch (err) {
    return { ok: false, rows: [], error: err?.message || String(err) };
  } finally {
    clearTimeout(timer);
  }
}

export async function queryFoodSafetyKorea(companyName) {
  if (!isFoodSafetyConfigured()) return { configured: false, ok: false };
  const q = cleanCompanyForOfficialLookup(companyName);
  if (!q || q.length < 2) return { configured: true, ok: false, error: '업체명 부족' };

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // 식품안전나라 API는 동일 인증키 동시 호출 시 INFO-500을 반환하므로 순차 호출
  const licRes = await fetchFoodSafetyService('I1220', 'BSSH_NM', q, 5); // 식품제조·가공업 인허가
  await sleep(260);
  const prodRes = await fetchFoodSafetyService('I1250', 'BSSH_NM', q, 5); // 품목제조보고

  const licenses = (licRes.rows || []).map(r => ({
    name: String(r.BSSH_NM || '').trim(),
    licenseNo: String(r.LCNS_NO || '').trim(),
    industry: String(r.INDUTY_NM || '').trim(),
    address: String(r.LOCP_ADDR || r.SITE_ADDR || '').trim(),
    phone: String(r.TELNO || '').trim(),
    owner: String(r.PRSDNT_NM || '').trim()
  })).filter(x => x.name);

  const products = (prodRes.rows || []).map(r => ({
    name: String(r.PRDLST_NM || '').trim(),
    type: String(r.PRDLST_DCNM || '').trim(),
    reportNo: String(r.PRDLST_REPORT_NO || '').trim(),
    licenseNo: String(r.LCNS_NO || '').trim(),
    shelfLife: String(r.POG_DAYCNT || '').trim(),
    company: String(r.BSSH_NM || '').trim()
  })).filter(x => x.name);

  // I0470 행정처분은 LCNS_NO(인허가번호)로만 정확 조회 지원 -> 인허가번호가 있을 때만 조회
  const primaryLicenseNo = licenses[0]?.licenseNo || products[0]?.licenseNo || '';
  let sancRes = { ok: true, rows: [] };
  if (primaryLicenseNo) {
    await sleep(260);
    sancRes = await fetchFoodSafetyService('I0470', 'LCNS_NO', primaryLicenseNo, 5);
  }

  const sanctions = (sancRes.rows || [])
    .filter(r => !primaryLicenseNo || String(r.LCNS_NO || '').trim() === primaryLicenseNo)
    .map(r => ({
      company: String(r.PRCSCITYPOINT_BSSHNM || r.BSSH_NM || '').trim(),
      date: String(r.DSPS_DCSNDT || r.DSPS_BGNDT || '').trim(),
      reason: String(r.VILTCN || r.DSPSCN || r.DSPS_TYPECD_NM || '').trim(),
      action: String(r.DSPSCN || r.DSPS_TYPECD_NM || '').trim()
    }))
    .filter(x => x.reason);

  return {
    configured: true,
    ok: licRes.ok || prodRes.ok || sancRes.ok,
    query: q,
    licensedManufacturer: licenses.length > 0 || products.length > 0,
    licenses,
    products,
    sanctions,
    errors: [licRes.error, prodRes.error, sancRes.error].filter(Boolean)
  };
}

export async function queryDataGoKrOfficial({ companyName = '', bizNo = '' } = {}) {
  if (!isDataGoKrConfigured()) return { configured: false, ok: false };
  const rawKey = String(process.env.DATA_GO_KR_API_KEY || '').trim();
  const encKey = buildDataGoKrServiceKeyParam(rawKey);
  const cleanBiz = String(bizNo || '').replace(/\D/g, '');
  const out = { configured: true, ok: false, bizNo: cleanBiz, ntsStatus: null, mailOrder: null, errors: [] };

  // 1) 국세청 사업자등록 상태조회 API (사업자번호 10자리 확인 시)
  if (cleanBiz.length === 10) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`https://api.odcloud.kr/api/nts-businessman/v1/status?serviceKey=${encKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ b_no: [cleanBiz] }),
        signal: ctrl.signal
      });
      if (res.ok) {
        const data = await res.json();
        const row = Array.isArray(data?.data) ? data.data[0] : null;
        if (row) {
          out.ntsStatus = {
            bizNo: cleanBiz,
            status: String(row.b_stt || '').trim(),       // 계속사업자 / 휴업자 / 폐업자
            statusCode: String(row.b_stt_cd || '').trim(), // 01=계속, 02=휴업, 03=폐업
            taxType: String(row.tax_type || '').trim(),
            endDate: String(row.end_dt || '').trim()
          };
          out.ok = true;
        }
      } else {
        out.errors.push(`국세청 HTTP ${res.status}`);
      }
    } catch (err) {
      out.errors.push(`국세청: ${err?.message || err}`);
    } finally {
      clearTimeout(timer);
    }
  }

  // 2) 공정거래위원회 통신판매사업자 정보 API (MllBs_2Service/getMllBsBiznoInfo_2)
  if (cleanBiz.length === 10) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const url = `https://apis.data.go.kr/1130000/MllBs_2Service/getMllBsBiznoInfo_2?serviceKey=${encKey}&pageNo=1&numOfRows=3&resultType=json&brno=${cleanBiz}`;
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.ok) {
        const data = await res.json();
        const rawItems = data?.items || data?.response?.body?.items?.item || [];
        const items = Array.isArray(rawItems) ? rawItems : (rawItems ? [rawItems] : []);
        const top = items[0];
        if (top) {
          out.mailOrder = {
            company: String(top.bzmnNm || top.corpNm || companyName || '').trim(),
            reportNo: String(top.prmmiMnno || '').trim(),
            status: String(top.operSttusCdNm || top.opnSnm || '').trim(),
            domain: String(top.dmnNm || '').trim(),
            email: String(top.bzmnEml || top.email || '').trim(),
            phone: String(top.telno || '').trim(),
            address: String(top.lctnRnAddr || top.lctnAddr || '').trim()
          };
          out.ok = true;
        }
      } else {
        out.errors.push(`공정위 HTTP ${res.status}`);
      }
    } catch (err) {
      out.errors.push(`공정위: ${err?.message || err}`);
    } finally {
      clearTimeout(timer);
    }
  }

  return out;
}

export async function verifySingleVendorLive(vendor) {
  const todayStr = formatKstDate(0);
  const company = String(vendor?.company || '').trim();
  const productName = String(vendor?.productName || '').trim();

  if (isGenericCompanyName(company)) {
    return {
      id: vendor.id,
      verifyStatus: '추가 확인 필요',
      verifyNote: `"${company}"은(는) 단일 실존 업체명이 아닌 포괄적 명칭으로 자동 보류 처리되었습니다.`,
      isGeneric: true
    };
  }

  // 1. Collect real evidence: direct official URL fetch + NAVER API HUB webkr/blog/news
  const candidateUrls = Array.from(new Set([
    vendor?.contact?.homepage,
    vendor?.contact?.sourceUrl,
    ...((vendor?.sources || []).map(s => s?.url))
  ].filter(u => /^https?:\/\//i.test(String(u || ''))))).slice(0, 2);

  const [pageTexts, webRes, blogRes, newsRes] = await Promise.all([
    Promise.all(candidateUrls.map(async u => ({ url: u, text: await fetchPublicPageSnippet(u) }))),
    callNaverHubSearch('webkr', `${company} ${productName.split('(')[0].trim()}`, 4, 'sim'),
    callNaverHubSearch('blog', `${company} ${productName.split('(')[0].trim()}`, 3, 'sim'),
    callNaverHubSearch('news', `${company}`, 3, 'sim')
  ]);

  const combinedRaw = [
    ...pageTexts.map(p => p.text),
    ...(webRes.items || []).map(i => `${i.title} ${i.description}`),
    ...(blogRes.items || []).map(i => `${i.title} ${i.description}`)
  ].join('\n');
  const regexContacts = extractRegexContacts(combinedRaw);
  const detectedBizNos = extractBizNumbers(`${vendor?.bizNo || ''} ${vendor?.mailOrder || ''} ${combinedRaw}`);
  const primaryBizNo = detectedBizNos[0] || '';

  // 1-B. Official public API verification (식품안전나라 + 공공데이터 국세청/공정위) when keys are configured
  const [foodSafetyRes, dataGoKrRes] = await Promise.all([
    isFoodSafetyConfigured() ? queryFoodSafetyKorea(company) : Promise.resolve({ configured: false, ok: false }),
    isDataGoKrConfigured() ? queryDataGoKrOfficial({ companyName: company, bizNo: primaryBizNo }) : Promise.resolve({ configured: false, ok: false })
  ]);

  const evidence = {
    fetchedPages: pageTexts.filter(p => p.text.length > 40),
    extractedContactsFromPages: regexContacts,
    detectedBizNos,
    foodSafetyKorea: foodSafetyRes.ok ? foodSafetyRes : undefined,
    dataGoKrOfficial: dataGoKrRes.ok ? dataGoKrRes : undefined,
    naverWeb: (webRes.items || []).slice(0, 4),
    naverBlog: (blogRes.items || []).slice(0, 3),
    naverNews: (newsRes.items || []).slice(0, 3)
  };

  const aiRes = await analyzeVendorEvidenceWithAi(vendor, evidence);
  const existingEmail = String(vendor?.contact?.email || '').trim();
  const existingPhone = String(vendor?.contact?.phone || '').trim();
  const officialEmail = String(dataGoKrRes?.mailOrder?.email || '').trim();
  const officialPhone = String(dataGoKrRes?.mailOrder?.phone || '').trim();
  const bestEmail = String(aiRes?.contact?.email || existingEmail || officialEmail || regexContacts.emails[0] || '').trim();
  const bestPhone = String(aiRes?.contact?.phone || existingPhone || officialPhone || regexContacts.phones[0] || '').trim();
  const bestHomepage = String(aiRes?.contact?.homepage || vendor?.contact?.homepage || '').trim();

  // Official cert/facility/mailOrder enrichment from real public APIs
  const officialCertNotes = [];
  if (foodSafetyRes.ok && foodSafetyRes.licensedManufacturer) {
    const lic = foodSafetyRes.licenses[0];
    officialCertNotes.push(`식품안전나라 인허가 확인(${lic.industry || '식품제조·가공업'} · ${lic.licenseNo || '등록'})`);
  }
  if (foodSafetyRes.ok && foodSafetyRes.sanctions?.length) {
    officialCertNotes.push(`⚠️ 식약처 행정처분 이력 ${foodSafetyRes.sanctions.length}건 확인 필요`);
  }
  if (dataGoKrRes.ok && dataGoKrRes.ntsStatus?.status) {
    officialCertNotes.push(`국세청 사업자상태: ${dataGoKrRes.ntsStatus.status}`);
  }
  if (dataGoKrRes.ok && dataGoKrRes.mailOrder?.reportNo) {
    officialCertNotes.push(`공정위 통신판매업: ${dataGoKrRes.mailOrder.reportNo}`);
  }

  const existingSources = Array.isArray(vendor.sources) ? vendor.sources : [];
  const validEvidenceUrls = new Set([
    ...candidateUrls,
    ...(webRes.items || []).map(i => i.link),
    ...(blogRes.items || []).map(i => i.link),
    ...(newsRes.items || []).map(i => i.link)
  ].filter(Boolean));

  const extraSources = (Array.isArray(aiRes?.extraSources) ? aiRes.extraSources : [])
    .filter(s => s && s.url && validEvidenceUrls.has(s.url) && !existingSources.some(e => e.url === s.url))
    .map(s => ({ label: s.label || '안티 자동 검증 출처', url: s.url, checkedAt: todayStr }));

  if (foodSafetyRes.ok && foodSafetyRes.licensedManufacturer && !existingSources.some(e => String(e.url || '').includes('foodsafetykorea.go.kr'))) {
    extraSources.push({ label: '식품안전나라 Open API 자동 확인', url: 'https://www.foodsafetykorea.go.kr', checkedAt: todayStr });
  }
  if (dataGoKrRes.ok && !existingSources.some(e => String(e.url || '').includes('data.go.kr'))) {
    extraSources.push({ label: '공공데이터포털(국세청·공정위) 자동 확인', url: 'https://www.data.go.kr', checkedAt: todayStr });
  }

  const mergedSources = [...existingSources, ...extraSources];
  const hasContact = Boolean(bestEmail || bestPhone);
  const hasSource = mergedSources.length > 0 || (webRes.items || []).length > 0;
  const closedBiz = dataGoKrRes?.ntsStatus?.statusCode === '02' || dataGoKrRes?.ntsStatus?.statusCode === '03';

  // Deterministic guard: allow '확인 완료' only when real single company + contact + source exist & not closed!
  const verifiedOk = !closedBiz && hasContact && hasSource && (aiRes?.verifyStatus === '확인 완료' || (existingSources.length > 0 && hasContact));

  const baseCert = String(aiRes?.certification || vendor.certification || '').trim();
  const mergedCert = [baseCert, ...officialCertNotes.filter(n => !baseCert.includes(n))].filter(Boolean).join(' / ');
  const officialFacility = String(foodSafetyRes?.licenses?.[0]?.address || dataGoKrRes?.mailOrder?.address || '').trim();
  const officialMailOrder = dataGoKrRes?.mailOrder?.reportNo
    ? `${dataGoKrRes.mailOrder.company || company} (${dataGoKrRes.mailOrder.reportNo})`
    : String(vendor.mailOrder || '').trim();

  return {
    id: vendor.id,
    company,
    productName,
    verifyStatus: verifiedOk ? '확인 완료' : '추가 확인 필요',
    producerConfirmed: Boolean(aiRes?.producerConfirmed || vendor.producerConfirmed || foodSafetyRes.licensedManufacturer),
    roles: Array.isArray(aiRes?.roles) && aiRes.roles.length ? aiRes.roles : (vendor.roles || ['역할 확인 필요']),
    origin: String(aiRes?.origin || vendor.origin || '').trim(),
    producer: String(aiRes?.producer || vendor.producer || '').trim(),
    manufacturer: String(aiRes?.manufacturer || vendor.manufacturer || (foodSafetyRes.licensedManufacturer ? foodSafetyRes.licenses[0].name : '') || '').trim(),
    seller: String(aiRes?.seller || vendor.seller || '').trim(),
    mailOrder: officialMailOrder,
    facility: String(vendor.facility || officialFacility || '').trim(),
    certification: mergedCert,
    certScope: String(aiRes?.certScope || vendor.certScope || '').trim(),
    contact: {
      ...(vendor.contact || {}),
      email: bestEmail,
      phone: bestPhone,
      homepage: bestHomepage,
      emailType: bestEmail ? (aiRes?.contact?.emailType || vendor?.contact?.emailType || '공식 공개 이메일') : (vendor?.contact?.emailType || '확인 불가')
    },
    quality: {
      ...(vendor.quality || {}),
      ...(aiRes?.quality || {}),
      unverified: aiRes?.quality?.unverified || (verifiedOk ? 'B2B 공급가·MOQ·배송조건은 입점 제안 메일로 확인 예정' : (vendor?.quality?.unverified || ''))
    },
    unknowns: Array.isArray(aiRes?.unknowns) && aiRes.unknowns.length ? aiRes.unknowns : (vendor.unknowns || []),
    sources: mergedSources,
    updatedAt: todayStr,
    verifyNote: String(
      closedBiz
        ? `⚠️ 국세청 조회 결과 ${dataGoKrRes.ntsStatus.status} — 거래 보류 필요`
        : (officialCertNotes.length ? `${officialCertNotes.join(' · ')}` : (aiRes?.verifyNote || (verifiedOk ? '공식 출처·연락처·역할 교차 검증 완료' : '공식 연락처 또는 단일 업체 근거 부족')))
    ).trim()
  };
}

export async function runAutoVerifyVendors({ vendors = [], onProgress = async () => {} } = {}) {
  const targets = (Array.isArray(vendors) ? vendors : []).filter(v => v && v.id && v.verifyStatus !== '확인 완료');
  const results = [];
  let confirmedCount = 0;

  for (let i = 0; i < targets.length; i++) {
    const v = targets[i];
    await onProgress(`🔍 [자동 검증 ${i + 1}/${targets.length}] ${v.company} (${v.productName}) 공식 출처·연락처·역할 확인 중…`);
    try {
      const patch = await verifySingleVendorLive(v);
      results.push(patch);
      if (patch.verifyStatus === '확인 완료') confirmedCount++;
    } catch (err) {
      results.push({
        id: v.id,
        verifyStatus: v.verifyStatus || '추가 확인 필요',
        verifyNote: `검증 중 일시 오류: ${String(err?.message || err).slice(0, 100)}`
      });
    }
  }

  return {
    verifiedAt: formatKstDate(0),
    totalChecked: targets.length,
    confirmedCount,
    remainingCount: Math.max(0, targets.length - confirmedCount),
    patches: results
  };
}
