#!/usr/bin/env node
/* ============================================================================
 * 루아 업무 스튜디오 — 24시간 클라우드 자동 개발·수정 에이전트 (GitHub Actions)
 * 텔레그램 [🛠️ 개발 수정 지시] 명령을 받아 GitHub 코드를 안전하게 수술식(patch) 수정하고
 * 자동 문법 검증(node --check) 통과 시에만 커밋·배포 후 텔레그램으로 완료 보고합니다.
 * ============================================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const INSTRUCTION = String(process.env.DEV_INSTRUCTION || '').trim();
const REQUEST_NO = String(process.env.DEV_REQUEST_NO || '').trim();
const CHAT_ID = String(process.env.TELEGRAM_CHAT_ID || '').trim();
const TG_TOKEN = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
const GEMINI_API_KEY = String(process.env.GEMINI_API_KEY || '').trim();
const STUDIO_URL = String(process.env.STUDIO_URL || '').trim().replace(/\/+$/, '');
const GITHUB_REPO = String(process.env.GITHUB_REPOSITORY || '').trim();

// Strict editable file allowlist (never touch workflows, secrets, firebase-config, or firestore.rules!)
const EDITABLE_FILES = [
  { path: 'index.html', desc: '메인 통합 정산 대시보드 HTML 레이아웃·버튼·표' },
  { path: 'detail-builder.html', desc: '상세페이지 8섹션 자동 구성 화면 HTML' },
  { path: 'blog-generator.html', desc: '네이버 SEO 블로그 자동 생성 화면 HTML' },
  { path: 'shorts-generator.html', desc: '30초 숏츠 영상 자동 제작 화면 HTML' },
  { path: 'review.html', desc: '대표님 최종 검수 및 4채널(유튜브·인스타·틱톡·페이스북) 자동 발행실 HTML' },
  { path: 'assets/styles.css', desc: '스튜디오 공통 CSS 스타일·폰트·여백' },
  { path: 'assets/tailwind-config.js', desc: 'Tailwind 컬러·폰트 크기·테마 토큰 설정' },
  { path: 'assets/settlement.js', desc: '정산 대시보드 엑셀 업로드·계산·필터 로직' },
  { path: 'assets/detail-builder.js', desc: '상세페이지 8섹션 생성·이미지 분석·누끼 배경합성·PNG 저장 로직' },
  { path: 'assets/blog-generator.js', desc: '블로그 장문 생성·키워드·레시피·스튜디오카드·네이버 자동입력 연동 로직' },
  { path: 'assets/shorts-generator.js', desc: '숏츠 4컷 대본·AI 성우 음성·BGM·자막 렌더링·영상 내보내기 로직' },
  { path: 'assets/review-hub.js', desc: '최종 검수 및 4채널(유튜브·인스타·틱톡·페이스북) 일괄 발행 대시보드 로직' },
  { path: 'assets/telegram-hub.js', desc: '스튜디오 내 텔레그램 지시·보고 모달 및 6대 에이전트 오케스트레이션 관제판' },
  { path: 'assets/archive-hub.js', desc: '영구 작업 DB 보관함 및 구글 드라이브·시트 자동 백업 UI/로직' },
  { path: 'assets/work-cache.js', desc: 'IndexedDB 대용량 작업 캐시 (이미지·음성·수정본 유지)' },
  { path: 'assets/workspace-sync.js', desc: '사내 비밀번호 잠금화면 및 Firebase 실시간 팀 동기화' }
].filter(f => fs.existsSync(path.join(ROOT, f.path)));

const ALLOWED_PATHS = new Set(EDITABLE_FILES.map(f => f.path));

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
}

async function notifyTelegram(htmlText, withSpeakButton = false) {
  if (!TG_TOKEN || !CHAT_ID) {
    console.log('[Telegram skipped - missing token/chat_id]\n', htmlText);
    return;
  }
  const body = {
    chat_id: CHAT_ID,
    text: String(htmlText || '').slice(0, 4050),
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };
  if (withSpeakButton) {
    body.reply_markup = {
      inline_keyboard: [[{ text: '🔊 음성으로 듣기', callback_data: 'speak_msg' }]]
    };
  }
  const res = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    console.error('Telegram notify failed:', res.status, await res.text().catch(() => ''));
  }
}

async function callGeminiJson(prompt, preferSmart = false) {
  if (!GEMINI_API_KEY) throw new Error('GitHub Secrets에 GEMINI_API_KEY가 등록되지 않았습니다.');
  const models = preferSmart
    ? [
        { name: 'gemini-3.6-flash', thinkingLevel: 'low' },
        { name: 'gemini-4-hydrogen', thinkingLevel: 'low' },
        { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' }
      ]
    : [
        { name: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
        { name: 'gemini-3.6-flash', thinkingLevel: 'minimal' },
        { name: 'gemini-4-hydrogen', thinkingLevel: 'low' }
      ];

  let lastErr = '';
  for (const m of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${m.name}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`,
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
      if (!res.ok) {
        lastErr = `${m.name} HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 120)}`;
        continue;
      }
      const data = await res.json();
      const rawText = (data?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('\n');
      const stripped = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
      const first = stripped.indexOf('{');
      const last = stripped.lastIndexOf('}');
      if (first < 0 || last <= first) {
        lastErr = `${m.name}: JSON 응답 파싱 실패`;
        continue;
      }
      return JSON.parse(stripped.slice(first, last + 1));
    } catch (err) {
      lastErr = `${m.name}: ${err.message}`;
    }
  }
  throw new Error(`Gemini 호출 실패 (${lastErr})`);
}

async function selectTargetFiles(instruction) {
  const fileListText = EDITABLE_FILES.map(f => `- ${f.path}: ${f.desc}`).join('\n');
  const prompt = [
    '당신은 "밥상충전소" 업무 자동화 스튜디오의 시니어 프론트엔드 개발자입니다.',
    '대표님의 수정 지시를 처리하기 위해 수정해야 할 파일 1~3개를 아래 목록에서 정확히 고르세요.',
    '',
    '[수정 가능한 파일 목록]',
    fileListText,
    '',
    `[대표님 개발 수정 지시]`,
    instruction,
    '',
    '순수 JSON으로만 응답:',
    '{',
    '  "files": ["정확한 파일 경로 1~3개"],',
    '  "plan": "무엇을 어떻게 수정할지 1~2문장 한국어 요약",',
    '  "canAutomate": true,',
    '  "cannotReason": "canAutomate가 false일 때만 이유 기재"',
    '}'
  ].join('\n');

  const res = await callGeminiJson(prompt, false);
  const chosen = (Array.isArray(res.files) ? res.files : []).filter(p => ALLOWED_PATHS.has(p)).slice(0, 3);
  return {
    files: chosen,
    plan: String(res.plan || '').trim(),
    canAutomate: res.canAutomate !== false,
    cannotReason: String(res.cannotReason || '').trim()
  };
}

async function generateFilePatch(filePath, content, instruction, overallPlan) {
  const prompt = [
    '당신은 한국 웹 스튜디오의 정밀 코드 패치 에이전트입니다.',
    '아래 파일의 기존 기능과 문법을 100% 유지하면서 대표님의 수정 지시만 정확하게 반영하는 검색·치환 패치를 만드세요.',
    '',
    `[파일 경로]: ${filePath}`,
    `[대표님 수정 지시]: ${instruction}`,
    `[전체 계획]: ${overallPlan}`,
    '',
    '[필수 규칙]',
    '1. target 문자열은 아래 파일 원문과 공백·줄바꿈·들여쓰기까지 100% 정확히 일치해야 하며 파일 안에서 유일해야 합니다.',
    '2. 변경이 꼭 필요한 최소 블록만 수정하세요. 기존 다른 기능이나 HTML id는 절대 삭제하지 마세요.',
    '3. 고객용 콘텐츠(상세·블로그·숏츠)에는 법인명 대신 브랜드명 "밥상충전소"만 사용하세요.',
    '4. 수정이 불필요한 파일이면 edits를 빈 배열 []로 반환하세요.',
    '',
    '반드시 순수 JSON으로만 응답:',
    '{',
    '  "summary": "이 파일에서 수정한 내용 1문장 한국어 요약",',
    '  "edits": [',
    '    { "target": "원본 파일의 정확한 기존 코드 블록", "replacement": "수정된 코드 블록" }',
    '  ]',
    '}',
    '',
    '--- FILE CONTENT START ---',
    content,
    '--- FILE CONTENT END ---'
  ].join('\n');

  return await callGeminiJson(prompt, true);
}

function applyEditsToContent(content, edits) {
  let next = content;
  let appliedCount = 0;
  for (const ed of (Array.isArray(edits) ? edits : [])) {
    const target = String(ed?.target ?? '');
    const replacement = String(ed?.replacement ?? '');
    if (!target) continue;
    const idx = next.indexOf(target);
    if (idx < 0) {
      // Retry with normalized CRLF/LF if line endings differ
      const normContent = next.replace(/\r\n/g, '\n');
      const normTarget = target.replace(/\r\n/g, '\n');
      const normIdx = normContent.indexOf(normTarget);
      if (normIdx < 0) {
        throw new Error(`패치 대상 코드를 원문에서 찾지 못했습니다: ${target.slice(0, 80)}`);
      }
      const normReplacement = replacement.replace(/\r\n/g, '\n');
      next = normContent.slice(0, normIdx) + normReplacement + normContent.slice(normIdx + normTarget.length);
      appliedCount++;
      continue;
    }
    next = next.slice(0, idx) + replacement + next.slice(idx + target.length);
    appliedCount++;
  }
  return { content: next, appliedCount };
}

function verifyJsSyntax(filePaths) {
  for (const rel of filePaths) {
    if (!rel.endsWith('.js')) continue;
    execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'pipe' });
  }
}

async function main() {
  if (!INSTRUCTION) {
    throw new Error('DEV_INSTRUCTION 입력이 비어 있습니다.');
  }

  console.log(`[Ruah Auto-Dev] Request #${REQUEST_NO || '-'} : ${INSTRUCTION}`);
  const selection = await selectTargetFiles(INSTRUCTION);
  console.log('[Selection]', JSON.stringify(selection));

  if (!selection.canAutomate || !selection.files.length) {
    await notifyTelegram(
      `⚠️ <b>[개발 자동 수정 #${escapeHtml(REQUEST_NO || '-')} 보류]</b>\n• 요청: ${escapeHtml(INSTRUCTION)}\n• 사유: ${escapeHtml(selection.cannotReason || '자동 수정 가능한 대상 파일을 특정하지 못했습니다. 조금 더 구체적으로 말씀해 주세요.')}`,
      true
    );
    process.exit(0);
  }

  const modifiedFiles = [];
  const summaries = [];
  const backups = new Map();

  try {
    for (const relPath of selection.files) {
      const absPath = path.join(ROOT, relPath);
      const original = fs.readFileSync(absPath, 'utf8');
      backups.set(absPath, original);

      const patch = await generateFilePatch(relPath, original, INSTRUCTION, selection.plan);
      if (!Array.isArray(patch?.edits) || !patch.edits.length) continue;

      const { content: updated, appliedCount } = applyEditsToContent(original, patch.edits);
      if (appliedCount > 0 && updated !== original) {
        fs.writeFileSync(absPath, updated, 'utf8');
        modifiedFiles.push(relPath);
        if (patch.summary) summaries.push(`• <code>${escapeHtml(relPath)}</code>: ${escapeHtml(patch.summary)}`);
      }
    }

    if (!modifiedFiles.length) {
      await notifyTelegram(
        `ℹ️ <b>[개발 자동 수정 #${escapeHtml(REQUEST_NO || '-')} 변경 없음]</b>\n• 요청: ${escapeHtml(INSTRUCTION)}\n• 코드에서 실제로 변경할 부분을 찾지 못했습니다. 어떤 페이지의 어떤 버튼/문구인지 조금 더 구체적으로 알려주세요!`,
        true
      );
      process.exit(0);
    }

    // Mandatory syntax verification gate BEFORE commit/push!
    verifyJsSyntax(modifiedFiles);
    console.log('[Verified JS syntax OK]', modifiedFiles);

    // Output commit message & metadata for GitHub Actions step
    const summaryFile = path.join(ROOT, '.auto-dev-result.json');
    fs.writeFileSync(summaryFile, JSON.stringify({
      requestNo: REQUEST_NO,
      instruction: INSTRUCTION,
      plan: selection.plan,
      modifiedFiles,
      summaries
    }, null, 2));
  } catch (err) {
    // Rollback all local edits cleanly on any error
    for (const [absPath, orig] of backups.entries()) {
      fs.writeFileSync(absPath, orig, 'utf8');
    }
    await notifyTelegram(
      `❌ <b>[개발 자동 수정 #${escapeHtml(REQUEST_NO || '-')} 실패 · 안전 복구됨]</b>\n• 요청: ${escapeHtml(INSTRUCTION)}\n• 오류: <code>${escapeHtml(err.message)}</code>\n\n기존 스튜디오 코드는 손상 없이 그대로 유지되었습니다.`,
      true
    );
    process.exit(1);
  }
}

// Allow exporting helpers for local unit tests without executing main()
if (process.env.RUAH_AUTODEV_TEST !== '1') {
  main().catch(async err => {
    console.error(err);
    await notifyTelegram(
      `❌ <b>[개발 자동 수정 오류]</b>\n• 요청: ${escapeHtml(INSTRUCTION)}\n• 오류: <code>${escapeHtml(err?.message || err)}</code>`,
      false
    );
    process.exit(1);
  });
}

export { applyEditsToContent, ALLOWED_PATHS };
