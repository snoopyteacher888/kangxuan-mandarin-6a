/* 拖方塊分類（起因／經過／結果、論點／論據／論證）。
   資源班的孩子一次看太多張會亂，所以一次只給一張卡。
   q = { type:'sort', id, prompt, boxes:[{key,label,tip}], cards:[{id,text,box,why}] }
   放錯：盒子抖一下，說「怎麼分辨」；同一張錯兩次：老師指出是哪一盒，按「我懂了」幫忙放好。
   done(items)：每一張卡各記一筆 { q, result, wrong } */
(function (root) {
  var H3A = root.H3A; var h = H3A.ui.h;

  function sortQuestion(area, ctx, q, done, feedback) {
    var cards = H3A.quizgen.shuffle(q.cards, Math.random), at = 0, misses = 0, wrong = [], results = [];
    var boxes = {}, lists = {};
    var count = h('p', { class: 'sort-count' }), tray = h('div', { class: 'sort-tray' });
    var row = h('div', { class: 'sort-boxes n' + q.boxes.length }, q.boxes.map(function (b) {
      lists[b.key] = h('div', { class: 'sort-list' });
      boxes[b.key] = h('div', { class: 'sort-box', 'data-box': b.key },
        h('div', { class: 'sort-label' }, h('span', {}, b.label), H3A.ui.speaker(b.label + '。' + (b.tip || ''), null)),
        b.tip ? h('p', { class: 'sort-tip' }, b.tip) : null, lists[b.key]);
      return boxes[b.key];
    }));
    area.appendChild(count); area.appendChild(tray); area.appendChild(row);
    var targets = function () { return q.boxes.map(function (b) { return boxes[b.key]; }); };

    function next() {
      H3A.ui.clear(tray);
      if (at >= cards.length) {
        count.textContent = '全部放好了！';
        H3A.ui.celebrate(feedback);
        done(results);
        return;
      }
      var c = cards[at]; misses = 0; wrong = [];
      count.textContent = '第 ' + (at + 1) + '／' + cards.length + ' 張：把它拖進對的盒子';
      var el = h('button', { type: 'button', class: 'sort-card', 'data-id': c.id }, c.text);
      H3A.ui.dragTo(el, targets, function (t) { if (!el.disabled) drop(c, el, t.getAttribute('data-box')); }, function () { H3A.tts.speak(c.text); });
      tray.appendChild(el);
      tray.appendChild(H3A.ui.speaker(c.text, null));
    }
    function place(c, result) {
      lists[c.box].appendChild(h('div', { class: 'sort-placed' }, c.text));
      results.push({ q: c.id, result: result, wrong: wrong });
      targets().forEach(function (b) { b.classList.remove('is-answer'); });
      at++;
      next();
    }
    function drop(c, el, key) {
      if (key === c.box) {
        H3A.ui.clear(feedback); feedback.className = 'feedback';
        H3A.sfx.correct();
        place(c, misses ? 'hint1' : 'first');
        return;
      }
      misses++;
      var label = function (k) { return q.boxes.filter(function (b) { return b.key === k; })[0].label; };
      wrong.push(label(key));
      var b = boxes[key]; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
      if (misses < 2) { H3A.ui.showHint(feedback, { text: c.why }, ctx); return; }
      el.disabled = true;
      boxes[c.box].classList.add('is-answer');
      H3A.ui.showTeach(feedback, { text: '這張放在「' + label(c.box) + '」。' + c.why }, function () {
        H3A.ui.clear(feedback); feedback.className = 'feedback';
        place(c, 'taught');
      });
    }
    next();
  }
  H3A.ui.sortQuestion = sortQuestion;
})(this);
