import test from 'node:test';
import assert from 'node:assert/strict';
import { dayBreaks, moveBlock } from '../src/services/moveBlock.js';
import { plannerContext } from '../src/services/chatContext.js';
import { dayCapacity } from '../src/services/chatCapacity.js';
const date='2026-12-03', other='2026-12-04';
const task={id:'a',title:'수업',scheduledDate:date,startMinute:540,durationMinutes:60,status:'completed',fixed:true};
const data={tasks:[task],settings:{start:540,end:1200,breaks:[{start:720,end:780},{start:1080,end:1110}]}};
test('일정 이동은 시각만 바꾸고 겹치는 휴식과 마감을 지킨다',()=>{
  const block={type:'task',id:'a'};
  assert.deepEqual(moveBlock(data,date,block,660).data.tasks,[{...task,startMinute:660}]);
  assert.ok(moveBlock(data,date,block,690).error);
  const limited={...data,tasks:[{...task,deadlineAt:date+'T10:00'}]};
  assert.ok(moveBlock(limited,date,block,600).error);
});
test('휴식은 선택 날짜에만 옮겨지고 시간표와 상담에서 같은 구간을 차단한다',()=>{
  const block={type:'break',index:0};
  for(const start of [540,1080,1185]) assert.ok(moveBlock(data,date,block,start).error);
  const moved=moveBlock(data,date,block,780).data;
  assert.deepEqual(dayBreaks(moved.settings,other),data.settings.breaks);
  assert.deepEqual(dayBreaks(moved.settings,date)[0],{start:780,end:840});
  assert.ok(moveBlock(moved,date,{type:'task',id:'a'},780).error);
  const context=plannerContext(date,date,moved.tasks,moved.settings,{getItem:()=>null});
  assert.deepEqual(dayCapacity(date,[],context).gaps,[['10:00','13:00'],['14:00','18:00'],['18:30','20:00']]);
});
