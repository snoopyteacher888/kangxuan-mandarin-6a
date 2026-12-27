/* 理解提問裡的文體訓練（老師要求：學生不會統整大意、看不懂課文背後的意思、作文弱；
   記敘文練起因、經過、結果，議論文練論點、論據、論證，還有詩歌；要自然融入閱讀理解，不另外開一區）。
   全部用點的、拖的、翻的、連的（課文理解不要口頭回答）。步驟寫在課文檔的 genre.steps：
   learn 認識頁、memory 翻牌配對、sort 拖方塊、match 連連看、choice 選一選（題目有空格就用拖的）；
   after 說明插在理解提問的哪一類題目後面（start＝最前面） */
(function (root) {
  var H3A = root.H3A; var h = H3A.ui.h;

  function learnCard(c) {
    var say = c.title + '。' + c.text + (c.example ? '例如：' + c.example : '');
    var q = H3A.ui.flow.learn(c.title, function () {
      return h('div', { class: 'learn-box' }, h('div', { class: 'learn-card' },
        h('p', { class: 'learn-text' }, c.text),
        c.example ? h('p', { class: 'learn-eg' }, h('span', { class: 'learn-eg-tag' }, '例如'), c.example) : null,
        H3A.ui.speaker(say, null)));
    }, say);
    /* 認識卡不用等念完，一進來就能按下一步（老師要求） */
    q.noWait = true;
    return q;
  }
  function questions(s, r) {
    if (s.type === 'learn') return s.cards.map(learnCard);
    if (s.type === 'choice') return s.items.map(function (it) { return H3A.reviewgen.choiceQuestion(it, r); });
    if (s.type === 'sort') return [{ type: 'sort', id: 'gd-sort-' + s.key, prompt: s.prompt, say: s.prompt, boxes: s.boxes, cards: s.cards }];
    return [{ type: 'match', id: 'gd-match-' + s.key, prompt: s.prompt, say: s.prompt,
      pairs: s.pairs.map(function (p) { return { id: p.id, left: { text: p.a }, right: { text: p.b }, say: p.a }; }) }];
  }
  function step(s) {
    var out = { key: s.key, name: s.name, say: s.say };
    if (s.type === 'memory') out.custom = function (stage, ctx, done) { H3A.ui.memoryGame(stage, ctx, s.pairs, done); };
    else out.make = function (r) { return questions(s, r); };
    return out;
  }
  /* 把文體步驟插進理解提問的步驟裡；levels：[{ key, step }]（沒有題目的那一類 step 是 null） */
  H3A.genreSteps = function (lesson, levels) {
    var all = (lesson.genre && lesson.genre.steps) || [];
    var at = function (key) { return all.filter(function (s) { return s.after === key; }).map(step); };
    return levels.reduce(function (out, L) { return out.concat(L.step ? [L.step] : [], at(L.key)); }, at('start'));
  };
})(this);
