// 沪上词境：页面导航、学习计划、间隔复习、生词本与自然拼读播放。
const DATA = window.SHANGHAI_VOCAB;
const WORDS = DATA.words;
const WORD_BY_ID = new Map(WORDS.map((word) => [word.id, word]));
const CHAPTER_BY_ID = new Map(DATA.chapters.map((chapter) => [chapter.id, chapter]));
const chapterIdFor = (word) => word.chapter ?? "unit1-a";
const WORDS_BY_CHAPTER = new Map(DATA.chapters.map((chapter) => [chapter.id, []]));
for (const word of WORDS) WORDS_BY_CHAPTER.get(chapterIdFor(word)).push(word);
let chaptersExpanded = false;
const STORAGE = {
  known: "shanghai-vocab:v1:known",
  wordbook: "shanghai-vocab:v1:wordbook",
  progress: "shanghai-vocab:v1:progress",
  plan: "shanghai-vocab:v1:plan",
  log: "shanghai-vocab:v1:log",
  sim: "shanghai-vocab:v1:sim",
  rewards: "shanghai-vocab:v1:rewards"
};
const REVIEW_INTERVALS = [1, 3, 7, 15, 30];
const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const QUIZ_TYPES = ["dictation", "en-zh", "cloze", "zh-en"];
const QUIZ_LABELS = { dictation: "听写", "en-zh": "英译中", "zh-en": "中译英", cloze: "例句填空" };

let state = loadState();
let session = null;
let quiz = null;
let audioPlayer = null;
let audioPrimed = false;
let cancelAudio = null;
let cancelSpeech = null;
let phonicsToken = 0;
let guidePlaying = false;
let sentenceButton = null;
let toastTimer = null;
let lastFocused = null;

// 读取本地状态，并对损坏或缺失的数据做温和回退。
function loadState() {
  const read = (key, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value ?? fallback;
    } catch {
      return fallback;
    }
  };
  const plan = read(STORAGE.plan, null);
  const today = dateKey();
  const sim = read(STORAGE.sim, null);
  return {
    known: new Set(read(STORAGE.known, [])),
    wordbook: read(STORAGE.wordbook, []),
    progress: read(STORAGE.progress, {}),
    log: read(STORAGE.log, {}),
    plan: plan || { dailyNew: 15, dailyReview: 20, startDate: today, weekdays: [0, 1, 2, 3, 4, 5, 6], reminder: "19:00" },
    // 模拟日会持续向前推进；只有真实日期追上或超过它时，才回到今天。
    sim: sim && typeof sim.date === "string" && sim.date >= today ? { date: sim.date } : { date: today }
  };
}

// 本地存储是同步操作，集中保存避免多个入口写出不同步的数据。
function saveState() {
  localStorage.setItem(STORAGE.known, JSON.stringify([...state.known]));
  localStorage.setItem(STORAGE.wordbook, JSON.stringify(state.wordbook));
  localStorage.setItem(STORAGE.progress, JSON.stringify(state.progress));
  localStorage.setItem(STORAGE.plan, JSON.stringify(state.plan));
  localStorage.setItem(STORAGE.log, JSON.stringify(state.log));
  localStorage.setItem(STORAGE.sim, JSON.stringify(state.sim));
}

// 使用本地日期而不是 UTC，避免深夜任务日期偏移。
function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// 积分独立保存。模拟日可以连续推进，同一词条按本地自然日只结算一次。
function readRewards(today = dateKey()) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE.rewards));
  } catch {
    // 缺少奖励记录时不影响原来的学习进度。
  }
  const total = Number.isSafeInteger(saved?.total) && saved.total >= 0 ? saved.total : 0;
  const words = saved?.date === today && saved.words && typeof saved.words === "object" ? saved.words : {};
  return { date: today, total, words };
}

function recordQuizReward(id, correct, context = { due: session.dueIds.has(id), retry: quiz.retry }) {
  const rewards = readRewards();
  const previous = rewards.words[id];
  if (previous?.points > 0) return { points: 0, label: "今天已计分，继续巩固" };

  // 首次作答时锁定复习资格，避免答错后推进模拟日额外获奖。
  const due = previous?.due ?? context.due;
  const retry = Boolean(previous || context.retry);
  const points = correct ? (retry ? 1 : 2) + Number(due) : 0;
  rewards.words[id] = { points, due, retry };
  rewards.total += points;
  try {
    localStorage.setItem(STORAGE.rewards, JSON.stringify(rewards));
  } catch {
    return { points: 0, label: "本次积分未能保存" };
  }
  if (!correct) return { points: 0, label: "已安排复习，不扣分" };
  return { points, label: `${retry ? "错词改对 +1" : "首次答对 +2"}${due ? " · 到期复习 +1" : ""}` };
}

function renderRewards() {
  const rewards = readRewards();
  const wins = Object.values(rewards.words).filter((item) => item?.points > 0);
  const points = wins.reduce((sum, item) => sum + item.points, 0);
  const fixes = wins.filter((item) => item.retry).length;
  document.getElementById("reward-total").textContent = rewards.total;
  document.getElementById("reward-today").textContent = wins.length
    ? `今天 +${points} 分 · 答对 ${wins.length} 词${fixes ? ` · 其中改对 ${fixes} 词` : ""}`
    : "学完后点「检查本轮」，答对就能得分。";
}

function addDays(key, amount) {
  const date = new Date(`${key}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}

// 单词使用有道词条录音，词组沿用完整英文朗读的网络入口。
const isPhrase = (word) => word.kind === "phrase";
const hasReviewedIpa = (word) => ["book", "corrected", "abbreviation"].includes(word.phoneticSource);
const wordAudioLabel = (word) => isPhrase(word) ? "听词组" : "听整词";
const phoneticText = (word) => word.phonetic ? `/${word.phonetic}/` : "";
const phoneticHint = (word) => word.phoneticSource === "reference" ? ' title="英式参考音标（自动转写）"' : "";
const phoneticBadge = (word, className) => word.phonetic ? `<span class="${className}"${phoneticHint(word)}>${escapeHtml(phoneticText(word))}</span>` : "";
function audioPath(word) {
  if (isPhrase(word) || /\s/.test(word.word)) {
    const text = word.audioPhrase ?? word.word.replace(/\.{2,}|…/g, " ").replace(/[()]/g, " ");
    return speechAudioPath(phraseSpeechText(text));
  }
  // 人工核对或勘误后的词卡请求英式录音；保留其余词卡的原设置。
  const accent = hasReviewedIpa(word) ? 1 : 2;
  return `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word.audioWord ?? word.word)}&type=${accent}`;
}

// 有道词条音频不支持任意句子，例句与词组改用百度英文 TTS。
function speechAudioPath(text) {
  return `https://fanyi.baidu.com/gettts?lan=en&spd=3&source=web&text=${encodeURIComponent(text)}`;
}

function matchingWordAudio(word, ipa) {
  const take = window.PHONICS_WORD_AUDIO?.[word.id];
  return take?.ipa === ipa.map((chunk) => chunk.ipa).join("|") && Array.isArray(take.starts) && take.starts.length === ipa.length ? take : null;
}

function isStudyDay(key) {
  return key >= state.plan.startDate && state.plan.weekdays.includes(new Date(`${key}T12:00:00`).getDay());
}

function studyDate() {
  return state.sim.date;
}

function isSimulatedDay() {
  return state.sim.date !== dateKey();
}

function shortDate(key) {
  const [, month, day] = key.split("-");
  return `${Number(month)} 月 ${Number(day)} 日`;
}

// 从某天起找下一个学习日，供模拟日推进和错词回流使用。
function nextStudyDate(key) {
  let next = addDays(key, 1);
  for (let step = 0; step < 14 && !isStudyDay(next); step++) next = addDays(next, 1);
  return isStudyDay(next) ? next : addDays(key, 1);
}

// 每完成一轮计划，就把模拟日推进到下一个学习日，让遗忘曲线在轮次间生效。
function advanceStudyDay() {
  state.sim = { date: nextStudyDate(state.sim.date) };
  saveState();
}

// 标记「认识了」只改变复习间隔，不把词永久移出复习队列。
function getDueWords(today) {
  return WORDS.filter((word) => state.progress[word.id]?.due && state.progress[word.id].due <= today)
    .sort((a, b) => state.progress[a.id].due.localeCompare(state.progress[b.id].due));
}

// 今日任务由到期复习和未学习新词组成，两者都受计划上限约束。
function getTodayTask() {
  const today = studyDate();
  if (!isStudyDay(today)) return { due: [], fresh: [], all: [] };
  const due = getDueWords(today).slice(0, state.plan.dailyReview);
  const remainingNew = Math.max(0, state.plan.dailyNew - (state.log[today]?.learned || 0));
  const fresh = WORDS.filter((word) => !state.known.has(word.id) && !state.progress[word.id]).slice(0, remainingNew);
  return { due, fresh, all: weaveWords(due, fresh) };
}

// 复习词和新词交叉出现，避免整轮都是同一类词。
function weaveWords(review, fresh) {
  const words = [];
  const count = Math.max(review.length, fresh.length);
  for (let index = 0; index < count; index++) {
    if (review[index]) words.push(review[index]);
    if (fresh[index]) words.push(fresh[index]);
  }
  return words;
}

function getWeekLog() {
  const end = studyDate();
  return Array.from({ length: 7 }, (_, index) => {
    const key = addDays(end, index - 6);
    const entry = state.log[key] || { learned: 0, reviewed: 0 };
    return { key, total: entry.learned + entry.reviewed, weekday: WEEKDAYS[new Date(`${key}T12:00:00`).getDay()] };
  });
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

// 页面切换统一更新标题、导航态和 hash，刷新后可停留在当前页面。
function navigate(view) {
  stopPlayback();
  if (view !== "textbook") window.SHANGHAI_TEXTBOOK.leave();
  if (view !== "grammar") window.SHANGHAI_GRAMMAR_UI?.leave();
  window.SHANGHAI_WORD_TASK?.leave();
  document.querySelectorAll(".view").forEach((element) => element.classList.toggle("active", element.id === `view-${view}`));
  document.querySelectorAll(".nav-item").forEach((element) => element.classList.toggle("active", element.dataset.nav === (view === "textbook" ? "wordbook" : view)));
  const titles = { dashboard: "学习总览", plan: "我的计划", wordbook: "生词本", textbook: "课本单元词表", appendix: "附录专题", grammar: "上海中考英语语法", assignment: "老师布置的单词", daily: "我的 5 分钟", "study-today": "今日学习", study: "词汇学习" };
  document.getElementById("page-title").textContent = titles[view] || "词汇学习";
  if (view === "dashboard") {renderDashboard();window.SHANGHAI_WORD_TASK?.home();}
  if (view === "plan") renderPlan();
  if (view === "wordbook") renderWordbook();
  if (view === "textbook") window.SHANGHAI_TEXTBOOK.show();
  if (view === "grammar") window.SHANGHAI_GRAMMAR_UI?.show();
  if (view === "assignment") window.SHANGHAI_WORD_TASK?.open();
  if (view === "daily") window.SHANGHAI_WORD_TASK?.daily();
  if (view === "study-today") window.SHANGHAI_STUDY_TODAY?.show();
  if (view === "appendix") window.SHANGHAI_APPENDIX.show(WORDS, stopPlayback, renderTeacherNote);
  history.replaceState(null, "", `#${view}`);
  window.scrollTo({ top: 0, behavior: view === "study" ? "instant" : "smooth" });
}

// 总览页：英雄区、统计、章节卡片与今日词单。
function renderDashboard() {
  renderRewards();
  const date = studyDate();
  const task = getTodayTask();
  const dueCount = getDueWords(date).length;
  document.getElementById("stat-total").textContent = WORDS.length;
  document.getElementById("source-word-count").textContent = WORDS.length;
  document.getElementById("stat-known").textContent = state.known.size;
  document.getElementById("stat-due").textContent = dueCount;
  document.getElementById("stat-wordbook").textContent = state.wordbook.length;
  document.getElementById("nav-wordbook-count").textContent = state.wordbook.length;
  document.getElementById("today-date-chip").textContent = isSimulatedDay() ? `模拟 ${shortDate(date)}` : shortDate(date);
  const studyDay = isStudyDay(date);
  document.getElementById("today-count").textContent = task.all.length ? `${task.all.length} 词`
    : studyDay ? "已全部学完" : "休息日";
  const realLabel = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "long" }).format(new Date());
  document.getElementById("today-label").textContent = isSimulatedDay() ? `${realLabel} · 模拟 ${shortDate(date)}` : realLabel;
  const heading = document.getElementById("today-heading");
  if (heading) heading.textContent = isSimulatedDay() ? "模拟日词单" : "今天的词单";

  renderChapters();

  const preview = task.all;
  const list = document.getElementById("today-word-list");
  if (!preview.length) {
    const allLearned = WORDS.every((word) => state.known.has(word.id) || state.progress[word.id]);
    const emptyCopy = !studyDay
      ? `<h3>今天是休息日</h3><p>可在「我的计划」里调整学习日。</p>`
      : allLearned
        ? `<h3>词库新词已全部学过</h3><p>去生词本做专项复习，或再练一遍已学词汇。</p>`
        : `<h3>这一轮已完成</h3><p>当前没有到期复习词，也没有剩余新词。</p>`;
    list.innerHTML = `<div class="empty-state" style="padding:28px 12px;border-style:solid;background:#fafbf7"><span class="empty-icon">◷</span>${emptyCopy}</div>`;
  } else {
    list.innerHTML = preview.map((word, index) => `<div class="today-word-row"><span class="today-word-no">${String(index + 1).padStart(2, "0")}</span><div class="today-word-main"><strong>${escapeHtml(word.word)}</strong>${phoneticBadge(word, "today-word-ipa")}</div><span class="today-word-meaning">${escapeHtml(word.meaning)}</span><button class="mini-play" data-play-word="${word.id}" aria-label="播放 ${escapeHtml(word.word)}">听</button></div>`).join("");
  }

  const canStart = studyDay && task.all.length;
  const idleLabel = studyDay ? "今日已完成" : "休息日";
  document.getElementById("hero-start").innerHTML = canStart ? `${isSimulatedDay() ? "开始模拟日学习" : "原词汇计划 · 开始练习"} <span>→</span>` : idleLabel;
  document.getElementById("today-start").innerHTML = canStart ? `${isSimulatedDay() ? "进入模拟日学习" : "进入今日学习"} <span>→</span>` : idleLabel;
}

function renderChapters() {
  const track = document.getElementById("chapter-track").value;
  const chapters = DATA.chapters.filter((chapter) => chapter.track === track);
  const limit = 6;
  const expand = document.getElementById("chapter-expand");
  const visible = chaptersExpanded ? chapters : chapters.slice(0, limit);
  expand.hidden = chapters.length <= limit;
  expand.setAttribute("aria-expanded", String(chaptersExpanded && !expand.hidden));
  expand.textContent = chaptersExpanded ? "收起其他字母章节" : `展开其余 ${chapters.length - limit} 个字母章节`;
  document.getElementById("chapter-grid").innerHTML = visible.map((chapter) => {
    const known = WORDS_BY_CHAPTER.get(chapter.id).filter((word) => state.known.has(word.id)).length;
    const percent = Math.round(known / chapter.total * 100);
    return `<article class="chapter-card available"><div class="chapter-top"><span class="chapter-unit">${escapeHtml(chapter.unit)}</span><span class="chapter-letter">${escapeHtml(chapter.name.replace("篇", "").trim())}</span></div><h3>${escapeHtml(chapter.title)}</h3><p>${escapeHtml(chapter.range)} · ${chapter.total} 条</p><div class="chapter-progress"><i style="width:${percent}%"></i></div><div class="chapter-bottom"><span>已掌握 ${known} / ${chapter.total}</span><button type="button" class="chapter-start" data-start-chapter="${chapter.id}" aria-label="开始学习：${escapeHtml(chapter.title)}">开始学习 →</button></div></article>`;
  }).join("");
}

function markExample(example, word) {
  const safe = escapeHtml(example);
  const target = escapeHtml(word.exampleForm || word.word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = hasReviewedIpa(word) || word.reviewedUsage ? `(?<![\\p{L}\\p{N}])${target}(?![\\p{L}\\p{N}])` : target;
  return safe.replace(new RegExp(pattern, "iu"), (match) => `<mark>${match}</mark>`);
}

// 开始一轮学习；词单可以来自今日计划、章节或生词本。
function startSession(words, source, options = {}) {
  if (!words.length) {
    showToast("当前没有可学习的单词");
    return;
  }
  navigate("study");
  session = {
    words: [...words],
    source,
    index: 0,
    results: [],
    // 先保存计划里的到期词。自评会更新 due，完成时还会推进模拟日。
    dueIds: new Set((options.due || []).map((word) => word.id)),
    studyDate: options.studyDate || studyDate(),
    advanceDay: Boolean(options.advanceDay)
  };
  document.getElementById("study-source").textContent = source;
  enterStudyCard();
}

function enterStudyCard() {
  renderCard();
  // 如果从卡片底部换词，先把新词的动画带回视野。
  const board = document.getElementById("phonics-board");
  if (board.getBoundingClientRect().top < 0) {
    document.getElementById("flashcard").scrollIntoView({ block: "start", behavior: "instant" });
  }
  playGuidedWord();
}

function startToday() {
  const date = studyDate();
  if (!isStudyDay(date)) {
    showToast("这一天不是学习日，可在「我的计划」中调整");
    return;
  }
  const task = getTodayTask();
  if (!task.all.length) {
    showToast("这一轮没有需要学习的词，可以到生词本做专项复习");
    return;
  }
  const source = isSimulatedDay() ? `模拟 ${shortDate(date)} · 复习 + 新词` : "今日学习计划";
  startSession(task.all, source, { studyDate: date, advanceDay: true, due: task.due });
}

function startChapter(id) {
  const chapter = CHAPTER_BY_ID.get(id);
  if (chapter) startSession(WORDS_BY_CHAPTER.get(id), chapter.title);
}

function phraseSpeechText(phrase) {
  return phrase.split(/[㐀-鿿（]/, 1)[0].trim()
    .replace(/\bsb\./gi, "somebody").replace(/\bsth\./gi, "something")
    .replace(/\s*(?:=|\/)\s*/g, ", or ").replace(/\s*…\s*/g, ", ");
}

function formSpeechText(form) {
  const english = form.split(/\s+(?:adj|adv|n|v|pron|prep|conj|det|num|aux|interj|abbr)\.(?=\s|\/|$)/i, 1)[0];
  return phraseSpeechText(english);
}

// 近义词、反义词和「其他形式」可能带音标或中文注释，朗读前先清理。
function wordSpeechText(item = "") {
  return item
    .replace(/\/[^/]*\//g, " ")
    .split(/[㐀-鿿（]/, 1)[0]
    .replace(/\bsb\./gi, "somebody").replace(/\bsth\./gi, "something")
    .replace(/\s+/g, " ")
    .trim();
}

function renderListItems(items, kind = "") {
  const isProverb = kind === "proverb";
  const attribute = isProverb ? "data-hear-proverb" : kind === "phrase" ? "data-hear-phrase" : "data-hear-form";
  const label = isProverb ? "听谚语" : kind === "phrase" ? "听词组" : "听发音";
  const textOf = isProverb || kind === "phrase" ? phraseSpeechText : kind === "form" ? formSpeechText : kind === "word" ? wordSpeechText : () => "";
  return items.map((item) => {
    const text = textOf(item);
    return text
      ? `<li class="phrase-item"><span>${escapeHtml(item)}</span><button type="button" class="button button-ghost sentence-button phrase-button" ${attribute}="${escapeHtml(text)}" aria-pressed="false">${label}</button></li>`
      : `<li>${escapeHtml(item)}</li>`;
  }).join("");
}

function renderTeacherNote(teacherNote) {
  if (!teacherNote) return "";
  const { pages, paragraphs, table } = teacherNote;
  const source = `PDF 第 ${pages.join("、")} 页`;
  const body = paragraphs.map((text) => `<p>${escapeHtml(text)}</p>`);
  if (table) {
    const [head, ...rows] = table;
    const header = head.map((cell) => `<th scope="col">${escapeHtml(cell)}</th>`).join("");
    const values = rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("");
    body.splice(1, 0, `<div class="widget-teacher-table" role="region" aria-label="词形对照表" tabindex="0"><table><thead><tr>${header}</tr></thead><tbody>${values}</tbody></table></div>`);
  }
  return `<details class="study-widget widget-teacher"><summary><strong>名师点拨</strong><span class="widget-count">${escapeHtml(source)}</span></summary><div class="widget-content widget-teacher-body">${body.join("")}</div></details>`;
}

function supplementaryUsage(word) {
  // null 是已核对并去掉的重复提示；没有覆盖值时继续展示原有补充。
  const override = word.teacherNote?.noteOverride;
  return override === undefined ? word.note : override;
}

// 渲染当前卡片、例句与补充内容。
function renderCard() {
  if (!session) return;
  const word = session.words[session.index];
  if (!word) return;
  const chapter = CHAPTER_BY_ID.get(chapterIdFor(word));
  const number = document.getElementById("card-number");
  number.textContent = word.chapter ? `${chapter.name} · 第 ${word.no} 条` : `第 ${word.no} 词`;
  if (word.chapter && word.page) number.title = `${chapter.unit} · PDF 第 ${word.page} 页`;
  else number.removeAttribute("title");
  document.getElementById("card-stars").textContent = "★".repeat(word.stars || 0);
  renderPhonicsStudio(word);
  document.getElementById("card-pos").textContent = word.pos;
  document.getElementById("card-meaning").textContent = word.meaning;
  document.getElementById("card-example").innerHTML = markExample(word.example, word);
  document.getElementById("card-example-zh").textContent = word.exampleZh;
  document.getElementById("study-hear-example").dataset.hearSentence = word.id;
  const extraSections = [];
  const listSection = (title, items, kind = "") => {
    if (!items?.length) return;
    extraSections.push(`<details class="study-widget" open><summary><strong>${escapeHtml(title)}</strong><span class="widget-count">${items.length} 条</span></summary><div class="widget-content"><ul class="widget-list">${renderListItems(items, kind)}</ul></div></details>`);
  };
  if (word.teacherNote) extraSections.push(renderTeacherNote(word.teacherNote));
  listSection("常用词组", word.phrases, "phrase");
  listSection("词形拓展", word.forms, "form");
  listSection("其他形式", word.variants, "word");
  listSection("近义词", word.synonyms, "word");
  listSection("反义词", word.antonyms, "word");
  listSection("谚语", word.proverbs, "proverb");
  const note = supplementaryUsage(word);
  if (note) extraSections.push(`<details class="study-widget" open><summary><strong>用法提示</strong></summary><div class="widget-content"><p class="widget-note">${escapeHtml(note)}</p></div></details>`);
  document.getElementById("card-extra").innerHTML = extraSections.join("");
  const position = session.index + 1;
  const total = session.words.length;
  document.getElementById("study-counter").textContent = `${position} / ${total}`;
  const progress = document.getElementById("study-round-progress");
  progress.setAttribute("aria-valuemax", total);
  progress.setAttribute("aria-valuenow", position);
  document.getElementById("study-progress-bar").style.width = `${position / total * 100}%`;
  document.getElementById("study-wordbook-toggle").textContent = state.wordbook.includes(word.id) ? "✓ 已收藏" : "＋ 生词本";
  renderSessionList();
}

function renderSessionList() {
  const list = document.getElementById("session-list");
  list.innerHTML = session.words.map((word, index) => {
    const active = index === session.index;
    return `<button type="button" class="session-item${active ? " active" : ""}${session.results[index] ? " done" : ""}" data-session-index="${index}"${active ? ' aria-current="step"' : ""}><i aria-hidden="true"></i>${escapeHtml(word.word)}</button>`;
  }).join("");
  const current = list.querySelector('[aria-current="step"]');
  if (current && list.clientHeight) {
    const viewport = list.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < viewport.top) list.scrollTop -= viewport.top - item.top;
    else if (item.bottom > viewport.bottom) list.scrollTop += item.bottom - viewport.bottom;
  }
  document.getElementById("session-remaining").textContent = `${session.words.length - session.results.length} 词`;
}

// 词库只标字母及组合，不记切口。每次从最右元音出发，向左带上一个紧邻的辅音单位。
function buildSyllableGuide(spelling) {
  // Preserve spaces and hyphens while cutting each part of a compound independently.
  if (/[ -]/.test(spelling)) {
    const parts = spelling.split(/([ -])/);
    const syllables = [];
    for (let index = 0; index < parts.length; index += 2) {
      if (!parts[index]) throw new Error(`拼读标注有误：${spelling}`);
      const chunks = buildSyllableGuide(parts[index]).syllables;
      if (index) syllables.push([[parts[index - 1], "punct"], ...chunks[0]], ...chunks.slice(1));
      else syllables.push(...chunks);
    }
    return { syllables, abbreviation: false };
  }
  if (/^(?:[A-Za-z]\.){2,}$/.test(spelling)) {
    return { abbreviation: true, syllables: [...spelling.matchAll(/([A-Za-z])\./g)]
      .map(([, letter]) => [[letter, /[aeiou]/i.test(letter) ? "v" : "c"], [".", "punct"]]) };
  }
  const pattern = /\[(\p{L}+)\]|<(\p{L}+)>|\{(\p{L}+)\}|\((\p{L}+)\)|(\p{L})|(['’.])/gu;
  const matches = [...spelling.matchAll(pattern)];
  if (matches.map(([raw]) => raw).join("") !== spelling) throw new Error(`拼读标注有误：${spelling}`);
  const parts = matches.map(([, vowel, cluster, ending, silent, letter, punctuation]) => vowel ? [vowel, "v"]
    : cluster ? [cluster, "cluster"] : ending ? [ending, "ending"] : silent ? [silent, "silent"]
      : punctuation ? [punctuation, "punct"] : [letter, "c"]);
  const isNucleus = ([, kind]) => kind === "v" || kind === "ending";
  const first = parts.findIndex(isNucleus);
  if (first < 0) throw new Error(`缺少元音：${spelling}`);
  let right = parts.length;
  const fromRight = [];
  for (let i = right - 1; i > first; i--) {
    const kind = parts[i][1];
    if (!isNucleus(parts[i])) continue;
    let preceding = i - 1;
    while (parts[preceding]?.[1] === "silent") preceding--;
    const onset = parts[preceding]?.[1];
    // 已是成节词尾（例如 ple、tion）时，不再往前借辅音；静音字母跟着相邻的发音块。
    const takesOnset = kind !== "ending" && (onset === "c" || onset === "cluster");
    const left = takesOnset ? preceding : i;
    fromRight.push(parts.slice(left, right));
    right = left;
  }
  fromRight.push(parts.slice(0, right));
  return { abbreviation: false, syllables: fromRight.reverse() };
}

const GUIDE_STAGES = {
  idle: "先猜一猜",
  find: "找元音",
  cut: "从后往前切",
  blend: "从前往后拼",
  word: "合起来读",
  done: "试着自己读"
};
const guideText = (parts) => parts.map(([text]) => text).join("");
const guideFor = (word) => buildSyllableGuide(DATA.phonicsSpellings[word.id]);

// 根据字母—音素映射将原音标排到同一组音节下，不用拼写规则反推读音。
function alignGuideIpa(word, syllables) {
  const letterOwners = syllables.flatMap((parts, index) =>
    Array.from(guideText(parts).replace(/[^\p{L}]/gu, ""), () => index));
  const sounds = syllables.map(() => "");
  const sharedOnLeft = ["a008", "a017", "a078"].includes(word.id); // accurate / actually / apple
  let offset = 0;
  for (const [letters, , sound] of word.segments) {
    const width = [...letters].length;
    const owners = letterOwners.slice(offset, offset + width);
    offset += width;
    const first = owners[0], last = owners.at(-1);
    if (first === last) {
      sounds[first] += sound;
    } else if (sound.length === owners.length && /^[bdfgɡhklmnprstvwzʃθðŋ]+$/.test(sound)) {
      // ac/tive 的 ct 是两个音；相同音只读一次的 pp 则不会复制。
      [...sound].forEach((phone, index) => { sounds[owners[index]] += phone; });
    } else {
      sounds[sharedOnLeft ? first : last] += sound;
    }
  }
  const primary = word.phonetic.split(/[;/]/)[0].replace(/au/g, "aʊ");
  const notation = [];
  for (const [, optionalR, stress, phone] of primary.matchAll(/(\(r\))|([ˈˌ',]*)([^\sˈˌ',()])/g)) {
    // 可选的 (r) 留在原来的音素之后，不占一个音素位置。
    if (optionalR && notation.length) notation[notation.length - 1] += optionalR;
    else if (phone) notation.push(stress.replaceAll("'", "ˈ").replaceAll(",", "ˌ") + phone);
  }
  let phoneIndex = 0;
  return sounds.map((sound) => {
    const ipa = notation.slice(phoneIndex, phoneIndex + sound.length).join("");
    phoneIndex += sound.length;
    return { sound, ipa };
  });
}

function setGuideStage(syllables, phase, caption, { firstCut = Infinity, activeChunk = -1, heading = GUIDE_STAGES[phase] } = {}) {
  const board = document.getElementById("phonics-board");
  board.dataset.phase = phase;
  board.querySelectorAll(".phonics-cut").forEach((cut, index) => {
    cut.toggleAttribute("data-open", index >= firstCut);
    cut.toggleAttribute("data-fresh", phase === "cut" && index === firstCut);
  });
  board.querySelectorAll(".phonics-chunk").forEach((chunk, index) => {
    chunk.toggleAttribute("data-active", index === activeChunk);
  });
  const spelling = syllables.map((parts, index) =>
    (index > 0 && index - 1 >= firstCut ? " / " : "") + guideText(parts)).join("");
  const ipa = [...board.querySelectorAll(".phonics-ipa-part")].map((part, index) =>
    (index > 0 && index - 1 >= firstCut ? " | " : "") + part.textContent).join("");
  board.setAttribute("aria-label", `${spelling}, /${ipa}/`);
  document.getElementById("phonics-phase").textContent = heading;
  document.getElementById("phonics-caption").textContent = caption;
}

function setBasicStage(word, stage, caption, heading) {
  const board = document.getElementById("phonics-board");
  board.dataset.phase = stage;
  document.getElementById("phonics-phase").textContent = heading;
  document.getElementById("phonics-caption").textContent = caption;
  document.getElementById("play-word").textContent = stage === "word" ? "停止播放" : wordAudioLabel(word);
}

function renderPhonicsStudio(word) {
  const board = document.getElementById("phonics-board");
  const guided = Boolean(DATA.phonicsSpellings[word.id]);
  board.removeAttribute("data-speaking");
  board.closest(".phonics-studio").dataset.format = guided ? "guided" : "basic";
  if (!guided) {
    const label = word.phoneticSource === "reference" ? '<span class="basic-ipa-label">英式参考音标</span>' : "";
    const spoken = word.audioPhrase;
    const supporting = spoken
      ? `<span class="basic-ipa"><span class="basic-ipa-label">朗读示例</span><span lang="en">${escapeHtml(spoken)}</span></span>`
      : word.phonetic ? `<span class="basic-ipa">${label}${phoneticBadge(word, "basic-ipa-sound")}</span>` : "";
    board.style.setProperty("--glyphs", Math.max(6, Math.min(16, word.word.length)));
    board.innerHTML = `<span class="basic-spelling" lang="en">${escapeHtml(word.word)}</span>${supporting}`;
    board.setAttribute("aria-label", [word.word, spoken ? `朗读示例：${spoken}` : phoneticText(word)].filter(Boolean).join("，"));
    setBasicStage(word, "idle", `${isPhrase(word) ? "听词组" : "听发音"}，再试着跟读一遍。`, "先听再读");
    return;
  }
  const { syllables, abbreviation } = guideFor(word);
  board.style.setProperty("--glyphs", Math.max(6, word.word.length + .8 * (syllables.length - 1)));
  const ipa = alignGuideIpa(word, syllables);
  const colorIpa = (value) => [...value].map((char) => {
    const kind = /[aeiouæɑəɒɔʊʌɜɛɪː]/.test(char) ? "v" : /[ˈˌ()]/.test(char) ? "punct" : "c";
    return `<span data-kind="${kind}">${escapeHtml(char)}</span>`;
  }).join("");
  board.innerHTML = syllables.map((parts, index) => {
    const spelling = parts.map(([text, kind]) => {
      const content = kind === "ending" ? [...text].map((char) => {
        const silent = (char === "e" && text.endsWith("le")) || word.silentInEnding?.includes(char);
        const color = silent ? "silent" : /^[aeiouy]$/i.test(char) ? "v" : "c";
        return `<span data-kind="${color}">${escapeHtml(char)}</span>`;
      }).join("") : escapeHtml(text);
      return `<span class="phonics-part" data-kind="${kind}">${content}</span>`;
    }).join("");
    return `<span class="phonics-chunk"><span class="phonics-letters">${spelling}</span><span class="phonics-ipa-part">${colorIpa(ipa[index].ipa)}</span></span>`;
  }).join('<span class="phonics-cut" aria-hidden="true"></span>');
  setGuideStage(syllables, "idle", abbreviation ? "点「听整词」，听这个缩写怎么读。" : "点「听整词」，看切分、听连读。", { heading: "先看单词" });
  document.getElementById("play-word").textContent = "听整词";
}

async function playBasicWord(word) {
  stopPlayback();
  const token = phonicsToken;
  const label = wordAudioLabel(word);
  guidePlaying = true;
  setBasicStage(word, "word", "正在加载发音…", label);
  const result = await playWholeWord(word, token, () => {
    const board = document.getElementById("phonics-board");
    if (!board.hasAttribute("data-speaking")) {
      board.setAttribute("data-speaking", "");
      document.getElementById("phonics-caption").textContent = "听一遍，再试着跟读。";
    }
  });
  if (token !== phonicsToken) return;
  guidePlaying = false;
  document.getElementById("phonics-board").removeAttribute("data-speaking");
  const message = result === "played" ? "听完后，试着自己读一遍。"
    : result === "blocked" ? `浏览器限制了自动播放，点「${label}」继续。`
    : "发音暂不可用，请检查网络后重试。";
  setBasicStage(word, "done", message, "试着自己读");
}

// 只播一次整词：已校对拼读的词卡先切分，基础词卡只播放完整发音。
async function playGuidedWord() {
  const word = session?.words[session.index];
  if (!word) return;
  if (guidePlaying) { stopPlayback(); return; }
  if (!DATA.phonicsSpellings[word.id]) return playBasicWord(word);
  const { syllables, abbreviation } = guideFor(word);
  const take = matchingWordAudio(word, alignGuideIpa(word, syllables));
  stopPlayback();
  const token = phonicsToken;
  const button = document.getElementById("play-word");
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let result = "failed";
  guidePlaying = true;
  button.textContent = "停止播放";
  try {
    if (syllables.length > 1) {
      primePlayback();
      setGuideStage(syllables, "find", abbreviation ? "这是缩写，按字母名读。" : "先看元音的位置。");
      await pause(110);
      const step = Math.min(105, 350 / (syllables.length - 1));
      for (let seam = syllables.length - 2; seam >= 0; seam--) {
        if (token !== phonicsToken) return;
        setGuideStage(syllables, "cut", abbreviation ? "看看缩写由哪几个字母组成。" : "看切口从右往左出现。",
          { firstCut: seam, heading: abbreviation ? "辨认缩写" : GUIDE_STAGES.cut });
        await pause(step);
      }
    }
    if (token !== phonicsToken) return;
    setGuideStage(syllables, "word", "正在加载整词发音…", { firstCut: 0 });
    const caption = syllables.length > 1 ? "听一遍整词，跟着声音看每一块。" : "这个词只有一个音节，听一遍整词。";
    let current = -1;
    result = await playWholeWord(word, token, take ? (time, duration) => {
      // 在线录音没有音节时间戳，按实际播放进度换算高亮位置。
      const position = Number.isFinite(duration) && duration > 0 && take.duration > 0 ? time / duration * take.duration : time;
      let index = 0;
      while (index + 1 < take.starts.length && position >= take.starts[index + 1]) index++;
      if (index === current) return;
      current = index;
      setGuideStage(syllables, "blend", caption,
        { firstCut: 0, activeChunk: index, heading: syllables.length === 1 ? "听整词" : GUIDE_STAGES.blend });
    } : () => {
      if (current !== -1) return;
      current = 0;
      setGuideStage(syllables, "word", "听整词，试着跟读一遍。", { firstCut: 0 });
    });
  } finally {
    if (token === phonicsToken) {
      guidePlaying = false;
      button.textContent = "听整词";
      const message = result === "played" ? "听完后，试着自己读一遍。"
        : result === "blocked" ? "浏览器限制了自动播放，点「听整词」继续。"
        : "整词发音暂不可用，请检查网络后重试。";
      setGuideStage(syllables, "done", message, { firstCut: 0 });
    }
  }
}

// 点击时用静音短片解锁媒体元素，便于切分动画结束后播放网络音频。
function primePlayback() {
  if (audioPrimed) return;
  const player = audioPlayer ??= new Audio();
  player.referrerPolicy = "no-referrer";
  player.src = "data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
  try { player.play().then(() => { audioPrimed = true; }, () => {}); } catch { /* 随后仍会尝试网络播放 */ }
}

// 停止音频时同时结束等待，旧播放任务不能继续发声或修改新卡片。
function playAudio(path, timeout = 5000, onTime) {
  return new Promise((resolve, reject) => {
    const audio = audioPlayer ??= new Audio();
    audio.referrerPolicy = "no-referrer";
    audio.src = path;
    let frame = null;
    const cancel = () => settle(new Error("音频已取消"));
    const timer = setTimeout(() => settle(new Error("音频播放超时")), timeout);
    function trackTime() {
      if (cancelAudio !== cancel) return;
      onTime(audio.currentTime, audio.duration);
      frame = requestAnimationFrame(trackTime);
    }
    function settle(error) {
      if (cancelAudio !== cancel) return;
      cancelAudio = null;
      clearTimeout(timer);
      if (frame !== null) cancelAnimationFrame(frame);
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      if (error) {
        audio.pause();
        reject(error);
      } else resolve();
    }
    cancelAudio = cancel;
    if (onTime) audio.onplaying = () => { if (frame === null) trackTime(); };
    audio.onended = () => settle();
    audio.onerror = () => settle(new Error("音频加载失败"));
    try { audio.play().then(() => { audioPrimed = true; }, settle); } catch (error) { settle(error); }
  });
}

async function playWholeWord(word, token, onTime) {
  if (!word || token !== phonicsToken) return "cancelled";
  try {
    await playAudio(audioPath(word), 5000, onTime);
    return token === phonicsToken ? "played" : "cancelled";
  } catch (error) {
    if (token !== phonicsToken) return "cancelled";
    return error?.name === "NotAllowedError" ? "blocked" : "failed";
  }
}

function resetSentenceButton() {
  if (!sentenceButton) return;
  sentenceButton.textContent = sentenceButton.dataset.appendixAudioLabel ?? (sentenceButton.hasAttribute("data-hear-form") ? "听发音"
    : sentenceButton.hasAttribute("data-hear-phrase") ? "听词组"
    : sentenceButton.hasAttribute("data-hear-proverb") ? "听谚语" : "听例句");
  sentenceButton.setAttribute("aria-pressed", "false");
  sentenceButton = null;
}

function speakEnglish(text, token, errorMessage, onFinish = () => {}) {
  return new Promise((resolve) => {
    const stop = () => finish(false);
    function finish(error) {
      if (cancelSpeech !== stop) return;
      cancelSpeech = null;
      if (token === phonicsToken) {
        if (error) showToast(errorMessage);
        onFinish();
      }
      resolve();
    }
    cancelSpeech = stop;
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance !== "function") {
      finish(true);
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = 0.85;
      utterance.onend = () => finish(false);
      utterance.onerror = () => finish(true);
      speechSynthesis.speak(utterance);
    } catch {
      finish(true);
    }
  });
}

async function playSpokenText(text, button) {
  const wasPlaying = sentenceButton === button;
  stopPlayback();
  if (wasPlaying || !text) return;
  sentenceButton = button;
  button.textContent = button.dataset.appendixAudioLabel ? "停" : "停止朗读";
  button.setAttribute("aria-pressed", "true");
  const token = phonicsToken;
  try {
    await playAudio(speechAudioPath(text), 8000);
    if (token === phonicsToken) resetSentenceButton();
  } catch {
    if (token !== phonicsToken) return;
    // 网络音频不可用时退回系统语音，部分安卓设备仍有英文朗读。
    speakEnglish(text, token, "无法朗读，请检查网络", resetSentenceButton);
  }
}

async function playWord(word) {
  stopPlayback();
  const result = await playWholeWord(word, phonicsToken);
  if (result === "blocked") showToast("浏览器限制了声音播放，请再试一次");
  if (result === "failed") showToast("整词发音暂不可用，请检查网络后重试");
}

function stopPlayback() {
  phonicsToken++;
  cancelAudio?.();
  cancelSpeech?.();
  resetSentenceButton();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (guidePlaying) {
    guidePlaying = false;
    const word = session?.words[session.index];
    if (word) renderPhonicsStudio(word);
  }
}

// 记录一次认识判断，并按照 1/3/7/15/30 天节奏安排下次复习。
function gradeCurrent(known) {
  if (!session || session.index >= session.words.length) return;
  stopPlayback();
  const word = session.words[session.index];
  const today = session.studyDate || studyDate();
  const previous = state.progress[word.id];
  const box = known ? Math.min(5, (previous?.box || 0) + 1) : 0;
  const interval = known ? REVIEW_INTERVALS[Math.max(0, box - 1)] : 1;
  state.progress[word.id] = { box, due: addDays(today, interval), lastResult: known ? "known" : "unknown", seen: (previous?.seen || 0) + 1 };
  if (known) state.known.add(word.id);
  else state.known.delete(word.id);
  const log = state.log[today] || { learned: 0, reviewed: 0 };
  if (previous) log.reviewed++;
  else log.learned++;
  state.log[today] = log;
  session.results[session.index] = known ? "known" : "unknown";
  saveState();
  session.index++;
  if (session.index >= session.words.length) showComplete();
  else enterStudyCard();
}

function showComplete() {
  const known = session.results.filter((result) => result === "known").length;
  const unknown = session.results.length - known;
  if (session.advanceDay) advanceStudyDay();
  const next = getTodayTask().all;
  const nextButton = document.getElementById("complete-next");
  nextButton.hidden = !next.length;
  nextButton.textContent = `继续下一轮 · ${next.length} 词`;
  const checkButton = document.getElementById("complete-check");
  checkButton.textContent = `检查本轮 · ${quizQuestionCount()} 题`;
  document.getElementById("complete-summary").textContent = `${session.source} · 本轮完成 ${session.results.length} 个单词`;
  document.getElementById("complete-stats").innerHTML = `<div><strong>${session.results.length}</strong><span>学习词次</span></div><div><strong>${known}</strong><span>认识了</span></div><div><strong>${unknown}</strong><span>还需巩固</span></div>`;
  document.getElementById("complete-modal").setAttribute("data-celebrate", "");
  openModal("complete-modal");
  renderDashboard();
}

function shuffleItems(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const pick = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[pick]] = [copy[pick], copy[index]];
  }
  return copy;
}

// 干扰项优先取同词性，避免选项能靠词性直接排除。
function quizDistractorPool(word) {
  const alternatives = WORDS.filter((entry) => entry.id !== word.id && entry.word.toLowerCase() !== word.word.toLowerCase() && entry.meaning !== word.meaning);
  const same = alternatives.filter((entry) => entry.pos === word.pos);
  const rest = alternatives.filter((entry) => entry.pos !== word.pos);
  return [...shuffleItems(same), ...shuffleItems(rest)];
}

function buildQuizChoices(word, field) {
  const used = new Set([word[field]]);
  const choices = [{ text: word[field], correct: true }];
  for (const other of quizDistractorPool(word)) {
    if (choices.length >= 4) break;
    const text = other[field];
    if (!text || used.has(text)) continue;
    used.add(text);
    choices.push({ text, correct: false });
  }
  return shuffleItems(choices);
}

// 只有例句里出现完整单词时才做填空，变形例句改回选择题。
function clozeSentence(word) {
  const pattern = escapeHtml(word.word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!pattern) return null;
  const regex = new RegExp(`\\b${pattern}\\b`, "i");
  const safe = escapeHtml(word.example);
  return regex.test(safe) ? safe.replace(regex, '<span class="cloze-blank" aria-label="空格"></span>') : null;
}

function roundQuizWords() {
  return [...new Map((session?.words ?? []).map((word) => [word.id, word])).values()];
}

function quizCandidates() {
  const words = roundQuizWords();
  const unfamiliar = shuffleItems(words.filter((word) => state.progress[word.id]?.lastResult === "unknown"));
  const rest = shuffleItems(words.filter((word) => state.progress[word.id]?.lastResult !== "unknown"));
  return [...unfamiliar, ...rest];
}

function buildQuizQuestion(word, type) {
  let kind = type;
  if (kind === "dictation" && (isPhrase(word) || !/^\p{L}[\p{L}\p{M}'-]*$/u.test(word.word))) kind = "en-zh";
  if (kind === "cloze") {
    const sentence = clozeSentence(word);
    if (sentence) return { type: "cloze", word, sentence, choices: buildQuizChoices(word, "word") };
    kind = "en-zh";
  }
  if (kind === "dictation") return { type: "dictation", word, choices: [] };
  if (kind === "zh-en") return { type: "zh-en", word, choices: buildQuizChoices(word, "word") };
  return { type: "en-zh", word, choices: buildQuizChoices(word, "meaning") };
}

function quizQuestionCount() {
  return roundQuizWords().length;
}

function startQuiz(retry = false) {
  if (!session?.words?.length) return;
  const words = retry ? shuffleItems(quiz.wrongIds.map((id) => WORD_BY_ID.get(id))) : quizCandidates();
  if (!words.length) return;
  quiz = {
    retry,
    points: 0,
    questions: words.map((word, index) => buildQuizQuestion(word, retry ? "dictation" : QUIZ_TYPES[index % QUIZ_TYPES.length])),
    index: 0,
    answers: [],
    wrongIds: [],
    score: 0,
    dueDate: session.advanceDay ? studyDate() : nextStudyDate(session.studyDate || studyDate()),
    answered: false,
    finished: false
  };
  document.querySelector(".quiz-head h2").textContent = retry ? "错词重试" : "检查这一轮";
  if (!retry) {
    closeModal("complete-modal");
    openModal("quiz-modal");
  }
  renderQuizQuestion();
}

function quizFooter() {
  return `<div id="quiz-feedback" class="quiz-feedback" aria-live="polite"></div><button id="quiz-next" type="button" class="button button-primary quiz-next" hidden>下一题</button>`;
}

function quizAudioButton(word) {
  return `<button type="button" class="button button-ghost quiz-audio" data-quiz-play-word="${word.id}">听发音</button>`;
}

function renderQuizQuestion() {
  if (!quiz) return;
  const question = quiz.questions[quiz.index];
  quiz.answered = false;
  const card = document.querySelector(".quiz-card");
  card.scrollTop = 0;
  const body = document.getElementById("quiz-body");
  const meta = `<div class="quiz-meta"><span>第 ${quiz.index + 1} / ${quiz.questions.length} 题</span><span>${QUIZ_LABELS[question.type]}</span></div>`;
  if (question.type === "dictation") {
    body.innerHTML = `${meta}<p class="quiz-instruction">听发音，写出这个词。</p><div class="quiz-prompt"><div><strong class="quiz-hint-word">${escapeHtml(question.word.pos)}</strong><span class="quiz-hint">${escapeHtml(question.word.meaning)}</span></div>${quizAudioButton(question.word)}</div><form id="quiz-dictation-form" class="quiz-dictation" autocomplete="off" novalidate><input id="quiz-answer" type="text" spellcheck="false" autocapitalize="none" autocomplete="off" aria-label="输入听到的单词" placeholder="输入单词"><button class="button button-primary" type="submit">提交</button></form>${quizFooter()}`;
    document.getElementById("quiz-answer").focus({ preventScroll: true });
    playQuizWord(question.word);
    return;
  }
  let instruction;
  let prompt;
  if (question.type === "cloze") {
    instruction = "补全例句中缺少的单词。";
    prompt = `<div class="quiz-cloze-wrap"><p class="quiz-cloze" lang="en">${question.sentence}</p><span>${escapeHtml(question.word.exampleZh)}</span></div>`;
  } else if (question.type === "zh-en") {
    instruction = "选出对应的英文单词。";
    prompt = `<div class="quiz-prompt"><div><span class="quiz-meaning">${escapeHtml(question.word.meaning)}</span><strong class="quiz-pos">${escapeHtml(question.word.pos)}</strong></div></div>`;
  } else {
    instruction = "选出正确的中文释义。";
    prompt = `<div class="quiz-prompt"><div><span class="quiz-word">${escapeHtml(question.word.word)}</span>${phoneticBadge(question.word, "quiz-phonetic")}</div>${quizAudioButton(question.word)}</div>`;
  }
  const options = question.choices.map((choice, index) => `<button type="button" class="quiz-option" data-quiz-option="${index}" data-correct="${choice.correct ? "1" : "0"}">${escapeHtml(choice.text)}</button>`).join("");
  body.innerHTML = `${meta}<p class="quiz-instruction">${instruction}</p>${prompt}<div class="quiz-options">${options}</div>${quizFooter()}`;
  document.querySelector("[data-quiz-option]")?.focus({ preventScroll: true });
}

async function playQuizWord(word) {
  if (!word) return;
  stopPlayback();
  const result = await playWholeWord(word, phonicsToken);
  if (result === "blocked") showToast("浏览器限制了声音播放，请再试一次");
  if (result === "failed") showToast("整词发音暂不可用，请检查网络后重试");
}

function markQuizWrong(word) {
  const previous = state.progress[word.id];
  state.progress[word.id] = { box: 0, due: quiz.dueDate, lastResult: "unknown", seen: (previous?.seen || 0) + 1 };
  state.known.delete(word.id);
}

function answerQuiz(correct, detail = "", selectedIndex = null) {
  if (!quiz || quiz.answered) return;
  quiz.answered = true;
  const question = quiz.questions[quiz.index];
  if (correct) quiz.score++;
  else {
    if (!quiz.wrongIds.includes(question.word.id)) quiz.wrongIds.push(question.word.id);
    if (!quiz.retry) markQuizWrong(question.word);
  }
  const reward = recordQuizReward(question.word.id, correct);
  quiz.points += reward.points;
  quiz.answers.push({ id: question.word.id, type: question.type, correct });
  const input = document.getElementById("quiz-answer");
  if (input) input.disabled = true;
  document.querySelector("#quiz-dictation-form button")?.setAttribute("disabled", "");
  document.querySelectorAll("[data-quiz-option]").forEach((button) => {
    button.disabled = true;
    if (button.dataset.correct === "1") button.classList.add("is-correct");
    else if (selectedIndex !== null && Number(button.dataset.quizOption) === selectedIndex) button.classList.add("is-wrong");
  });
  const sentence = question.type === "cloze" ? `<p class="quiz-answer-sentence" lang="en">${markExample(question.word.example, question.word)}</p>` : "";
  const feedback = document.getElementById("quiz-feedback");
  feedback.className = `quiz-feedback ${correct ? "correct" : "wrong"}`;
  feedback.innerHTML = `<strong class="quiz-feedback-title">${correct ? "答对了" : "再记一次"} · ${reward.label}</strong><p class="quiz-answer-line"><strong>${escapeHtml(question.word.word)}</strong><span>${escapeHtml(question.word.pos)} ${escapeHtml(question.word.meaning)}</span></p>${sentence}${detail}<button type="button" class="button button-ghost quiz-audio" data-quiz-play-word="${question.word.id}">听发音</button>`;
  const nextButton = document.getElementById("quiz-next");
  nextButton.hidden = false;
  nextButton.textContent = quiz.index + 1 >= quiz.questions.length ? "查看结果" : "下一题";
  nextButton.scrollIntoView({ block: "end", behavior: "smooth" });
  nextButton.focus({ preventScroll: true });
  saveState();
  renderDashboard();
}

function submitDictation() {
  if (!quiz || quiz.answered) return;
  const input = document.getElementById("quiz-answer");
  const word = quiz.questions[quiz.index].word;
  const value = input.value.trim();
  if (!value) {
    showToast("先写下你听到的单词");
    input.focus();
    return;
  }
  const normalize = (text) => text.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");
  const correct = normalize(value) === normalize(word.word);
  answerQuiz(correct, `<p class="quiz-answer-line">你的答案：<strong>${escapeHtml(value)}</strong></p>`);
}

function chooseQuizOption(index) {
  if (!quiz || quiz.answered) return;
  const choice = quiz.questions[quiz.index].choices[index];
  if (choice) answerQuiz(choice.correct, "", index);
}

function nextQuiz() {
  if (!quiz || !quiz.answered) return;
  quiz.index++;
  if (quiz.index >= quiz.questions.length) renderQuizResults();
  else renderQuizQuestion();
}

function renderQuizResults() {
  if (!quiz) return;
  quiz.finished = true;
  document.querySelector(".quiz-card").scrollTop = 0;
  const total = quiz.questions.length;
  const wrongWords = quiz.wrongIds.map((id) => WORD_BY_ID.get(id)).filter(Boolean);
  const allSaved = wrongWords.length > 0 && wrongWords.every((word) => state.wordbook.includes(word.id));
  const next = getTodayTask().all;
  const canRetry = wrongWords.length && !quiz.retry;
  const resultCopy = quiz.retry
    ? `这次改对了 ${quiz.score} 个词。原来的复习安排已保留，下次再巩固。`
    : wrongWords.length ? "错词已排入复习计划。试试能不能独立答对。" : "这一轮全部答对了！";
  document.getElementById("quiz-body").innerHTML = `<div class="quiz-meta"><span>${quiz.retry ? "重试完成" : "检查完成"}</span><span>${total} 题</span></div><div class="quiz-score"><strong>${quiz.score}<small> / ${total}</small></strong><span>${quiz.retry ? "重试答对" : "本轮答对"} · +${quiz.points} 分</span></div><p class="quiz-result-copy">${resultCopy}</p><div class="quiz-result-actions">${canRetry ? `<button type="button" id="quiz-retry" class="button button-primary">只练错词 · ${wrongWords.length} 词</button>` : ""}${next.length ? `<button type="button" id="quiz-continue" class="button ${canRetry ? "button-ghost" : "button-primary"}">继续下一轮 · ${next.length} 词</button>` : ""}<button type="button" id="quiz-home" class="button button-ghost">返回学习总览</button></div>${wrongWords.length ? `<div class="quiz-wrong-list"><h3>再过一遍</h3>${wrongWords.map((word) => `<div class="quiz-wrong-item"><div><strong>${escapeHtml(word.word)}</strong>${phoneticBadge(word, "quiz-phonetic")}<p>${escapeHtml(word.pos)} ${escapeHtml(word.meaning)}</p></div><button type="button" class="icon-button" data-quiz-play-word="${word.id}" aria-label="播放发音">听</button></div>`).join("")}</div><button type="button" id="quiz-add-wrong" class="button button-ghost" ${allSaved ? "disabled" : ""}>${allSaved ? "错词已在生词本" : "把错词加入生词本"}</button>` : ""}`;
  document.getElementById(canRetry ? "quiz-retry" : next.length ? "quiz-continue" : "quiz-home")?.focus({ preventScroll: true });
}

function addQuizWrongToWordbook() {
  if (!quiz) return;
  let added = 0;
  quiz.wrongIds.forEach((id) => {
    if (!state.wordbook.includes(id)) {
      state.wordbook.push(id);
      added++;
    }
  });
  if (added) {
    saveState();
    renderDashboard();
    showToast(`已加入 ${added} 个错词`);
  }
  renderQuizResults();
}

function closeQuiz() {
  const finished = quiz?.finished;
  closeModal("quiz-modal");
  if (finished) navigate("dashboard");
  else openModal("complete-modal");
}

function toggleWordbook(word) {
  const index = state.wordbook.indexOf(word.id);
  if (index >= 0) {
    state.wordbook.splice(index, 1);
    showToast("已从生词本移除");
  } else {
    state.wordbook.push(word.id);
    showToast("已加入生词本");
  }
  saveState();
  if (session) document.getElementById("study-wordbook-toggle").textContent = state.wordbook.includes(word.id) ? "✓ 已收藏" : "＋ 生词本";
  renderDashboard();
  if (document.getElementById("view-wordbook").classList.contains("active")) renderWordbook();
}

// 生词本列表支持搜索与状态筛选。
function renderWordbook() {
  const query = document.getElementById("wordbook-search").value.trim().toLowerCase();
  const filter = document.getElementById("wordbook-filter").value;
  const words = state.wordbook.map((id) => WORD_BY_ID.get(id)).filter(Boolean).filter((word) => {
    const matchQuery = !query || word.word.toLowerCase().includes(query) || word.meaning.includes(query);
    const progress = state.progress[word.id];
    const status = state.known.has(word.id) ? "known" : progress ? "learning" : "new";
    return matchQuery && (filter === "all" || filter === status);
  });
  document.getElementById("wordbook-result-count").textContent = `共 ${words.length} 个单词`;
  const list = document.getElementById("wordbook-list");
  if (!words.length) {
    list.innerHTML = `<div class="empty-state"><span class="empty-icon">▤</span><h3>${state.wordbook.length ? "没有匹配的单词" : "生词本还是空的"}</h3><p>${state.wordbook.length ? "试试其他关键词或筛选条件。" : "学习时点「＋ 生词本」，把难词收藏到这里。"}</p></div>`;
    return;
  }
  list.innerHTML = words.map((word) => {
    const progress = state.progress[word.id];
    const due = progress?.due && progress.due <= studyDate();
    const status = due ? `<span class="status-pill due">待复习</span>` : state.known.has(word.id) ? `<span class="status-pill known">已掌握</span>` : progress ? `<span class="status-pill">学习中</span>` : `<span class="status-pill">未学习</span>`;
    return `<article class="wordbook-card"><div class="wordbook-card-head"><div><h3>${escapeHtml(word.word)}</h3>${phoneticBadge(word, "phonetic")}</div>${status}</div><p class="meaning">${escapeHtml(word.meaning)}</p><div class="wordbook-card-foot"><span class="muted">NO. ${String(word.no).padStart(3, "0")}</span><div class="card-tools"><button class="icon-button" data-play-word="${word.id}" aria-label="播放发音">听</button>${word.id.startsWith("today:") ? "" : `<button class="icon-button" data-detail-word="${word.id}" aria-label="查看详情">详</button>`}<button class="icon-button danger" data-remove-word="${word.id}" aria-label="移出生词本">×</button></div></div></article>`;
  }).join("");
}

// 计划页：表单回填、学习日选择和近七天节奏图。
function renderPlan() {
  document.getElementById("plan-daily-new").value = state.plan.dailyNew;
  document.getElementById("plan-daily-review").value = state.plan.dailyReview;
  document.getElementById("plan-start-date").value = state.plan.startDate;
  document.getElementById("plan-reminder").value = state.plan.reminder;
  document.getElementById("weekday-options").innerHTML = WEEKDAYS.map((day, index) => `<label class="weekday-option"><input type="checkbox" value="${index}" ${state.plan.weekdays.includes(index) ? "checked" : ""}><span>${day}</span></label>`).join("");
  const week = getWeekLog();
  const max = Math.max(1, ...week.map((day) => day.total));
  document.getElementById("week-total").innerHTML = `${week.reduce((sum, day) => sum + day.total, 0)} <small>词次</small>`;
  document.getElementById("week-chart").innerHTML = week.map((day) => `<div class="week-bar ${day.key === studyDate() ? "today" : ""}" title="${day.key}：${day.total} 词次"><i style="height:${Math.max(4, day.total / max * 100)}%"></i><span>${day.weekday}</span></div>`).join("");
}

// 弹层打开时锁定背景滚动，并聚焦第一个可操作元素。
function openModal(id) {
  const modal = document.getElementById(id);
  lastFocused = document.activeElement;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  modal.querySelector("button")?.focus();
}

function closeModal(id) {
  stopPlayback();
  const modal = document.getElementById(id);
  if (modal.contains(document.activeElement)) document.activeElement.blur();
  modal.classList.remove("open");
  modal.removeAttribute("data-celebrate");
  modal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  lastFocused?.focus();
}

function showWordDetail(id) {
  const word = WORD_BY_ID.get(id);
  if (!word) return;
  const section = (title, items, kind = "") => items?.length ? `<div class="detail-section"><h4>${title}</h4><ul class="${kind ? "phrase-list" : ""}">${renderListItems(items, kind)}</ul></div>` : "";
  const note = supplementaryUsage(word);
  document.getElementById("detail-content").innerHTML = `<h2 class="detail-word">${escapeHtml(word.word)}</h2><p class="detail-phonetic">${phoneticBadge(word, "detail-ipa")}　${escapeHtml(word.pos)}　${"★".repeat(word.stars || 0)}</p><p class="detail-meaning">${escapeHtml(word.meaning)}</p><div class="detail-example"><p lang="en">${markExample(word.example, word)}</p><span>${escapeHtml(word.exampleZh)}</span><button type="button" class="button button-ghost sentence-button" data-hear-sentence="${word.id}" aria-pressed="false">听例句</button></div>${renderTeacherNote(word.teacherNote)}${section("常用词组", word.phrases, "phrase")}${section("词形拓展", word.forms, "form")}${section("其他形式", word.variants, "word")}${section("近义词", word.synonyms, "word")}${section("反义词", word.antonyms, "word")}${section("谚语", word.proverbs, "proverb")}${note ? `<div class="detail-note">${word.teacherNote ? "<strong>用法提示：</strong>" : ""}${escapeHtml(note)}</div>` : ""}<div style="display:flex;gap:10px;margin-top:24px"><button class="button button-primary" data-play-word="${word.id}">听整词发音</button><button class="button button-ghost" data-open-study-word="${word.id}">打开学习卡</button></div>`;
  openModal("detail-modal");
}

// 所有按钮事件集中委托，章节卡片和生词列表动态渲染后无需重复绑定。
function bindEvents() {
  document.addEventListener("click", (event) => {
    const nav = event.target.closest("[data-nav]");
    if (nav) navigate(nav.dataset.nav);
    const chapter = event.target.closest("[data-start-chapter]");
    if (chapter) startChapter(chapter.dataset.startChapter);
    const speak = event.target.closest("[data-hear-sentence]");
    if (speak) playSpokenText(WORD_BY_ID.get(speak.dataset.hearSentence)?.example, speak);
    const extraAudio = event.target.closest("[data-hear-phrase], [data-hear-form], [data-hear-proverb]");
    if (extraAudio) playSpokenText(extraAudio.dataset.hearPhrase || extraAudio.dataset.hearForm || extraAudio.dataset.hearProverb, extraAudio);
    const appendixAudio = event.target.closest("[data-hear-appendix]");
    if (appendixAudio) playSpokenText(appendixAudio.dataset.hearAppendix, appendixAudio);
    const play = event.target.closest("[data-play-word]");
    if (play) {
      const word = WORD_BY_ID.get(play.dataset.playWord);
      if (word?.id.startsWith("today:")) window.SHANGHAI_PHONICS_DECK?.play(word.word);
      else playWord(word);
    }
    const detail = event.target.closest("[data-detail-word]");
    if (detail && !detail.dataset.detailWord.startsWith("today:")) showWordDetail(detail.dataset.detailWord);
    const openStudyWord = event.target.closest("[data-open-study-word]");
    if (openStudyWord) {
      const word = WORD_BY_ID.get(openStudyWord.dataset.openStudyWord);
      closeModal("detail-modal");
      startSession([word], "生词本单词");
      document.getElementById("play-word").focus({ preventScroll: true });
    }
    const remove = event.target.closest("[data-remove-word]");
    if (remove) toggleWordbook(WORD_BY_ID.get(remove.dataset.removeWord));
    const sessionIndex = event.target.closest("[data-session-index]");
    if (sessionIndex && session && Number(sessionIndex.dataset.sessionIndex) !== session.index) {
      stopPlayback();
      session.index = Number(sessionIndex.dataset.sessionIndex);
      enterStudyCard();
    }
  });

  document.getElementById("chapter-track").addEventListener("change", () => {
    chaptersExpanded = false;
    renderChapters();
  });
  document.getElementById("chapter-expand").addEventListener("click", () => {
    chaptersExpanded = !chaptersExpanded;
    renderChapters();
  });
  document.getElementById("hero-start").addEventListener("click", startToday);
  document.getElementById("today-start").addEventListener("click", startToday);
  document.getElementById("study-back").addEventListener("click", () => navigate("dashboard"));
  document.getElementById("play-word").addEventListener("click", playGuidedWord);
  document.getElementById("grade-unknown").addEventListener("click", () => gradeCurrent(false));
  document.getElementById("grade-known").addEventListener("click", () => gradeCurrent(true));
  document.getElementById("study-wordbook-toggle").addEventListener("click", () => session && toggleWordbook(session.words[session.index]));
  document.getElementById("complete-next").addEventListener("click", () => { closeModal("complete-modal"); startToday(); });
  document.getElementById("complete-again").addEventListener("click", () => { closeModal("complete-modal"); startSession(session.words, session.source); });
  document.getElementById("complete-home").addEventListener("click", () => { closeModal("complete-modal"); navigate("dashboard"); });
  document.getElementById("complete-check").addEventListener("click", () => startQuiz());
  document.getElementById("quiz-close").addEventListener("click", closeQuiz);
  document.getElementById("quiz-body").addEventListener("click", (event) => {
    const option = event.target.closest("[data-quiz-option]");
    if (option) return chooseQuizOption(Number(option.dataset.quizOption));
    const audio = event.target.closest("[data-quiz-play-word]");
    if (audio) return playQuizWord(WORD_BY_ID.get(audio.dataset.quizPlayWord));
    if (event.target.closest("#quiz-next")) return nextQuiz();
    if (event.target.closest("#quiz-retry")) return startQuiz(true);
    if (event.target.closest("#quiz-add-wrong")) return addQuizWrongToWordbook();
    if (event.target.closest("#quiz-continue")) {
      closeModal("quiz-modal");
      startToday();
      return;
    }
    if (event.target.closest("#quiz-home")) {
      closeModal("quiz-modal");
      navigate("dashboard");
    }
  });
  document.getElementById("quiz-body").addEventListener("submit", (event) => {
    if (event.target.id !== "quiz-dictation-form") return;
    event.preventDefault();
    submitDictation();
  });
  document.getElementById("detail-close").addEventListener("click", () => closeModal("detail-modal"));
  document.getElementById("wordbook-search").addEventListener("input", renderWordbook);
  document.getElementById("wordbook-filter").addEventListener("change", renderWordbook);
  document.getElementById("practice-wordbook").addEventListener("click", () => {
    const words = state.wordbook.map((id) => WORD_BY_ID.get(id)).filter(Boolean);
    if (!words.length) return showToast("先在生词本中添加单词");
    const libraryWords = words.filter(w => !w.id.startsWith("today:"));
    if (!libraryWords.length) return showToast("这些自选词可以在生词本里点「听」复习");
    startSession(libraryWords, "生词本专项练习");
  });

  document.getElementById("plan-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const weekdays = [...document.querySelectorAll("#weekday-options input:checked")].map((input) => Number(input.value));
    if (!weekdays.length) return showToast("请至少选择一个学习日");
    state.plan = {
      dailyNew: Number(document.getElementById("plan-daily-new").value),
      dailyReview: Number(document.getElementById("plan-daily-review").value),
      startDate: document.getElementById("plan-start-date").value,
      reminder: document.getElementById("plan-reminder").value,
      weekdays
    };
    if (!isStudyDay(state.sim.date)) {
      let next = state.sim.date < state.plan.startDate ? state.plan.startDate : state.sim.date;
      for (let step = 0; step < 14 && !isStudyDay(next); step++) next = addDays(next, 1);
      state.sim = { date: next };
    }
    saveState();
    renderPlan();
    renderDashboard();
    showToast("学习计划已保存");
  });

  document.querySelectorAll(".modal").forEach((modal) => modal.addEventListener("click", (event) => {
    if (event.target !== modal) return;
    if (modal.id === "quiz-modal") closeQuiz();
    else closeModal(modal.id);
  }));
  window.addEventListener("hashchange", () => {
    const view = location.hash.replace("#", "");
    if (["dashboard", "plan", "wordbook", "appendix", "textbook", "grammar", "assignment", "daily", "study-today"].includes(view)) navigate(view);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (document.getElementById("quiz-modal").classList.contains("open")) {
        closeQuiz();
        return;
      }
      document.querySelectorAll(".modal.open").forEach((modal) => closeModal(modal.id));
      return;
    }
    if (!document.getElementById("view-study").classList.contains("active") || document.querySelector(".modal.open")) return;
    if (event.key === "1") gradeCurrent(false);
    if (event.key === "2") gradeCurrent(true);
  });
}

// 初始化：先显示遮罩，完成首屏渲染后再淡出。
function init() {
  window.SHANGHAI_STUDY_TODAY?.registerFavorites();
  window.SHANGHAI_WORD_TASK?.init();
  bindEvents();
  renderDashboard();
  const initial = location.hash.replace("#", "");
  if (["plan", "wordbook", "appendix", "textbook", "grammar", "assignment", "daily", "study-today"].includes(initial)) navigate(initial);
  else if (["study", "phonics"].includes(initial)) navigate("dashboard");
  setTimeout(() => document.getElementById("loading-mask").classList.add("is-done"), 420);
  setTimeout(() => { document.getElementById("loading-mask").style.display = "none"; }, 750);
}

if (typeof document !== "undefined") init();
