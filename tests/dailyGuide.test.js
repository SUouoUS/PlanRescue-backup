import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyBrief, recommend, completionFeedback } from '../src/services/dailyGuide.js';
import { recordRemaining } from '../src/services/dayPlan.js';
import { dayIntent } from '../src/services/dayIntent.js';
const day='2026-12-04', settings={start:540,end:1200,breaks:[]};
const classTask={id:'c',title:'수업',scheduledDate:day,startMinute:600,durationMinutes:60,fixed:true};
const report={id:'p',title:'발표',scheduledDate:day,startMinute:720,durationMinutes:20,deadlineAt:day+'T17:00'};
const original={id:'r',title:'참고문헌 정리',scheduledDate:'2026-12-03',startMinute:900,durationMinutes:45};
const intent=dayIntent('자료는 다 찾았고, 다음엔 논문 두 편의 결과 표 비교. 10분 남았어.');
const data=recordRemaining({tasks:[original,report,classTask],settings},original,Number(intent.minutes),intent.note).data;
const at=t=>new Date(day+'T'+t);
test('A: 남은 작업량과 메모가 브리핑에 포함되고 지난 수업은 제외된다',()=>{
  const brief=dailyBrief(data.tasks,settings,at('09:40'));
  for(const word of ['10:00','17:00','논문 두 편의 결과 표 비교'])assert.ok(brief.includes(word));
  assert.ok(!dailyBrief(data.tasks,settings,at('13:00')).includes('수업'));
  assert.equal(dailyBrief([],settings,at('09:40')),'');
});
test('B: 고정 수업까지 12분, 다른 후보, 휴식, 미정 소요시간',()=>{
  const pick=recommend(data.tasks,[],settings,20,at('09:48'));
  assert.equal(pick.id,'r');assert.match(pick.reply,/12분/);
  assert.ok(!recommend(data.tasks,[],settings,20,at('09:48'),['r']).id);
  const draft={id:'d',title:'발표 준비'};
  assert.match(recommend(data.tasks,[draft],settings,20,at('09:48'),['r']).reply,/5분만 시작/);
  assert.equal(draft.duration,undefined);
  assert.ok(!recommend(data.tasks,[],{...settings,breaks:[{start:590,end:610}]},20,at('09:48')).id);
});
test('C: 완료한 일 제외와 실마감에 근거한 한 줄 피드백',()=>{
  const done=data.tasks.map(t=>t.id==='r'?{...t,status:'completed'}:t);
  assert.equal(completionFeedback(data.tasks,done,day),'참고문헌 정리, 완료했어요.');
  assert.ok(!recommend(done,[],settings,20,at('09:48')).id);
  assert.equal(completionFeedback(done,done,day),'');
  assert.match(completionFeedback(done,done.map(t=>({...t,status:'completed'})),day),/모두 마쳤어요/);
});
