import test from 'node:test';
import assert from 'node:assert/strict';
import {previewSplit,applySplitPlan} from '../src/services/chatSplit.js';
const now=new Date('2026-12-03T09:01:00');
const source={id:'a',title:'출석 과제',date:'2026-12-03',duration:360,priority:'high'};
const settings={start:540,end:840,breaks:[{start:720,end:780}],
  breaksByDate:{'2026-12-04':[{start:660,end:720}]}};
const tasks=[{id:'t',scheduledDate:source.date,startMinute:570,durationMinutes:60}];
const fixed={id:'p',date:source.date,fixed:true,start:'10:30',duration:30};
const drafts=[source,fixed];
const preview=()=>previewSplit(source,tasks,settings,drafts,120,now);

test('6시간을 날짜별 한도 안에서 배분하고 과거·기존 일정·고정 초안·날짜별 휴식을 피한다',()=>{
  const {split}=preview();
  assert.equal(split.parts.reduce((sum,p)=>sum+p.minutes,0),360);
  assert.deepEqual(split.parts.filter(p=>p.date===source.date),[
    {date:source.date,start:555,minutes:15},{date:source.date,start:660,minutes:60},{date:source.date,start:780,minutes:45}]);
  const result=applySplitPlan({tasks,settings},split,drafts,now);
  assert.ok(result.data.tasks.slice(1).every(t=>t.priority==='high'&&t.status==='confirmed'));
  assert.ok(applySplitPlan(result.data,split,drafts,now).error);
});
test('마감까지 시간이 부족하면 일부 조각만 저장하지 않는다',()=>{
  const result=previewSplit({...source,deadline:'2026-12-03T13:00'},tasks,settings,drafts,120,now);
  assert.equal(result.split,undefined);
  assert.match(result.reply,/부족/);
});
test('검토 후 마지막 조각에 충돌이 생기면 전체 적용을 취소한다',()=>{
  const {split}=preview(), last=split.parts.at(-1);
  const occupied=[...tasks,{id:'new',scheduledDate:last.date,startMinute:last.start,durationMinutes:10}];
  assert.ok(applySplitPlan({tasks:occupied,settings},split,drafts,now).error);
  assert.equal(occupied.length,2);
  assert.ok(applySplitPlan({tasks,settings},split,[{...source,duration:90}],now).error);
});
test('시작일의 희망 시간과 분 단위 마감을 지키며 전체 분 수를 유지한다',()=>{
  const draft={...source,start:'13:05',duration:55,deadline:source.date+'T14:00'};
  assert.deepEqual(previewSplit(draft,tasks,settings,drafts,120,now).split.parts,[{date:source.date,start:785,minutes:55}]);
});
