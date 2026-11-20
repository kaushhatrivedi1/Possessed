#!/usr/bin/env node
/**
 * Records the demo séances through the web API, exactly as the summon page sends them.
 * Run while `pnpm demo:record` is up. Prints each event's narration.
 */
const BASE = process.env.POSSESSED_URL ?? 'http://localhost:3300';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { presets } = await (await fetch(`${BASE}/api/info`)).json();

async function waitDone(runId) {
  for (;;) {
    const s = await (await fetch(`${BASE}/api/runs/${runId}`)).json();
    if (s.done) return s;
    await sleep(3000);
  }
}
async function show(runId, from = 0) {
  const res = await fetch(`${BASE}/api/runs/${runId}/events`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let text = '';
  while (!text.includes('event: end')) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
  }
  reader.cancel().catch(() => {});
  for (const line of text.split('\n')) {
    if (!line.startsWith('data: {"runId"')) continue;
    const e = JSON.parse(line.slice(6));
    if (e.seq >= from) console.log(String(e.seq).padStart(3), e.type.padEnd(20), e.narration.slice(0, 160));
  }
}

for (const p of presets) {
  const body = {
    url: p.url, protocol: p.protocol, authorized: true, guestEmail: p.guestEmail, links: p.links,
    languages: ['English', 'Tagalog', 'Hindi', 'Spanish', 'Arabic'].filter((l) => p.languages.includes(l)),
    description: p.description, fixedUrl: p.fixedUrl, presetId: p.id,
  };
  const { runId } = await (await fetch(`${BASE}/api/runs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  console.log(`\n== ${p.name} (${runId})`);
  const s = await waitDone(runId);
  if (s.error) console.log('ERROR', s.error);
  await show(runId);
  if (s.canExorcise) {
    await fetch(`${BASE}/api/runs/${runId}/exorcise`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    await sleep(1000);
    const x = await waitDone(runId);
    if (x.error) console.log('ERROR', x.error);
    console.log('-- exorcism');
    await show(runId, 0);
  }
}
