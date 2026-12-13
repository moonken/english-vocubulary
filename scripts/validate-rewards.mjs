// 运行 node scripts/validate-rewards.mjs。只在内存中模拟本地学习记录。
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
const prefix = "shanghai-vocab:v1:";
const oldProgress = JSON.stringify({ a001: { box: 3, seen: 5, due: "2026-12-13" } });
const storage = new Map([[prefix + "progress", oldProgress]]);
const localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value)
};

function loadQuiz(day, dueIds = [], retry = false) {
  const context = vm.createContext({
    window: { SHANGHAI_VOCAB: { chapters: [], words: [] } },
    localStorage, day, dueIds, retry
  });
  vm.runInContext(code, context);
  return vm.runInContext(`
    dateKey = () => day;
    session = { dueIds: new Set(dueIds) };
    quiz = { retry };
    ({ recordQuizReward, readRewards, state })
  `, context);
}

const day = "2026-12-13";
const first = loadQuiz(day, ["a001", "a002"]);
assert.equal(first.state.progress.a001.seen, 5);
assert.equal(first.readRewards().total, 0);
assert.equal(first.recordQuizReward("a001", true).points, 3);
assert.equal(first.recordQuizReward("a002", false).points, 0);
assert.equal(first.recordQuizReward("a003", false).points, 0);
assert.equal(first.recordQuizReward("a004", true).points, 2);

// 一个错词进入下一模拟日，另一个在刷新后重试。复习资格按首次作答计算。
const retry = loadQuiz(day, ["a003"], true);
assert.equal(retry.recordQuizReward("a002", true).points, 2);
assert.equal(retry.recordQuizReward("a003", false).points, 0);
assert.equal(retry.recordQuizReward("a003", true).points, 1);
assert.equal(retry.recordQuizReward("a001", true).points, 0);
assert.equal(retry.recordQuizReward("a004", false).points, 0);
assert.equal(retry.recordQuizReward("a004", true).points, 0);
assert.equal(retry.readRewards().total, 8);

const later = loadQuiz("2026-12-17", ["a003"]);
assert.equal(later.readRewards().total, 8);
assert.equal(Object.keys(later.readRewards().words).length, 0);
assert.equal(later.recordQuizReward("a003", true).points, 3);
assert.equal(later.readRewards().total, 11);
assert.equal(storage.get(prefix + "progress"), oldProgress);
assert.equal(storage.size, 2);
console.log("积分校验通过：首次答对、到期复习、错词重试、同日去重、跨日保留、旧进度兼容。");
