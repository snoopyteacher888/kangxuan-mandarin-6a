/* 錯題複習：把要複習的題號變成題目（魚骨圖的骨頭轉成選擇題） */
(function (root, factory) {
  var m = factory(root.H3A && root.H3A.quizgen || (typeof require === 'function' ? require('./quizgen.js') : null),
    root.H3A && root.H3A.fishbone || (typeof require === 'function' ? require('./fishbone.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.H3A = root.H3A || {}; root.H3A.reviewgen = m; }
})(this, function (quizgen, fishbone) {
  /* 文體訓練的選擇題：options 第一個是答案（字串），錯的是 [文字, 為什麼不對]。
     有 paras 的提示會打開那幾段課文；題目有空格就用拖的 */
  function choiceQuestion(it, r) {
    var all = it.options.map(function (o) { return typeof o === 'string' ? { text: o } : { text: o[0], note: o[1] }; });
    var order = quizgen.shuffle(all, r), where = it.paras ? '第 ' + it.paras.join('、') + ' 段' : '';
    var para = function (open) { return where ? { paras: it.paras, sentIds: [], highlight: open } : undefined; };
    var drag = /＿/.test(it.prompt);
    /* 拖的是長句子：用一條一條的版面（原本的大方塊是給單字、語詞用的，長句子會超出畫面） */
    return { id: it.id, prompt: it.prompt, say: it.prompt.replace(/＿+/g, '什麼'), options: order, answer: order.indexOf(all[0]), list: true, drag: drag,
      optionsClass: drag ? 'long' : '', promptClass: drag ? 'long-slot' : '',
      hints: { h1: { text: where ? '再想想看。答案在課文' + where + '。' : '再想想看。', para: para(false) },
        h2: { text: where ? '讀一讀' + where + '，想一想哪一個才對。' : '再讀一次題目，一個一個想想看。', para: para(true) },
        teach: { text: '答案是「' + all[0].text + '」。' + it.why } } };
  }
  /* 拖方塊、翻牌、連連看的每一個小題，錯題複習和老師後台都當成一題選擇題 */
  function genreItems(lesson) {
    var out = [];
    ((lesson.genre && lesson.genre.steps) || []).forEach(function (s) {
      if (s.type === 'choice') out = out.concat(s.items);
      if (s.type === 'sort') s.cards.forEach(function (c) {
        var label = function (b) { return b.label; };
        var right = s.boxes.filter(function (b) { return b.key === c.box; }).map(label)[0];
        out.push({ id: c.id, prompt: '「' + c.text + '」要放在哪一個盒子？', why: c.why,
          options: [right].concat(s.boxes.filter(function (b) { return b.key !== c.box; }).map(function (b) { return [b.label, c.why]; })) });
      });
      if (s.type === 'memory' || s.type === 'match') s.pairs.forEach(function (p, i) {
        var others = s.pairs.slice(i + 1).concat(s.pairs.slice(0, i)).slice(0, 3);
        out.push({ id: p.id, prompt: '「' + p.a + '」要配哪一個？', why: '「' + p.a + '」配「' + p.b + '」。',
          options: [p.b].concat(others.map(function (o) { return [o.b, '「' + o.b + '」是配「' + o.a + '」的。']; })) });
      });
    });
    return out;
  }
  function buildReviewQuestions(lesson, ids, r) {
    var out = [];
    ids.forEach(function (id) {
      var map = lesson.storyMap;
      var pool = lesson.quiz.concat(lesson.testExtra).concat(map && map.tail ? [map.tail] : []);
      var q = pool.filter(function (x) { return x.id === id; })[0];
      if (q) { out.push(quizgen.prepare(q, r)); return; }
      if (map && fishbone.bone(map, id)) { out.push(fishbone.boneQuestion(map, id, r)); return; }
      var g = genreItems(lesson).filter(function (x) { return x.id === id; })[0];
      if (g) out.push(choiceQuestion(g, r));
    });
    return out;
  }
  return { buildReviewQuestions: buildReviewQuestions, choiceQuestion: choiceQuestion, genreItems: genreItems };
});
