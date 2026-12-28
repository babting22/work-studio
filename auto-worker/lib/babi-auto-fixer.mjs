/* ============================================================================
 * 무인 안티 (Unattended Babi-Issue Auto-Fixer)
 * - 대표님이 외출 중 스마트폰·스마트워치로 바비(뮤즈)에게 지시 -> 바비가 GitHub 이슈 등록
 * - PC 백그라운드 워커가 60초 내 자동 감지 -> GitHub main 최신 파일 동기화 ->
 *   OpenRouter(Claude Sonnet 4.6 / GPT-4o) 정밀 패치 -> node --check 문법 검증 ->
 *   GitHub 자동 배포 -> 이슈 muse-done 마감 + 텔레그램 완료 보고까지 100% 무인 처리
 * - 안전 게이트: 시크릿/인증/워크플로 파일 절대 금지, 문법 오류 또는 위험 변경 시
 *   자동 롤백 + 텔레그램 보류 알림(무한 재시도 방지)
 * ============================================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { STUDIO_ROOT, WORKER_DIR } from './env.mjs';
import { notifyTelegram } from './firebase-client.mjs';

const REPO = 'babting22/work-studio';
const MAX_FILES_PER_ISSUE = 4;
const MAX_FILE_CHARS = 160000;

const FORBIDDEN_PATTERNS = [
  /^\.env/i,
  /\/\.env/i,
  /^\.github\//i,
  /^firestore\.rules$/i,
  /^assets\/firebase-config\.js$/i,
  /^assets\/sample-images-data\.js$/i,
  /^auto-worker\/\.env/i,
  /^auto-worker\/auth\//i,
  /^auto-worker\/output\//i,
  /^auto-worker\/.*profile/i,
  /^auto-worker\/.*token/i,
  /^auto-worker\/worker\./i,
  /^auto-worker\/babi-inbox\.json$/i,
  /\.(png|jpg|jpeg|webp|gif|mp4|webm|zip|wav|mp3|pdf|ico|woff2?)$/i
];

export function isBabiAutoFixEnabled() {
  const flag = String(process.env.BABI_AUTO_FIX || 'true').trim().toLowerCase();
  if (flag === 'false' || flag === '0' || flag === 'off') return false;
  const hasGh = Boolean(String(process.env.GITHUB_TOKEN || '').trim());
  const hasAi = Boolean(
    String(process.env.OPENROUTER_API_KEY || '').trim() ||
    String(process.env.GEMINI_API_KEY || '').trim()
  );
  return hasGh && hasAi;
}

export function isAllowedEditablePath(relPath) {
  const norm = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm || norm.includes('..')) return false;
  if (FORBIDDEN_PATTERNS.some(re => re.test(norm))) return false;
  return (
    /^[^/]+\.(html|css|js|mjs)$/i.test(norm) ||
    /^assets\/[^/]+\.(js|css|json)$/i.test(norm) ||
    /^auto-worker\/(index\.mjs|lib\/[^/]+\.mjs|publishers\/[^/]+\.mjs)$/i.test(norm)
  );
}

function getGhHeaders() {
  const token = String(process.env.GITHUB_TOKEN || '').trim();
  if (!token) throw new Error('GITHUB_TOKEN 미설정');
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ruah-unattended-anti'
  };
}

async function ghFetch(apiPath, { method = 'GET', body } = {}) {
  const url = apiPath.startsWith('http') ? apiPath : `https://api.github.com${apiPath}`;
  const res = await fetch(url, {
    method,
    headers: {
      ...getGhHeaders(),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) {
    throw new Error(`GitHub ${method} ${apiPath} HTTP ${res.status}: ${typeof data === 'string' ? data.slice(0, 200) : (data?.message || text.slice(0, 200))}`);
  }
  return data;
}

async function fetchRepoFileList() {
  const tree = await ghFetch(`/repos/${REPO}/git/trees/main?recursive=1`);
  const entries = Array.isArray(tree?.tree) ? tree.tree : [];
  return entries
    .filter(e => e.type === 'blob' && isAllowedEditablePath(e.path))
    .map(e => ({ path: e.path, size: e.size || 0 }));
}

async function fetchRecentCommits(count = 8) {
  try {
    const list = await ghFetch(`/repos/${REPO}/commits?sha=main&per_page=${count}`);
    return (Array.isArray(list) ? list : []).map(c => ({
      sha: String(c.sha || '').slice(0, 7),
      message: String(c.commit?.message || '').split('\n')[0].slice(0, 100),
      date: String(c.commit?.author?.date || '').slice(0, 10)
    }));
  } catch {
    return [];
  }
}

async function fetchFileFromMain(relPath) {
  const enc = relPath.split('/').map(encodeURIComponent).join('/');
  const data = await ghFetch(`/repos/${REPO}/contents/${enc}?ref=main`);
  return {
    path: relPath,
    sha: data.sha,
    content: Buffer.from(data.content, 'base64').toString('utf8')
  };
}

async function uploadFileToMain(relPath, content, commitMessage, knownSha = '') {
  const enc = relPath.split('/').map(encodeURIComponent).join('/');
  let sha = knownSha;
  if (!sha) {
    try {
      const existing = await ghFetch(`/repos/${REPO}/contents/${enc}?ref=main`);
      sha = existing?.sha || '';
    } catch { /* new file */ }
  }
  const body = {
    message: commitMessage,
    content: Buffer.from(content, 'utf8').toString('base64'),
    branch: 'main'
  };
  if (sha) body.sha = sha;
  const res = await ghFetch(`/repos/${REPO}/contents/${enc}`, { method: 'PUT', body });
  return String(res?.commit?.sha || '').slice(0, 7);
}

async function ensureLabel(name, color, description) {
  try {
    await ghFetch(`/repos/${REPO}/labels/${encodeURIComponent(name)}`);
  } catch {
    await ghFetch(`/repos/${REPO}/labels`, {
      method: 'POST',
      body: { name, color, description }
    }).catch(() => {});
  }
}

async function commentAndLabelIssue(issueNumber, commentBody, { close = false, addLabel = '' } = {}) {
  const cRes = await ghFetch(`/repos/${REPO}/issues/${issueNumber}/comments`, {
    method: 'POST',
    body: { body: commentBody }
  });
  if (addLabel) {
    const color = addLabel === 'muse-done' ? '0e8a16' : 'd93f0b';
    const desc = addLabel === 'muse-done' ? '안티 처리 완료' : '무인 자동수정 보류 · PC 안티 확인 필요';
    await ensureLabel(addLabel, color, desc);
    await ghFetch(`/repos/${REPO}/issues/${issueNumber}/labels`, {
      method: 'POST',
      body: { labels: [addLabel] }
    }).catch(() => {});
  }
  if (close) {
    await ghFetch(`/repos/${REPO}/issues/${issueNumber}`, {
      method: 'PATCH',
      body: { state: 'closed' }
    });
  }
  return cRes?.html_url || '';
}

function extractJsonObject(rawText) {
  const cleaned = String(rawText || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  const first = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (first < 0 || last <= first) {
    throw new Error('AI 응답에서 JSON 객체를 찾지 못했습니다.');
  }
  return JSON.parse(cleaned.slice(first, last + 1));
}

async function callAiJson({ systemPrompt, userPrompt, maxTokens = 4096, temperature = 0.15 }) {
  const orKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const errs = [];

  if (orKey) {
    const orModels = Array.from(new Set([
      String(process.env.OPENROUTER_AUTOFIX_MODEL || '').trim() || 'anthropic/claude-sonnet-4.6',
      'openai/gpt-4o'
    ]));
    for (const model of orModels) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${orKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://babting22.github.io/work-studio/',
            'X-Title': 'Ruah Unattended Anti Auto-Fixer'
          },
          body: JSON.stringify({
            model,
            temperature,
            max_tokens: maxTokens,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ]
          })
        });
        if (!res.ok) {
          errs.push(`${model}: HTTP ${res.status}`);
          continue;
        }
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content || '';
        const parsed = extractJsonObject(text);
        return { parsed, model };
      } catch (err) {
        errs.push(`${model}: ${err?.message || err}`);
      }
    }
  }

  if (geminiKey) {
    for (const model of ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash']) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
              generationConfig: { responseMimeType: 'application/json', temperature }
            })
          }
        );
        if (!res.ok) {
          errs.push(`${model}: HTTP ${res.status}`);
          continue;
        }
        const data = await res.json();
        const text = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n');
        const parsed = extractJsonObject(text);
        return { parsed, model };
      } catch (err) {
        errs.push(`${model}: ${err?.message || err}`);
      }
    }
  }

  throw new Error(`AI 호출 모두 실패 (${errs.join(' / ')})`);
}

async function selectTargetFiles(issue, repoFiles, recentCommits) {
  const fileList = repoFiles.map(f => `- ${f.path} (${Math.round(f.size / 1024)}KB)`).join('\n');
  const commitList = recentCommits.map(c => `- ${c.sha} (${c.date}): ${c.message}`).join('\n');

  const { parsed, model } = await callAiJson({
    systemPrompt: [
      '당신은 "밥상충전소" 업무 자동화 스튜디오의 시니어 풀스택 엔지니어(안티)입니다.',
      '바비(뮤즈)가 등록한 GitHub 수정 요청 이슈를 분석해, 자동 패치가 안전하게 가능한지 판단하고 수정할 파일 1~4개를 정확히 선택하세요.',
      '규칙:',
      '1. 수정 가능한 파일 목록에 있는 파일만 고르세요.',
      '2. 외부 로그인/OAuth 재인증, Firebase 콘솔 설정 변경, 새 npm 패키지 설치, 대규모 아키텍처 재설계 등 코드 패치만으로 해결 불가능한 요청은 canAutomate: false 로 설정하고 cannotReason 을 한국어로 명확히 적으세요.',
      '3. assets/*.js 파일을 수정할 때는 해당 스크립트를 불러오는 *.html 파일도 함께 선택해 캐시버스터(?v=...)를 올릴 수 있게 하세요.',
      '4. 반드시 순수 JSON만 출력하세요.'
    ].join('\n'),
    userPrompt: [
      `[이슈 #${issue.number}] ${issue.title}`,
      '',
      '[이슈 본문]',
      String(issue.body || '').slice(0, 4000),
      '',
      '[최근 커밋]',
      commitList || '(없음)',
      '',
      '[수정 가능한 저장소 파일 목록]',
      fileList,
      '',
      '출력 JSON 형식:',
      '{',
      '  "canAutomate": true,',
      '  "cannotReason": "",',
      '  "plan": "수정 계획 1~2문장 한국어 요약",',
      '  "files": ["정확한/파일/경로1", "정확한/파일/경로2"]',
      '}'
    ].join('\n'),
    maxTokens: 1200
  });

  const chosen = (Array.isArray(parsed.files) ? parsed.files : [])
    .map(p => String(p || '').replace(/\\/g, '/').replace(/^\/+/, ''))
    .filter(p => isAllowedEditablePath(p) && repoFiles.some(f => f.path === p))
    .slice(0, MAX_FILES_PER_ISSUE);

  return {
    model,
    canAutomate: parsed.canAutomate !== false && chosen.length > 0,
    cannotReason: String(parsed.cannotReason || '').trim(),
    plan: String(parsed.plan || '').trim(),
    files: chosen
  };
}

export function applySearchReplaceEdits(original, edits) {
  let content = String(original || '');
  let appliedCount = 0;
  const failures = [];

  for (let i = 0; i < (Array.isArray(edits) ? edits.length : 0); i++) {
    const ed = edits[i];
    const target = String(ed?.target ?? '');
    const replacement = String(ed?.replacement ?? '');
    if (!target) continue;

    const exactIdx = content.indexOf(target);
    if (exactIdx >= 0) {
      content = content.slice(0, exactIdx) + replacement + content.slice(exactIdx + target.length);
      appliedCount++;
      continue;
    }

    // CRLF-normalized fallback
    const normContent = content.replace(/\r\n/g, '\n');
    const normTarget = target.replace(/\r\n/g, '\n');
    const normIdx = normContent.indexOf(normTarget);
    if (normIdx >= 0) {
      const useCrlf = content.includes('\r\n');
      const normRepl = replacement.replace(/\r\n/g, '\n');
      const nextNorm = normContent.slice(0, normIdx) + normRepl + normContent.slice(normIdx + normTarget.length);
      content = useCrlf ? nextNorm.replace(/\n/g, '\r\n') : nextNorm;
      appliedCount++;
      continue;
    }

    failures.push(`편집 #${i + 1} target 미일치: "${target.slice(0, 90).replace(/\s+/g, ' ')}"`);
  }

  return { content, appliedCount, failures };
}

async function generatePatchForFile({ issue, plan, relPath, content, retryFeedback = '' }) {
  const kstDate = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
  const { parsed, model } = await callAiJson({
    systemPrompt: [
      '당신은 "밥상충전소" 스튜디오의 정밀 코드 패치 에이전트(안티)입니다.',
      '기존 기능·HTML ID·운영자 데이터를 100% 보존하면서 이슈에서 요청된 수정 사항만 최소 범위의 검색·치환(search/replace) 패치로 작성하세요.',
      '',
      '[절대 준수 규칙]',
      '1. target은 반드시 파일 원문과 공백·들여쓰기·줄바꿈까지 100% 일치해야 하며, 파일 내에서 유일하게 식별될 만큼 앞뒤 문맥을 포함하세요.',
      '2. 고객 노출 브랜드명은 반드시 "밥상충전소"(https://ruahfnb848.flexg.shop/)만 사용하고 법인명(루아에프앤비)은 고객 카피/대사/해시태그에 넣지 마세요.',
      '3. 숏폼 태그·제목에 #Shorts, #쇼츠, #숏츠 를 넣지 마세요. 숏폼 자막은 상단 안전영역(y=144px) 규격을 유지하세요.',
      `4. HTML 파일에서 수정된 JS를 불러오는 <script src="...?v=...">가 있으면 캐시버스터를 ?v=${kstDate}z 형태로 갱신하세요.`,
      '5. 이 파일에 수정할 내용이 없으면 edits를 []로 반환하세요.',
      '6. 반드시 순수 JSON만 출력하세요.'
    ].join('\n'),
    userPrompt: [
      `[이슈 #${issue.number}] ${issue.title}`,
      '[이슈 본문]',
      String(issue.body || '').slice(0, 3500),
      '',
      `[전체 수정 계획]: ${plan}`,
      `[대상 파일]: ${relPath}`,
      retryFeedback ? `\n[이전 시도 오류 — 반드시 수정하세요]: ${retryFeedback}` : '',
      '',
      '출력 JSON 형식:',
      '{',
      '  "summary": "이 파일에서 수정한 내용 1문장 한국어 요약",',
      '  "edits": [',
      '    { "target": "원문과 정확히 일치하는 기존 코드 블록", "replacement": "교체할 새 코드 블록" }',
      '  ]',
      '}',
      '',
      '--- FILE CONTENT START ---',
      content,
      '--- FILE CONTENT END ---'
    ].join('\n'),
    maxTokens: 6000,
    temperature: 0.1
  });

  return { parsed, model };
}

function validateModifiedFile(relPath, original, updated) {
  if (!updated || updated.trim().length < 20) {
    throw new Error(`${relPath}: 수정 결과가 비어 있거나 너무 짧습니다.`);
  }
  // Safety guard against accidental truncation (>40% drop on large files)
  if (original.length > 2000 && updated.length < original.length * 0.6) {
    throw new Error(`${relPath}: 파일 크기가 40% 이상 급감해 안전상 배포를 차단했습니다.`);
  }
  if (/\.html$/i.test(relPath)) {
    if (!/<\/html>/i.test(updated) || !/<\/body>/i.test(updated)) {
      throw new Error(`${relPath}: HTML 닫는 태그(</body>, </html>)가 손상되었습니다.`);
    }
  }
  if (/\.(js|mjs)$/i.test(relPath)) {
    const absPath = path.join(STUDIO_ROOT, relPath);
    execFileSync(process.execPath, ['--check', absPath], { stdio: 'pipe', timeout: 15000 });
  }
}

function scheduleWorkerSelfRestart() {
  try {
    const child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-WindowStyle', 'Hidden',
        '-Command',
        'Start-Sleep -Seconds 3; schtasks /Run /TN RuahAutoWorker'
      ],
      { detached: true, stdio: 'ignore', windowsHide: true }
    );
    child.unref();
    console.log('🔄 [무인 안티] 워커 코드 수정 감지 → 3초 후 RuahAutoWorker 자동 재시작 예약 완료');
  } catch (err) {
    console.warn('⚠️ [무인 안티] 워커 재시작 예약 실패:', err?.message || err);
  }
}

export async function autoFixBabiIssue(issue) {
  const issueNo = Number(issue?.number);
  const title = String(issue?.title || '').trim();
  console.log(`\n🤖 [무인 안티] 바비 요청 #${issueNo} 자동 분석·처리 시작: ${title}`);

  const repoFiles = await fetchRepoFileList();
  const recentCommits = await fetchRecentCommits(8);
  const selection = await selectTargetFiles(issue, repoFiles, recentCommits);
  console.log(`   • [무인 안티] 판정(${selection.model}): canAutomate=${selection.canAutomate}, files=${JSON.stringify(selection.files)}`);

  if (!selection.canAutomate || !selection.files.length) {
    const reason = selection.cannotReason || '자동 패치 범위 밖이거나 대상 파일을 안전하게 특정하지 못했습니다.';
    const commentText = [
      `⏸️ **무인 안티 자동 수정 보류 (안전 게이트)**`,
      ``,
      `- **판단 사유**: ${reason}`,
      `- **후속 조치**: 대표님이 PC에 복귀하시면 안티가 직접 확인해 처리합니다. (코드는 변경하지 않았습니다.)`
    ].join('\n');
    await commentAndLabelIssue(issueNo, commentText, { close: false, addLabel: 'auto-fix-deferred' }).catch(() => {});
    await notifyTelegram({
      type: 'custom',
      title: `⏸️ [무인 안티 보류 · 바비 요청 #${issueNo}] ${title}`,
      detail: [
        `• 보류 사유: ${reason}`,
        `• 안전을 위해 코드를 수정하지 않았습니다.`,
        `• PC 복귀 후 안티에게 "바비 요청 #${issueNo} 처리해"라고 말씀해 주세요.`
      ].join('\n'),
      pageUrl: issue.url
    }).catch(() => {});
    return { ok: false, status: 'deferred', reason };
  }

  // Pull latest main files into memory & local workspace BEFORE editing (zero overwrite!)
  const backups = new Map();
  const stagedFiles = []; // { relPath, sha, original, updated, summary, model }

  try {
    for (const relPath of selection.files) {
      const remote = await fetchFileFromMain(relPath);
      if (remote.content.length > MAX_FILE_CHARS) {
        throw new Error(`${relPath} 파일이 너무 커서(${remote.content.length}자) 자동 패치를 보류합니다.`);
      }

      const absPath = path.join(STUDIO_ROOT, relPath);
      if (fs.existsSync(absPath)) {
        backups.set(absPath, fs.readFileSync(absPath, 'utf8'));
      } else {
        backups.set(absPath, null);
      }

      let patchRes = await generatePatchForFile({
        issue,
        plan: selection.plan,
        relPath,
        content: remote.content
      });
      let applied = applySearchReplaceEdits(remote.content, patchRes.parsed?.edits);

      // 1 automatic self-correction retry if any target snippet didn't match
      if (applied.failures.length > 0) {
        console.warn(`   🔁 [무인 안티] ${relPath} 패치 미일치 → 1회 자동 재작성 시도 (${applied.failures[0]})`);
        patchRes = await generatePatchForFile({
          issue,
          plan: selection.plan,
          relPath,
          content: remote.content,
          retryFeedback: applied.failures.join('; ')
        });
        applied = applySearchReplaceEdits(remote.content, patchRes.parsed?.edits);
      }

      if (applied.failures.length > 0) {
        throw new Error(`${relPath} 정밀 패치 매칭 실패: ${applied.failures[0]}`);
      }
      if (applied.appliedCount === 0 || applied.content === remote.content) {
        continue;
      }

      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, applied.content, 'utf8');
      validateModifiedFile(relPath, remote.content, applied.content);

      stagedFiles.push({
        relPath,
        sha: remote.sha,
        original: remote.content,
        updated: applied.content,
        summary: String(patchRes.parsed?.summary || '요청 사항 반영').trim(),
        model: patchRes.model
      });
    }

    if (!stagedFiles.length) {
      throw new Error('수정 적용된 파일 변경분이 없어 자동 배포를 보류했습니다.');
    }

    // Deploy all verified files to GitHub main
    const uploaded = [];
    const commitMsg = `fix(auto-anti): #${issueNo} ${title.replace(/^\[[^\]]+\]\s*/, '').slice(0, 58)}`;
    for (const item of stagedFiles) {
      const newSha = await uploadFileToMain(item.relPath, item.updated, commitMsg, item.sha);
      uploaded.push({ file: item.relPath, sha: newSha, summary: item.summary });
      console.log(`   🚀 [무인 안티 배포] ${item.relPath} -> ${newSha}`);
    }

    const touchedWorker = uploaded.some(u => u.file.startsWith('auto-worker/'));
    const reportLines = [
      `✅ **무인 안티(PC 백그라운드 워커) 자동 수정·검증·배포 완료**`,
      ``,
      `### 반영 요약`,
      `- **계획**: ${selection.plan}`,
      ...uploaded.map(u => `- \`${u.file}\` (\`${u.sha}\`): ${u.summary}`),
      ``,
      `- **문법·안전 검증**: \`node --check\` 및 무결성 검사 통과`,
      touchedWorker ? `- **PC 워커**: 워커 코드가 포함되어 3초 후 자동 재시작됩니다.` : `- **배포 반영**: 약 1분 뒤 GitHub Pages에서 \`Ctrl+F5\` 새로고침으로 확인 가능합니다.`
    ];

    await commentAndLabelIssue(issueNo, reportLines.join('\n'), { close: true, addLabel: 'muse-done' });

    await notifyTelegram({
      type: 'custom',
      title: `✅ [무인 안티 자동 완료 · 바비 요청 #${issueNo}] ${title}`,
      detail: [
        `• 반영 요약: ${selection.plan}`,
        ...uploaded.map(u => `• ${u.file} (${u.sha}): ${u.summary}`),
        '',
        '🚀 PC 없이 자동으로 원인 수정·문법 검증·GitHub 배포·이슈 완료 보고(muse-done)까지 마쳤습니다!'
      ].join('\n'),
      pageUrl: issue.url
    }).catch(() => {});

    if (touchedWorker) {
      scheduleWorkerSelfRestart();
    }

    return { ok: true, status: 'done', uploaded, plan: selection.plan };
  } catch (err) {
    // Rollback EVERY touched local file so workspace stays 100% clean!
    for (const [absPath, orig] of backups.entries()) {
      try {
        if (orig === null) {
          if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
        } else {
          fs.writeFileSync(absPath, orig, 'utf8');
        }
      } catch { /* ignore rollback error */ }
    }

    const errMsg = String(err?.message || err).slice(0, 260);
    console.warn(`⚠️ [무인 안티 자동 수정 실패 → 안전 롤백 완료] #${issueNo}: ${errMsg}`);

    await commentAndLabelIssue(
      issueNo,
      `⚠️ **무인 안티 자동 수정 보류 (자동 롤백 완료)**\n\n- **사유**: ${errMsg}\n- 안전을 위해 원격 배포하지 않고 로컬 파일을 원복했습니다. PC 복귀 시 안티가 직접 처리합니다.`,
      { close: false, addLabel: 'auto-fix-deferred' }
    ).catch(() => {});

    await notifyTelegram({
      type: 'custom',
      title: `⚠️ [무인 안티 보류 · 바비 요청 #${issueNo}] ${title}`,
      detail: [
        `• 보류 사유: ${errMsg}`,
        `• 안전 게이트가 작동해 깨진 코드 배포를 막고 원복했습니다.`,
        `• PC 복귀 후 안티에게 "바비 요청 #${issueNo} 처리해"라고 말씀해 주세요.`
      ].join('\n'),
      pageUrl: issue.url
    }).catch(() => {});

    return { ok: false, status: 'error', reason: errMsg };
  }
}
