// 附录有自己的查阅和练习状态，不写入正文词卡、学习计划或复习进度。
window.SHANGHAI_APPENDIX = (() => {
  const data = window.SHANGHAI_APPENDIX_DATA;
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const verbHeadings = ["原形", "过去式", "过去分词"];
  const pronounGroups = [
    { title: "人称代词", headings: ["人称", "主格", "宾格"], fields: [1, 2] },
    { title: "物主代词", headings: ["人称", "形容词性", "名词性"], fields: [3, 4], note: "形容词性物主代词后接名词（my book）；名词性物主代词可单独使用（mine）。原书列出独立形式 its，但实际用法极少见。" },
    { title: "反身代词", headings: ["人称", "反身代词"], fields: [5], note: "动作指回主语时用反身代词：She saw herself in the mirror." }
  ];
  const speechNumber = (value) => value.replace("(and)", "and");
  const types = [
    { id: "verbs", short: "不规则动词", title: "不规则动词", pages: "391–395", drill: true, description: "把原形、过去式、过去分词放在一起记。先按词形规律查，再合上答案填一填。",
      note: "* 表示原书标出的补充词形，未列入《义务教育英语课程标准（2022 年版）》的不规则动词表。",
      groups: data.verbs.map((group) => ({ ...group, kind: "verbs", headings: group.rows[0].participle.length ? verbHeadings : ["原表第一列", "原表第二列", "过去分词"], rows: group.rows.map((row) => ({
        ...row, term: row.base, verb: true, extraNote: row.zh,
        cells: [[row.base], row.past, row.participle].map((forms, column) => ({ items: forms.map((text, i) => ({
          text, ipa: forms.length === 1 ? row.ipa[column] : row.ipa[column].split(" / ")[i],
          speech: row.speech?.[column] || text, contextual: Boolean(row.speech?.[column])
        })), star: !column && row.extra }))
      })) })) },
    { id: "pronouns", short: "代词", title: "人称、物主和反身代词", pages: "395–396", drill: true, description: "先找人称和单复数，再看这个词在句子里做什么。",
      groups: pronounGroups.map(({ fields, ...group }) => ({ ...group, rows: data.pronouns.map((row) => ({ cells: [row[0], ...fields.map((i) => row[i])], speech: Object.fromEntries(fields.map((i, index) => [index + 1, row[i]])) })) })) },
    { id: "numbers", short: "数字与分数", title: "基数词、序数词与分数", pages: "396–398", drill: true,
      description: "查数字的英文读法，也可以展开点拨，看看序数词怎么变、分数怎么读。", teacherNote: data.numberTeacherNote,
      groups: [
        { title: "基数词与序数词", headings: ["数字", "基数词", "序数简写", "序数词"], rows: data.numbers.map(([num, cardinal, ordinal, spoken, note]) => ({ cells: [num, cardinal, ordinal, spoken], compactNote: note, speech: { 1: speechNumber(cardinal), 3: spoken } })) },
        { title: "大数怎么读", headings: ["数字", "英文读法"], note: "这里保留原书的英式读法；美式英语常省略整数读法中的 and。", rows: data.largeNumbers.map(([num, text]) => ({ cells: [num, text], speech: { 1: text } })) },
        { title: "分数", headings: ["分数", "英文读法"], rows: data.fractions.map(([num, forms, note]) => ({ cells: [num, { items: forms.map((text) => ({ text, speech: text })) }], compactNote: note })) }
      ] },
    ...data.themes.map((topic, i) => ({ ...topic, short: ["月份和星期", "地理名称", "常用学科", "机构缩写", "节日和文化"][i] }))
  ];
  const displayOrder = ["一", "二", "三", "四", "五", "六", "七", "八"];
  let view, stopAudio, wordIndex, teacherNoteMarkup;
  let active = types[0];
  let verbGroup = "";
  let run = null;
  const find = (selector) => view.querySelector(selector);
  const norm = (value) => String(value ?? "").normalize("NFKC").trim().replace(/’/g, "'").toLowerCase();
  const plainCell = (cell) => typeof cell === "string" ? cell : cell.items.map(({ text, ipa }) => `${text} ${ipa ?? ""}`).join(" ");
  const isVerb = ({ pos }) => /\b(?:v|vi|vt|aux|modal)\./.test(pos);

  function wordFor(row, topicId) {
    if (topicId === "pronouns" || topicId === "numbers") return null;
    for (const term of [row.term ?? plainCell(row.cells[0]), ...(row.aliases ?? [])]) {
      const matches = wordIndex.get(norm(term)) ?? [];
      const exact = matches.filter((word) => word.word === term);
      const eligible = (word) => !row.verb || isVerb(word);
      const match = exact.find(eligible) ?? matches.find(eligible);
      if (match && (!row.verb || match.word === match.word.toLowerCase())) return match;
    }
    return null;
  }

  function hear(speech, label, visual = "听") {
    return `<button type="button" class="appendix-hear sentence-button" data-hear-appendix="${esc(speech)}" data-appendix-audio-label="${esc(visual)}" aria-label="${esc(label)}" aria-pressed="false">${esc(visual)}</button>`;
  }

  function renderCell(cell, speech, compactNote, label) {
    if (typeof cell === "string") {
      if (!cell) return '<span class="appendix-dash" aria-label="原表未列">—</span>';
      return `<span class="appendix-cell-value"${speech && !/\p{Script=Han}/u.test(cell) ? ' lang="en"' : ""}>${esc(cell)}</span>${speech ? hear(speech, `听${label}：${speech}`) : ""}${compactNote ? `<small class="appendix-cell-note">${esc(compactNote)}</small>` : ""}`;
    }
    return cell.items.length ? cell.items.map(({ text, ipa, speech: audio, contextual }) =>
      `<div class="appendix-form"><span class="appendix-cell-value" lang="en">${esc(text)}${cell.star ? '<sup aria-label="原书补充词形">*</sup>' : ""}</span>${audio ? hear(audio, `听${label}：${contextual ? audio : text}`, contextual ? "听句" : "听") : ""}${ipa ? `<span class="appendix-ipa">${ipa.split(" / ").map((part) => `/${esc(part)}/`).join(" · ")}</span>` : ""}</div>`
    ).join("") + (compactNote ? `<small class="appendix-cell-note">${esc(compactNote)}</small>` : "") : '<span class="appendix-dash" aria-label="原表未列">—</span>';
  }

  function renderRow(row, headings) {
    const word = wordFor(row, active.id);
    const additional = row.extraNote || row.note || word || row.example;
    const info = additional ? `<div class="appendix-row-info">${row.extraNote ? `<span>${esc(row.extraNote)}</span>` : ""}${word ? `<button class="appendix-link" type="button" data-detail-word="${esc(word.id)}" aria-label="查看正文词卡：${esc(word.word)}">看词卡</button>` : ""}${row.note ? `<p>${esc(row.note)}</p>` : ""}</div>` : "";
    const example = row.example ? `<details class="appendix-example"><summary>例句</summary><div><p lang="en">${esc(row.example)}</p><p>${esc(row.exampleZh)}</p>${hear(row.exampleSpeech ?? row.example, "听完整例句", "听例句")}</div></details>` : "";
    // 将补充说明放在首列下方的同一行内，避免移动端逐条展示时割裂。
    return `<tr>${row.cells.map((cell, column) => {
      const tag = column ? "td" : "th";
      return `<${tag}${column ? "" : ' scope="row"'}><span class="appendix-mobile-label" aria-hidden="true">${esc(headings[column])}</span>${renderCell(cell, row.speech?.[column], column === row.cells.length - 1 ? row.compactNote : "", headings[column])}</${tag}>`;
    }).join("")}</tr>${additional ? `<tr class="appendix-supplement"><td colspan="${headings.length}">${info}${example}</td></tr>` : ""}`;
  }

  function reference() {
    const query = norm(find("#appendix-search").value);
    const matches = (row) => !query || norm([row.cells.map(plainCell).join(" "), row.extraNote, row.note, row.example, row.exampleZh, ...(row.aliases ?? [])].join(" ")).includes(query);
    const selected = find("#appendix-verb-group").value;
    const groups = active.groups.filter((group, i) => active.id !== "verbs" || !selected || i === Number(selected) - 1)
      .map((group) => ({ ...group, rows: group.rows.filter(matches) })).filter((group) => group.rows.length);
    find("#appendix-count").textContent = `${groups.reduce((n, group) => n + group.rows.length, 0)} 项`;
    find("#appendix-tables").innerHTML = groups.length ? groups.map((group, i) => `<section class="appendix-group" aria-labelledby="appendix-group-${i}">
      <h3 id="appendix-group-${i}">${esc(group.title)}</h3>${group.note ? `<p class="appendix-group-note">${esc(group.note)}</p>` : ""}
      <table class="appendix-table${group.kind === "verbs" || active.id === "pronouns" || active.id === "calendar" || active.id === "subjects" ? " appendix-compact" : ""}" aria-labelledby="appendix-group-${i}">
        <thead><tr>${group.headings.map((heading) => `<th scope="col">${esc(heading)}</th>`).join("")}</tr></thead>
        <tbody>${group.rows.map((row) => renderRow(row, group.headings)).join("")}</tbody>
      </table></section>`).join("") : '<p class="appendix-empty">没找到匹配的条目。换个关键词，或试试「所有分组」。</p>';
  }

  function reviewTopic(focus = false) {
    run = null;
    find("#appendix-practice").hidden = true;
    find("#appendix-practice").innerHTML = "";
    find("#appendix-reference").hidden = false;
    find("#appendix-heading").textContent = active.title;
    find("#appendix-description").textContent = active.description;
    find("#appendix-pages").textContent = `PDF 第 ${active.pages} 页`;
    find("#appendix-note").textContent = active.note ?? "";
    find("#appendix-note").hidden = !active.note;
    find("#appendix-teacher-note").innerHTML = teacherNoteMarkup(active.teacherNote);
    find("#appendix-start").hidden = !active.drill || (active.id === "verbs" && Number(verbGroup) > 5);
    find("#appendix-verb-group").hidden = active.id !== "verbs";
    find("#appendix-verb-group").value = verbGroup;
    find("#appendix-jump").value = active.id;
    view.querySelectorAll("[data-appendix-topic]").forEach((button) => {
      if (button.dataset.appendixTopic === active.id) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
    reference();
    if (focus) find("#appendix-heading").focus();
  }

  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function questions() {
    if (active.id === "verbs") {
      const selected = Number(verbGroup) - 1;
      // 情态与助动词的对应形式不按普通过去式出题。
      const rows = data.verbs.flatMap((group, i) => selected < 0 || selected === i ? group.rows.filter((row) => row.participle.length) : []);
      return shuffle(rows).slice(0, 8).map((row, i) => {
        const useParticiple = rows.length === 1 || i % 2 === 1;
        return {
          type: verbHeadings[useParticiple ? 2 : 1], prompt: row.base, hint: `${row.zh}。填一种写法即可。`, answers: useParticiple ? row.participle : row.past,
          note: row.note || `原形：${row.base}；过去式：${row.past.join(" / ")}；过去分词：${row.participle.join(" / ")}。`,
          spoken: row.speech?.[useParticiple ? 2 : 1] || (useParticiple ? row.participle : row.past)[0]
        };
      });
    }
    if (active.id === "pronouns") return shuffle(pronounGroups.flatMap(({ title }, i) => shuffle(data.pronounExamples.filter(([kind]) => kind === title)).slice(0, i ? 3 : 2)))
      .map(([type, hint, prompt, answer, note]) => ({ type, hint, prompt, answers: [answer], note, spoken: prompt.replace("___", (prompt.startsWith("___") ? answer[0].toUpperCase() + answer.slice(1) : answer)) }));
    if (active.id !== "numbers") return [];
    return shuffle([
      ...shuffle(data.numbers).slice(0, 6).map(([num, cardinal, ordinal, word, note], i) => ({
        type: i % 2 ? "序数词" : "基数词", hint: "用英文单词写出这个数字的读法。", prompt: i % 2 ? ordinal : num,
        answers: i % 2 ? [word] : cardinal.includes("(and)") ? [speechNumber(cardinal), cardinal.replace("(and) ", "")] : [cardinal],
        note: i % 2 ? note : "基数词表示数量。", number: true
      })),
      ...[data.fractions[2], shuffle(data.fractions.slice(0, 2))[0]].map(([prompt, answers, note]) => ({ type: "分数", hint: "用英语写出这个分数的读法。", prompt, answers, note, number: true }))
    ]);
  }

  function startPractice(deck = questions()) {
    if (!deck.length) return;
    stopAudio();
    run = { deck, index: 0, responses: [] };
    find("#appendix-reference").hidden = true;
    find("#appendix-practice").hidden = false;
    practice();
    find("#appendix-practice-heading").focus();
  }

  function practice() {
    const { deck, index, responses } = run;
    const question = deck[index];
    const response = responses[index];
    const header = `<div class="appendix-practice-top"><button type="button" class="text-button" data-appendix-action="back">← 返回查阅</button><span>${esc(active.short)}练习</span></div>`;
    if (!question) {
      const wrong = responses.flatMap((answer, i) => answer.ok ? [] : [{ ...answer, question: deck[i] }]);
      find("#appendix-practice").innerHTML = `${header}<div class="appendix-question">
        <h3 id="appendix-practice-heading" tabindex="-1">练习完成，答对 ${responses.length - wrong.length} / ${responses.length} 题</h3>
        <p>${wrong.length ? "看看哪里需要再记一遍。" : "这组都答对了。可以换一组继续练。"}</p>
        ${wrong.length ? `<div class="appendix-corrections">${wrong.map(({ raw, question: q }) => `<div><strong lang="en">${esc(q.prompt)}</strong><span>${esc(q.type)}：<span lang="en">${esc(q.answers.join(" / "))}</span></span><small>${raw ? `你的答案：${esc(raw)}` : "未作答"}</small></div>`).join("")}</div>` : ""}
        <div class="appendix-practice-actions">${wrong.length ? '<button type="button" class="button button-primary" data-appendix-action="retry">重做错题</button>' : ""}<button type="button" class="button ${wrong.length ? "button-ghost" : "button-primary"}" data-appendix-action="start">换一组练习</button></div>
      </div>`;
      return;
    }
    find("#appendix-practice").innerHTML = `${header}<div class="appendix-question">
      <div class="appendix-progress"><progress max="${deck.length}" value="${responses.length}" aria-label="专项练习完成进度"></progress><span>第 ${index + 1} / ${deck.length} 题</span></div>
      <h3 id="appendix-practice-heading" tabindex="-1">${esc(question.type)}</h3>
      <p class="appendix-question-prompt" lang="en">${esc(question.prompt)}</p><p>${esc(question.hint)}</p>
      ${response ? `<div class="appendix-feedback${response.ok ? " is-right" : ""}">
        <h4 id="appendix-feedback" tabindex="-1">${response.ok ? "答对了" : response.raw ? "再记一次" : "看看答案"}</h4>
        <p>参考答案：<strong lang="en">${esc(question.answers.join(" / "))}</strong></p>${!response.ok && response.raw ? `<p>你的答案：<span lang="en">${esc(response.raw)}</span></p>` : ""}
        ${question.note ? `<p>${esc(question.note)}</p>` : ""}${hear(question.spoken ?? question.answers[0], "听参考答案", "听答案")}
      </div><div class="appendix-practice-actions"><button class="button button-primary" type="button" data-appendix-action="next">${index === deck.length - 1 ? "看练习结果" : "下一题"}</button></div>` :
      `<form id="appendix-answer-form"><label for="appendix-answer">你的答案</label><div class="appendix-answer-controls"><input id="appendix-answer" name="answer" lang="en" type="text" required maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="输入英文"><button type="submit" class="button button-primary">检查</button></div></form>
      <button type="button" class="appendix-link" data-appendix-action="reveal">不会，看看答案</button>`}
    </div>`;
  }

  function acceptAnswer(raw) {
    const q = run.deck[run.index];
    const normalize = (text) => norm(text).replace(q.number ? /[\s,\-‐–]+/g : /\s+/g, " ");
    const ok = q.answers.some((answer) => answer === "I" ? raw.trim() === "I" : normalize(raw) === normalize(answer));
    run.responses[run.index] = { raw, ok };
    practice();
    find("#appendix-feedback").focus();
  }

  function selectTopic(id) {
    const topic = types.find((item) => item.id === id);
    if (!topic || (active === topic && !run)) return;
    stopAudio();
    active = topic;
    find("#appendix-search").value = "";
    reviewTopic(true);
  }

  function show(words, stopPlayback, renderNote) {
    if (view) return;
    view = document.getElementById("view-appendix");
    stopAudio = stopPlayback;
    teacherNoteMarkup = renderNote;
    wordIndex = new Map();
    for (const word of words) {
      const key = norm(word.word);
      if (!wordIndex.has(key)) wordIndex.set(key, []);
      wordIndex.get(key).push(word);
    }
    find("#appendix-topics").innerHTML = types.map((topic, i) => `<button type="button" data-appendix-topic="${topic.id}"><span aria-hidden="true">${displayOrder[i]}</span>${esc(topic.short)}${topic.drill ? '<i>可练</i>' : ""}</button>`).join("");
    find("#appendix-jump").innerHTML = types.map((topic, i) => `<option value="${topic.id}">${displayOrder[i]}、${esc(topic.short)}</option>`).join("");
    find("#appendix-verb-group").innerHTML = '<option value="">所有分组</option>' + data.verbs.map((group, i) => `<option value="${i + 1}">${esc(group.title)}</option>`).join("");
    view.addEventListener("change", (event) => {
      if (event.target.id === "appendix-jump") selectTopic(event.target.value);
      if (event.target.id === "appendix-verb-group") {
        stopAudio();
        verbGroup = event.target.value;
        find("#appendix-start").hidden = Number(verbGroup) > 5;
        reference();
      }
    });
    find("#appendix-search").addEventListener("input", () => { stopAudio(); reference(); });
    view.addEventListener("click", (event) => {
      const topic = event.target.closest("[data-appendix-topic]");
      if (topic) return selectTopic(topic.dataset.appendixTopic);
      const action = event.target.closest("[data-appendix-action]")?.dataset.appendixAction;
      if (action === "start") startPractice();
      if (action === "back") { stopAudio(); reviewTopic(true); }
      if (action === "reveal" && run) acceptAnswer("");
      if (action === "next" && run) { stopAudio(); run.index++; practice(); find("#appendix-practice-heading").focus(); }
      if (action === "retry" && run) startPractice(run.deck.filter((_, i) => !run.responses[i].ok));
    });
    view.addEventListener("submit", (event) => {
      if (event.target.id !== "appendix-answer-form") return;
      event.preventDefault();
      const raw = find("#appendix-answer").value.trim();
      if (raw) acceptAnswer(raw);
    });
    reviewTopic();
  }

  return { show };
})();
