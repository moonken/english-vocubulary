const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
let now=Date.parse('2026-12-14T04:00:00Z');class MockDate extends Date{constructor(...a){super(...(a.length?a:[now]));}}
const s={window:{TEXTBOOK_WORDS:[{id:'6a',units:[{rows:[]}]}],GRAMMAR_TOPICS:[{id:'z',level:'advanced',questions:[{answers:['ok']}]},...['a','b','c'].map(id=>({id,level:'basic',questions:[{answers:['ok']},{answers:['ok']}]}))]},document:{getElementById(){return {addEventListener(){}}}},Intl,Date:MockDate,structuredClone,localStorage:{getItem:()=>JSON.stringify({days:{'2026-12-13':{grammar:{id:'b',complete:true}}}}),setItem(){}}};
vm.createContext(s);
vm.runInContext(fs.readFileSync(new URL('../data-appendix.js', 'file://' + __filename),'utf8'),s);
vm.runInContext(fs.readFileSync(new URL('../study-today.js', 'file://' + __filename),'utf8').replace('  window.SHANGHAI_STUDY_TODAY={','  Object.assign(window,{today,grammarAnswer,data});\n  window.SHANGHAI_STUDY_TODAY={'),s);
const {today,grammarAnswer,data}=s.window;
let d=today(); assert.equal(d.grammar.id,'a');d.skipped.grammar=true;d.grammar.index=1; now+=86400000;d=today();assert.equal(d.grammar.id,'a');assert.equal(d.grammar.index,1);
d.unit='6a-1';grammarAnswer(d,'ok');grammarAnswer(d,'bad');assert.equal(d.grammar.complete,true);assert.equal(d.grammar.feedback,'');assert.equal(today().grammar.id,'a');
now+=86400000;d=today();assert.equal(d.grammar.id,'c');grammarAnswer(d,'ok');now+=86400000;d=today();assert.equal(d.grammar.id,'z');console.log('Legacy completion, skip/carry, unit change, same-day completion, basic then advanced passed.');
