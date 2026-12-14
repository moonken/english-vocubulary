import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = {window:{}};
vm.runInNewContext(readFileSync(new URL("../grammar-data.js", import.meta.url),"utf8"),context);
const topics = context.window.GRAMMAR_TOPICS;
const normalize = value => value.normalize("NFKC").replace(/[‘’]/g,"'").trim().replace(/[.!?。！？]+$/u,"").trim().replace(/\s+/g," ").replace(/\s+([,;:])/g,"$1").toLowerCase();
const topicIds = new Set(), questionIds = new Set(), prompts = new Set(), counts = {basic:0, advanced:0};
const forms = new Set();
const content = s => assert.ok(typeof s === "string" && s.trim().length);
assert.ok(topics.length);
for (const t of topics) {
  assert.match(t.id,/^[a-z0-9-]+$/);
  assert.ok(!topicIds.has(t.id),t.id);
  topicIds.add(t.id);
  assert.ok(Object.hasOwn(counts,t.level),t.id);
  content(t.title);
  assert.ok(t.rules.length>=2,t.id);
  t.rules.forEach(content);
  assert.ok(t.examples.length>=2,t.id);
  t.examples.forEach(({en,zh})=>{content(en);content(zh);});
  assert.ok(t.questions.length>=3,t.id);
  for (const q of t.questions) {
    assert.ok(!questionIds.has(q.id),q.id);
    questionIds.add(q.id);
    assert.ok(["choice","fill","rewrite"].includes(q.type),q.id);
    forms.add(q.type);
    content(q.prompt); content(q.explanation);
    assert.ok(!prompts.has(q.prompt),q.id);
    prompts.add(q.prompt);
    assert.ok(q.answers.length>=1,q.id);
    q.answers.forEach(content);
    if (q.type==="choice") {
      assert.ok(q.options.length>=3,q.id);
      q.options.forEach(content);
      assert.equal(new Set(q.options.map(normalize)).size,q.options.length,q.id);
      assert.equal(q.options.filter(o=>q.answers.some(a=>a===o)).length,1,q.id);
    }
    counts[t.level]++;
  }
}
assert.ok(Object.values(counts).every(n=>n>=10));
assert.equal(forms.size,3);
console.log(`Grammar data OK: ${topics.length} topics; ${counts.basic} basic and ${counts.advanced} advanced questions.`);
