import test from 'node:test';
import assert from 'node:assert/strict';
import {applyDayPlan,buildDayPlan,recordRemaining,restPrompt,undoDayPlan} from '../src/services/dayPlan.js';
import {dayIntent,readCutoff} from '../src/services/dayIntent.js';
import {dayBreaks} from '../src/services/moveBlock.js';
import {validate} from '../src/services/planner.js';
import {restore} from '../src/services/storage.js';

const day='2026-12-03', tomorrow='2026-12-04', now=new Date(day+'T15:00');
const request={day,cutoff:1020,id:'example'};
const settings={start:540,end:1200,breaks:[]};
const row=(id,title,startMinute,durationMinutes,more={})=>({id,title,startMinute,durationMinutes,scheduledDate:day,
  status:'confirmed',fixed:false,color:'green',priority:'normal',...more});
const fixture=()=>({settings,tasks:[
  row('review','발표 검토',900,50,{priority:'high',deadlineAt:day+'T17:00'}),
  row('class','고정 수업',960,40,{fixed:true}),
  row('research','자료 조사',1030,40,{splittable:true,deadlineAt:tomorrow+'T18:00'}),
  ...[[540,60],[660,180],[900,300]].map(([start,length],i)=>row('busy'+i,'예약',start,length,{fixed:true,scheduledDate:tomorrow}))
]});
const reload=data=>restore({getItem:()=>JSON.stringify(data)},()=>assert.fail('restore'));
const sum=rows=>rows.reduce((s,t)=>s+t.durationMinutes,0);

test('15시 종료 요청은 80분과 90분을 비교하고 두 안 모두 실제 구간·마감을 지킨다',()=>{
  const data=fixture(), snapshot=structuredClone(data);
  const {capacity,workload,difference,options}=buildDayPlan(data,request,now);
  assert.deepEqual([capacity,workload,difference],[80,90,10]);
  assert.deepEqual(options.map(o=>o.spare),[0,30]);
  for(const [i,o] of options.entries()) {
    const research=o.rows.filter(t=>(t.groupId||t.id)==='research');
    assert.equal(sum(research),40);
    assert.equal(research.length,i?1:2);
    assert.equal(sum(research.filter(t=>t.scheduledDate===tomorrow)),i?40:10);
    assert.equal(sum(o.rows.filter(t=>(t.groupId||t.id)==='review')),50);
    const {data:changed}=applyDayPlan(data,request,o,now);
    assert.equal(changed.tasks.filter(t=>t.id==='class').length,1);
    for(const t of o.rows) assert.deepEqual(validate(t,changed.tasks,{...changed.settings,breaks:dayBreaks(changed.settings,t.scheduledDate)}),[]);
  }
  assert.deepEqual(data,snapshot);
});

test('통째로 내일 오후에 배치하고 재시작 후 한 번만 되돌리며 별도 수정은 유지한다',()=>{
  const data=fixture(), req={...request,noMorning:true,noSplit:['research']};
  const plan=buildDayPlan(data,req,now);
  assert.equal(plan.options.length,1);
  assert.deepEqual(plan.options[0].moved.map(t=>[t.id,t.startMinute,t.durationMinutes]),[['research',840,40]]);
  const saved=reload(applyDayPlan(data,req,plan.options[0],now).data);
  assert.equal(saved.settings.end,1200);
  assert.deepEqual(saved.settings.endByDate,{[day]:1020});
  assert.ok(applyDayPlan(saved,req,plan.options[0],now).error);
  saved.tasks=saved.tasks.map(t=>t.id==='busy0'?{...t,title:'다른 일정 직접 수정'}:t);
  const undone=undoDayPlan(saved).data;
  assert.deepEqual(undone.tasks.find(t=>t.id==='research'),data.tasks.find(t=>t.id==='research'));
  assert.equal(undone.tasks.find(t=>t.id==='busy0').title,'다른 일정 직접 수정');
  assert.ok(undoDayPlan(undone).error);
});

test('먼저 입력한 20분 남음을 10분씩 나눠 저장하고 되돌려도 진척은 보존한다',()=>{
  const original=row('work','문서 검토',1080,70,{deadlineAt:day+'T17:00'});
  const data=recordRemaining({settings,tasks:[original,row('fixed','수업',910,100,{fixed:true})]},original,20).data;
  const o=buildDayPlan(data,request,now).options[0];
  assert.deepEqual(o.rows.map(t=>[t.startMinute,t.durationMinutes,t.remainingMinutes]),[[900,10,10],[1010,10,10]]);
  const changed=applyDayPlan(data,request,o,now).data;
  assert.equal(sum(changed.tasks.filter(t=>t.groupId==='work')),20);
  const undone=undoDayPlan(reload(changed)).data;
  assert.deepEqual(undone.tasks.find(t=>t.id==='work'),{...original,remainingMinutes:20});
  assert.equal(undone.tasks.length,2);
});

test('연속 두 시간 휴식·일정 이동은 일괄 반영하고 거절한 구간은 새로고침에도 재알림하지 않는다',()=>{
  const data={settings,tasks:[row('a','발표 검토',900,60),row('b','조사',960,60)]};
  const notice=restPrompt(data.tasks,settings,day,900);
  assert.equal(notice.at,960);
  const declined=reload({...data,settings:{...settings,restAnswers:{[notice.key]:true}}});
  assert.equal(restPrompt(declined.tasks,declined.settings,day,900),null);
  const req={...request,rest:{start:960,end:970},restKey:notice.key};
  const plan=buildDayPlan(data,req,now);
  assert.equal(plan.difference,10);
  assert.ok(plan.options[0].moved.length);
  const saved=applyDayPlan(data,req,plan.options[0],now).data;
  assert.deepEqual(dayBreaks(saved.settings,day),[req.rest]);
  const restored=undoDayPlan(reload(saved)).data;
  assert.deepEqual(dayBreaks(restored.settings,day),[]);
  assert.deepEqual(restored.tasks.sort((a,b)=>a.id.localeCompare(b.id)),data.tasks);
});

test('지난 부분·완료 일정을 작업량에서 제외하고 시각·조건 변경 시 예전 안을 저장하지 않는다',()=>{
  const data={settings,tasks:[row('ongoing','검토',880,50),row('done','완료',970,20,{status:'completed'})]};
  const plan=buildDayPlan(data,request,now);
  assert.equal(plan.workload,30);
  assert.equal(plan.capacity,100);
  assert.ok(!plan.options[0].rows.some(t=>t.id==='done'));
  const changed={...data,tasks:[...data.tasks,row('other','새 고정',900,30,{fixed:true})]};
  assert.ok(applyDayPlan(changed,request,plan.options[0],now).error);
  assert.ok(applyDayPlan(data,request,plan.options[0],new Date(day+'T15:05')).error);
});

test('고정 수업이 종료 시각을 넘으면 질문 하나, 회의는 30분 두 칸에 넣지 않는다',()=>{
  const data={settings,tasks:[row('fixed','수업',1010,60,{fixed:true})]};
  assert.match(buildDayPlan(data,request,now).reply,/수업.*어느 쪽/);
  data.tasks=[row('meeting','회의',1080,60,{deadlineAt:day+'T17:00'}),row('class','수업',930,60,{fixed:true})];
  const plan=buildDayPlan(data,request,now);
  assert.equal(plan.capacity,60); assert.equal(plan.options.length,0);
});

test('수사·24시간제·모호한 오전/오후·복합 후속 조건을 해석한다',()=>{
  for(const text of ['오늘 5시에는 나가야 해','오늘은 다섯 시까지만 할래','오늘 17시에는 나가야 해']){
    assert.equal(readCutoff(dayIntent(text).cutoff,now,settings).cutoff,1020);
  }
  assert.equal(readCutoff('일곱 시',new Date(day+'T06:00'),{start:360,end:1320}).ambiguous,7);
  const change=dayIntent('조사는 한 번에 하고 싶고 내일 오전도 바빠',true);
  assert.ok(change.noSplit && change.noMorning);
  assert.equal(dayIntent('두 번째 안으로',true).choice,2);
});
test('직전 조사의 거절된 시간을 재사용하지 않고 다른 작업의 여유 시간은 유지한다',()=>{
  const data=fixture(), req={...request,noSplit:['research'],avoid:[{id:'research',date:tomorrow,start:600,end:640}]};
  const plan=buildDayPlan(data,req,now);
  assert.equal(dayIntent('그 시간은 싫어',true).kind,'rejectSlot');
  assert.equal(plan.capacity,80);
  assert.deepEqual(plan.options[0].moved.map(t=>[t.startMinute,t.durationMinutes]),[[840,40]]);
});

test('기존 일정이 조건을 만족하면 원래 시각을 유지하고 오늘 종료 시각만 저장한다',()=>{
  const data={settings,tasks:[row('work','검토',970,20)]};
  const plan=buildDayPlan(data,request,now);
  assert.equal(plan.options[0].changes.length,0);
  const saved=applyDayPlan(data,request,plan.options[0],now).data;
  assert.equal(saved.settings.endByDate[day],1020);
  assert.deepEqual(saved.tasks,data.tasks);
});
