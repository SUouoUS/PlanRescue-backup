import assert from 'node:assert/strict';
import test from 'node:test';
import {commitChanges,dayIssues,gaps,planChange} from '../src/services/replan.js';
import {interpret,candidates,editedTask,answerQuery,requestDate} from '../src/services/agentIntent.js';
import {persist,restore} from '../src/services/storage.js';

const day='2026-12-03',settings={start:780,end:1020,breaks:[]};
const task=(id,title,start,fixed=false)=>({id,title,scheduledDate:day,startMinute:start,durationMinutes:60,
  fixed,priority:'normal',status:'confirmed',deadlineAt:null,color:'green'});
const meeting=task('a','회의',780), practice=task('b','발표 연습',840), lesson=task('c','수업',900,true);
test('A: 30분 연장만 저장한 뒤 30분 충돌을 발견하고 연습만 16시로 이동한다',()=>{
  const data={tasks:[meeting,practice,lesson],settings};
  const extended=editedTask(meeting,interpret('회의가 30분 더 걸려',day));
  const midway=commitChanges(data,[{before:meeting,after:extended}],true).data;
  assert.equal(midway.tasks.find(t=>t.id==='b').startMinute,840);
  const [issue]=dayIssues(day,midway.tasks,settings,new Date(day+'T13:30'));
  assert.match(issue.text,/30분 겹/);
  const plan=planChange(issue.task,issue.task,midway.tasks,settings,{repair:true,from:issue.from});
  assert.equal(plan.options[0].changes[0].after.startMinute,960);
  const changes=plan.options[0].changes, result=commitChanges(midway,changes);
  const storage={setItem(k,v){this.value=v},getItem(){return this.value}};
  assert.ok(persist(storage,result.data));
  assert.deepEqual(restore(storage,()=>[]).tasks.find(t=>t.id==='b'),{...practice,startMinute:960});
  assert.ok(commitChanges(result.data,changes).error);
});
test('B: 띄어쓰기·수업 표현 차이를 허용하며 동일 ID의 두 속성을 함께 바꾼다',()=>{
  const t=task('b','소프트웨어공학',540,true);
  const a=interpret('오늘 오전 9시 소프트웨어 공학 수업 시작 고정 풀고 완료해 줘',day);
  assert.deepEqual(candidates(a,[t,task('c','소프트웨어공학',600)]),[t]);
  const changes=planChange(t,editedTask(t,a),[t],settings).options[0].changes;
  assert.deepEqual(commitChanges({tasks:[t],settings},changes).data.tasks,[{...t,fixed:false,status:'completed'}]);
  assert.deepEqual(candidates({...a,id:'unknown'},[t]),[]);
});
test('C: 18시 마감까지 40분이면 20분 부족, 다음 날로 넘기지 않는다',()=>{
  const rules={start:960,end:1200,breaks:[]};
  const t={...task('new','새 과제',null),deadlineAt:day+'T18:00'};
  const fixed={...task('c','고정 수업',960,true),durationMinutes:80};
  const plan=planChange(null,t,[fixed],rules);
  assert.equal(plan.options.length,0);assert.match(plan.reason,/40분.*60분.*20분이 부족/);
});
test('등록된 루틴과 휴식을 제외한 빈 시간만 조회하고 현지 오늘과 선택일을 구분한다',()=>{
  const now=new Date(day+'T12:00'),selected='2027-01-10';
  assert.equal(requestDate('내일',selected,now),'2026-12-04');
  assert.equal(requestDate('이날',selected,now),selected);
  assert.match(answerQuery({kind:'free',date:day,minutes:60},[meeting],{...settings,breaks:[{start:840,end:900}]},now),/15:00–17:00/);
});
test('동시 변경된 원본이 있으면 묶음 전체를 저장하지 않는다',()=>{
  const changes=[{before:meeting,after:{...meeting,durationMinutes:90}},{before:practice,after:{...practice,startMinute:960}}];
  const data={tasks:[meeting,{...practice,status:'completed'},lesson],settings};
  assert.ok(commitChanges(data,changes).error);assert.equal(data.tasks[0].durationMinutes,60);
});
test('회의 연장 채팅은 오늘 이동과 다음 날 이동을 최대 2개만 제안하고 마감이 있으면 내일 안을 뺀다',()=>{
  const after={...meeting,durationMinutes:90};
  const plan=planChange(meeting,after,[meeting,practice,lesson],settings,{keepStart:true});
  assert.equal(plan.options.length,2);
  assert.equal(plan.options[0].changes[1].after.startMinute,960);
  assert.equal(plan.options[1].changes[1].after.scheduledDate,'2026-12-04');
  const limited=planChange(meeting,after,[meeting,{...practice,deadlineAt:day+'T17:00'},lesson],settings,{keepStart:true});
  assert.equal(limited.options.length,1);
});
test('D: 이동 경로를 시간 수정과 구분하고 다음 일정까지 남은 시간을 실제 시간표로 조회한다',()=>{
  const request=interpret('내일 오후 1시 대구대에서 동대구역까지 이동',day);
  assert.equal(request.kind,'travel');assert.equal(request.start,'13:00');assert.equal(request.minutes,undefined);
  const draft={...task('trip','대구대에서 동대구역까지 이동',780),durationMinutes:90};
  const plan=planChange(null,draft,[{...practice,fixed:true}],settings);
  assert.ok(plan.options.every(o=>o.changes.every(c=>c.after.id!=='b')));
});
test('확인한 종료와 미완료는 구분하고 마감 부족 초안은 일정 충돌보다 먼저 보여준다',()=>{
  const draft={id:'d',date:day,title:'마감',deadline:day+'T15:00',duration:60};
  const issues=dayIssues(day,[meeting,practice,lesson],settings,new Date(day+'T14:10'),[draft]);
  assert.equal(issues[0].draftId,'d');
  assert.match(issues[0].text,/60분이 부족/);
  assert.ok(issues.some(i=>i.type==='ended' && i.task.id==='a'));
  assert.equal(meeting.status,'confirmed');
});
