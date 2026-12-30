#!/usr/bin/env node
/* ============================================================================
 * AI 에이전트 사무실 실시간 업무 상태 연동 CLI (바비 · 안티 공용)
 * Usage:
 *   node scripts/office-status.mjs start <agentId> "<title>" ["<detail>"] [stage]
 *   node scripts/office-status.mjs stage <taskId> <received|assigned|working|reported_to_babi|reported_to_ceo> ["<detail>"]
 *   node scripts/office-status.mjs done <taskId> ["<reportSummary>"]
 *   node scripts/office-status.mjs list
 * ============================================================================ */
import { loadEnvFile } from '../auto-worker/lib/env.mjs';
import { readMeta, upsertOfficeLiveTask, completeOfficeLiveTask } from '../auto-worker/lib/firebase-client.mjs';

loadEnvFile();

const [, , cmd, ...args] = process.argv;

if (cmd === 'start') {
  const [agentId, title, detail = '', stage = 'working'] = args;
  if (!agentId || !title) {
    console.error('Usage: node scripts/office-status.mjs start <agentId> "<title>" ["<detail>"] [stage]');
    process.exit(1);
  }
  const id = await upsertOfficeLiveTask({ agentId, stage, title, detail: detail || title, source: 'babi_muse' });
  console.log(JSON.stringify({ ok: true, id, agentId, stage, title }));
} else if (cmd === 'stage') {
  const [id, stage, detail = ''] = args;
  if (!id || !stage) {
    console.error('Usage: node scripts/office-status.mjs stage <taskId> <stage> ["<detail>"]');
    process.exit(1);
  }
  await upsertOfficeLiveTask({ id, stage, detail, source: 'babi_muse' });
  console.log(JSON.stringify({ ok: true, id, stage, detail }));
} else if (cmd === 'done') {
  const [id, reportSummary = ''] = args;
  if (!id) {
    console.error('Usage: node scripts/office-status.mjs done <taskId> ["<reportSummary>"]');
    process.exit(1);
  }
  await completeOfficeLiveTask(id, { reportSummary, source: 'babi_muse' });
  console.log(JSON.stringify({ ok: true, done: id }));
} else if (cmd === 'list') {
  const meta = await readMeta();
  console.log(JSON.stringify({ count: (meta.officeLiveTasks || []).length, tasks: meta.officeLiveTasks || [] }, null, 2));
} else {
  console.log('Usage: node scripts/office-status.mjs <start|stage|done|list>');
  process.exit(1);
}
