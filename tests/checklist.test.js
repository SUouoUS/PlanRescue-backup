import test from 'node:test';
import assert from 'node:assert/strict';
import {changeWork, progressOf, nextStep,unusedSteps} from '../src/services/checklist.js';
test('분할 작업은 한 건이며 체크 해제는 남은 시간과 원래 상태를 보존한다',()=>{
 const day='2026-12-03';
 const tasks=['scheduled','confirmed'].map((status,i)=>({id:'p'+i,groupId:'original',title:'과제',scheduledDate:day,status,remainingMinutes:20}));
 let data=changeWork({tasks},'p0',{add:['첫 단계','두 번째','첫단계']}).data;
 assert.equal(data.tasks[0].checklist.length,2);
 for(const item of data.tasks[0].checklist)data=changeWork(data,'p1',{id:item.id,done:true}).data;
 assert.equal(progressOf(data.tasks,day).label,'할 일 1개 중 1개 완료 · 100%');
 assert.deepEqual(unusedSteps(data.tasks[1],['첫 단계','다른 단계']),['다른 단계']);
 data=changeWork(data,'p0',{id:data.tasks[0].checklist[1].id,done:false}).data;
 assert.deepEqual(data.tasks.map(t=>t.status),['scheduled','confirmed']);
 assert.equal(nextStep(data.tasks[0]),'두 번째');
 assert.equal(data.tasks[1].remainingMinutes,20);
});
