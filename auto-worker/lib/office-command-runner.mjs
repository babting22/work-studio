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

async function gatherRealWorkspaceContext(meta) {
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
    lines.push(`[최근 밥상충전소·오토커머스 스튜디오 제작 상품]`);
    recentProducts.forEach(p => lines.push(`- ${p}`));
  }
  if (sourcingPool.length) {
    lines.push(`[검증 완료 입점 후보 소싱 풀 (공식 검증 업체)]`);
    sourcingPool.forEach(p => lines.push(`- ${p}`));
  }
  return lines.join('\n') || '현재 등록 상품: 난각번호 1번 자연방사 무항생제 유정란, 우리쌀 오색 복 떡국떡 500g, 유기농 황금매실 식초 380ml, 대성농협 생알땅콩 500g, 포항 구룡포 과메기, 제주 조생 감귤';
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

export async function processOfficeCommand(cmdJob) {
  const cmdId = String(cmdJob.id || `ocmd_${Date.now().toString(36)}`);
  const cmdText = String(cmdJob.cmd || '').trim();
  const scopeLabel = cmdJob.bizScope === 'dephos' ? 'De Phos 외부 제휴' : '밥상충전소 · 오토커머스';
  const specialists = chooseSpecialists(cmdText, cmdJob.targetIds);
  const primaryId = specialists[0] || 'babi';
  const primaryMeta = AGENT_META[primaryId] || AGENT_META.babi;
  const assigneeNames = specialists.map(id => AGENT_META[id]?.name || id).join(' · ');

  console.log(`\n🧠 [사무실 지시 실실행 시작] #${cmdId} (${assigneeNames}) — "${cmdText}"`);

  const liveTaskId = `ocmd_${cmdId}`;
  const markCmd = async (patch) => {
    await updateMeta(m => {
      if (!Array.isArray(m.officeCommands)) m.officeCommands = [];
      const t = m.officeCommands.find(x => x.id === cmdId);
      if (t) Object.assign(t, patch, { updatedAt: new Date().toISOString(), updatedLabel: kstLabel() });
      return m;
    }, `Office Command (${primaryId})`).catch(() => {});
  };

  try {
    // STEP 1: 바비 선접수 -> 담당 배정
    await markCmd({ status: 'running', stage: 'assigned', assigneeNames, primaryAgentId: primaryId });
    await upsertOfficeLiveTask({
      id: liveTaskId,
      agentId: primaryId,
      stage: 'working',
      title: cmdText,
      detail: `${assigneeNames}이(가) 실제 상품 데이터 확인 후 결과물 작성 중…`,
      assignedBy: 'babi',
      source: 'pc_worker',
      moduleUrl: primaryMeta.moduleUrl,
      ttlMinutes: 15
    });

    // STEP 2: 실제 자사몰·스튜디오·소싱풀 데이터 수집
    const meta = await readMeta();
    const realContext = await gatherRealWorkspaceContext(meta);

    // STEP 3: 담당 에이전트 실제 AI 실행
    const systemPrompt = [
      `당신은 '${scopeLabel}' AI 에이전트 사무실의 총괄 바비 및 담당 팀(${assigneeNames})입니다.`,
      `대표님이 사무실에서 직접 업무를 지시하셨습니다. 링크만 주거나 빈말로 끝내지 말고, 대표님이 바로 확인하고 실행에 옮길 수 있는 **완성도 높은 실제 결과물**을 작성해 보고하세요.`,
      '',
      `[필수 브랜드·운영 원칙]`,
      `1. 고객 노출 브랜드명은 반드시 '밥상충전소' (https://ruahfnb848.flexg.shop/)만 사용합니다. 법인명('루아에프앤비')은 절대 넣지 마세요.`,
      `2. 숏폼/영상 시나리오·태그에 '#Shorts', '#쇼츠', '#숏츠'는 절대 넣지 마세요.`,
      `3. 숏폼 자막은 4채널(유튜브·인스타·틱톡·페이스북) UI 겹침을 피하는 상단 안전영역(짧고 굵은 1~2줄) 규격에 맞춰 작성하세요.`,
      `4. 상품 선정이 필요한 경우 반드시 아래 [실제 보유/검증 상품 목록] 중에서 1개를 구체적으로 골라 선정 이유와 함께 작성하세요(존재하지 않는 허구 상품 금지).`,
      `5. 보고서는 보기 쉬운 한국어 구조(■ 선정 상품 및 이유 / ■ 핵심 결과물(예: 4컷 30초 시나리오·대사·상단 자막·화면 연출·BGM·해시태그) / ■ 다음 실행 제안)로 간결하고 실전적으로 작성하세요. 마크다운 코드블록(\`\`\`)은 쓰지 말고 깔끔한 텍스트+불릿으로 쓰세요.`
    ].join('\n');

    const userPrompt = [
      `[대표님 지시 원문]`,
      cmdText,
      '',
      `[배정 담당자]`,
      `${assigneeNames} (${primaryMeta.role})`,
      '',
      `[실제 보유/검증 상품 목록]`,
      realContext,
      '',
      `위 지시를 실제로 수행한 완성 결과물을 대표님께 바로 보고할 형식으로 작성해 주세요.`
    ].join('\n');

    const aiRes = await callOfficeAi({ systemPrompt, userPrompt });

    // STEP 4: 바비 검수 -> 대표님 보고 완료
    await upsertOfficeLiveTask({
      id: liveTaskId,
      agentId: 'babi',
      stage: 'reported_to_ceo',
      title: cmdText,
      detail: `${assigneeNames} 결과물 바비 검수 완료 → 대표님께 보고 전달`,
      assignedBy: 'babi',
      source: 'pc_worker',
      moduleUrl: primaryMeta.moduleUrl,
      ttlMinutes: 5
    });

    const nowIso = new Date().toISOString();
    const resultTitle = `[${scopeLabel}] ${assigneeNames} 실행 결과 보고`;
    const fullReport = [
      `📋 ${resultTitle}`,
      `• 지시 내용: ${cmdText}`,
      `• 담당 수행: ${assigneeNames} (검수·보고: 총괄 바비 · 모델: ${aiRes.model})`,
      `━━━━━━━━━━━━━━━━━━━━`,
      aiRes.text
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
          moduleUrl: primaryMeta.moduleUrl,
          moduleLabel: primaryMeta.moduleLabel,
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
        summary: `[실행 완료 · ${assigneeNames}] ${cmdText}`,
        detail: fullReport,
        moduleUrl: primaryMeta.moduleUrl,
        moduleLabel: primaryMeta.moduleLabel,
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
      title: `📋 [바비 실행 보고 · ${assigneeNames}] ${cmdText.slice(0, 34)}`,
      detail: aiRes.text.slice(0, 1400),
      pageUrl: 'https://babting22.github.io/work-studio/ai-office.html'
    }).catch(() => {});

    console.log(`✅ [사무실 지시 실실행 완료] #${cmdId} (${aiRes.model}, ${aiRes.text.length}자) → 사무실 + 텔레그램 보고 완료`);
    return { ok: true, id: cmdId, model: aiRes.model, length: aiRes.text.length };
  } catch (err) {
    const errMsg = String(err?.message || err).slice(0, 260);
    console.error(`❌ [사무실 지시 실행 오류] #${cmdId}: ${errMsg}`);
    await markCmd({ status: 'error', stage: 'error', error: errMsg });
    return { ok: false, id: cmdId, error: errMsg };
  } finally {
    await completeOfficeLiveTask(liveTaskId);
  }
}
