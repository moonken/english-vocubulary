// 机械校验词库、字母和音标拼接，以及从词尾切分的示例。
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const context = { window: {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL("data-extension.js", root), "utf8"), context);
vm.runInContext(fs.readFileSync(new URL("data-reviewed.js", root), "utf8"), context);
vm.runInContext(fs.readFileSync(new URL("data-teacher-notes.js", root), "utf8"), context);
vm.runInContext(fs.readFileSync(new URL("data.js", root), "utf8"), context);
const data = context.window.SHANGHAI_VOCAB;
const pilot = data.words.filter((word) => !word.chapter);
const errors = [];
const ids = new Set();
const numbers = new Set();
const validTypes = new Set(["c", "d", "v", "t", "l", "s"]);

// 来源页可能晚于词条页；跨页的点拨应完整挂在纸书编号对应的同一张卡。
const teacherNotes = context.window.SHANGHAI_VOCAB_TEACHER_NOTES;
const wordsById = new Map(data.words.map((word) => [word.id, word]));
if (Object.keys(teacherNotes).length !== 230 || data.words.filter((word) => word.teacherNote).length !== 230) errors.push("名师点拨覆盖数不符");
for (const [id, note] of Object.entries(teacherNotes)) {
  const word = wordsById.get(id);
  const { pages, paragraphs, noteOverride, table } = note;
  if (!word || word.teacherNote !== note || !pages.length || pages.length > 2 || pages[0] < word.page || pages[0] > word.page + 1
    || pages.some((page, i) => !Number.isInteger(page) || page < 8 || page > 390 || (i && page !== pages[i - 1] + 1))) errors.push(`${id}: 点拨归属或来源页有误`);
  if (!paragraphs.length || paragraphs.some((text) => typeof text !== "string" || !text.trim() || /�|名\s*师\s*点\s*[拨拔]/.test(text))) errors.push(`${id}: 点拨正文为空或混入 OCR 标题`);
  if (noteOverride !== undefined && noteOverride !== null && (typeof noteOverride !== "string" || !noteOverride.trim())) errors.push(`${id}: 补充用法提示有误`);
  if (table && (table.length < 2 || table.some((row) => row.length !== table[0].length || row.some((cell) => typeof cell !== "string" || !cell.trim())))) errors.push(`${id}: 点拨表格缺少单元格`);
}
for (const [id, pages, text] of [["a031", "14", "10 minutes"], ["a048", "17,18", "Coke"], ["u1-1063", "172,173", "thermos"], ["g8b-0001", "381", "A number of birds"]]) {
  const note = teacherNotes[id];
  if (note?.pages.join() !== pages || !note.paragraphs.some((part) => part.includes(text))) errors.push(`${id}: 跨页点拨示例有缺失`);
}

const appendixNumberNote = vm.runInContext(fs.readFileSync(new URL("data-appendix.js", root), "utf8"), context).numberTeacherNote;
if (appendixNumberNote?.pages.join() !== "397,398" || !appendixNumberNote.paragraphs.some((part) => part.includes("18,657,421")) || !appendixNumberNote.paragraphs.some((part) => part.includes("three-fourths"))) errors.push("数词附录的跨页点拨不完整");

// 音标归一：取第一个读音，去重音、空格、可选卷舌标记，并兼容 PDF 的 g/au 排字。
function normalize(value = "") {
  return value.split(/[;/]/)[0].replace(/\(r\)/g, "").replace(/[ˈˌ'\s(),]/g, "").replace(/ɡ/g, "g").replace(/aʊ/g, "au");
}

for (const [index, word] of pilot.entries()) {
  const label = `${word.no}. ${word.word}`;
  if (word.no !== index + 1) errors.push(`${label}: 编号应为 ${index + 1}`);
  if (ids.has(word.id)) errors.push(`${label}: id 重复`);
  if (numbers.has(word.no)) errors.push(`${label}: 编号重复`);
  ids.add(word.id);
  numbers.add(word.no);
  if (!word.word || !word.meaning || !word.example || !word.exampleZh) errors.push(`${label}: 缺少基础字段`);
  if (!Array.isArray(word.segments) || !word.segments.length) errors.push(`${label}: 缺少自然拼读分段`);
  const letters = word.word.replace(/[^A-Za-z]/g, "");
  const segmented = (word.segments || []).map(([text]) => text).join("");
  if (letters !== segmented) errors.push(`${label}: 字母拼接 "${segmented}" != "${letters}"`);
  const sounds = normalize((word.segments || []).map(([, , sound]) => sound).join(""));
  const target = normalize(word.phonetic);
  if (sounds !== target) errors.push(`${label}: 读音拼接 "${sounds}" != "${target}"`);
  for (const [text, type, sound] of word.segments || []) {
    if (!validTypes.has(type)) errors.push(`${label}: 未知类型 ${type} (${text})`);
    if (type !== "s" && !sound) errors.push(`${label}: 非静音分段缺少读音 (${text})`);
  }
}

vm.runInContext(fs.readFileSync(new URL("assets/word-phonics/timings.js", root), "utf8"), context);
vm.runInContext(fs.readFileSync(new URL("app.js", root), "utf8"), context);
const { buildSyllableGuide, guideText, alignGuideIpa, phraseSpeechText, formSpeechText, wordSpeechText, matchingWordAudio, audioPath, markExample } = vm.runInContext("({ buildSyllableGuide, guideText, alignGuideIpa, phraseSpeechText, formSpeechText, wordSpeechText, matchingWordAudio, audioPath, markExample })", context);
const spellings = data.phonicsSpellings;
const guided = data.words.filter((word) => spellings[word.id]);
const reviewedChapters = [["unit1-b", 114], ["unit1-c", 150], ["unit1-d", 91], ["unit1-e", 83], ["unit1-f", 110], ["unit1-g", 44], ["unit1-h", 80], ["unit1-i", 48], ["unit1-j", 19], ["unit1-k", 19], ["unit1-l", 68], ["unit1-m", 85], ["unit1-n", 45], ["unit1-o", 43],
  ["unit1-p", 143], ["unit1-q", 10], ["unit1-r", 81], ["unit1-s", 205], ["unit1-t", 99],
  ["unit1-u", 27], ["unit1-v", 15], ["unit1-w", 83], ["unit1-y", 6], ["unit1-z", 2]];
const ipaCorrections = new Map([["u1-0842", "dʒɒb"]]);
// [章节 ID，单词拼读数，整组朗读数]。
const laterReviews = [["u2", 272, 0], ["u3", 128, 0],
  ["g6a", 26, 13], ["g6b", 51, 9], ["g7a", 58, 8], ["g7b", 72, 9], ["g8a", 73, 12], ["g8b", 57, 20]];
const firstUnitGuides = pilot.length + reviewedChapters.reduce((sum, [, total]) => sum + total, 0);
if (firstUnitGuides !== 1785 || guided.length !== firstUnitGuides + laterReviews.reduce((sum, [, total]) => sum + total, 0)) errors.push("拼读词卡总数不符");
for (const [id, guides, phrases] of laterReviews) {
  const words = data.words.filter((word) => word.chapter === id);
  if (words.length !== guides + phrases || words.filter((word) => word.kind === "phrase").length !== phrases || words.some((word) => word.kind === "phrase"
    ? !word.reviewedUsage || Boolean(spellings[word.id])
    : !spellings[word.id] || (word.phoneticSource !== "book" && word.phoneticSource !== "abbreviation"))) errors.push(`${id}: 后续章节校对不完整`);
}
for (const [chapter, total] of reviewedChapters) {
  const words = data.words.filter((word) => word.chapter === chapter);
  if (words.length !== total || words.some((word) => {
    const corrected = ipaCorrections.get(word.id);
    return !spellings[word.id] || (corrected
      ? word.phoneticSource !== "corrected" || word.phonetic !== corrected
      : word.phoneticSource !== "book");
  })) errors.push(`${chapter}: 校对音标或拼读标注不完整`);
}
for (const word of guided) {
  try {
    const { syllables, abbreviation } = buildSyllableGuide(spellings[word.id]);
    if (word.segments.map(([text]) => text).join("") !== word.word.replace(/[^\p{L}]/gu, "")) errors.push(`${word.word}: 字母–音素表无法拼回原词`);
    if (word.segments.some(([, kind, sound]) => !validTypes.has(kind) || (kind === "s") !== !sound)) errors.push(`${word.word}: 字母–音素表类型不符`);
    if (syllables.map(guideText).join("") !== word.word) errors.push(`${word.word}: 音节无法拼回原词`);
    const aligned = alignGuideIpa(word, syllables);
    const take = matchingWordAudio(word, aligned);
    if (!take || take.starts[0] !== 0 || take.starts.some((time, index, times) => !Number.isFinite(time) || (index > 0 && time <= times[index - 1]))
      || !Number.isFinite(take.duration) || take.duration <= take.starts.at(-1)) {
      errors.push(`${word.word}: 音标高亮的参考时间轴不匹配`);
    }
    if (normalize(aligned.map(({ ipa }) => ipa).join("")) !== normalize(word.phonetic)) errors.push(`${word.word}: 切分音标无法还原整词音标`);
    if (normalize(aligned.map(({ sound }) => sound).join("")) !== normalize(word.phonetic)) errors.push(`${word.word}: 切分音素无法还原整词发音`);
    if (aligned.some(({ sound, ipa }) => !sound || !ipa)) errors.push(`${word.word}: 有切分块缺少音标`);
    if (word.chapter && aligned.map(({ ipa }) => ipa).join("") !== word.phonetic.replace(/\s+/g, "")) errors.push(`${word.word}: 校对音标拼接后与原标注不符`);
    if (word.exampleForm && !word.example.toLowerCase().includes(word.exampleForm.toLowerCase())) errors.push(`${word.word}: 例句中没有标注的实际词形`);
    for (const item of [...(word.phrases ?? []), ...(word.proverbs ?? [])]) {
      if (!/[A-Za-z]/.test(phraseSpeechText(item))) errors.push(`${word.word}: 搭配或谚语缺少可朗读的英文`);
    }
    for (const item of [...(word.variants ?? []), ...(word.synonyms ?? []), ...(word.antonyms ?? [])]) {
      if (!/[A-Za-z]/.test(wordSpeechText(item))) errors.push(`${word.word}: 用法挂件缺少可朗读的英文`);
    }
    for (const form of word.forms || []) {
      const speech = formSpeechText(form);
      if (!/[A-Za-z]/.test(speech) || /[㐀-鿿]|\s(?:adj|adv|n|v)\./.test(speech)) errors.push(`${word.word}: 词形拓展朗读未正确提取英文`);
    }
    for (const chunk of syllables) {
      const nuclei = chunk.filter(([, kind]) => kind === "v" || kind === "ending");
      if (!abbreviation && nuclei.length !== 1) errors.push(`${word.word}: ${guideText(chunk)} 没有恰好一个元音单位`);
    }
  } catch (error) {
    errors.push(`${word.word}: ${error.message}`);
  }
}
// 指定教学网页的样词、以及教材中常见的切分和不切分情形。
const cases = [
  ["c[o]mp[u]t[er]", "com/pu/ter"],
  ["f[a]nt[a]st[i]c", "fan/tas/tic"],
  ["[i]mp[or]t[a]nt", "im/por/tant"],
  ["[u]nd[er]<st>[a]nd", "un/der/stand"],
  ["b[a]s[i]c", "ba/sic"],
  ["<pr>[o]<gr>[a]m", "pro/gram"],
  ["c[a]t[a]s<tr>[o]<ph>[e]", "ca/tas/tro/phe"],
  ["[i]mp[o]ss[i]{ble}", "im/pos/si/ble"],
  [spellings.a001, "a/bi/li/ty"],
  [spellings.a003, "a/bout"],
  [spellings.a006, "ac/cept"],
  [spellings.a010, "a/chieve"],
  [spellings.a056, "a./m."],
  [spellings.a071, "an/swer"],
  [spellings.a078, "ap/ple"],
  [spellings.a096, "at"],
  [spellings.a108, "au/to/ma/tic"],
  [spellings["u1-0118"], "back/ground"],
  [spellings["u1-0125"], "ba/na/na"],
  [spellings["u1-0140"], "beau/ti/ful"],
  [spellings["u1-0154"], "be/ing"],
  [spellings["u1-0165"], "bi/cy/cle"],
  [spellings["u1-0171"], "bis/cuit"],
  [spellings["u1-0193"], "bot/tle"],
  [spellings["u1-0206"], "bright"],
  [spellings["u1-0220"], "busi/ness"],
  [spellings["u1-0225"], "but/ter/fly"],
  [spellings["u1-0231"], "ca/fé"],
  [spellings["u1-0267"], "change/a/ble"],
  [spellings["u1-0278"], "che/mi/stry"],
  [spellings["u1-0291"], "Christ/mas"],
  [spellings["u1-0306"], "climb"],
  [spellings["u1-0319"], "col/lec/tion"],
  [spellings["u1-0323"], "com/forta/ble"],
  [spellings["u1-0333"], "com/pu/ter"],
  [spellings["u1-0340"], "con/gra/tu/la/tion"],
  [spellings["u1-0368"], "cre/a/tive"],
  [spellings["u1-0390"], "daugh/ter"],
  [spellings["u1-0404"], "de/li/cious"],
  [spellings["u1-0412"], "de/sign"],
  [spellings["u1-0419"], "de/ve/lop/ment"],
  [spellings["u1-0423"], "dic/tion/a/ry"],
  [spellings["u1-0439"], "dis/ap/poin/ted"],
  [spellings["u1-0445"], "dis/ho/nest"],
  [spellings["u1-0457"], "down/load"],
  [spellings["u1-0470"], "du/ty"],
  [spellings["u1-0476"], "earth/quake"],
  [spellings["u1-0491"], "e/lec/tri/ci/ty"],
  [spellings["u1-0516"], "en/vi/ron/ment"],
  [spellings["u1-0542"], "e/xhi/bi/tion"],
  [spellings["u1-0554"], "fa/ble"],
  [spellings["u1-0571"], "fas/ten"],
  [spellings["u1-0583"], "fes/ti/val"],
  [spellings["u1-0648"], "friend/ly"],
  [spellings["u1-0666"], "gar/den"],
  [spellings["u1-0675"], "ge/o/gra/phy"],
  [spellings["u1-0689"], "go/vern/ment"],
  [spellings["u1-0698"], "green/house"],
  [spellings["u1-0712"], "ham/bur/ger"],
  [spellings["u1-0721"], "hard/work/ing"],
  [spellings["u1-0728"], "head/ache"],
  [spellings["u1-0749"], "hi/sto/ri/cal"],
  [spellings["u1-0769"], "hos/pi/tal"],
  [spellings["u1-0772"], "hot/dog"],
  [spellings["u1-0774"], "hour"],
  [spellings["u1-0783"], "hun/gry"],
  [spellings["u1-0789"], "ice/cream"],
  [spellings["u1-0797"], "im/por/tance"],
  [spellings["u1-0798"], "im/por/tant"],
  [spellings["u1-0799"], "im/pos/si/ble"],
  [spellings["u1-0811"], "in/flu/ence"],
  [spellings["u1-0812"], "in/for/ma/tion"],
  [spellings["u1-0818"], "inte/rest/ed"],
  [spellings["u1-0829"], "in/vi/ta/tion"],
  [spellings["u1-0831"], "ir/on"],
  [spellings["u1-0832"], "is/land"],
  [spellings["u1-0836"], "ja/cket"],
  [spellings["u1-0838"], "Ja/nu/a/ry"],
  [spellings["u1-0840"], "Ja/pa/nese"],
  [spellings["u1-0845"], "jour/na/list"],
  [spellings["u1-0846"], "jour/ney"],
  [spellings["u1-0848"], "judge"],
  [spellings["u1-0853"], "ju/nior"],
  [spellings["u1-0858"], "key/board"],
  [spellings["u1-0862"], "ki/lo/gram"],
  [spellings["u1-0863"], "ki/lo/me/tre"],
  [spellings["u1-0865"], "kin/der/gar/ten"],
  [spellings["u1-0866"], "kind/ness"],
  [spellings["u1-0868"], "ki/tchen"],
  [spellings["u1-0870"], "knife"],
  [spellings["u1-0873"], "know/ledge"],
  [spellings["u1-0879"], "lan/guage"],
  [spellings["u1-0885"], "laugh"],
  [spellings["u1-0887"], "law/yer"],
  [spellings["u1-0893"], "lec/ture"],
  [spellings["u1-0902"], "li/bra/rian"],
  [spellings["u1-0911"], "li/mit/ed"],
  [spellings["u1-0914"], "li/on"],
  [spellings["u1-0917"], "lis/ten"],
  [spellings["u1-0919"], "lit/tle"],
  [spellings["u1-0923"], "lo/ca/tion"],
  [spellings["u1-0926"], "lone/ly"],
  [spellings["u1-0935"], "love/ly"],
  [spellings["u1-0942"], "ma/chine"],
  [spellings["u1-0944"], "ma/ga/zine"],
  [spellings["u1-0954"], "ma/na/ger"],
  [spellings["u1-0963"], "ma/te/rial"],
  [spellings["u1-0966"], "May"],
  [spellings["u1-0967"], "may"],
  [spellings["u1-0974"], "medi/cine"],
  [spellings["u1-0987"], "mid/dle"],
  [spellings["u1-0996"], "mi/stake"],
  [spellings["u1-1013"], "mo/tor/cy/cle"],
  [spellings["u1-1019"], "Mr"],
  [spellings["u1-1020"], "Mrs"],
  [spellings["u1-1023"], "mu/se/um"],
  [spellings["u1-1024"], "mush/room"],
  [spellings["u1-1029"], "na/tion"],
  [spellings["u1-1030"], "na/tion/al"],
  [spellings["u1-1031"], "na/tio/na/li/ty"],
  [spellings["u1-1033"], "natu/ral"],
  [spellings["u1-1035"], "naugh/ty"],
  [spellings["u1-1037"], "near/by"],
  [spellings["u1-1042"], "neigh/bour/hood"],
  [spellings["u1-1043"], "nei/ther"],
  [spellings["u1-1050"], "news/pa/per"],
  [spellings["u1-1058"], "noo/dle"],
  [spellings["u1-1068"], "now/a/days"],
  [spellings["u1-1069"], "no/where"],
  [spellings["u1-1074"], "oc/cu/pa/tion"],
  [spellings["u1-1075"], "o/cean"],
  [spellings["u1-1076"], "o'/clock"],
  ["[o]’<cl>[o]<ck>", "o’/clock"],
  [spellings["u1-1083"], "of/fi/cial"],
  [spellings["u1-1084"], "of/ten"],
  [spellings["u1-1089"], "once"],
  [spellings["u1-1098"], "op/po/site"],
  [spellings["u1-1102"], "ord/ina/ry"],
  [spellings["u1-1103"], "or/ga/ni/za/tion"],
  [spellings["u1-1106"], "ought"],
  [spellings["u1-1110"], "out/side"],
  [spellings["u1-1115"], "Pa/ci/fic"],
  [spellings["u1-1139"], "P./E."],
  [spellings["u1-1189"], "p./m."],
  [spellings["u1-1222"], "pres/ent"],
  [spellings["u1-1277"], "read"],
  [spellings["u1-1288"], "re/cord"],
  [spellings["u1-1416"], "should"],
  [spellings["u1-1481"], "spe/cial"],
  [spellings["u1-1554"], "ta/ble"],
  [spellings["u1-1598"], "through/out"],
  [spellings["u1-1668"], "u/ni/ver/si/ty"],
  [spellings["u1-1694"], "vo/lun/teer"],
  [spellings["u1-1717"], "Wednes/day"],
  [spellings["u1-1778"], "year"],
  [spellings["u1-1784"], "ze/ro"],
  [spellings["u1-1785"], "zoo"],
  [spellings["u2-0001"], "a"],
  [spellings["u2-0122"], "kung/fu"],
  [spellings["u2-0141"], "Ms"],
  [spellings["u2-0169"], "ping/-pong"],
  [spellings["u2-0246"], "T/-shirt"],
  [spellings["u2-0264"], "X/-ray"],
  [spellings["u3-0128"], "ze/bra"],
  [spellings["g6a-0019"], "I/C/T"],
  [spellings["g6a-0032"], "su/per/-ex/ci/ted"],
  [spellings["g7a-0051"], "so/lar/cell"],
  [spellings["g8b-0058"], "Rd."]
];
for (const [spelling, expected] of cases) {
  const actual = buildSyllableGuide(spelling).syllables.map((part) => guideText(part).trim()).join("/");
  if (actual !== expected) errors.push(`${spelling}: ${actual} != ${expected}`);
}

const phraseCards = data.words.filter((word) => word.chapter === "u1p" || (word.kind === "phrase" && laterReviews.some(([id]) => id === word.chapter)));
if (phraseCards.length !== 347 + laterReviews.reduce((sum, [, , count]) => sum + count, 0)) errors.push("考纲词组数量不符");
for (const word of phraseCards) {
  const label = `${word.id} ${word.word}`;
  if (!word.reviewedUsage || word.kind !== "phrase" || spellings[word.id]) errors.push(`${label}: 应为校对过的整组朗读词卡`);
  if (/[㐀-鿿]|\s=\s|(?: ——)\s*$/.test(word.example)) errors.push(`${label}: 例句仍含翻译或排字残留`);
  if (word.exampleForm && !markExample(word.example, word).includes("<mark>")) errors.push(`${label}: 例句高亮词形不匹配`);
  const url = new URL(audioPath(word));
  const spoken = url.searchParams.get("text") ?? "";
  if (url.hostname !== "fanyi.baidu.com" || !/[A-Za-z]/.test(spoken) || /[㐀-鿿/()…]|\b(?:sb|sth)\.|\.{2,}/.test(spoken)) errors.push(`${label}: 整组朗读内容无效`);
  for (const item of word.phrases ?? []) if (!/[A-Za-z]/.test(phraseSpeechText(item))) errors.push(`${label}: 搭配缺少可朗读的英文`);
}

const reviewedAbbreviations = new Set(["g6a-0019", "g8a-0005", "g8a-0022", "g8a-0046", "g8a-0081", "g8a-0082", "g8b-0008", "g8b-0012", "g8b-0058"]);
for (const word of guided) {
  if ((word.phoneticSource === "abbreviation") !== reviewedAbbreviations.has(word.id)) errors.push(`${word.id}: 缩写读法来源不符`);
  if (word.audioWord && (word.id !== "g8b-0058" || new URL(audioPath(word)).searchParams.get("audio") !== "road")) errors.push(`${word.id}: 缩写的整词朗读不符`);
}

if (pilot.length !== 115 || pilot.length !== data.chapters[0].total) errors.push("A 篇词数不符");

const ranges = { u1: [116, 1785], u1p: [1, 347], u2: [1, 272], u3: [1, 128],
  g6a: [1, 39], g6b: [1, 60], g7a: [1, 66], g7b: [1, 81], g8a: [1, 85], g8b: [1, 77] };
const chapters = new Map(data.chapters.map((chapter) => [chapter.id, chapter]));
const bySource = new Map(Object.keys(ranges).map((source) => [source, []]));
const chapterCounts = new Map([["unit1-a", pilot.length]]);
const extras = data.words.filter((word) => word.chapter);
for (const word of extras) {
  const key = word.id.split("-")[0];
  const label = `${word.id} ${word.word}`;
  if (ids.has(word.id)) errors.push(`${label}: ID 重复`);
  ids.add(word.id);
  if (!bySource.has(key)) errors.push(`${label}: 来源分组错误`);
  else bySource.get(key).push(word.no);
  const expectedChapter = key === "u1" ? `unit1-${word.word[0]?.toLowerCase()}` : key;
  if (!chapters.has(word.chapter) || word.chapter !== expectedChapter) errors.push(`${label}: 章节错误`);
  chapterCounts.set(word.chapter, (chapterCounts.get(word.chapter) ?? 0) + 1);
  if (!/^[\p{L}(]/u.test(word.word) || !/[㐀-鿿]/.test(word.meaning) || !word.pos || !/[A-Za-z]/.test(word.example) || !/[㐀-鿿]/.test(word.exampleZh)) errors.push(`${label}: 基础字段无效`);
  if (!Number.isInteger(word.page) || word.page < 29 || word.page > 390) errors.push(`${label}: PDF 页码无效`);
  if (word.chapter.startsWith("g") && !/^U[1-6]$/.test(word.textbookUnit)) errors.push(`${label}: 教材单元标记缺失`);
  if (word.kind !== "phrase" && (!word.phonetic || /[?？0-9]/.test(word.phonetic))) errors.push(`${label}: 缺少可用音标或仍含 OCR 错字`);
}
for (const [key, [first, last]] of Object.entries(ranges)) {
  const found = bySource.get(key);
  if (found.length !== last - first + 1 || found.some((no, index) => no !== first + index)) errors.push(`${key}: 条目编号与原书不连续`);
}
for (const chapter of chapters.values()) if (chapterCounts.get(chapter.id) !== chapter.total) errors.push(`${chapter.id}: 词条数错误`);
for (const id of Object.keys(spellings)) if (!ids.has(id)) errors.push(`${id}: 不存在的拼读词条`);
for (const id of Object.keys(context.window.PHONICS_WORD_AUDIO)) if (!spellings[id]) errors.push(`${id}: 存在无标注的时间轴`);
if (data.words.length !== 2940 || chapters.size !== 34) errors.push("全书正文数量不符");
if (errors.length) {
  console.error(`校验失败，共 ${errors.length} 处：`);
  errors.forEach((error) => console.error(`- ${error}`));
  process.exit(1);
}
console.log(`校验通过：四单元 ${data.words.length} 个词条、${chapters.size} 个学习章节；${guided.length} 个拼读词、${phraseCards.length} 张已校对词组卡、${cases.length} 个规则样例。`);
