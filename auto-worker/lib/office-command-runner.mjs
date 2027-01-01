/* ============================================================================
 * 밥상충전소 AI 에이전트 사무실 — 자연어 지시 실제 AI 실행 & 결과 보고 엔진
 * - 대표님이 사무실 [바비에게] 입력창에서 업무를 지시하면
 *   1) 바비 선접수 -> 2) 실제 자사몰(밥상충전소)·스튜디오·소싱풀 데이터 조회 ->
 *   3) 적합 담당 직원 배정(실시간 사무실 의자 착석·작업 표시) ->
 *   4) OpenRouter AI(Claude Sonnet / GPT-4o-mini / Gemini) 실제 결과물 작성 ->
 *   5) 바비 검수 -> 대표님 화면 보고서함 + 텔레그램 실제 결과 보고까지 End-to-End 실행!
 * ============================================================================ */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import { STUDIO_ROOT } from './env.mjs';
import {
  readMeta, updateMeta, readStateDoc, writeStateDoc, uploadFileToDrive, saveArchiveRecord,
  notifyTelegram, kstLabel, kstDateStr,
  upsertOfficeLiveTask, completeOfficeLiveTask
} from './firebase-client.mjs';
import { rebuildEditedShortsVideo } from './studio-runner.mjs';

const AGENT_META = {
  babi:         { name: '총괄 바비',   role: '총괄 오케스트레이터 · 업무 정리 및 보고', moduleUrl: './ai-office.html',       moduleLabel: 'AI 에이전트 사무실' },
  anti:         { name: '개발 안티',   role: '코드 개발 · 자동화 워커 · 연동 점검',    moduleUrl: './review.html',          moduleLabel: '5채널 자동 발행실' },
  research:     { name: '리서치 대리', role: '시장·키워드·리뷰·경쟁사 자료 조사',       moduleUrl: './detail-builder.html',  moduleLabel: '상세페이지 리서치' },
  sourcing:     { name: '소싱 과장',   role: '국내 농수산물·가공식품 입점 후보 소싱',   moduleUrl: './sourcing.html',        moduleLabel: '입점 후보 소싱' },
  detail:       { name: '상세 과장',   role: '상세페이지 8섹션 설득 카피·FAQ 기획',     moduleUrl: './detail-builder.html',  moduleLabel: '상세페이지 구성' },
  design:       { name: '디자인 과장', role: '상세 화보·컷 구도·이미지 생성 프롬프트',   moduleUrl: './detail-builder.html',  moduleLabel: '상세 디자인 화보' },
  blog:         { name: '블로그 과장', role: '네이버 SEO 블로그 원고·스튜디오카드 기획', moduleUrl: './blog-generator.html',  moduleLabel: '네이버 블로그 생성' },
  video_script: { name: '영상 과장',   role: '숏폼 30초·롱폼 시나리오·대본·자막 구성',  moduleUrl: './shorts-generator.html', moduleLabel: '영상 자동제작' },
  video_dir:    { name: '영상 부장',   role: '실사 숏폼·드라마 영상 연출·촬영 컷 구성',  moduleUrl: './shorts-generator.html', moduleLabel: '영상 자동제작' },
  qa:           { name: '검수 부장',   role: '교차 검수·브랜드 규정·품질 판정',         moduleUrl: './review.html',          moduleLabel: '최종 검수실' }
};

function chooseSpecialists(cmd, hintIds = []) {
  const cleanHints = (Array.isArray(hintIds) ? hintIds : []).filter(id => id && id !== 'babi' && AGENT_META[id]);
  const text = String(cmd || '');
  const matched = [];
  const add = id => { if (AGENT_META[id] && !matched.includes(id)) matched.push(id); };

  // Priority by task intent (scenario/video beats generic "오토커머스" keyword!)
  if (/시나리오|대본|스크립트|스토리보드|자막|내레이션|나레이션/i.test(text)) add('video_script');
  if (/숏폼|숏츠|릴스|틱톡|영상|롱폼|드라마|실사|유튜브/i.test(text)) {
    if (!matched.includes('video_script')) add('video_script');
    add('video_dir');
  }
  if (/블로그|포스팅|원고|seo/i.test(text)) add('blog');
  if (/디자인|화보|썸네일|배너|누끼|이미지\s*프롬프트/i.test(text)) add('design');
  if (/상세페이지|상세\s*페이지|카피|faq|8섹션/i.test(text)) add('detail');
  if (/소싱|입점|공급업체|후보\s*추천|산지/i.test(text)) add('sourcing');
  if (/리서치|시장\s*조사|키워드\s*분석|경쟁사|트렌드\s*정리/i.test(text)) add('research');
  if (/검수|품질|팩트체크|점검/i.test(text)) add('qa');
  if (/코드|버그|오류|수정해|개발|워커|api\s*연동/i.test(text)) add('anti');
  // 수정 지시(자막·스크립트 구간 패치 등) 감지
  if (/수정|패치|고쳐|잘린|구간|잘렸|바꿔|변경|교체/i.test(text)) {
    if (!matched.includes('video_script') && /자막|스크립트|대본|시나리오|나레이션|내레이션/i.test(text)) add('video_script');
    if (!matched.includes('anti')) add('anti');
  }

  if (matched.length) return matched.slice(0, 3);
  if (cleanHints.length) return cleanHints.slice(0, 3);
  return ['babi'];
}

async function fetchStoreCatalogTitles() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch('https://ruahfnb848.flexg.shop/', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BabsangOfficeBot/1.0)' },
      signal: ctrl.signal
    });
    if (!res.ok) return [];
    const html = await res.text();
    const titles = new Set();
    // Extract product titles from common shop markup (alt/title/prdName/name)
    const patterns = [
      /class="[^"]*(?:prd|prod|item|goods)[^"]*(?:name|tit|title)[^"]*"[^>]*>([^<]{3,60})</gi,
      /alt="([^"]{4,55}(?:kg|g|ml|L|구|입|팩|봉|세트|식초|기름|떡국|유정란|감귤|고구마|과메기|굴|곶감|땅콩|김치|된장|꿀|한우|돼지|사과|배|딸기)[^"]{0,20})"/gi
    ];
    for (const re of patterns) {
      let m;
      while ((m = re.exec(html)) !== null && titles.size < 16) {
        const t = String(m[1] || '').replace(/\s+/g, ' ').trim();
        if (t.length >= 4 && !/배너|로고|아이콘|버튼|화살표|대표/.test(t)) titles.add(t);
      }
    }
    return Array.from(titles).slice(0, 12);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function readLocalSourcingSummary() {
  try {
    const p = path.join(STUDIO_ROOT, 'assets', 'sourcing-data.js');
    if (!fs.existsSync(p)) return [];
    const raw = fs.readFileSync(p, 'utf8');
    const names = [];
    const re = /"productName"\s*:\s*"([^"]+)"[\s\S]{0,220}?"company"\s*:\s*"([^"]+)"/g;
    let m;
    while ((m = re.exec(raw)) !== null && names.length < 10) {
      names.push(`${m[1]} (${m[2]})`);
    }
    return Array.from(new Set(names));
  } catch {
    return [];
  }
}

const RUAHPICK_WEB_URL = 'https://babting22.github.io/ruahpick-autocommerce/';
const RUAHPICK_STUDIO_URL = 'https://babting22.github.io/ruahpick-autocommerce/content/';
const RUAHPICK_PRODUCTS_URL = 'https://babting22.github.io/ruahpick-autocommerce/products/';
const RUAHPICK_API_BASE = String(process.env.RUAHPICK_API_URL || 'https://ruahpick-autocommerce-api.onrender.com').replace(/\/+$/, '');

function resolveStudioTarget(brandInfo, specialists = [], isVideoRender = false) {
  if (brandInfo?.isAutoCommerce) {
    const isContentOrVideo = isVideoRender || specialists.some(id => ['video_script', 'video_dir', 'detail', 'design'].includes(id));
    if (isContentOrVideo) {
      return { url: RUAHPICK_STUDIO_URL, label: '루아픽 상세·숏폼 스튜디오' };
    }
    if (specialists.includes('sourcing')) {
      return { url: RUAHPICK_PRODUCTS_URL, label: '루아픽 소싱·프라이싱·승인' };
    }
    return { url: RUAHPICK_WEB_URL, label: '루아픽 오토커머스' };
  }
  if (isVideoRender) {
    return { url: './review.html', label: '최종 검수 · 5채널 발행' };
  }
  const primaryMeta = AGENT_META[specialists[0] || 'babi'] || AGENT_META.babi;
  return { url: primaryMeta.moduleUrl, label: primaryMeta.moduleLabel };
}

// Verified fallback snapshot of Ruah Pick Auto-Commerce active products (used ONLY if Render API temporarily returns 502/timeout)
const RUAHPICK_FALLBACK_PRODUCTS = [
  { name: '미니 대용량 3구 가습기 USB 거실 침실 무드등 2L', price: 33100, status: 'SALE', storeNo: '13981344316' },
  { name: '심플 방한 마스크형 넥워머(남성용)', price: 9500, status: 'SALE', storeNo: '13981343947' },
  { name: '속옷 양말 집게형 건조대 원형 옷걸이 행거', price: 9100, status: 'SALE', storeNo: '13981343562' },
  { name: '안전 반사띠 넥워머 바라클라바(카키)', price: 11100, status: 'SALE', storeNo: '13980991717' },
  { name: 'USB 무드등 가습기 충전식가습기 탁상가습기 데스크가습기 차량용가습기', price: 18800, status: 'SALE', storeNo: '13973359469' },
  { name: '360도 무드등 주황 옷장센서등 방무드등', price: 20100, status: 'SALE', storeNo: '13960056344' },
  { name: '인체감응 무드등 주황 센서야간등 충전식센서등 센서무드등', price: 11300, status: 'SALE', storeNo: '13956885758' }
];

function detectTargetBrand(cmd, bizScope) {
  const txt = String(cmd || '');
  if (/루아픽|ruahpick|오토커머스|스마트스토어|가습기|센서등|무드등|넥워머|건조대|바라클라바/i.test(txt)) {
    return {
      key: 'ruahpick',
      label: '루아픽 오토커머스',
      customerBrand: '루아픽 (Ruah Pick)',
      siteUrl: RUAHPICK_WEB_URL,
      isAutoCommerce: true
    };
  }
  if (/de\s*phos|디포스|외부\s*제휴/i.test(txt) || bizScope === 'dephos') {
    return {
      key: 'dephos',
      label: 'De Phos 외부 제휴',
      customerBrand: 'De Phos',
      siteUrl: '',
      isAutoCommerce: false
    };
  }
  return {
    key: 'babsang',
    label: '밥상충전소',
    customerBrand: '밥상충전소',
    siteUrl: 'https://ruahfnb848.flexg.shop/',
    isAutoCommerce: false
  };
}

async function fetchRuahPickProducts() {
  const candidates = [
    'http://127.0.0.1:8000',
    RUAHPICK_API_BASE
  ].filter(Boolean);
  let lastErr = '';
  for (const base of candidates) {
    const url = `${base}/api/products`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), base.includes('127.0.0.1') ? 3500 : 10000);
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'BabsangOfficeWorker/1.0' },
        signal: ctrl.signal
      });
      if (res.ok) {
        const data = await res.json();
        const rawList = Array.isArray(data) ? data : (Array.isArray(data?.products) ? data.products : (Array.isArray(data?.items) ? data.items : []));
        const items = rawList
          .filter(p => p && (p.name || p.title || p.product_name))
          .slice(0, 20)
          .map(p => {
            const imgArr = Array.isArray(p.image_urls) ? p.image_urls.filter(Boolean)
              : (Array.isArray(p.images) ? p.images.filter(Boolean) : []);
            const firstImg = String(imgArr[0] || p.image_url || p.thumbnail || p.main_image || p.img_url || '').trim();
            return {
              id: String(p.id || '').trim(),
              name: String(p.name || p.title || p.product_name || '').trim(),
              price: Number(p.main_option_price || p.hook_option_price || p.sale_price || p.price || p.selling_price || 0) || null,
              status: String(p.status || p.market_status || '').trim(),
              category: String(p.category || '').trim(),
              hasContent: Boolean(p.has_content),
              imageUrls: imgArr,
              imageUrl: firstImg
            };
          });
        if (items.length) {
          return {
            live: true,
            apiBase: base,
            items,
            sourceNote: `루아픽 오토커머스 라이브 백엔드(${base}) 실시간 조회 (${items.length}건)`
          };
        }
      } else {
        lastErr = `${base} HTTP ${res.status}`;
      }
    } catch (err) {
      lastErr = `${base} ${err?.message || String(err)}`;
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    live: false,
    apiBase: '',
    items: RUAHPICK_FALLBACK_PRODUCTS,
    sourceNote: `루아픽 백엔드 일시 응답 지연(${lastErr}) → 최근 검증된 루아픽 오토커머스 활성 상품 7건 기준`
  };
}

async function gatherRealWorkspaceContext(meta, brandInfo) {
  // 1) 오토커머스(루아픽) 지시 -> 반드시 루아픽 오토커머스 상품만 조회 (밥상충전소 식품과 절대 혼용 금지!)
  if (brandInfo.key === 'ruahpick') {
    const rp = await fetchRuahPickProducts();
    const lines = [
      `[${rp.sourceNote}]`,
      `웹 관리화면: ${RUAHPICK_STUDIO_URL}`
    ];
    rp.items.forEach((p, idx) => {
      const priceStr = p.price ? ` · ${p.price.toLocaleString('ko-KR')}원` : '';
      const stStr = p.status ? ` · ${p.status}` : '';
      lines.push(`${idx + 1}. ${p.name}${priceStr}${stStr}`);
    });
    return { text: lines.join('\n'), ruahPickLive: rp.live, apiBase: rp.apiBase, items: rp.items, sourceNote: rp.sourceNote };
  }

  // 2) 밥상충전소(농수산물·식품 자사몰) 지시 -> 밥상충전소 자사몰 + 스튜디오 + 검증 소싱 풀 조회
  const storeProducts = await fetchStoreCatalogTitles();
  const sourcingPool = readLocalSourcingSummary();
  const recentProducts = Array.from(new Set(
    (meta.reviewQueue || [])
      .map(r => String(r?.productName || '').trim())
      .filter(s => s.length >= 3 && !/인사|크리스마스|새해 복/.test(s))
  )).slice(0, 10);

  const lines = [];
  if (storeProducts.length) {
    lines.push(`[밥상충전소 자사몰(ruahfnb848.flexg.shop) 실시간 노출 상품]`);
    storeProducts.forEach(p => lines.push(`- ${p}`));
  }
  if (recentProducts.length) {
    lines.push(`[최근 밥상충전소 스튜디오 제작 상품]`);
    recentProducts.forEach(p => lines.push(`- ${p}`));
  }
  if (sourcingPool.length) {
    lines.push(`[검증 완료 입점 후보 소싱 풀 (공식 검증 업체)]`);
    sourcingPool.forEach(p => lines.push(`- ${p}`));
  }
  const joined = lines.join('\n') || '현재 등록 상품: 난각번호 1번 자연방사 무항생제 유정란, 우리쌀 오색 복 떡국떡 500g, 유기농 황금매실 식초 380ml, 대성농협 생알땅콩 500g';
  return { text: joined, ruahPickLive: null, sourceNote: '밥상충전소 자사몰·스튜디오·소싱 풀 조회' };
}

async function callOfficeAi({ systemPrompt, userPrompt }) {
  const orKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  const errs = [];
  if (!orKey) throw new Error('OPENROUTER_API_KEY가 auto-worker/.env에 없습니다.');

  // Prefer high-craft Korean writing models with fast reliable fallback
  const models = [
    String(process.env.OPENROUTER_OFFICE_MODEL || '').trim() || 'anthropic/claude-sonnet-4.6',
    'openai/gpt-4o-mini',
    'google/gemini-2.5-flash'
  ];

  for (const model of models) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${orKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://babting22.github.io/work-studio/ai-office.html',
          'X-Title': 'Babsang AI Agent Office'
        },
        body: JSON.stringify({
          model,
          temperature: 0.65,
          max_tokens: 1800,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ]
        }),
        signal: ctrl.signal
      });
      if (!res.ok) {
        const errTxt = (await res.text().catch(() => '')).slice(0, 120);
        errs.push(`${model}: HTTP ${res.status} ${errTxt}`);
        continue;
      }
      const data = await res.json();
      const text = String(data?.choices?.[0]?.message?.content || '').trim();
      if (text.length < 20) {
        errs.push(`${model}: 응답 비어 있음`);
        continue;
      }
      return { text, model };
    } catch (err) {
      errs.push(`${model}: ${err?.message || err}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`AI 실행 실패 (${errs.join(' / ')})`);
}

/**
 * 수정 지시 감지: "14~20초 자막이 '거'로 잘렸다" 같은 패턴을 파싱해
 * 실제 스튜디오 파일(shorts-generator 등)에서 해당 구간을 검색·치환 패치합니다.
 * @returns {{ patched: boolean, filePath: string|null, detail: string }}
 */
function parseAndApplyEditCommand(cmdText) {
  const result = { patched: false, filePath: null, detail: '' };

  // 패턴 1: "N~M초 [자막|스크립트|대본] '구 텍스트' → '신 텍스트'" 형태
  const rangeReplaceRe = /(\d+)\s*[~\-–]\s*(\d+)\s*초[^'"]*['"]([^'"]{1,120})['"]\s*(?:→|->|를?\s*['"]([^'"]{1,120})['"])/;
  const m1 = rangeReplaceRe.exec(cmdText);
  if (m1) {
    const [, startSec, endSec, oldText, newText] = m1;
    if (oldText && newText) {
      return _patchSubtitleInFiles(oldText.trim(), newText.trim(), `${startSec}~${endSec}초 구간`);
    }
  }

  // 패턴 2: "'구 텍스트'를 '신 텍스트'로 수정" 형태
  const simpleReplaceRe = /['"]([^'"]{2,120})['"]\s*(?:를?|을?|은?|이?)\s*['"]([^'"]{2,120})['"]\s*(?:로|으로|로\s*수정|으로\s*수정|로\s*바꿔|으로\s*바꿔)/;
  const m2 = simpleReplaceRe.exec(cmdText);
  if (m2) {
    const [, oldText, newText] = m2;
    return _patchSubtitleInFiles(oldText.trim(), newText.trim(), '지정 텍스트');
  }

  // 패턴 3: "N~M초 구간이 '거'로 잘렸다" → 잘린 텍스트 감지 (신 텍스트 없으면 AI 보고만)
  const truncatedRe = /(\d+)\s*[~\-–]\s*(\d+)\s*초[^'"]*['"]([^'"]{1,60})['"]\s*(?:로|으로)?\s*잘/;
  const m3 = truncatedRe.exec(cmdText);
  if (m3) {
    const [, startSec, endSec, truncText] = m3;
    result.detail = `⚠️ ${startSec}~${endSec}초 구간 자막이 '${truncText}'로 잘린 것이 감지되었습니다. 수정할 전체 텍스트를 함께 지시해 주시면 자동 패치합니다.`;
    result.patched = false;
    return result;
  }

  return result;
}

function _patchSubtitleInFiles(oldText, newText, rangeLabel) {
  const result = { patched: false, filePath: null, detail: '' };
  // 검색 대상 파일 목록 (스튜디오 내 자막·스크립트 관련 파일)
  const candidatePaths = [
    path.join(STUDIO_ROOT, 'assets', 'shorts-scripts.js'),
    path.join(STUDIO_ROOT, 'assets', 'subtitle-data.js'),
    path.join(STUDIO_ROOT, 'assets', 'video-scripts.js'),
    path.join(STUDIO_ROOT, 'shorts-generator.html'),
    path.join(STUDIO_ROOT, 'assets', 'studio-data.js')
  ];

  for (const filePath of candidatePaths) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const original = fs.readFileSync(filePath, 'utf8');
      if (!original.includes(oldText)) continue;
      const patched = original.split(oldText).join(newText);
      fs.writeFileSync(filePath, patched, 'utf8');
      const relPath = path.relative(STUDIO_ROOT, filePath);
      result.patched = true;
      result.filePath = relPath;
      result.detail = `✅ [자동 패치 완료] ${rangeLabel} — '${oldText}' → '${newText}' (파일: ${relPath})`;
      console.log(`🔧 [파일 패치] ${relPath}: '${oldText}' → '${newText}'`);
      return result;
    } catch (patchErr) {
      result.detail = `❌ 파일 패치 오류 (${path.basename(filePath)}): ${String(patchErr?.message || patchErr).slice(0, 120)}`;
    }
  }

  if (!result.patched && !result.detail) {
    result.detail = `⚠️ [패치 대상 없음] ${rangeLabel} — '${oldText}' 텍스트를 스튜디오 파일에서 찾지 못했습니다. AI 결과물로 수동 반영이 필요합니다.`;
  }
  return result;
}

function isVideoGenerationCommand(cmd) {
  const txt = String(cmd || '').trim();
  if (!txt) return false;
  if (/[?？]$|어디서|어떻게|방법|알려|뭐야|가능해/.test(txt)) return false;
  const imperativeVideo =
    /(?:영상|숏폼|숏츠|릴스|틱톡)\s*(?:을|를|도)?\s*(?:생성|제작|렌더|렌더링|만들|뽑아|진행)(?:어줘|어\s*줘|어봐|어\s*봐|어|해|해줘|해\s*줘|진행|진행해|시작|시작해|부탁|줘|해봐|해\s*봐|하자|고|고고|해라|시켜)/i.test(txt) ||
    /(?:영상|숏폼|숏츠|릴스|틱톡)\s*(?:생성|제작)\s*(?:진행|시작|실행)/i.test(txt);
  if (!imperativeVideo) return false;
  if (/(?:시나리오|대본|스크립트|스토리보드)\s*(?:만|을|를)?\s*(?:구성|작성|써|짜|만들|기획)(?:해|해줘|해봐|줘)?[.!]*$/.test(txt)) return false;
  return true;
}

function resolveRecentContext(meta, currentCmdId, cmdText) {
  const nowMs = Date.now();
  const recentDone = (Array.isArray(meta?.officeCommands) ? meta.officeCommands : [])
    .filter(c => c && c.id !== currentCmdId && c.status === 'done' && c.resultBody)
    .filter(c => {
      const ts = Date.parse(c.completedAt || c.updatedAt || c.createdAt || '');
      return Number.isFinite(ts) && (nowMs - ts) < 2 * 60 * 60 * 1000;
    })
    .slice(0, 3);

  const explicitBabsang = /밥상충전소|유정란|떡국|과메기|감귤|고구마|식초|땅콩|생굴|곶감|딸기/i.test(cmdText);
  const explicitRuahPick = /루아픽|ruahpick|오토커머스|스마트스토어|가습기|센서등|무드등|넥워머|건조대|바라클라바/i.test(cmdText);

  let inheritedBrand = null;
  if (!explicitBabsang && !explicitRuahPick && recentDone.length) {
    const latest = recentDone[0];
    const combined = `${latest.cmd || ''} ${latest.resultTitle || ''} ${(latest.resultBody || '').slice(0, 400)}`;
    if (/루아픽|오토커머스|가습기|무드등|센서등|넥워머|건조대|바라클라바/i.test(combined)) {
      inheritedBrand = detectTargetBrand('루아픽 오토커머스', '');
    }
  }

  const latestScenario = recentDone.find(c => /시나리오|컷\s*1|대본|자막|내레이션|숏폼|영상/i.test(`${c.cmd || ''} ${(c.resultBody || '').slice(0, 500)}`)) || recentDone[0] || null;

  const summaryLines = recentDone.map((c, idx) =>
    `[직전 기록 ${idx + 1} · ${c.updatedLabel || c.createdLabel || ''}] 지시: "${c.cmd}"\n결과 발췌: ${String(c.resultBody || '').slice(0, 480).replace(/\n+/g, ' / ')}`
  );

  return {
    inheritedBrand,
    latestScenario,
    summaryText: summaryLines.join('\n\n')
  };
}

async function fetchImageAsDataUrl(url) {
  if (!url || !/^https?:\/\//i.test(url)) return '';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RuahStudioWorker/1.0)' },
      signal: ctrl.signal
    });
    if (!res.ok) return '';
    const ct = String(res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!ct.startsWith('image/')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1500 || buf.length > 6 * 1024 * 1024) return '';
    return `data:${ct};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function stripForbiddenHashtags(raw) {
  return String(raw || '')
    .split(/\s+/)
    .filter(t => t && !/^#(shorts|쇼츠|숏츠)$/i.test(t) && !/루아에프앤비/i.test(t))
    .join(' ');
}

function extractJsonObject(rawText) {
  const s = String(rawText || '').trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : s;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(candidate.slice(start, end + 1)); } catch { return null; }
}

// Long-running JSON POST without Undici's 300s default headersTimeout (supports up to 8 min video generation!)
function postJsonLong(urlStr, payload, timeoutMs = 480000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const body = JSON.stringify(payload);
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: `${u.pathname}${u.search}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      },
      timeout: timeoutMs
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let json = {};
        try { json = JSON.parse(raw); } catch { json = { raw }; }
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode || 0, json });
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error(`영상 생성 응답 시간 초과 (${Math.round(timeoutMs / 60000)}분)`));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function executeRuahPickDramaVideo({
  cmdId, cmdText, brandInfo, scopeLabel, ctxRes, recentCtx, liveTaskId, markCmd, resumeCheckpoint = null, onCheckpoint = null
}) {
  const apiBase = ctxRes.apiBase || resumeCheckpoint?.apiBase || '';
  const rpItems = (Array.isArray(ctxRes.items) ? ctxRes.items : []).filter(p => p && p.id);
  if (!apiBase || (!rpItems.length && !resumeCheckpoint?.productId)) {
    throw new Error('루아픽 오토커머스 백엔드에 연결되지 않아 실사 숏폼을 생성할 수 없습니다. 빈 화면 영상 생성을 차단했으니 루아픽 서버 실행 후 다시 지시해 주세요.');
  }

  let target = null;
  let planned = null;
  const resumingFromGenerate = Boolean(resumeCheckpoint?.stage === 'shortform_generate' && resumeCheckpoint?.productId);

  if (resumingFromGenerate) {
    target = rpItems.find(p => p.id === resumeCheckpoint.productId) || {
      id: resumeCheckpoint.productId,
      name: resumeCheckpoint.productName || '루아픽 상품',
      hasContent: true
    };
    planned = resumeCheckpoint.planned || null;
    console.log(`🔄 [루아픽 체크포인트 재개] 멈췄던 단계(실사 MP4 생성)부터 이어서 진행: ${target.name} (id=${target.id})`);
  } else {
    // Pick matching RuahPick product (by keyword in command/recent scenario, or prefer hasContent=true with real image)
    const searchTokens = `${cmdText} ${recentCtx?.latestScenario?.cmd || ''}`
      .toLowerCase()
      .replace(/(루아픽|오토커머스|숏폼|영상|생성|제작|진행|시나리오|구성|하나|찾아서|골라서|만들어|해줘|해)/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 2);
    target = rpItems.find(p => searchTokens.some(tok => p.name.toLowerCase().includes(tok)))
      || rpItems.find(p => p.hasContent && p.imageUrl)
      || rpItems.find(p => p.imageUrl)
      || rpItems[0];
  }

  const productName = target.name;
  console.log(`🎬 [루아픽 4인 에이전트 실사 엔진 직접 호출] ${productName} (id=${target.id}, backend=${apiBase}${resumingFromGenerate ? ', 체크포인트 재개' : ''})`);

  await markCmd({
    status: 'running',
    stage: 'working',
    assigneeNames: '영상 과장 · 영상 부장',
    primaryAgentId: 'video_dir'
  });

  if (!resumingFromGenerate) {
    await upsertOfficeLiveTask({
      id: liveTaskId,
      agentId: 'video_script',
      stage: 'working',
      title: `${productName} — 루아픽 실사 드라마 숏폼 기획`,
      detail: `[${scopeLabel}] 루아픽 4인 에이전트 시나리오·실사 연출 기획 중…`,
      assignedBy: 'babi',
      source: 'pc_worker',
      moduleUrl: RUAHPICK_STUDIO_URL,
      progress: 22,
      stepLabel: '2/4 · 시나리오·연출 기획',
      expectedSec: 210,
      ttlMinutes: 20
    });

    // Ensure 8-section content exists for this product
    if (!target.hasContent) {
      const genContentRes = await fetch(`${apiBase}/api/contents/${encodeURIComponent(target.id)}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dispatch_webhook: false, tone: 'brand' })
      });
      if (!genContentRes.ok) {
        const errTxt = await genContentRes.text().catch(() => '');
        throw new Error(`루아픽 8섹션 기초 콘텐츠 생성 실패 (HTTP ${genContentRes.status}: ${errTxt.slice(0, 120)})`);
      }
    }

    // Step 1: Plan drama scenario via RuahPick's own drama planner
    try {
      const planCtrl = new AbortController();
      const planTimer = setTimeout(() => planCtrl.abort(), 90000);
      const planRes = await fetch(`${apiBase}/api/contents/${encodeURIComponent(target.id)}/shortform/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_concept: cmdText,
          store_cta_text: '루아픽 스토어에서 지금 확인하기 →',
          bgm_mood: 'warm_drama'
        }),
        signal: planCtrl.signal
      });
      clearTimeout(planTimer);
      if (planRes.ok) {
        const planData = await planRes.json();
        planned = planData?.scenario || null;
      }
    } catch (e) {
      console.warn(`⚠️ [루아픽 시나리오 자동 기획 스킵]: ${e?.message || e}`);
    }
  }

  // Save checkpoint BEFORE Step 2 so if Step 2 fails (e.g. AI credits), "막힘 해제" resumes right here!
  const cp = {
    stage: 'shortform_generate',
    stageLabel: '실사 드라마 MP4 생성 단계',
    productId: target.id,
    productName,
    apiBase,
    planned: planned ? {
      drama_title: planned.drama_title || '',
      scenario_summary: planned.scenario_summary || '',
      store_cta_text: planned.store_cta_text || '루아픽 스토어에서 지금 확인하기 →',
      bgm_mood: planned.bgm_mood || 'warm_drama'
    } : null
  };
  if (typeof onCheckpoint === 'function') onCheckpoint(cp);
  await markCmd({ checkpoint: cp });

  // Step 2: Generate REAL live-action drama MP4 via RuahPick's 4-agent drama engine (with 15s live progress heartbeat!)
  const genStartMs = Date.now();
  await upsertOfficeLiveTask({
    id: liveTaskId,
    agentId: 'video_dir',
    stage: 'working',
    title: `${productName} — 루아픽 실사 드라마 MP4 생성`,
    detail: resumingFromGenerate
      ? `[${scopeLabel}] 🔄 막힘 해제 재개 · 저장된 시나리오부터 실사 드라마 MP4 생성 시작 (보통 1~4분 소요)…`
      : `[${scopeLabel}] 루아픽 4인 에이전트가 실제 상품 이미지 기반 실사 드라마 MP4 제작 시작 (보통 1~4분 소요)…`,
    assignedBy: 'babi',
    source: 'pc_worker',
    moduleUrl: RUAHPICK_STUDIO_URL,
    progress: 38,
    stepLabel: '3/4 · 실사 드라마 MP4 생성',
    expectedSec: 210,
    ttlMinutes: 20
  });

  const hbTimer = setInterval(() => {
    const elSec = Math.max(1, Math.round((Date.now() - genStartMs) / 1000));
    const elMin = Math.floor(elSec / 60);
    const elRem = elSec % 60;
    const elTxt = elMin > 0 ? `${elMin}분 ${elRem}초` : `${elSec}초`;
    const estPct = Math.min(88, Math.round(38 + (1 - Math.exp(-elSec / 130)) * 50));
    const phaseTxt = elSec < 35
      ? '1막 실사 컷 생성 중'
      : elSec < 95
        ? '2막 실사 컷 생성 중'
        : elSec < 160
          ? 'BGM·루아픽 엔딩 합성 및 MP4 인코딩 중'
          : '고화질 MP4 최종 인코딩 마무리 중';
    upsertOfficeLiveTask({
      id: liveTaskId,
      agentId: 'video_dir',
      stage: 'working',
      title: `${productName} — 루아픽 실사 드라마 MP4 생성`,
      detail: `[${scopeLabel}] ${phaseTxt} (경과 ${elTxt} · 워커 정상 응답 중)`,
      assignedBy: 'babi',
      source: 'pc_worker',
      moduleUrl: RUAHPICK_STUDIO_URL,
      progress: estPct,
      stepLabel: `3/4 · ${phaseTxt}`,
      expectedSec: 210,
      ttlMinutes: 20
    }).catch(() => {});
  }, 15000);

  const beforeGenMs = Date.now();
  let genJson = null;
  try {
    const genRes = await postJsonLong(
      `${apiBase}/api/contents/${encodeURIComponent(target.id)}/shortform/generate`,
      {
        drama_title: planned?.drama_title || undefined,
        scenario_text: planned?.scenario_summary || undefined,
        store_cta_text: planned?.store_cta_text || '루아픽 스토어에서 지금 확인하기 →',
        bgm_mood: planned?.bgm_mood || 'warm_drama',
        duration_seconds: 18,
        aspect_ratio: '9:16',
        include_dialogue: false,
        include_subtitles: false
      },
      480000
    );
    genJson = genRes.json || {};
    if (!genRes.ok) {
      throw new Error(genJson?.detail || `루아픽 실사 숏폼 생성 실패 (HTTP ${genRes.status})`);
    }
  } catch (genErr) {
    // Proxy/network drop recovery: Render proxy may close idle HTTP after ~5m while backend still finishes Veo MP4!
    const isProxyDrop = /socket hang up|ECONNRESET|timeout|fetch failed|502|504/i.test(String(genErr?.message || genErr));
    if (!isProxyDrop) throw genErr;
    console.warn(`⚠️ [루아픽 연결 끊김 → 백엔드 완성 여부 최대 3분 자동 회수 조회]: ${genErr.message}`);
    let recovered = null;
    for (let poll = 0; poll < 12; poll++) {
      await new Promise(r => setTimeout(r, 15000));
      try {
        const chk = await fetch(`${apiBase}/api/contents/${encodeURIComponent(target.id)}`).then(r => r.ok ? r.json() : null);
        const tsf = chk?.builder_state?.top_shortform;
        if (tsf?.status === 'COMPLETED' && tsf?.video_url) {
          const vMatch = String(tsf.video_url).match(/[?&]v=(\d+)/);
          const vSec = vMatch ? Number(vMatch[1]) : 0;
          if (!vSec || vSec * 1000 >= beforeGenMs - 60000) {
            recovered = { shortform: tsf, builder_state: chk.builder_state };
            console.log(`✅ [백엔드 완성 영상 자동 회수 성공] ${tsf.video_url}`);
            break;
          }
        } else if (tsf?.status === 'FAILED' && tsf?.failure_reason) {
          throw new Error(tsf.failure_reason);
        }
      } catch (pollErr) {
        if (/크레딧|실패|402/.test(String(pollErr?.message || ''))) throw pollErr;
      }
    }
    if (!recovered) throw genErr;
    genJson = recovered;
  } finally {
    clearInterval(hbTimer);
  }

  await upsertOfficeLiveTask({
    id: liveTaskId,
    agentId: 'video_dir',
    stage: 'working',
    title: `${productName} — 루아픽 실사 드라마 MP4 생성`,
    detail: `[${scopeLabel}] 실사 MP4 생성 완료! 구글 드라이브 백업 및 검수실 등록 중…`,
    assignedBy: 'babi',
    source: 'pc_worker',
    moduleUrl: RUAHPICK_STUDIO_URL,
    progress: 92,
    stepLabel: '4/4 · 드라이브 백업 · 검수실 등록',
    expectedSec: 210,
    ttlMinutes: 20
  });

  const sf = genJson?.shortform || genJson?.builder_state?.top_shortform || {};
  const rawVideoUrl = String(sf.video_url || '').trim();
  const localVideoPath = String(sf.video_local_path || '').trim();
  const fullVideoUrl = rawVideoUrl
    ? (/^https?:\/\//i.test(rawVideoUrl) ? rawVideoUrl : `${apiBase}${rawVideoUrl.startsWith('/') ? '' : '/'}${rawVideoUrl}`)
    : '';
  const videoName = path.basename(localVideoPath || fullVideoUrl.split('?')[0] || `ruahpick_${target.id.slice(0, 8)}.mp4`);

  if (!localVideoPath && !fullVideoUrl) {
    throw new Error('루아픽 실사 숏폼 엔진이 영상 파일 경로를 반환하지 않았습니다.');
  }

  // Backup real MP4 to Google Drive when local file is accessible
  let driveUrl = '';
  let folderUrl = '';
  if (localVideoPath && fs.existsSync(localVideoPath)) {
    try {
      const up = await uploadFileToDrive({
        filePath: localVideoPath,
        fileName: videoName,
        mimeType: 'video/mp4',
        folderName: productName,
        kind: 'shorts',
        kindLabel: '루아픽 실사 드라마 숏폼',
        title: sf.drama_title || productName,
        brand: '루아픽',
        summary: `[루아픽 오토커머스] 4인 에이전트 실사 드라마 숏폼 (${sf.engine || 'AI 실사'})`
      });
      if (up?.ok) {
        driveUrl = up.fileUrl || '';
        folderUrl = up.folderUrl || '';
      }
    } catch (upErr) {
      console.warn(`⚠️ [루아픽 영상 드라이브 백업 스킵]: ${upErr?.message || upErr}`);
    }
  }

  const nowIso = new Date().toISOString();
  const cleanTitle = String(sf.drama_title || productName).replace(/\s*#(shorts|쇼츠|숏츠)\b/gi, '').replace(/루아에프앤비/g, '루아픽').trim();
  const cleanDesc = `${productName}\n${sf.curiosity_line || sf.scenario_summary || ''}\n\n${sf.store_cta_text || '루아픽 스토어에서 지금 확인하기 →'}`.trim();
  const cleanTags = stripForbiddenHashtags('#루아픽 #생활꿀템 #추천템 #자취필수템');
  const reviewId = `rev_rp_${Date.now().toString(36)}`;

  const fullReport = [
    `🎬 [루아픽 오토커머스] 4인 에이전트 실사 드라마 숏폼 생성 완료`,
    `• 지시 내용: ${cmdText}`,
    `• 대상 상품: ${productName} (루아픽)`,
    `• 생성 엔진: ${sf.engine || '루아픽 4인 에이전트 실사 드라마 엔진'} (${sf.duration_seconds || 18}초 · 9:16)`,
    ...(sf.drama_title ? [`• 드라마 제목: ${sf.drama_title}`] : []),
    ...(sf.scenario_summary ? [`• 시나리오 요약: ${sf.scenario_summary}`] : []),
    `• 생성 파일: ${videoName}`,
    ...(driveUrl ? [`• 구글 드라이브 영상: ${driveUrl}`] : []),
    `• 루아픽 상세·숏폼 스튜디오 (미리보기 · 4채널 SNS 업로드): ${RUAHPICK_STUDIO_URL}`,
    `• 4채널 SNS 발행 검수실 등록: https://babting22.github.io/work-studio/review.html`
  ].join('\n');

  await updateMeta(m => {
    if (!Array.isArray(m.reviewQueue)) m.reviewQueue = [];
    m.reviewQueue.unshift({
      id: reviewId,
      source: 'ruahpick_autocommerce',
      productId: target.id,
      productName,
      productBrand: '루아픽',
      status: 'pending_review',
      createdAt: nowIso,
      createdLabel: kstLabel(),
      updatedAt: nowIso,
      updatedLabel: kstLabel(),
      summary: `[루아픽 실사 드라마 숏폼] ${sf.drama_title || videoName} · 4채널 SNS 발행 준비됨`,
      driveFolderUrl: folderUrl,
      publishTitle: cleanTitle,
      publishDesc: cleanDesc,
      publishTags: cleanTags,
      selectedChannels: ['youtube', 'instagram', 'tiktok', 'facebook'],
      externalVideoUrl: driveUrl || fullVideoUrl,
      externalVideoPath: localVideoPath,
      externalVideoName: videoName,
      files: {
        shortsVideoPath: localVideoPath,
        shortsVideoName: videoName,
        shortsDriveUrl: driveUrl || fullVideoUrl
      }
    });
    m.reviewQueue = m.reviewQueue.slice(0, 40);

    if (!Array.isArray(m.officeCommands)) m.officeCommands = [];
    const t = m.officeCommands.find(x => x.id === cmdId);
    if (t) {
      Object.assign(t, {
        status: 'done',
        stage: 'reported_to_ceo',
        assigneeNames: '영상 과장 · 영상 부장',
        primaryAgentId: 'video_dir',
        moduleUrl: RUAHPICK_STUDIO_URL,
        moduleLabel: '루아픽 상세·숏폼 스튜디오',
        modelUsed: sf.engine || 'RuahPick 4-Agent Drama Engine',
        resultTitle: `[루아픽 오토커머스] 실사 드라마 숏폼 생성 완료`,
        resultBody: fullReport,
        completedAt: nowIso,
        updatedAt: nowIso,
        updatedLabel: kstLabel()
      });
    }

    if (!Array.isArray(m.agentLogs)) m.agentLogs = [];
    m.agentLogs.unshift({
      id: `ocmd_rpvid_${cmdId}`,
      kind: 'office_result',
      status: 'done',
      who: '총괄 바비 → 대표님',
      cmd: cmdText,
      summary: `[루아픽 실사 숏폼 완료] ${productName} (${videoName})`,
      detail: fullReport,
      moduleUrl: RUAHPICK_STUDIO_URL,
      moduleLabel: '루아픽 상세·숏폼 스튜디오',
      at: kstLabel(),
      iso: nowIso,
      reportedAt: nowIso,
      reportedDateKst: kstDateStr(nowIso)
    });
    m.agentLogs = m.agentLogs.slice(0, 120);
    return m;
  }, 'Office Command (루아픽 실사 드라마 숏폼 완료)');

  await notifyTelegram({
    type: 'task_done',
    title: `🎬 [루아픽 오토커머스] ${productName} 실사 드라마 숏폼 생성 완료`,
    detail: [
      ...(sf.drama_title ? [`• 제목: ${sf.drama_title}`] : []),
      `• 파일: ${videoName}`,
      ...(driveUrl ? [`• 드라이브: ${driveUrl}`] : []),
      `• 루아픽 스튜디오에서 미리보기 및 4채널 SNS 업로드 가능`
    ].join('\n'),
    pageUrl: RUAHPICK_STUDIO_URL
  }).catch(() => {});

  return {
    ok: true,
    id: cmdId,
    scopeLabel,
    videoPath: localVideoPath,
    videoName,
    driveUrl,
    detail: `[루아픽] ${productName} 4인 에이전트 실사 드라마 MP4 생성 완료 (${videoName})`
  };
}

async function executeVideoGenerationFromOffice({
  cmdId, cmdText, brandInfo, scopeLabel, ctxRes, recentCtx, liveTaskId, markCmd, resumeCheckpoint = null, onCheckpoint = null
}) {
  // RuahPick Auto-Commerce -> ALWAYS route to RuahPick's own 4-agent live-action drama engine (NEVER blank work-studio fallback!)
  if (brandInfo.isAutoCommerce) {
    return await executeRuahPickDramaVideo({
      cmdId, cmdText, brandInfo, scopeLabel, ctxRes, recentCtx, liveTaskId, markCmd, resumeCheckpoint, onCheckpoint
    });
  }

  const studioTarget = resolveStudioTarget(brandInfo, ['video_script', 'video_dir'], true);
  const editStudioUrl = brandInfo.isAutoCommerce ? RUAHPICK_STUDIO_URL : 'https://babting22.github.io/work-studio/shorts-generator.html';
  const editStudioLabel = brandInfo.isAutoCommerce ? '루아픽 상세·숏폼 스튜디오' : '밥상충전소 영상 자동제작 스튜디오';

  await upsertOfficeLiveTask({
    id: liveTaskId,
    agentId: 'video_script',
    stage: 'working',
    title: cmdText,
    detail: `[${scopeLabel}] 영상 과장이 4컷 대본·상단 안전영역 자막(y=144px) 구조화 중…`,
    assignedBy: 'babi',
    source: 'pc_worker',
    moduleUrl: studioTarget.url,
    ttlMinutes: 20
  });

  const scriptSys = [
    `당신은 '${brandInfo.customerBrand}' 숏폼 영상 전문 제작팀(영상 과장 · 영상 부장)입니다.`,
    `대표님의 영상 생성 지시와 직전 시나리오/상품 목록을 바탕으로 실제 9:16 숏폼 MP4 렌더링에 바로 투입할 4컷 JSON을 반환하세요.`,
    `[필수 규칙]`,
    `1. 반드시 순수 JSON 객체만 출력하세요. 다른 설명 문장은 쓰지 마세요.`,
    `2. 고객 노출 브랜드명은 '${brandInfo.customerBrand}'만 사용하고 법인명('루아에프앤비')은 절대 넣지 마세요.`,
    `3. 해시태그(tags)에 '#Shorts', '#쇼츠', '#숏츠'는 절대 넣지 마세요.`,
    `4. 각 컷의 caption은 상단 안전영역(y=144px) 표시 및 한국어 AI 성우 내레이션으로 그대로 읽히므로 22~44자의 자연스러운 한국어 구어체 1~2문장으로 작성하세요. [자막], (1컷) 같은 라벨은 넣지 마세요.`,
    `5. 직전 시나리오가 있으면 그 상품과 내용을 최대한 살려 4컷으로 구성하세요.`,
    `JSON 스키마:`,
    `{"productName":"정확한 상품명","title":"영상 업로드 제목 (40자 이내)","desc":"영상 설명 2~3줄","tags":"#태그1 #태그2 #태그3 #태그4 #태그5","scenes":[{"role":"훅·공감","duration":6,"caption":"..."},{"role":"핵심 기능·차별점","duration":8,"caption":"..."},{"role":"사용 장면·신뢰","duration":8,"caption":"..."},{"role":"구매 유도 CTA","duration":8,"caption":"..."}]}`
  ].join('\n');

  const scriptUser = [
    `[오늘 날짜] ${kstDateStr()} (한국시간)`,
    `[대표님 지시] ${cmdText}`,
    recentCtx.latestScenario
      ? `\n[직전 시나리오/결과 참고]\n지시: ${recentCtx.latestScenario.cmd}\n내용:\n${String(recentCtx.latestScenario.resultBody || '').slice(0, 1800)}`
      : '',
    `\n[실제 상품 목록 (${ctxRes.sourceNote})]\n${ctxRes.text}`
  ].filter(Boolean).join('\n');

  const aiPlan = await callOfficeAi({ systemPrompt: scriptSys, userPrompt: scriptUser });
  const parsed = extractJsonObject(aiPlan.text) || {};

  const rpItems = Array.isArray(ctxRes.items) ? ctxRes.items : [];
  const matchedRpItem = rpItems.find(p => {
    const tokens = String(cmdText + ' ' + (parsed.productName || '')).toLowerCase().split(/\s+/).filter(w => w.length >= 2);
    const pn = p.name.toLowerCase();
    return tokens.some(tok => pn.includes(tok));
  }) || null;

  const productName = String(parsed.productName || matchedRpItem?.name || cmdText.replace(/(영상|숏폼|숏츠|생성|제작|진행|해줘|해|만들어|부탁해)/g, '').trim() || `${brandInfo.customerBrand} 추천 상품`).trim();
  const rawScenes = Array.isArray(parsed.scenes) && parsed.scenes.length >= 4 ? parsed.scenes.slice(0, 4) : [
    { role: '훅·공감', duration: 6, caption: `${productName}, 요즘 매일 찾게 되는 이유가 있어요.` },
    { role: '핵심 특징', duration: 8, caption: '꼭 필요한 기능만 꽉 채워 일상에서 바로 체감됩니다.' },
    { role: '사용 장면', duration: 8, caption: '누구나 간편하게 사용할 수 있어 만족도가 높아요.' },
    { role: '구매 유도', duration: 8, caption: `${brandInfo.customerBrand}에서 지금 바로 확인해 보세요.` }
  ];

  const images = [];
  if (matchedRpItem?.imageUrl) {
    const dataUrl = await fetchImageAsDataUrl(matchedRpItem.imageUrl);
    if (dataUrl) images.push({ src: dataUrl, originalSrc: dataUrl, name: productName, slot: 'hero' });
  }
  if (!images.length) {
    const existingSp = await readStateDoc('shared_product').catch(() => null);
    if (existingSp?.productName && Array.isArray(existingSp.images) && existingSp.images.length) {
      const spNorm = existingSp.productName.toLowerCase().replace(/\s+/g, '');
      const prodNorm = productName.toLowerCase().replace(/\s+/g, '');
      if (spNorm.includes(prodNorm.slice(0, 5)) || prodNorm.includes(spNorm.slice(0, 5))) {
        existingSp.images.slice(0, 4).forEach(im => { if (im?.src) images.push(im); });
      }
    }
  }

  if (!images.length) {
    throw new Error(`실제 상품 이미지가 0장이라 빈 배경 영상 생성을 자동 차단했습니다. [${editStudioLabel}]에서 "${productName}"의 실제 상품 사진을 1장 이상 첨부한 뒤 다시 지시해 주세요.`);
  }

  const sharedProductDoc = {
    productName,
    brand: brandInfo.customerBrand,
    notes: `${scopeLabel} AI 사무실 영상 자동 생성 (${cmdText})`,
    images,
    savedAt: new Date().toISOString()
  };

  const editedShortsDraft = {
    linkedProductName: productName,
    sourceMode: 'product',
    videoStyle: 'slideshow',
    duration: 30,
    voice: 'auto',
    bgmMood: 'auto',
    bgmVolume: 24,
    scenes: rawScenes.map((sc, idx) => ({
      id: `scene_${idx + 1}`,
      role: String(sc.role || `컷 ${idx + 1}`).trim(),
      duration: Math.max(4, Math.min(12, Number(sc.duration) || (idx === 0 ? 6 : 8))),
      caption: String(sc.caption || '').replace(/루아에프앤비/g, brandInfo.customerBrand).trim(),
      imgIdx: images.length ? (idx % images.length) : -1
    })),
    savedAt: new Date().toISOString()
  };

  await Promise.all([
    writeStateDoc('shared_product', sharedProductDoc, 'AI 사무실 영상 자동제작').catch(() => {}),
    writeStateDoc('shorts_draft', editedShortsDraft, 'AI 사무실 영상 자동제작').catch(() => {})
  ]);

  await upsertOfficeLiveTask({
    id: liveTaskId,
    agentId: 'video_dir',
    stage: 'working',
    title: `${productName} — 9:16 MP4 영상 생성`,
    detail: `[${scopeLabel}] 영상 부장이 AI 성우 음성 합성 및 9:16 HD MP4 렌더링 진행 중…`,
    assignedBy: 'babi',
    source: 'pc_worker',
    moduleUrl: studioTarget.url,
    ttlMinutes: 20
  });
  await markCmd({
    status: 'running',
    stage: 'working',
    assigneeNames: '영상 과장 · 영상 부장',
    primaryAgentId: 'video_dir'
  });

  const metaForRouting = await readMeta().catch(() => ({}));
  const renderOut = await rebuildEditedShortsVideo(
    { id: `office_vid_${cmdId}`, productName, productBrand: brandInfo.customerBrand },
    sharedProductDoc,
    editedShortsDraft,
    async msg => {
      console.log(`   🎬 [사무실 영상 렌더링] ${msg}`);
      await upsertOfficeLiveTask({
        id: liveTaskId,
        agentId: 'video_dir',
        stage: 'working',
        title: `${productName} — 9:16 MP4 영상 생성`,
        detail: `[${scopeLabel}] ${msg}`,
        assignedBy: 'babi',
        source: 'pc_worker',
        moduleUrl: studioTarget.url,
        ttlMinutes: 20
      });
    },
    metaForRouting?.agentModelRouting || null
  );

  const isMp4 = renderOut.shortsVideoPath.toLowerCase().endsWith('.mp4');
  let driveUrl = '';
  let folderUrl = '';
  try {
    const up = await uploadFileToDrive({
      filePath: renderOut.shortsVideoPath,
      fileName: renderOut.shortsVideoName,
      mimeType: isMp4 ? 'video/mp4' : 'video/webm',
      folderName: productName,
      kind: 'shorts',
      kindLabel: 'AI 사무실 생성 영상',
      title: productName,
      brand: brandInfo.customerBrand,
      summary: `[${scopeLabel}] AI 사무실 지시 자동 렌더링 9:16 영상`
    });
    if (up?.ok) {
      driveUrl = up.fileUrl || '';
      folderUrl = up.folderUrl || '';
    }
  } catch (upErr) {
    console.warn(`⚠️ [사무실 영상 드라이브 백업 스킵]: ${upErr?.message || upErr}`);
  }

  const nowIso = new Date().toISOString();
  const cleanTitle = String(parsed.title || `${productName} | ${brandInfo.customerBrand}`).replace(/\s*#(shorts|쇼츠|숏츠)\b/gi, '').replace(/루아에프앤비/g, brandInfo.customerBrand).trim();
  const cleanDesc = String(parsed.desc || `${productName}\n${brandInfo.siteUrl || ''}`).replace(/루아에프앤비/g, brandInfo.customerBrand).trim();
  const cleanTags = stripForbiddenHashtags(parsed.tags || `#${brandInfo.customerBrand.replace(/\s+/g, '')}`);
  const reviewId = `rev_off_${Date.now().toString(36)}`;

  const sceneLines = editedShortsDraft.scenes.map((sc, i) => `• 컷 ${i + 1} (${sc.role}, ${sc.duration}초): ${sc.caption}`).join('\n');
  const fullReport = [
    `🎬 [${scopeLabel}] 9:16 MP4 영상 생성 완료 보고`,
    `• 지시 내용: ${cmdText}`,
    `• 대상 상품: ${productName} (${brandInfo.customerBrand})`,
    `• 담당 수행: 영상 과장 · 영상 부장 (검수·보고: 총괄 바비)`,
    `• 생성 파일: ${renderOut.shortsVideoName}`,
    `• PC 저장 경로: ${renderOut.shortsVideoPath}`,
    ...(driveUrl ? [`• 구글 드라이브 영상: ${driveUrl}`] : []),
    `• ${editStudioLabel}: ${editStudioUrl}`,
    `• 4채널 SNS 발행 검수실: https://babting22.github.io/work-studio/review.html (승인 대기 등록 완료)`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `■ 적용된 4컷 대본 · 상단 안전영역 자막(y=144px) + AI 성우`,
    sceneLines,
    ``,
    `■ 업로드 제목 · 태그`,
    `• 제목: ${cleanTitle}`,
    `• 태그: ${cleanTags}`,
    images.length ? '' : `\n※ 참고: 해당 상품의 실제 사진 파일이 아직 연결되지 않아 ${brandInfo.customerBrand} 브랜드 배경으로 렌더링했습니다. [${editStudioLabel}]에서 실제 상품 실사 숏폼을 직접 제작·SNS 업로드하실 수 있습니다.`
  ].filter(Boolean).join('\n');

  await updateMeta(m => {
    if (!Array.isArray(m.reviewQueue)) m.reviewQueue = [];
    m.reviewQueue.unshift({
      id: reviewId,
      source: brandInfo.isAutoCommerce ? 'ruahpick_autocommerce' : 'work_studio',
      productName,
      productBrand: brandInfo.customerBrand,
      status: 'pending_review',
      createdAt: nowIso,
      createdLabel: kstLabel(),
      updatedAt: nowIso,
      updatedLabel: kstLabel(),
      summary: `[${scopeLabel} 영상 생성 완료] ${renderOut.shortsVideoName} · 4채널 발행 준비됨`,
      driveFolderUrl: folderUrl,
      publishTitle: cleanTitle,
      publishDesc: cleanDesc,
      publishTags: cleanTags,
      selectedChannels: ['youtube', 'instagram', 'tiktok', 'facebook'],
      editedShortsDraft,
      files: {
        shortsVideoPath: renderOut.shortsVideoPath,
        shortsVideoName: renderOut.shortsVideoName,
        shortsDriveUrl: driveUrl
      }
    });
    m.reviewQueue = m.reviewQueue.slice(0, 40);

    if (!Array.isArray(m.officeCommands)) m.officeCommands = [];
    const t = m.officeCommands.find(x => x.id === cmdId);
    if (t) {
      Object.assign(t, {
        status: 'done',
        stage: 'reported_to_ceo',
        assigneeNames: '영상 과장 · 영상 부장',
        primaryAgentId: 'video_dir',
        moduleUrl: studioTarget.url,
        moduleLabel: studioTarget.label,
        modelUsed: `${aiPlan.model} + Playwright/FFmpeg MP4`,
        resultTitle: `[${scopeLabel}] 9:16 MP4 영상 생성 완료`,
        resultBody: fullReport,
        completedAt: nowIso,
        updatedAt: nowIso,
        updatedLabel: kstLabel()
      });
    }

    if (!Array.isArray(m.agentLogs)) m.agentLogs = [];
    m.agentLogs.unshift({
      id: `ocmd_vid_${cmdId}`,
      kind: 'office_result',
      status: 'done',
      who: '총괄 바비 → 대표님',
      cmd: cmdText,
      summary: `[${scopeLabel} · 영상 생성 완료] ${productName} (${renderOut.shortsVideoName})`,
      detail: fullReport,
      moduleUrl: studioTarget.url,
      moduleLabel: studioTarget.label,
      at: kstLabel(),
      iso: nowIso,
      reportedAt: nowIso,
      reportedDateKst: kstDateStr(nowIso)
    });
    m.agentLogs = m.agentLogs.slice(0, 120);
    return m;
  }, 'Office Command (실제 MP4 영상 생성 완료)');

  await saveArchiveRecord({
    kind: 'shorts',
    title: `${productName} (AI 사무실 영상 생성)`,
    brand: brandInfo.customerBrand,
    category: scopeLabel,
    source: 'pc_auto_worker',
    actor: '🎬 영상 과장 · 영상 부장',
    summary: `AI 사무실 지시 9:16 MP4 렌더링 완료 (${renderOut.shortsVideoName})`,
    tags: ['AI사무실', '영상자동생성'],
    payloadObj: { shorts_draft: editedShortsDraft, shared_product: sharedProductDoc },
    driveFolderUrl: folderUrl,
    driveFiles: [{ name: renderOut.shortsVideoName, url: driveUrl || folderUrl, kind: 'shorts' }]
  }).catch(() => {});

  await notifyTelegram({
    type: 'task_done',
    title: `🎬 [${scopeLabel}] ${productName} 9:16 MP4 영상 생성 완료`,
    detail: [
      `• 파일: ${renderOut.shortsVideoName}`,
      ...(driveUrl ? [`• 드라이브: ${driveUrl}`] : []),
      `• ${editStudioLabel}: ${editStudioUrl}`,
      `• 4채널 SNS 발행 검수실 등록 완료`,
      '',
      sceneLines
    ].join('\n'),
    pageUrl: brandInfo.isAutoCommerce ? RUAHPICK_STUDIO_URL : 'https://babting22.github.io/work-studio/review.html'
  }).catch(() => {});

  console.log(`🎬 [사무실 실제 영상 생성 완료] #${cmdId} → ${renderOut.shortsVideoName} (검수실 등록 + 드라이브 + 텔레그램 완료)`);
  return {
    ok: true,
    id: cmdId,
    scopeLabel,
    videoPath: renderOut.shortsVideoPath,
    videoName: renderOut.shortsVideoName,
    driveUrl,
    detail: `[${scopeLabel}] ${productName} 9:16 MP4 렌더링 완료 (${renderOut.shortsVideoName}) · 검수실 등록 완료`
  };
}

export async function processOfficeCommand(cmdJob) {
  const cmdId = String(cmdJob.id || `ocmd_${Date.now().toString(36)}`);
  const cmdText = String(cmdJob.cmd || '').trim();
  const initialMeta = await readMeta().catch(() => ({}));
  const recentCtx = resolveRecentContext(initialMeta, cmdId, cmdText);
  const directBrand = detectTargetBrand(cmdText, cmdJob.bizScope);
  const brandInfo = (directBrand.key === 'babsang' && recentCtx.inheritedBrand) ? recentCtx.inheritedBrand : directBrand;
  const scopeLabel = brandInfo.label;
  const isVideoRender = isVideoGenerationCommand(cmdText);
  const specialists = isVideoRender ? ['video_script', 'video_dir'] : chooseSpecialists(cmdText, cmdJob.targetIds);
  const primaryId = isVideoRender ? 'video_dir' : (specialists[0] || 'babi');
  const primaryMeta = AGENT_META[primaryId] || AGENT_META.babi;
  const assigneeNames = specialists.map(id => AGENT_META[id]?.name || id).join(' · ');
  const resolvedTarget = resolveStudioTarget(brandInfo, specialists, isVideoRender);
  const outModuleUrl = resolvedTarget.url;
  const outModuleLabel = resolvedTarget.label;

  console.log(`\n🧠 [사무실 지시 실실행 시작] #${cmdId} [${scopeLabel}${isVideoRender ? ' · 실제 MP4 생성' : ''}] (${assigneeNames}) — "${cmdText}"`);

  const liveTaskId = `ocmd_${cmdId}`;
  const markCmd = async (patch) => {
    await updateMeta(m => {
      if (!Array.isArray(m.officeCommands)) m.officeCommands = [];
      const t = m.officeCommands.find(x => x.id === cmdId);
      if (t) Object.assign(t, patch, { updatedAt: new Date().toISOString(), updatedLabel: kstLabel() });
      return m;
    }, `Office Command (${primaryId})`).catch(() => {});
  };

  let finalOutcome = 'done';
  let finalDetail = '';
  let lastCheckpoint = cmdJob.resumeCheckpoint || cmdJob.checkpoint || null;

  try {
    // STEP 1: 바비 선접수 -> 담당 배정
    await markCmd({ status: 'running', stage: 'assigned', assigneeNames, primaryAgentId: primaryId });
    await upsertOfficeLiveTask({
      id: liveTaskId,
      agentId: primaryId,
      stage: 'working',
      title: cmdText,
      detail: `[${scopeLabel}] ${assigneeNames}이(가) 실제 상품 데이터 조회 후 결과물 작성 중…`,
      assignedBy: 'babi',
      source: 'pc_worker',
      moduleUrl: outModuleUrl,
      progress: 15,
      stepLabel: '1/4 · 데이터 조회 · 작업 착수',
      expectedSec: isVideoRender ? 210 : 35,
      ttlMinutes: 15
    });

    // STEP 2: 대상 브랜드(루아픽 오토커머스 vs 밥상충전소)에 맞는 실제 상품 데이터만 정확히 수집
    const meta = initialMeta && Object.keys(initialMeta).length ? initialMeta : await readMeta();
    const ctxRes = await gatherRealWorkspaceContext(meta, brandInfo);

    // STEP 2-b: 실제 영상 생성/제작 지시인 경우 -> 텍스트 가이드가 아닌 진짜 9:16 MP4 렌더링 + 드라이브 + 검수실 등록 실행!
    if (isVideoRender) {
      const vidRes = await executeVideoGenerationFromOffice({
        cmdId, cmdText, brandInfo, scopeLabel, ctxRes, recentCtx, liveTaskId, markCmd,
        resumeCheckpoint: lastCheckpoint,
        onCheckpoint: cp => { lastCheckpoint = cp; }
      });
      finalOutcome = 'done';
      finalDetail = vidRes.detail;
      return vidRes;
    }

    // STEP 3: 담당 에이전트 실제 AI 실행
    const brandRules = brandInfo.isAutoCommerce
      ? [
          `1. 이 업무는 반드시 **루아픽 (Ruah Pick) 오토커머스** 상품 기준입니다. 밥상충전소 식품(계란·떡국떡·과메기 등)을 절대 섞지 마세요.`,
          `2. 고객 노출 스토어/브랜드명은 '루아픽' 또는 '루아픽 스마트스토어'로 표기하고, 법인명('루아에프앤비')은 노출하지 마세요.`,
          `3. 상품 선정 시 반드시 아래 [루아픽 오토커머스 실제 상품 목록] 중에서만 고르세요.`
        ]
      : [
          `1. 이 업무는 **밥상충전소** (${brandInfo.siteUrl || 'https://ruahfnb848.flexg.shop/'}) 기준입니다. 법인명('루아에프앤비')은 고객용 문구에 절대 노출하지 마세요.`,
          `2. 상품 선정 시 반드시 아래 [밥상충전소 실제 보유/검증 상품 목록] 중에서만 고르세요.`
        ];

    const todayKst = kstDateStr();
    const systemPrompt = [
      `당신은 '${scopeLabel}' AI 에이전트 사무실의 총괄 바비 및 담당 팀(${assigneeNames})입니다.`,
      `오늘 날짜는 ${todayKst} (한국시간)입니다. 절대 2025년 등 과거 연도를 쓰지 마세요.`,
      `대표님이 사무실에서 직접 업무를 지시하거나 스튜디오 사용법을 물으셨습니다. 대표님이 바로 확인하고 실행할 수 있도록 정확하고 실무적인 결과물을 보고하세요.`,
      '',
      `[우리 워크스튜디오 & PC 무인 워커 실제 보유 기능 — 반드시 이 기준으로 안내할 것!]`,
      `• AI 에이전트 사무실 (https://babting22.github.io/work-studio/ai-office.html): 여기서 대표님이 "무드등 2L 영상 생성해줘" 또는 "방금 만든 시나리오로 영상 만들어줘"라고 지시하면, PC 무인 워커가 직접 9:16 MP4 영상(한국어 AI 성우 + 상단 안전영역 자막 y=144px + BGM)을 렌더링해 구글 드라이브에 백업하고 [최종 검수 · 5채널 발행]에 자동 등록한 뒤 텔레그램으로 완료 보고합니다.`,
      `• 영상 자동제작 스튜디오 (https://babting22.github.io/work-studio/shorts-generator.html): 4컷 대본·상단 자막·AI 성우·BGM을 직접 수정하고 실제 상품 사진을 첨부해 9:16 MP4 영상을 미리보기/다운로드/재렌더링하는 자체 제작 화면입니다.`,
      `• 최종 검수 · 5채널 발행 (https://babting22.github.io/work-studio/review.html): 자동 생성된 영상·블로그·상세페이지를 최종 검수하고 YouTube Shorts · Instagram Reels · TikTok · Facebook Reels · 네이버 블로그로 원클릭 자동 발행하는 화면입니다.`,
      `• 루아픽 오토커머스 (https://babting22.github.io/ruahpick-autocommerce/content/): 루아픽 오토커머스 [상세페이지·숏폼 스튜디오]에서 4인 에이전트 실사 드라마 MP4 생성 및 YouTube·Instagram·TikTok·Facebook 4채널 원클릭 SNS 자동 업로드까지 바로 실행 가능합니다.`,
      `• 절대 금지: 대표님이 "영상 생성은 어디서 해?"처럼 제작 방법·위치를 물었을 때 우리 스튜디오의 자체 영상 자동제작 기능을 무시하고 Runway·Pika·Sora·Kling·CapCut·VLLO 같은 외부 툴 추천 가이드를 임의로 지어내지 마세요! (대표님이 외부 툴 비교를 명시적으로 요청한 경우에만 안내)`,
      '',
      `[필수 브랜드·운영 원칙]`,
      ...brandRules,
      `4. 숏폼/영상 시나리오·태그에 '#Shorts', '#쇼츠', '#숏츠'는 절대 넣지 마세요.`,
      `5. 숏폼 자막은 4채널(유튜브·인스타·틱톡·페이스북) UI 겹침을 피하는 상단 안전영역(y=144px, 짧고 굵은 1~2줄) 규격에 맞춰 작성하세요.`,
      `6. 마크다운 기호(#, **, ---)나 코드블록은 쓰지 말고, 깔끔한 한글 제목(■, ▶)과 줄바꿈·불릿(•)으로 읽기 쉽게 작성하세요.`
    ].join('\n');

    const userPrompt = [
      `[오늘 날짜] ${todayKst} (한국시간)`,
      `[대표님 지시 원문]`,
      cmdText,
      '',
      `[대상 사업부 / 담당자]`,
      `${scopeLabel} · ${assigneeNames} (${primaryMeta.role})`,
      recentCtx.summaryText ? `\n[직전 사무실 대화·작업 맥락 (최근 2시간)]\n${recentCtx.summaryText}` : '',
      '',
      `[실제 상품 데이터 (${ctxRes.sourceNote})]`,
      ctxRes.text,
      '',
      `위 지시를 우리 워크스튜디오 실제 운영 환경 기준으로 정확하게 수행해 보고해 주세요.`
    ].filter(Boolean).join('\n');

    // STEP 3-b: 수정 지시인 경우 실제 파일 패치 먼저 시도
    let editResult = { patched: false, filePath: null, detail: '' };
    const isEditCommand = /수정|패치|고쳐|잘린|구간|잘렸|바꿔|변경|교체/i.test(cmdText);
    if (isEditCommand) {
      editResult = parseAndApplyEditCommand(cmdText);
      if (editResult.patched) {
        console.log(`🔧 [자동 패치 성공] #${cmdId}: ${editResult.detail}`);
      } else if (editResult.detail) {
        console.log(`ℹ️ [패치 시도 결과] #${cmdId}: ${editResult.detail}`);
      }
    }

    const aiRes = await callOfficeAi({ systemPrompt, userPrompt });

    // STEP 4: 바비 검수 -> 대표님 보고 완료
    await upsertOfficeLiveTask({
      id: liveTaskId,
      agentId: 'babi',
      stage: 'reported_to_ceo',
      title: cmdText,
      detail: `[${scopeLabel}] ${assigneeNames} 결과물 바비 검수 완료 → 대표님께 보고 전달`,
      assignedBy: 'babi',
      source: 'pc_worker',
      moduleUrl: outModuleUrl,
      ttlMinutes: 5
    });

    const nowIso = new Date().toISOString();
    const resultTitle = `[${scopeLabel}] ${assigneeNames} 실행 결과 보고`;
    const cleanAiText = aiRes.text
      .replace(/^#{1,4}\s*/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/^---+$/gm, '────────────────────')
      .trim();

    const patchLine = editResult.detail ? `• 파일 패치: ${editResult.detail}` : null;
    const fullReport = [
      `📋 ${resultTitle}`,
      `• 지시 내용: ${cmdText}`,
      `• 조회 경로: ${ctxRes.sourceNote}`,
      `• 담당 수행: ${assigneeNames} (검수·보고: 총괄 바비 · 모델: ${aiRes.model})`,
      ...(patchLine ? [patchLine] : []),
      `━━━━━━━━━━━━━━━━━━━━`,
      cleanAiText
    ].join('\n');

    await updateMeta(m => {
      if (!Array.isArray(m.officeCommands)) m.officeCommands = [];
      const t = m.officeCommands.find(x => x.id === cmdId);
      if (t) {
        Object.assign(t, {
          status: 'done',
          stage: 'reported_to_ceo',
          assigneeNames,
          primaryAgentId: primaryId,
          moduleUrl: outModuleUrl,
          moduleLabel: outModuleLabel,
          modelUsed: aiRes.model,
          resultTitle,
          resultBody: fullReport,
          completedAt: nowIso,
          updatedAt: nowIso,
          updatedLabel: kstLabel()
        });
      }
      if (!Array.isArray(m.agentLogs)) m.agentLogs = [];
      m.agentLogs.unshift({
        id: `ocmd_rep_${cmdId}`,
        kind: 'office_result',
        status: 'done',
        who: '총괄 바비 → 대표님',
        cmd: cmdText,
        summary: `[${scopeLabel} · ${assigneeNames}] ${cmdText}`,
        detail: fullReport,
        moduleUrl: outModuleUrl,
        moduleLabel: outModuleLabel,
        at: kstLabel(),
        iso: nowIso,
        reportedAt: nowIso,
        reportedDateKst: kstDateStr(nowIso)
      });
      m.agentLogs = m.agentLogs.slice(0, 120);
      return m;
    }, 'Office Command (완료 보고)');

    // Send real Telegram report to CEO!
    await notifyTelegram({
      type: 'custom',
      title: `📋 [${scopeLabel} · ${assigneeNames}] ${cmdText.slice(0, 32)}`,
      detail: cleanAiText.slice(0, 1400),
      pageUrl: /^https?:\/\//i.test(outModuleUrl) ? outModuleUrl : 'https://babting22.github.io/work-studio/ai-office.html'
    }).catch(() => {});

    finalOutcome = 'done';
    finalDetail = `[${scopeLabel}] ${assigneeNames} 실행 결과 보고 완료 (${aiRes.model}, ${cleanAiText.length}자)`;
    console.log(`✅ [사무실 지시 실실행 완료] #${cmdId} [${scopeLabel}] (${aiRes.model}, ${cleanAiText.length}자) → 사무실 + 텔레그램 보고 완료`);
    return { ok: true, id: cmdId, scopeLabel, model: aiRes.model, length: cleanAiText.length };
  } catch (err) {
    const errMsg = String(err?.message || err).slice(0, 260);
    finalOutcome = 'blocked';
    finalDetail = `실행 막힘: ${errMsg}`;
    console.error(`❌ [사무실 지시 실행 오류] #${cmdId}: ${errMsg}`);
    await markCmd({ status: 'error', stage: 'error', error: errMsg });
    return { ok: false, id: cmdId, error: errMsg };
  } finally {
    await completeOfficeLiveTask(liveTaskId, {
      outcome: finalOutcome,
      agentId: primaryId,
      title: cmdText,
      detail: finalDetail || cmdText,
      source: 'pc_worker',
      jobType: 'office_command',
      jobId: cmdId,
      cmd: cmdText,
      bizScope: cmdJob.bizScope || '',
      checkpoint: finalOutcome === 'blocked' ? lastCheckpoint : null
    });
  }
}
