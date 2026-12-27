/* 理解提問裡的文體訓練（老師要求：學生不會統整大意、看不懂課文背後的意思；議論文要練論點、論據、論證，記敘文練起因、經過、結果，還有詩歌）。
   步驟放在課文檔（data/lessonNN.text.js）的 genre.steps，after 說明插在理解提問哪一類題目後面 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const RG = require('../../assets/core/reviewgen.js');
const DATA = path.join(__dirname, '../../data');

global.window = {};
fs.readdirSync(DATA).filter(f => f.endsWith('.text.js')).forEach(f => require(path.join(DATA, f)));
const TEXT = global.window.H3A_TEXT; delete global.window;
const lessons = Object.values(TEXT).filter(t => t.genre);
/* 一課裡每一個會記成績的小題 id */
const scored = g => g.steps.flatMap(s => s.type === 'choice' ? s.items : s.type === 'sort' ? s.cards : s.type === 'memory' || s.type === 'match' ? s.pairs : []);

test('步驟格式正確：名稱、說明、題目 id 不重複、錯的選項都有為什麼錯', () => {
  assert.ok(lessons.length);
  for (const text of lessons) {
    const keys = text.genre.steps.map(s => s.key);
    assert.equal(new Set(keys).size, keys.length, text.id + ' 步驟代號重複');
    const ids = scored(text.genre).map(x => x.id);
    assert.equal(new Set(ids).size, ids.length, text.id + ' 題號重複');
    ids.forEach(id => assert.match(id, /^gd-/));
    for (const s of text.genre.steps) {
      assert.ok(s.name && s.say, text.id + ' ' + s.key);
      assert.ok(['learn', 'choice', 'sort', 'memory', 'match'].includes(s.type), s.type);
      assert.ok(['start', 'extract', 'infer', 'interpret', 'evaluate'].includes(s.after), text.id + ' ' + s.key + ' after');
      assert.ok(!['extract', 'infer', 'interpret', 'evaluate'].includes(s.key), s.key + ' 跟理解提問的步驟撞名');
      if (s.type === 'learn') s.cards.forEach(c => assert.ok(c.title && c.text, s.key));
      if (s.type === 'choice') for (const it of s.items) {
        assert.ok(it.options.length >= 3 && typeof it.options[0] === 'string' && it.why, it.id);
        it.options.slice(1).forEach(o => assert.ok(Array.isArray(o) && o[0] && o[1], it.id));
        (it.paras || []).forEach(p => assert.ok(p >= 1 && p <= text.paragraphs.length, it.id));
      }
      if (s.type === 'sort') {
        assert.ok(s.prompt && s.boxes.length >= 2, s.key);
        s.cards.forEach(c => assert.ok(s.boxes.some(b => b.key === c.box) && c.why, c.id));
        s.boxes.forEach(b => assert.ok(s.cards.some(c => c.box === b.key), '空盒子 ' + b.key));
      }
      if (s.type === 'memory' || s.type === 'match') {
        assert.ok(s.pairs.length >= 3, s.key);
        for (const side of ['a', 'b']) assert.equal(new Set(s.pairs.map(p => p[side])).size, s.pairs.length, s.key + ' 兩張一樣的卡');
      }
    }
  }
});

test('錯題複習和老師後台：每一個小題都能變回一題選擇題', () => {
  for (const text of lessons) for (const x of scored(text.genre)) {
    const q = RG.buildReviewQuestions(text, [x.id], Math.random)[0];
    assert.equal(q && q.id, x.id, x.id);
    assert.ok(q.options.length >= 2 && q.options[q.answer], x.id);
    assert.ok(q.hints.h2.text && q.hints.teach.text, x.id);
    assert.doesNotMatch(JSON.stringify(q), /undefined/, x.id);
  }
});

test('出題：打亂後答案和每個選項的說明都跟著走', () => {
  const it = { id: 'gd-x', prompt: '哪一件最重要？', paras: [2], why: '因為這樣。', options: ['對的', ['細節', '這只是小細節'], ['亂說', '課文沒有這樣說']] };
  for (let seed = 1; seed < 20; seed++) {
    let s = seed; const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
    const q = RG.choiceQuestion(it, r);
    assert.equal(q.options[q.answer].text, '對的');
    assert.equal(q.options[q.answer].note, undefined);
    assert.equal(q.options.find(o => o.text === '細節').note, '這只是小細節');
    assert.equal(q.options.find(o => o.text === '亂說').note, '課文沒有這樣說');
    assert.deepEqual(q.hints.h2.para.paras, [2]);
    assert.ok(q.hints.teach.text.includes('對的') && q.hints.teach.text.includes('因為這樣'));
  }
});

test('這個網站的試玩課次', () => {
  const steps = id => TEXT[id].genre.steps;
  if (TEXT.L11 && TEXT.L11.genre) {
    assert.deepEqual(steps('L11').find(s => s.type === 'sort').boxes.map(b => b.label), ['起因', '經過', '結果']);
    assert.ok(steps('L01').some(s => s.type === 'memory'), '詩歌要有翻牌');
  } else {
    const labels = steps('L03').filter(s => s.type === 'sort').flatMap(s => s.boxes.map(b => b.label));
    ['論點', '論據', '論證'].forEach(l => assert.ok(labels.includes(l), l));
    ['memory', 'match'].forEach(t => assert.ok(steps('L03').some(s => s.type === t), t));
  }
});
