/* Playwright Headless Studio Runner: Detail PNG -> Blog ZIP -> Shorts Video (100% Unattended) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import ffmpegStatic from 'ffmpeg-static';
import { STUDIO_ROOT, WORKER_DIR } from './env.mjs';
import { isGeminiOmniDramaConfigured, shouldUseDramaForFullAuto, renderDramaShortsWithGeminiOmni } from './drama-shorts-engine.mjs';

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

function startLocalStudioServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      if (!rel) rel = 'index.html';
      const target = path.resolve(STUDIO_ROOT, rel);
      if (!target.startsWith(STUDIO_ROOT) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function tryConvertWebmToMp4(inputPath) {
  if (!inputPath || !inputPath.toLowerCase().endsWith('.webm')) return inputPath;
  const mp4Path = inputPath.replace(/\.webm$/i, '.mp4');
  const ffmpegBin = (ffmpegStatic && fs.existsSync(ffmpegStatic)) ? ffmpegStatic : 'ffmpeg';
  try {
    execFileSync(ffmpegBin, [
      '-y', '-i', inputPath,
      '-c:v', 'libx264', '-preset', 'fast', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k',
      '-movflags', '+faststart',
      mp4Path
    ], { stdio: 'pipe', timeout: 120000 });
    if (fs.existsSync(mp4Path) && fs.statSync(mp4Path).size > 10000) {
      console.log(`🎬 MP4 자동 변환 완료: ${path.basename(mp4Path)}`);
      return mp4Path;
    }
  } catch (err) {
    console.warn(`⚠️ MP4 변환 실패 (WebM 유지): ${err?.message || err}`);
  }
  return inputPath;
}

async function waitUntilEnabled(page, selector, timeoutMs = 180000) {
  await page.waitForFunction(
    sel => {
      const el = document.querySelector(sel);
      return Boolean(el && !el.disabled);
    },
    selector,
    { timeout: timeoutMs }
  );
}

export async function runFullAutoProduction(job, onProgress = async () => {}, onMilestone = async () => {}, agentModelRouting = null) {
  const openrouterKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (!openrouterKey && !geminiKey && !openaiKey) {
    throw new Error('auto-worker/.env 파일에 OPENROUTER_API_KEY(추천) 또는 GEMINI_API_KEY를 입력해 주세요.');
  }

  const safeFolder = `${new Date().toISOString().slice(0, 10)}_${String(job.productName || '상품').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 32)}`;
  const outDir = path.join(WORKER_DIR, 'output', safeFolder);
  fs.mkdirSync(outDir, { recursive: true });

  const { server, baseUrl } = await startLocalStudioServer();
  const headless = String(process.env.HEADLESS || 'true').toLowerCase() !== 'false';
  const browser = await chromium.launch({
    headless,
    args: [
      '--autoplay-policy=no-user-gesture-required',
      '--use-fake-ui-for-media-stream'
    ]
  });

  const result = {
    outDir,
    detailPngPath: '',
    detailPngName: '',
    blogZipPath: '',
    blogZipName: '',
    shortsVideoPath: '',
    shortsVideoName: '',
    blogTitle: '',
    shortsTitle: '',
    shortsDesc: '',
    shortsTags: ''
  };

  try {
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 960 }
    });

    // Pre-unlock studio lock screen & inject OpenRouter / Gemini / OpenAI API keys + agent model routing before any page loads
    await context.addInitScript(({ orKey, apiKey, oaiKey, routing }) => {
      sessionStorage.setItem('ruah_lock_session_v1', 'ok');
      localStorage.setItem('ruah_lock_persist_v1', JSON.stringify({ expiresAt: Date.now() + 7 * 86400 * 1000 }));
      if (orKey) localStorage.setItem('ruah_openrouter_api_key_v1', orKey);
      if (apiKey) localStorage.setItem('ruah_gemini_api_key_v1', apiKey);
      if (oaiKey) localStorage.setItem('ruah_openai_api_key_v1', oaiKey);
      if (routing && typeof routing === 'object') {
        localStorage.setItem('ruah_agent_models_v1', JSON.stringify(routing));
      }
      localStorage.setItem('ruah_editor_name_v1', '🤖 PC 자동제작 워커');
    }, { orKey: openrouterKey, apiKey: geminiKey, oaiKey: openaiKey, routing: agentModelRouting });

    const page = await context.newPage();
    page.on('dialog', d => d.accept().catch(() => {}));

    const runStepWithRetry = async (stepLabel, maxAttempts, fn) => {
      let lastErr = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          if (attempt > 1) {
            await onProgress(`🔁 ${stepLabel} 멈춤 감지 → 자동 재시도 중 (${attempt}/${maxAttempts}회차)…`);
            await onMilestone('step_retry', {
              stepLabel,
              attempt,
              maxAttempts,
              reason: String(lastErr?.message || lastErr || '응답 지연').replace(/\x1b\[[0-9;]*m/g, '').slice(0, 140)
            }).catch(() => {});
          }
          return await fn(attempt);
        } catch (err) {
          lastErr = err;
          const cleanMsg = String(err?.message || err).replace(/\x1b\[[0-9;]*m/g, '');
          console.warn(`⚠️ [${stepLabel} 시도 ${attempt}/${maxAttempts} 실패]: ${cleanMsg}`);
          if (attempt < maxAttempts) {
            const backoffMs = attempt * 4500;
            await page.waitForTimeout(backoffMs).catch(() => {});
          }
        }
      }
      const finalMsg = String(lastErr?.message || lastErr || '알 수 없는 오류').replace(/\x1b\[[0-9;]*m/g, '');
      const wrapped = new Error(`[${stepLabel} ${maxAttempts}회 연속 실패] ${finalMsg}`);
      wrapped.stepLabel = stepLabel;
      wrapped.attempts = maxAttempts;
      throw wrapped;
    };

    /* ── STEP 1: Detail Builder (8 Sections + Auto Image Cutout + AI Photos + PNG) ── */
    await runStepWithRetry('1/3 상세페이지 에이전트', 3, async () => {
      await onProgress('1/3 단계: 상세페이지 자동 이미지 선별·8섹션 구성 중…');
      await page.goto(`${baseUrl}/detail-builder.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#product-name', { timeout: 25000 });
      await page.waitForTimeout(1200);

      await page.fill('#product-brand', job.productBrand || '');
      await page.fill('#product-name', job.productName || '');
      await page.fill('#product-price', job.productPrice || '');
      await page.fill('#product-notes', job.notes || '');

      const clearBtn = page.locator('#clear-images-btn');
      if (await clearBtn.isVisible().catch(() => false)) {
        await clearBtn.click().catch(() => {});
      }

      await onMilestone('detail_writer_start', {}).catch(() => {});
      await page.click('#regenerate-btn');
      await page.waitForTimeout(600);
      await waitUntilEnabled(page, '#regenerate-btn', 150000);
      await onMilestone('detail_writer_done', {}).catch(() => {});

      await onMilestone('detail_designer_start', {}).catch(() => {});
      await onProgress('1/3 단계: 상세 디자인 에이전트 실사 화보 생성 중…');
      if (await page.locator('#generate-all-images-btn').isVisible().catch(() => false)) {
        await page.click('#generate-all-images-btn');
        await page.waitForTimeout(600);
        await waitUntilEnabled(page, '#generate-all-images-btn', 240000);
      }

      await onProgress('1/3 단계: 860px 완성 상세페이지 PNG 렌더링 중…');
      const [detailDl] = await Promise.all([
        page.waitForEvent('download', { timeout: 90000 }),
        page.click('#download-png-btn')
      ]);
      result.detailPngName = detailDl.suggestedFilename() || `상세페이지_${safeFolder}.png`;
      result.detailPngPath = path.join(outDir, result.detailPngName);
      await detailDl.saveAs(result.detailPngPath);
      await waitUntilEnabled(page, '#download-png-btn', 30000).catch(() => {});
      await page.waitForTimeout(1200);
    });
    await onMilestone('step1_done', { fileName: result.detailPngName }).catch(() => {});

    /* ── STEP 2: Blog Generator (Long-Form SEO Post + 5 Photos + 3 Studio Cards ZIP) ── */
    await onMilestone('blog_start', {}).catch(() => {});
    await runStepWithRetry('2/3 블로그 에이전트', 3, async () => {
      await onProgress('2/3 단계: 네이버 SEO 블로그 원고·카드 ZIP 생성 중…');
      await page.goto(`${baseUrl}/blog-generator.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#regenerate-blog-btn', { timeout: 25000 });
      await page.waitForTimeout(1500);

      await page.click('#sync-detail-btn');
      await page.waitForTimeout(1200);

      await page.click('#regenerate-blog-btn');
      await page.waitForTimeout(600);
      await waitUntilEnabled(page, '#regenerate-blog-btn', 120000);

      result.blogTitle = await page.evaluate(() => {
        try { return JSON.parse(localStorage.getItem('ruah_blog_draft_v2') || '{}')?.post?.title || ''; } catch { return ''; }
      });

      const [blogDl] = await Promise.all([
        page.waitForEvent('download', { timeout: 90000 }),
        page.click('#download-images-btn')
      ]);
      result.blogZipName = blogDl.suggestedFilename() || `블로그패키지_${safeFolder}.zip`;
      result.blogZipPath = path.join(outDir, result.blogZipName);
      await blogDl.saveAs(result.blogZipPath);
      await waitUntilEnabled(page, '#download-images-btn', 30000).catch(() => {});
      await page.waitForTimeout(1000);
    });
    await onMilestone('step2_done', { fileName: result.blogZipName, blogTitle: result.blogTitle }).catch(() => {});

    /* ── STEP 3: Shorts Generator (4 Unique Scenes + AI Voice + BGM + Video Render / Optional Live-Action Drama) ── */
    await runStepWithRetry('3/3 숏츠 에이전트', 3, async () => {
      const wantDrama = shouldUseDramaForFullAuto(job);
      await onProgress(
        wantDrama
          ? '3/3 단계: 🎬 드라마·영화 실사형 4컷 스토리보드 구성 중…'
          : '3/3 단계: 9:16 숏츠 4컷 AI 성우·BGM·영상 렌더링 중…'
      );
      await page.goto(`${baseUrl}/shorts-generator.html`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#render-video-btn', { timeout: 25000 });
      await page.waitForTimeout(1500);

      if (await page.locator('#sync-shorts-btn').isVisible().catch(() => false)) {
        await page.click('#sync-shorts-btn').catch(() => {});
        await page.waitForTimeout(800);
      }

      if (wantDrama && await page.locator('[data-video-style="drama"]').isVisible().catch(() => false)) {
        await page.click('[data-video-style="drama"]').catch(() => {});
        await page.waitForTimeout(400);
      }

      if (job.voice) {
        await page.selectOption('#ai-voice', job.voice).catch(() => {});
      }

      await page.click('#regenerate-scenes-btn');
      await page.waitForTimeout(500);
      await waitUntilEnabled(page, '#regenerate-scenes-btn', 90000);

      // Try Gemini Omni 1.2 Flash Live-Action Drama Engine (6s x 4 cuts = 24s) with safe automatic fallback
      let dramaRendered = false;
      if (wantDrama && isGeminiOmniDramaConfigured()) {
        const snapshot = await page.evaluate(() => {
          const read = k => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } };
          return { sharedProduct: read('ruah_shared_product_v1'), shortsDraft: read('ruah_shorts_draft_v1') };
        });
        const overlayPage = await context.newPage();
        try {
          const dramaRes = await renderDramaShortsWithGeminiOmni({
            productName: job.productName,
            sharedProduct: snapshot.sharedProduct,
            shortsDraft: snapshot.shortsDraft,
            outDir,
            browserPage: overlayPage,
            onProgress
          });
          result.shortsVideoPath = dramaRes.shortsVideoPath;
          result.shortsVideoName = dramaRes.shortsVideoName;
          dramaRendered = true;
        } catch (dramaErr) {
          if (!dramaErr?.fallbackToSlideshow) throw dramaErr;
          const reason = dramaErr.userReason || dramaErr.message;
          console.warn(`⚠️ [드라마 실사 엔진 → 기존 시네마 슬라이드 안전 폴백]: ${reason}`);
          await onProgress(`⚠️ 실사 엔진 폴백(${reason.slice(0, 70)}) → 기존 시네마 슬라이드 렌더링으로 자동 진행합니다…`);
        } finally {
          await overlayPage.close().catch(() => {});
        }
      }

      if (!dramaRendered) {
        await onProgress('3/3 단계: 한국어 AI 성우 4컷 음성 합성 중…');
        if (await page.locator('#gen-all-voice-btn').isVisible().catch(() => false)) {
          await page.click('#gen-all-voice-btn');
          await page.waitForTimeout(500);
          await waitUntilEnabled(page, '#gen-all-voice-btn', 180000);
        }

        await onProgress('3/3 단계: 9:16 숏츠 영상 최종 렌더링 중 (약 40~60초)…');
        const [shortsDl] = await Promise.all([
          page.waitForEvent('download', { timeout: 240000 }),
          page.click('#render-video-btn')
        ]);
        const rawVideoName = shortsDl.suggestedFilename() || `숏츠_${safeFolder}.webm`;
        const rawVideoPath = path.join(outDir, rawVideoName);
        await shortsDl.saveAs(rawVideoPath);

        const finalVideoPath = tryConvertWebmToMp4(rawVideoPath);
        result.shortsVideoPath = finalVideoPath;
        result.shortsVideoName = path.basename(finalVideoPath);
      }
    });
    await onMilestone('step3_done', { fileName: result.shortsVideoName }).catch(() => {});

    const shortsMeta = await page.evaluate(() => {
      const safeRead = key => {
        try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
      };
      const sp = safeRead('ruah_shared_product_v1') || {};
      const sd = safeRead('ruah_shorts_draft_v1') || {};
      const dd = safeRead('ruah_detail_draft_v1') || {};
      const bd = safeRead('ruah_blog_draft_v2') || {};
      const rawTags = (sp.blogHashtags || sp.keywords || ['밥상충전소']).slice(0, 8).map(t => `#${String(t).replace(/^#/, '')}`);
      const tags = Array.from(new Set([...rawTags, '#밥상충전소']))
        .filter(t => !/^#(shorts|쇼츠|숏츠)$/i.test(t))
        .join(' ');
      const firstLine = (sd.scenes?.[0]?.caption || sp.heroTitle || sp.productName || '').replace(/\n/g, ' ').trim();
      const keywords = Array.isArray(dd?.insight?.keywords) ? dd.insight.keywords : (Array.isArray(sp.keywords) ? sp.keywords : []);
      return {
        firstLine,
        tags,
        category: dd?.category || sp?.category || '',
        keywords,
        draftsSnapshot: { detail_draft: dd, shared_product: sp, blog_draft: bd, shorts_draft: sd }
      };
    });

    result.shortsTitle = `${job.productName}${shortsMeta.firstLine ? ` | ${shortsMeta.firstLine.slice(0, 32)}` : ''}`.trim();
    result.shortsDesc = `${job.productName}\n${shortsMeta.firstLine}\n\n밥상충전소 자사몰 바로가기: https://ruahfnb848.flexg.shop/`;
    result.shortsTags = shortsMeta.tags;
    result.category = shortsMeta.category || '';
    result.keywords = shortsMeta.keywords || [];
    result.draftsSnapshot = shortsMeta.draftsSnapshot || {};

    await context.close();
    return result;
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }
}

export async function rebuildEditedShortsVideo(reviewItem, sharedProductDoc, editedShortsDraft, onProgress = async () => {}, agentModelRouting = null) {
  const openrouterKey = String(process.env.OPENROUTER_API_KEY || '').trim();
  const geminiKey = String(process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = String(process.env.OPENAI_API_KEY || '').trim();
  if (!openrouterKey && !geminiKey && !openaiKey) {
    throw new Error('auto-worker/.env 파일에 OPENROUTER_API_KEY 또는 GEMINI_API_KEY 를 먼저 입력해 주세요.');
  }

  const outDir = reviewItem.localDir && fs.existsSync(reviewItem.localDir)
    ? reviewItem.localDir
    : path.join(WORKER_DIR, 'output', `${new Date().toISOString().slice(0, 10)}_${String(reviewItem.productName || '상품').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 32)}`);
  fs.mkdirSync(outDir, { recursive: true });

  const { server, baseUrl } = await startLocalStudioServer();
  const headless = String(process.env.HEADLESS || 'true').toLowerCase() !== 'false';
  const browser = await chromium.launch({
    headless,
    args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream']
  });

  try {
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 960 }
    });

    await context.addInitScript(({ orKey, apiKey, oaiKey, routing, sp, sd }) => {
      sessionStorage.setItem('ruah_lock_session_v1', 'ok');
      localStorage.setItem('ruah_lock_persist_v1', JSON.stringify({ expiresAt: Date.now() + 7 * 86400 * 1000 }));
      if (orKey) localStorage.setItem('ruah_openrouter_api_key_v1', orKey);
      if (apiKey) localStorage.setItem('ruah_gemini_api_key_v1', apiKey);
      if (oaiKey) localStorage.setItem('ruah_openai_api_key_v1', oaiKey);
      if (routing && typeof routing === 'object') localStorage.setItem('ruah_agent_models_v1', JSON.stringify(routing));
      localStorage.setItem('ruah_editor_name_v1', '🤖 PC 자동제작 워커');
      if (sp && typeof sp === 'object') localStorage.setItem('ruah_shared_product_v1', JSON.stringify(sp));
      if (sd && typeof sd === 'object') localStorage.setItem('ruah_shorts_draft_v1', JSON.stringify(sd));
    }, { orKey: openrouterKey, apiKey: geminiKey, oaiKey: openaiKey, routing: agentModelRouting, sp: sharedProductDoc || {}, sd: editedShortsDraft || {} });

    const page = await context.newPage();
    page.on('dialog', d => d.accept().catch(() => {}));

    // If user selected Drama Live-Action style in Studio, run Gemini Omni 1.2 Flash first with automatic safe fallback!
    const wantDramaRebuild = editedShortsDraft?.videoStyle === 'drama' && isGeminiOmniDramaConfigured();
    if (wantDramaRebuild) {
      const overlayPage = await context.newPage();
      try {
        const dramaRes = await renderDramaShortsWithGeminiOmni({
          productName: reviewItem.productName || editedShortsDraft?.linkedProductName || '상품',
          sharedProduct: sharedProductDoc || {},
          shortsDraft: editedShortsDraft,
          outDir,
          browserPage: overlayPage,
          onProgress
        });
        await overlayPage.close().catch(() => {});
        await context.close();
        return {
          shortsVideoPath: dramaRes.shortsVideoPath,
          shortsVideoName: dramaRes.shortsVideoName
        };
      } catch (dramaErr) {
        await overlayPage.close().catch(() => {});
        if (!dramaErr?.fallbackToSlideshow) throw dramaErr;
        const reason = dramaErr.userReason || dramaErr.message;
        console.warn(`⚠️ [드라마 실사 재렌더링 → 기존 시네마 슬라이드 안전 폴백]: ${reason}`);
        await onProgress(`⚠️ 실사 엔진 폴백(${reason.slice(0, 70)}) → 수정된 대사로 기존 시네마 슬라이드 재렌더링을 진행합니다…`);
      }
    }

    await onProgress('수정된 숏츠 대본·설정 불러오는 중…');
    await page.goto(`${baseUrl}/shorts-generator.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#render-video-btn', { timeout: 25000 });
    await page.waitForTimeout(1600);

    // Respect user's edited captions/voice/bgm — DO NOT click regenerate-scenes-btn!
    if (editedShortsDraft?.voice) {
      await page.selectOption('#ai-voice', editedShortsDraft.voice).catch(() => {});
    }

    await onProgress('수정된 4컷 대사 AI 성우 음성 재합성 중…');
    if (await page.locator('#gen-all-voice-btn').isVisible().catch(() => false)) {
      await page.click('#gen-all-voice-btn');
      await page.waitForTimeout(500);
      await waitUntilEnabled(page, '#gen-all-voice-btn', 180000);
    }

    await onProgress('수정된 9:16 숏츠 영상 재렌더링 중 (약 40~60초)…');
    const [shortsDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 240000 }),
      page.click('#render-video-btn')
    ]);
    const kstNow = new Date(Date.now() + 9 * 3600 * 1000);
    const stampHHMM = `${String(kstNow.getUTCHours()).padStart(2, '0')}${String(kstNow.getUTCMinutes()).padStart(2, '0')}`;
    const suggested = shortsDl.suggestedFilename() || `루아숏츠_${String(reviewItem.productName || '상품').replace(/[\\/:*?"<>|]+/g, '').slice(0, 30)}.webm`;
    const ext = path.extname(suggested) || '.webm';
    const baseNoExt = path.basename(suggested, ext).replace(/_수정본_\d{4}$/, '');
    const rawName = `${baseNoExt}_수정본_${stampHHMM}${ext}`;
    const rawPath = path.join(outDir, rawName);
    await shortsDl.saveAs(rawPath);

    const finalPath = tryConvertWebmToMp4(rawPath);
    await context.close();
    return {
      shortsVideoPath: finalPath,
      shortsVideoName: path.basename(finalPath)
    };
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }
}
