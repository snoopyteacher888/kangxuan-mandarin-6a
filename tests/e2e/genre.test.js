// 端對端測試：理解提問裡的文體訓練：有 genre 的每一課，每一步都實際做完一次（翻牌、拖方塊、連連看、選擇、拖拉填空、原本的理解題）
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { start, dragTo } = require('./server.js');

const DATA = path.join(__dirname, '../../data');
global.window = {};
fs.readdirSync(DATA).filter(f => f.endsWith('.text.js')).forEach(f => require(path.join(DATA, f)));
const TEXT = global.window.H3A_TEXT; delete global.window;
const LESSONS = Object.keys(TEXT).filter(id => TEXT[id].genre).sort();
const NO_GIST = Object.keys(TEXT).filter(id => !TEXT[id].genre).sort()[0];

const PORT = 8317, BASE = `http://localhost:${PORT}/`;
let srv, browser;
test.before(async () => { srv = await start(PORT, { publicText: true, openLessons: LESSONS }); browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', headless: false, args: ['--headless=new'] }); });
test.after(async () => { await browser.close(); await srv.close(); });

async function page(width) {
  const p = await (await browser.newContext({ viewport: { width: width || 1000, height: 800 } })).newPage();
  p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices: () => [{ lang: 'zh-TW', name: 'M' }], cancel() {}, speak(u) { setTimeout(() => u.onend && u.onend(), 5); } } });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, writable: true, value: function (t) { this.text = t; } });
  });
  return p;
}
const clean = s => s.replace(/\uDB40[\uDC00-\uDFFF]/g, '').trim();
/* 畫面不能左右捲、東西不能跑出畫面、字不能擠出框框 */
const layout = p => p.evaluate(() => {
  const w = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > w) out.push('整頁可以左右捲 ' + document.documentElement.scrollWidth);
  document.querySelectorAll('.prompt h2, .drop-slot, .option, .sort-box, .sort-card, .mem-card, .match-card, .learn-card').forEach(e => {
    const r = e.getBoundingClientRect(); if (!r.width) return;
    if (r.left < -1 || r.right > w + 1) out.push(e.className + ' 跑出畫面');
    if (!e.matches('.match-card') && (e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 3) && getComputedStyle(e).display !== 'inline' && !e.classList.contains('has-check')) out.push(e.className + ' 字擠出框');
  });
  document.querySelectorAll('.mem-card.open .mem-word').forEach(e => { const a = e.getBoundingClientRect(), b = e.closest('.mem-card').getBoundingClientRect(); if (a.bottom > b.bottom + 2 || a.top < b.top - 2 || a.right > b.right + 2) out.push('翻牌的字超出卡片'); });
  return out;
});

/* 目前這一步做到完；wrongOnce＝第一次故意答錯，回傳看到的提示 */
async function playStep(p, step) {
  if (step.type === 'learn') {
    for (let i = 0; i < step.cards.length; i++) { await p.waitForSelector('.learn-card'); assert.deepEqual(await layout(p), []); await p.click('.btn-next:not([hidden])'); }
    return;
  }
  if (step.type === 'memory') {
    for (let guard = 0; guard < 6; guard++) {
      await p.waitForSelector('.mem-card:not(.matched), .step-go, .result');
      const ids = [...new Set(await p.$$eval('.mem-card:not(.matched)', x => x.map(e => e.dataset.id)))];
      if (!ids.length) return;
      /* 同一種顏色的第二張不會翻開 */
      if (guard === 0) {
        const two = await p.$$eval('.mem-card[data-kind="a"]:not(.matched)', x => x.slice(0, 2).map(e => e.dataset.id));
        await p.click(`.mem-card[data-id="${two[0]}"][data-kind="a"]`); await p.click(`.mem-card[data-id="${two[1]}"][data-kind="a"]`);
        assert.equal(await p.$$eval('.mem-card.open', x => x.length), 1);
        await p.click(`.mem-card[data-id="${two[0]}"][data-kind="b"]`);
      }
      for (const id of ids) {
        if (await p.$$eval(`.mem-card[data-id="${id}"].matched`, x => x.length)) continue;
        await p.click(`.mem-card[data-id="${id}"][data-kind="a"]`); await p.click(`.mem-card[data-id="${id}"][data-kind="b"]`);
      }
      await p.waitForTimeout(500); assert.deepEqual(await layout(p), []);
      await p.click('.btn-next:not([hidden])');
      await p.waitForTimeout(200);
      if (!await p.$('.mem-card:not(.matched)')) return;
    }
    return;
  }
  if (step.type === 'sort') {
    let wrongDone = false;
    for (let i = 0; i < step.cards.length; i++) {
      await p.waitForSelector('.sort-card:not([disabled])');
      const id = await p.getAttribute('.sort-card:not([disabled])', 'data-id'), card = step.cards.find(c => c.id === id);
      assert.deepEqual(await layout(p), []);
      if (!wrongDone) {
        const other = step.boxes.find(b => b.key !== card.box);
        await dragTo(p, '.sort-card:not([disabled])', `.sort-box[data-box="${other.key}"]`);
        await p.waitForSelector('.feedback.hint');
        assert.ok(clean(await p.textContent('.feedback')).includes(card.why), '要說為什麼不對：' + card.why);
        wrongDone = true;
      }
      await dragTo(p, '.sort-card:not([disabled])', `.sort-box[data-box="${card.box}"]`);
      await p.waitForFunction(id => !document.querySelector(`.sort-card[data-id="${id}"]:not([disabled])`), id);
    }
    await p.waitForSelector('.btn-next:not([hidden])'); assert.deepEqual(await layout(p), []);
    await p.click('.btn-next:not([hidden])');
    return;
  }
  if (step.type === 'match') {
    await p.waitForSelector('.match-card');
    assert.deepEqual(await layout(p), []);
    for (const pair of step.pairs) await dragTo(p, `.match-col.left [data-id="${pair.id}"]`, `.match-col.right [data-id="${pair.id}"]`);
    await p.waitForSelector('.btn-next:not([hidden])'); await p.click('.btn-next:not([hidden])');
    return;
  }
  for (let i = 0; i < step.items.length; i++) {
    await p.waitForSelector('.option:not([disabled])');
    const shown = (await p.$$eval('.option .option-text', x => x.map(e => e.textContent))).map(clean);
    const it = step.items.find(x => x.options.every(o => shown.includes(Array.isArray(o) ? o[0] : o)));
    assert.ok(it, '找不到這一題：' + shown.join('／'));
    const answer = async n => { const sel = `.option[data-index="${n}"]`; if (await p.$('.drop-slot')) await dragTo(p, sel, '.drop-slot'); else await p.click(sel); };
    assert.deepEqual(await layout(p), []);
    if (i === 0) {
      const w = shown.findIndex(t => t !== it.options[0]);
      await answer(w); await p.waitForSelector('.feedback.hint');
      const note = it.options.find(o => Array.isArray(o) && o[0] === shown[w])[1];
      assert.ok(clean(await p.textContent('.feedback.hint .hint-text')).includes(note), note);
    }
    await answer(shown.indexOf(it.options[0]));
    await p.waitForSelector('.btn-next:not([hidden])'); await p.waitForTimeout(300);
    assert.deepEqual(await layout(p), []);
    await p.click('.btn-next:not([hidden])');
  }
}

const LEVELS = ['extract', 'infer', 'interpret', 'evaluate'];
/* 這一課理解提問應該有的步驟順序 */
function expected(id, words) {
  const t = TEXT[id], lv = words.quizLevels || {}, talk = words.talkChoices || {};
  const has = L => t.quiz.some(q => (lv[q.id] || 'extract') === L) || (t.talk || []).some(x => talk[x.id] && (lv[x.id] || 'evaluate') === L);
  const at = a => t.genre.steps.filter(s => s.after === a);
  return at('start').concat(...LEVELS.map(L => (has(L) ? [{ key: L, type: 'level' }] : []).concat(at(L))));
}
const words = id => require(path.join(DATA, `lesson${id.slice(1)}.words.js`));
/* 原本的理解題：一直答對到這一步做完 */
async function playLevel(p, id) {
  const t = TEXT[id], good = Object.values(words(id).talkChoices || {}).map(c => c.good[0]);
  const right = t.quiz.map(q => q.options[q.answer].text).concat(good);
  for (let guard = 0; guard < 20; guard++) {
    await p.waitForSelector('.option:not([disabled]), .step-go, .result');
    if (!await p.$('.option:not([disabled])')) return;
    const shown = (await p.$$eval('.option .option-text', x => x.map(e => e.textContent))).map(clean);
    const n = shown.findIndex(x => right.includes(x));
    assert.ok(n >= 0, '找不到答案：' + shown.join('／'));
    await p.click(`.option[data-index="${n}"]`);
    await p.waitForSelector('.btn-next:not([hidden])'); await p.click('.btn-next:not([hidden])');
  }
}
async function goNext(p) { await p.waitForSelector('.step-go'); await p.waitForTimeout(800); await p.click('.step-go'); }
async function play(p, id, steps) { if (steps.type === 'level') await playLevel(p, id); else await playStep(p, steps); }
const scoredIds = id => TEXT[id].genre.steps.flatMap(s => s.type === 'choice' ? s.items : s.type === 'sort' ? s.cards : s.type === 'learn' ? [] : s.pairs).map(x => x.id).sort();

test('沒有另外的卡片；文體步驟只在有內容的課的理解提問裡', async () => {
  const p = await page();
  await p.goto(BASE + '#/' + LESSONS[0] + '?s=bear'); await p.waitForSelector('[data-activity="quiz"]');
  assert.equal(await p.$$eval('[data-activity="gist"]', x => x.length), 0);
  await p.goto(BASE + '#/' + NO_GIST + '/quiz?s=bear'); await p.waitForSelector('.step-tab.now');
  assert.ok((await p.$$eval('.step-tab', x => x.map(e => e.dataset.step))).every(k => LEVELS.includes(k)));
  assert.deepEqual(p.errors, []);
});

test('做到一半離開，下次從沒做完的那一步接著做，紀錄完整', async () => {
  const id = LESSONS[0], p = await page(), steps = expected(id, words(id));
  await p.goto(BASE + '#/' + id + '/quiz?s=cat'); await p.waitForSelector('.step-tab.now');
  await play(p, id, steps[0]); await goNext(p); await play(p, id, steps[1]); await p.waitForSelector('.step-go');
  await p.goto(BASE + '#/' + id + '?s=cat'); await p.waitForSelector('[data-activity="quiz"]');
  await p.goto(BASE + '#/' + id + '/quiz?s=cat'); await p.waitForSelector('.step-tab.now');
  assert.equal(await p.getAttribute('.step-tab.now', 'data-step'), steps[2].key);
  assert.equal(await p.$$eval('.step-tab.done', x => x.length), 2);
  const before = srv.posts.length;
  for (let i = 2; i < steps.length; i++) { await play(p, id, steps[i]); if (i + 1 < steps.length) await goNext(p); }
  await p.waitForSelector('.result'); await p.waitForTimeout(500);
  const got = srv.posts.slice(before).filter(x => x.action === 'submit' && x.record.activity === 'quiz').pop().record.items.map(x => x.q);
  scoredIds(id).forEach(q => assert.ok(got.includes(q), '紀錄少了 ' + q));
  /* 做完整個活動後，下次從第一步開始 */
  await p.goto(BASE + '#/' + id + '?s=cat'); await p.goto(BASE + '#/' + id + '/quiz?s=cat'); await p.waitForSelector('.step-tab.now');
  assert.equal(await p.getAttribute('.step-tab.now', 'data-step'), steps[0].key);
  assert.deepEqual(p.errors, []);
});

test('認識卡一進來就有「下一步」，不用等念完（老師要求）', async () => {
  const p = await page(390);
  /* 語音一直念不完 */
  await p.addInitScript(() => { window.speechSynthesis.speak = () => {}; });
  const id = LESSONS[0], know = TEXT[id].genre.steps.find(s => s.type === 'learn');
  await p.goto(BASE + '#/' + id + '/quiz?s=bear&step=' + know.key);
  await p.waitForSelector('.learn-card');
  for (let i = 0; i < know.cards.length; i++) {
    await p.waitForSelector('.btn-next:not([hidden])', { timeout: 1000 });
    await p.click('.btn-next:not([hidden])');
  }
  assert.deepEqual(p.errors, []);
});

for (const id of LESSONS) for (const width of [390, 1000]) {
  test(`${id}（寬 ${width}）：理解提問每一步做完，送出紀錄`, async () => {
    const p = await page(width), steps = expected(id, words(id));
    await p.goto(BASE + '#/' + id + '/quiz?s=bear');
    await p.waitForSelector('.step-tab.now');
    await p.evaluate(() => { localStorage.removeItem(Object.keys(localStorage).find(k => /resume/.test(k)) || 'none'); });
    await p.reload(); await p.waitForSelector('.step-tab.now');
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
    if (width < 600) assert.ok((await p.$eval('.step-tabs', e => e.offsetHeight)) < 70, '手機上步驟按鈕只佔一排');
    assert.deepEqual(await p.$$eval('.step-tab', x => x.map(e => e.dataset.step)), steps.map(s => s.key));
    const before = srv.posts.length;
    for (let i = 0; i < steps.length; i++) { await play(p, id, steps[i]); if (i + 1 < steps.length) await goNext(p); }
    await p.waitForSelector('.result'); await p.waitForTimeout(500);
    const rec = srv.posts.slice(before).filter(x => x.action === 'submit' && x.record.activity === 'quiz').pop();
    assert.ok(rec, '有送出紀錄');
    const got = rec.record.items.map(x => x.q);
    scoredIds(id).forEach(q => assert.ok(got.includes(q), '紀錄少了 ' + q));
    assert.deepEqual(p.errors, []);
  });
}
