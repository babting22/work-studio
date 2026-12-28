/* ============================================================================
 * Gemini Omni 1.2 Flash — Full Live-Action Mini-Drama PPL Shorts Engine
 * - 6s x 4 cuts = 24s (720p 9:16 vertical MP4 with native sound/SFX + dialogue)
 * - Visual continuity: extracts anchor frame from Cut 1 and passes it + real
 *   product photo via R2V reference images to Cuts 2, 3, and 4
 * - 4-Platform Upper Safe-Zone Korean captions (y = 144px, zero overlap)
 * - Automatic safe fallback (err.fallbackToSlideshow = true) if Google Paid
 *   Tier billing is not yet connected or Gemini Omni returns an API error
 * ============================================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import ffmpegStatic from 'ffmpeg-static';

const OMNI_MODEL = 'gemini-omni-1.2-flash';
const OMNI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const CUT_DURATION_SEC = 6;
const CUT_TIMEOUT_MS = 360000; // 6 min max per 6s cut

function getFfmpegBin() {
  return (ffmpegStatic && fs.existsSync(ffmpegStatic)) ? ffmpegStatic : 'ffmpeg';
}

export function isGeminiOmniDramaConfigured() {
  const mode = String(process.env.SHORTS_VIDEO_MODE || 'auto').trim().toLowerCase();
  if (mode === 'slideshow' || mode === 'off') return false;
  return Boolean(String(process.env.GEMINI_API_KEY || '').trim());
}

export function shouldUseDramaForFullAuto(job = {}) {
  const envMode = String(process.env.SHORTS_VIDEO_MODE || 'auto').trim().toLowerCase();
  if (envMode === 'slideshow' || envMode === 'off') return false;
  if (String(job.shortsStyle || '').toLowerCase() === 'drama') return true;
  return envMode === 'drama';
}

function makeFallbackError(message, userReason = '') {
  const err = new Error(message);
  err.fallbackToSlideshow = true;
  err.userReason = userReason || message;
  return err;
}

function parseDataUrl(dataUrl) {
  const m = String(dataUrl || '').match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}

function pickRealProductReference(sharedProduct = {}) {
  const imgs = Array.isArray(sharedProduct?.images) ? sharedProduct.images : [];
  for (const im of imgs) {
    if (!im || im.isDefaultSample) continue;
    const raw = im.originalSrc || im.src || '';
    const parsed = parseDataUrl(raw);
    if (parsed && parsed.base64.length > 1000) {
      return parsed;
    }
  }
  return null;
}

function extractVideoBase64FromInteraction(json) {
  if (!json || typeof json !== 'object') return null;

  // SDK-like top-level helper if ever returned by REST
  if (json.output_video?.data) return json.output_video.data;

  // Standard Interactions REST response: steps[].content[] where type === 'video'
  if (Array.isArray(json.steps)) {
    for (let i = json.steps.length - 1; i >= 0; i--) {
      const step = json.steps[i];
      const contents = Array.isArray(step?.content) ? step.content : [];
      for (let j = contents.length - 1; j >= 0; j--) {
        const item = contents[j];
        if (item && (item.type === 'video' || /^video\//i.test(item.mime_type || '')) && item.data) {
          return item.data;
        }
      }
    }
  }

  // Fallback legacy outputs[] structure
  if (Array.isArray(json.outputs)) {
    for (let i = json.outputs.length - 1; i >= 0; i--) {
      const item = json.outputs[i];
      if (item && (item.type === 'video' || /^video\//i.test(item.mime_type || '')) && item.data) {
        return item.data;
      }
    }
  }

  return null;
}

async function generateDramaStoryboardFallback(productName, sharedProduct = {}) {
  const cleanName = String(productName || sharedProduct?.productName || '밥상충전소 추천 상품')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  const cpText = Array.isArray(sharedProduct?.checkpoints)
    ? sharedProduct.checkpoints.map(c => `${c.title}(${c.desc})`).join(', ')
    : '정직한 원재료, 꼼꼼한 위생 관리';

  const defaultStory = {
    characterSheet: '30대 초반 한국 직장인 여성(단정한 아이보리 니트, 자연스러운 로우 포니테일), 따뜻한 노란 저녁 조명의 모던 한국 아파트 우드 주방 (Korean woman in her early 30s wearing a cozy ivory knit sweater in a warm evening-lit modern Korean apartment wood kitchen)',
    scenes: [
      {
        role: '기 · 공감 상황',
        duration: CUT_DURATION_SEC,
        caption: '오늘 하루도 참 길었죠. 지친 저녁, 문득 따뜻한 집밥이 그리워졌어요.',
        visualAction: 'Single unbroken 6s Korean drama opening shot, 35mm cinema lens: tired Korean woman in her early 30s wearing an ivory knit sweater enters a warm evening-lit modern Korean apartment kitchen, sets down her bag gently and exhales softly with quiet warmth.',
        soundCue: '잔잔한 저녁 실내 공기음, 따뜻한 어쿠스틱 피아노 도입부'
      },
      {
        role: '승 · 제품 등장',
        duration: CUT_DURATION_SEC,
        caption: `주방에서 자연스럽게 손이 가는 ${cleanName}, 매일 안심하고 꺼내 써요.`,
        visualAction: `Single unbroken 6s smooth dolly-in medium shot: the exact same Korean woman naturally reaches for and picks up the exact real "${cleanName}" shown in the product reference image on her wooden kitchen counter, calm appreciative expression, authentic lifestyle PPL.`,
        soundCue: '부드러운 주방 식기 소리, 은은한 어쿠스틱 기타 아르페지오'
      },
      {
        role: '전 · 요리·시식',
        duration: CUT_DURATION_SEC,
        caption: '지글지글 익어가는 소리와 구수한 향에 오늘 피로가 사르르 녹아내려요.',
        visualAction: `Single unbroken 6s appetizing cinematic close-up into medium shot: freshly preparing and cooking a real Korean home dish using "${cleanName}" with warm rising steam, then the exact same Korean woman taking a bite and smiling with genuine relief and delight.`,
        soundCue: '리얼한 요리 지글지글/보글보글 현장음, 포근한 피아노 선율'
      },
      {
        role: '결 · 여운 PPL',
        duration: CUT_DURATION_SEC,
        caption: '특별한 날이 아니어도 괜찮아요. 오늘 저녁 밥상충전소로 따뜻한 한 끼 챙겨보세요.',
        visualAction: `Single unbroken 6s heartwarming Korean drama ending shot: cozy sunlit/warm-lamp Korean home dining table as the same woman enjoys her meal peacefully, with the real "${cleanName}" visible naturally on the kitchen counter behind her (never staged artificially), slow gentle pull-back.`,
        soundCue: '따뜻하게 퍼지는 감성 스트링·피아노 여운'
      }
    ]
  };

  const orKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  if (!orKey) return defaultStory;

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${orKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://babting22.github.io/work-studio/',
        'X-Title': 'Ruah Drama Shorts Director'
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_SHORTS_MODEL || 'openai/gpt-4o',
        temperature: 0.65,
        max_tokens: 1800,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'You are a Korean short-form cinema & subtle PPL director. Output ONLY JSON: {"characterSheet":"...","scenes":[{"caption":"...","visualAction":"Single unbroken 6s shot ...","soundCue":"..."}]} with exactly 4 cuts (기·승·전·결).'
          },
          {
            role: 'user',
            content: [
              `상품명: ${cleanName}`,
              `핵심 특징: ${cpText}`,
              '규칙:',
              '1. 4컷(6초×4=24초) 기·승·전·결 한국 감성 미니 드라마 시나리오. 광고 티를 빼고 공감 스토리 + 자연스러운 PPL.',
              '2. 각 caption은 28~42자의 자연스러운 한국어 1~2문장([자막] 라벨 금지). 브랜드명은 마지막 4컷에만 "밥상충전소"로 은은하게 넣기.',
              '3. visualAction은 영어로 "Single unbroken 6s shot"으로 시작하며 4컷 모두 동일 주인공/의상/한국 주방 유지.',
              '4. 식용유 병을 식탁에 올려놓고 식사하거나 손 없이 병이 뜨는 비현실적 장면, 가짜 라벨/외부 브랜드명 절대 금지.'
            ].join('\n')
          }
        ]
      })
    });
    if (!res.ok) return defaultStory;
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content || '';
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return defaultStory;
    const parsed = JSON.parse(m[0]);
    if (!Array.isArray(parsed.scenes) || parsed.scenes.length < 4) return defaultStory;
    return {
      characterSheet: String(parsed.characterSheet || defaultStory.characterSheet).trim(),
      scenes: defaultStory.scenes.map((base, i) => ({
        role: base.role,
        duration: CUT_DURATION_SEC,
        caption: String(parsed.scenes[i]?.caption || base.caption).trim(),
        visualAction: String(parsed.scenes[i]?.visualAction || base.visualAction).trim(),
        soundCue: String(parsed.scenes[i]?.soundCue || base.soundCue).trim()
      }))
    };
  } catch {
    return defaultStory;
  }
}

async function callGeminiOmniSingleCut({ apiKey, promptText, refImages = [], durationSec = CUT_DURATION_SEC }) {
  const inputParts = [];
  for (const img of refImages) {
    if (!img || !img.base64) continue;
    inputParts.push({
      type: 'image',
      data: img.base64,
      mime_type: img.mimeType || 'image/jpeg'
    });
  }
  inputParts.push({ type: 'text', text: promptText });

  const body = {
    model: OMNI_MODEL,
    input: inputParts,
    response_format: {
      type: 'video',
      aspect_ratio: '9:16',
      resolution: '720p',
      duration: `${Math.max(3, Math.min(15, Math.round(durationSec)))}s`
    }
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CUT_TIMEOUT_MS);

  try {
    const res = await fetch(`${OMNI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });

    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* raw text */ }

    if (!res.ok) {
      const apiErrMsg = json?.error?.message || text.slice(0, 240);
      const isBillingOrQuota =
        res.status === 402 ||
        res.status === 403 ||
        res.status === 429 ||
        /billing|paid|quota|credit|tier|permission|not found|unsupported|access/i.test(apiErrMsg);
      const reason = isBillingOrQuota
        ? `Google AI Studio 유료 결제(Paid Tier) 또는 Gemini Omni 권한이 아직 연결되지 않았습니다 (HTTP ${res.status})`
        : `Gemini Omni 1.2 Flash 호출 오류 (HTTP ${res.status}): ${apiErrMsg.slice(0, 120)}`;
      throw makeFallbackError(`Gemini Omni HTTP ${res.status}: ${apiErrMsg}`, reason);
    }

    const videoB64 = extractVideoBase64FromInteraction(json);
    if (!videoB64) {
      throw makeFallbackError(
        'Gemini Omni 응답에 영상 데이터가 비어 있습니다.',
        'Gemini Omni 1.2 Flash 응답에서 영상 스트림이 반환되지 않아 기존 시네마 슬라이드로 안전 전환합니다.'
      );
    }

    return Buffer.from(videoB64, 'base64');
  } catch (err) {
    if (err?.fallbackToSlideshow) throw err;
    if (err?.name === 'AbortError') {
      throw makeFallbackError(
        'Gemini Omni 1.2 Flash 컷 생성 시간 초과(6분)',
        '실사 영상 생성 시간이 초과되어 기존 시네마 슬라이드로 안전 전환합니다.'
      );
    }
    throw makeFallbackError(err?.message || String(err), `Gemini Omni 네트워크 오류: ${err?.message || err}`);
  } finally {
    clearTimeout(timer);
  }
}

function extractAnchorFrameBase64(videoPath, outFramePath) {
  const ffmpegBin = getFfmpegBin();
  execFileSync(ffmpegBin, [
    '-y',
    '-ss', '00:00:02.5',
    '-i', videoPath,
    '-frames:v', '1',
    '-vf', 'scale=540:-2',
    '-q:v', '4',
    outFramePath
  ], { stdio: 'pipe', timeout: 30000 });
  if (!fs.existsSync(outFramePath)) return null;
  return {
    mimeType: 'image/jpeg',
    base64: fs.readFileSync(outFramePath).toString('base64')
  };
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

async function renderUpperSafeCaptionOverlays(browserPage, scenes, tempDir) {
  const overlayPaths = [];
  await browserPage.setViewportSize({ width: 720, height: 1280 });

  for (let i = 0; i < scenes.length; i++) {
    const capText = String(scenes[i]?.caption || '').trim();
    const fontSize = capText.length > 52 ? 25 : capText.length > 36 ? 28 : 31;

    const barsHtml = [0, 1, 2, 3].map(b => {
      const filled = b <= i;
      return `<div style="flex:1;height:6px;border-radius:3px;background:${filled ? '#ABD0AC' : 'rgba(255,255,255,0.34)'};"></div>`;
    }).join('');

    const html = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 720px; height: 1280px;
    background: transparent !important;
    font-family: "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
    overflow: hidden;
  }
</style></head>
<body>
  <div style="position:absolute;top:0;left:0;right:0;height:360px;background:linear-gradient(to bottom, rgba(16,22,18,0.58) 0%, rgba(16,22,18,0.16) 72%, rgba(16,22,18,0) 100%);"></div>
  <div style="position:absolute;top:122px;left:36px;right:36px;display:flex;gap:10px;">
    ${barsHtml}
  </div>
  ${capText ? `
  <div style="position:absolute;top:144px;left:36px;right:36px;padding:20px 26px;border-radius:18px;background:rgba(20,26,21,0.82);border:1px solid rgba(255,255,255,0.14);text-align:center;box-shadow:0 8px 24px rgba(0,0,0,0.28);">
    <p style="color:#FFFFFF;font-size:${fontSize}px;font-weight:700;line-height:1.42;word-break:keep-all;letter-spacing:-0.01em;">${escapeHtml(capText)}</p>
  </div>` : ''}
</body></html>`;

    await browserPage.setContent(html, { waitUntil: 'load' });
    const pngPath = path.join(tempDir, `caption_0${i + 1}.png`);
    await browserPage.screenshot({ path: pngPath, omitBackground: true });
    overlayPaths.push(pngPath);
  }
  return overlayPaths;
}

function hasAudioStream(filePath) {
  const ffmpegBin = getFfmpegBin();
  try {
    execFileSync(ffmpegBin, ['-i', filePath, '-f', 'null', '-t', '0.1', '-map', '0:a:0', '-'], {
      stdio: 'pipe',
      timeout: 15000
    });
    return true;
  } catch {
    return false;
  }
}

function assembleDramaFinalMp4(clipPaths, overlayPaths, finalOutPath) {
  const ffmpegBin = getFfmpegBin();
  const normalizedClips = [];
  const tempDir = path.dirname(clipPaths[0]);

  for (let i = 0; i < clipPaths.length; i++) {
    const clip = clipPaths[i];
    const overlay = overlayPaths[i];
    const normPath = path.join(tempDir, `norm_0${i + 1}.mp4`);
    const audioExists = hasAudioStream(clip);

    const args = ['-y', '-i', clip, '-i', overlay];
    if (!audioExists) {
      args.push('-f', 'lavfi', '-t', String(CUT_DURATION_SEC), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
    }

    const vFilter = '[0:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=30,format=rgba[bg];[bg][1:v]overlay=0:0:format=auto,format=yuv420p[vout]';
    const aFilter = audioExists
      ? '[0:a]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11[aout]'
      : '[2:a]aresample=48000,aformat=channel_layouts=stereo[aout]';

    args.push(
      '-filter_complex', `${vFilter};${aFilter}`,
      '-map', '[vout]',
      '-map', '[aout]',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '21', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
      '-shortest',
      normPath
    );

    execFileSync(ffmpegBin, args, { stdio: 'pipe', timeout: 120000 });
    normalizedClips.push(normPath);
  }

  const concatListPath = path.join(tempDir, 'concat_list.txt');
  const listContent = normalizedClips.map(p => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n');
  fs.writeFileSync(concatListPath, listContent, 'utf8');

  execFileSync(ffmpegBin, [
    '-y',
    '-f', 'concat', '-safe', '0', '-i', concatListPath,
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    finalOutPath
  ], { stdio: 'pipe', timeout: 180000 });

  if (!fs.existsSync(finalOutPath) || fs.statSync(finalOutPath).size < 20000) {
    throw makeFallbackError('FFmpeg 최종 24초 드라마 MP4 병합 실패', '드라마 컷 병합 중 오류가 발생해 기존 슬라이드로 안전 전환합니다.');
  }
}

export async function renderDramaShortsWithGeminiOmni({
  productName,
  sharedProduct = {},
  shortsDraft = {},
  outDir,
  browserPage,
  onProgress = async () => {}
}) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw makeFallbackError(
      'GEMINI_API_KEY가 설정되지 않았습니다.',
      'auto-worker/.env에 GEMINI_API_KEY가 없어 기존 시네마 슬라이드로 안전 전환합니다.'
    );
  }

  let characterSheet = String(shortsDraft?.characterSheet || '').trim();
  let scenes = Array.isArray(shortsDraft?.scenes) && shortsDraft.scenes.length >= 4 && shortsDraft.scenes.some(s => String(s.visualAction || '').trim())
    ? shortsDraft.scenes.slice(0, 4)
    : null;

  if (!scenes) {
    await onProgress('🎬 [드라마 실사] AI 감독이 4컷(6초×4) 기·승·전·결 스토리보드 구성 중…');
    const generated = await generateDramaStoryboardFallback(productName, sharedProduct);
    characterSheet = characterSheet || generated.characterSheet;
    scenes = generated.scenes;
  }

  const productRef = pickRealProductReference(sharedProduct);
  const tempDir = path.join(outDir, `_drama_tmp_${Date.now()}`);
  fs.mkdirSync(tempDir, { recursive: true });

  const clipPaths = [];
  let anchorFrameRef = null;

  try {
    for (let i = 0; i < 4; i++) {
      const sc = scenes[i];
      const cutNum = i + 1;
      await onProgress(`🎬 [드라마 실사 ${cutNum}/4컷] Gemini Omni 1.2 Flash 6초 720p 실사 촬영 중…`);

      const refImages = [];
      const refInstructions = [];

      if (i > 0 && anchorFrameRef) {
        refImages.push(anchorFrameRef);
        refInstructions.push(
          `The ${refImages.length === 1 ? 'first' : 'second'} reference image shows the exact same Korean protagonist, clothing, and kitchen environment from the previous scene — maintain visual continuity of the actor's face, hairstyle, outfit, and home lighting.`
        );
      }

      // Bind real product photo on Cut 2 (product intro), Cut 4 (finale PPL), and Cut 3 (if product is cooked/used)
      const useProductRef = Boolean(productRef && (i === 1 || i === 3));
      if (useProductRef) {
        refImages.push(productRef);
        const ord = refImages.length === 1 ? 'first' : 'second';
        refInstructions.push(
          `The ${ord} reference image shows the EXACT real commercial food product ("${productName}"). Keep its real shape, colors, and package appearance faithful and place it naturally in the kitchen scene (never invent fake brand names or distort the product).`
        );
      }

      const promptLines = [
        'Photorealistic Korean cinema / prestige TV drama commercial, vertical 9:16, shot on 35mm cinema lens, warm natural lighting, shallow depth of field, authentic lived-in Korean home atmosphere.',
        `Consistent Character & Setting: ${characterSheet || 'Warm Korean adult in a cozy modern Korean apartment kitchen.'}`,
        `Scene ${cutNum} of 4 (${sc.role || `Cut ${cutNum}`}, ${CUT_DURATION_SEC} seconds): ${sc.visualAction || sc.caption}`,
        sc.soundCue ? `Sound Design & Audio: ${sc.soundCue}. Natural ambient Korean home soundscape, soft cinematic score, subtle natural sound effects. Do NOT speak robotic ad narration or read subtitles aloud.` : 'Sound Design: Natural warm ambient kitchen/home sounds and gentle Korean drama acoustic piano music. No robotic voiceover.',
        ...refInstructions,
        'Strict Visual Rules: Single continuous unbroken shot, no scene cuts inside this 6s clip, no on-screen text, no subtitles, no watermarks, realistic human hands and physics, leave clean headroom in the top 25% of the frame for Korean captions.'
      ];

      const mp4Buf = await callGeminiOmniSingleCut({
        apiKey,
        promptText: promptLines.join('\n'),
        refImages,
        durationSec: CUT_DURATION_SEC
      });

      const clipPath = path.join(tempDir, `cut_0${cutNum}.mp4`);
      fs.writeFileSync(clipPath, mp4Buf);
      clipPaths.push(clipPath);

      // Extract anchor frame from Cut 1 so Cuts 2-4 keep the same actor & room!
      if (i === 0) {
        try {
          anchorFrameRef = extractAnchorFrameBase64(clipPath, path.join(tempDir, 'anchor_cut1.jpg'));
        } catch {
          anchorFrameRef = null;
        }
      }
    }

    await onProgress('🎬 [드라마 실사] 4채널 상단 안전영역 자막 렌더링 및 24초 MP4 최종 병합 중…');
    const overlayPaths = await renderUpperSafeCaptionOverlays(browserPage, scenes, tempDir);

    const kstNow = new Date(Date.now() + 9 * 3600 * 1000);
    const stampHHMM = `${String(kstNow.getUTCHours()).padStart(2, '0')}${String(kstNow.getUTCMinutes()).padStart(2, '0')}`;
    const safeProd = String(productName || '상품').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 28);
    const finalName = `루아드라마숏츠_${safeProd}_24초_${stampHHMM}.mp4`;
    const finalPath = path.join(outDir, finalName);

    assembleDramaFinalMp4(clipPaths, overlayPaths, finalPath);
    console.log(`🎬 [드라마 실사 완료] ${finalName} (6초×4컷 = 24초 · Gemini Omni 1.2 Flash)`);

    return {
      shortsVideoPath: finalPath,
      shortsVideoName: finalName,
      videoEngine: 'gemini-omni-1.2-flash',
      scenes,
      characterSheet
    };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch { /* ignore cleanup errors */ }
  }
}
