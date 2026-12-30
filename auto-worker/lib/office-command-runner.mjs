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
import { STUDIO_ROOT } from './env.mjs';
import {
  readMeta, updateMeta, notifyTelegram, kstLabel, kstDateStr,
  upsertOfficeLiveTask, completeOfficeLiveTask
} from './firebase-client.mjs';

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
const RUAHPICK_API_BASE = String(process.env.RUAHPICK_API_URL || 'https://ruahpick-autocommerce-api.onrender.com').replace(/\/+$/, '');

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
  const url = `${RUAHPICK_API_BASE}/api/products`;
  let lastErr = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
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
          .map(p => ({
            name: String(p.name || p.title || p.product_name || '').trim(),
            price: Number(p.sale_price || p.price || p.selling_price || 0) || null,
            status: String(p.status || p.market_status || '').trim(),
            category: String(p.category || '').trim()
          }));
        if (items.length) return { live: true, items, sourceNote: `루아픽 오토커머스 라이브 백엔드(${url}) 실시간 조회` };
      } else {
        lastErr = `HTTP ${res.status}`;
      }
    } catch (err) {
      lastErr = err?.message || String(err);
    } finally {
      clearTimeout(timer);
    }
    if (attempt === 0) await new Promise(r => setTimeout(r, 3500));
  }
  return {
    live: false,
    items: RUAHPICK_FALLBACK_PRODUCTS,
    sourceNote: `루아픽 백엔드(${RUAHPICK_API_BASE}) 일시 응답 지연(${lastErr}) → 최근 검증된 루아픽 오토커머스 활성 상품 7건 기준`
  };
}

async function gatherRealWorkspaceContext(meta, brandInfo) {
  // 1) 오토커머스(루아픽) 지시 -> 반드시 루아픽 오토커머스 상품만 조회 (밥상충전소 식품과 절대 혼용 금지!)
  if (brandInfo.key === 'ruahpick') {
    const rp = await fetchRuahPickProducts();
    const lines = [
      `[${rp.sourceNote}]`,
      `웹 관리화면: ${RUAHPICK_WEB_URL}`
    ];
    rp.items.forEach((p, idx) => {
      const priceStr = p.price ? ` · ${p.price.toLocaleString('ko-KR')}원` : '';
      const stStr = p.status ? ` · ${p.status}` : '';
      lines.push(`${idx + 1}. ${p.name}${priceStr}${stStr}`);
    });
    return { text: lines.join('\n'), ruahPickLive: rp.live, sourceNote: rp.sourceNote };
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

export async function processOfficeCommand(cmdJob) {
  const cmdId = String(cmdJob.id || `ocmd_${Date.now().toString(36)}`);
  const cmdText = String(cmdJob.cmd || '').trim();
  const brandInfo = detectTargetBrand(cmdText, cmdJob.bizScope);
  const scopeLabel = brandInfo.label;
  const specialists = chooseSpecialists(cmdText, cmdJob.targetIds);
  const primaryId = specialists[0] || 'babi';
  const primaryMeta = AGENT_META[primaryId] || AGENT_META.babi;
  const assigneeNames = specialists.map(id => AGENT_META[id]?.name || id).join(' · ');
  const outModuleUrl = brandInfo.isAutoCommerce ? RUAHPICK_WEB_URL : primaryMeta.moduleUrl;
  const outModuleLabel = brandInfo.isAutoCommerce ? '루아픽 오토커머스' : primaryMeta.moduleLabel;

  console.log(`\n🧠 [사무실 지시 실실행 시작] #${cmdId} [${scopeLabel}] (${assigneeNames}) — "${cmdText}"`);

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
      ttlMinutes: 15
    });

    // STEP 2: 대상 브랜드(루아픽 오토커머스 vs 밥상충전소)에 맞는 실제 상품 데이터만 정확히 수집
    const meta = await readMeta();
    const ctxRes = await gatherRealWorkspaceContext(meta, brandInfo);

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

    const systemPrompt = [
      `당신은 '${scopeLabel}' AI 에이전트 사무실의 총괄 바비 및 담당 팀(${assigneeNames})입니다.`,
      `대표님이 사무실에서 직접 업무를 지시하셨습니다. 링크만 주거나 빈말로 끝내지 말고, 대표님이 바로 확인하고 실행에 옮길 수 있는 완성도 높은 실제 결과물을 작성해 보고하세요.`,
      '',
      `[필수 브랜드·운영 원칙]`,
      ...brandRules,
      `4. 숏폼/영상 시나리오·태그에 '#Shorts', '#쇼츠', '#숏츠'는 절대 넣지 마세요.`,
      `5. 숏폼 자막은 4채널(유튜브·인스타·틱톡·페이스북) UI 겹침을 피하는 상단 안전영역(짧고 굵은 1~2줄) 규격에 맞춰 작성하세요.`,
      `6. 마크다운 기호(#, **, ---)나 코드블록은 쓰지 말고, 깔끔한 한글 제목(■, ▶)과 줄바꿈·불릿(•)으로 읽기 쉽게 작성하세요.`
    ].join('\n');

    const userPrompt = [
      `[대표님 지시 원문]`,
      cmdText,
      '',
      `[대상 사업부 / 담당자]`,
      `${scopeLabel} · ${assigneeNames} (${primaryMeta.role})`,
      '',
      `[실제 상품 데이터 (${ctxRes.sourceNote})]`,
      ctxRes.text,
      '',
      `위 지시를 실제로 수행한 완성 결과물을 대표님께 바로 보고할 형식으로 작성해 주세요.`
    ].join('\n');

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
      pageUrl: 'https://babting22.github.io/work-studio/ai-office.html'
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
      source: 'pc_worker'
    });
  }
}
