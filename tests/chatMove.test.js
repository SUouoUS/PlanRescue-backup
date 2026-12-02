import test from 'node:test';
import assert from 'node:assert/strict';
import { previewMove, applyReviewedMove, validMove } from '../src/services/chatMove.js';

const date='2026-12-03', next='2026-12-04';
const task={id:'a',title:'발표 준비',scheduledDate:date,startMinute:540,durationMinutes:60,status:'confirmed',priority:'high'};
const settings={start:540,end:1200,breaks:[{start:720,end:780}],breaksByDate:{[next]:[{start:780,end:840}]}};
const data={tasks:[task],settings};
const intent={taskId:'a',date:next,start:'15:00'};

test('다른 날로 이동할 때 승인 전에는 원본을 유지하고 승인하면 기존 일정만 갱신한다',()=>{
  const {move}=previewMove(intent,data.tasks,settings);
  assert.equal(task.startMinute,540);
  const result=applyReviewedMove(data,move);
  assert.deepEqual(result.data.tasks,[{...task,scheduledDate:next,startMinute:900}]);
});
test('이동 목적지의 휴식과 고정 초안을 고려해 가능한 시간을 찾는다',()=>{
  const drafts=[{id:'b',fixed:true,date:next,start:'14:00',duration:60}];
  const {move,reply}=previewMove({...intent,start:'13:30'},data.tasks,settings,drafts);
  assert.match(reply,/휴식/);
  assert.ok(move.start+60<=780 || move.start>=900);
});
test('고정 일정에는 임의 대안을 적용하지 않고 검토 후 생긴 충돌도 거절한다',()=>{
  const fixed={...task,fixed:true};
  assert.equal(previewMove({...intent,start:'13:15'},[fixed],settings).move,undefined);
  const {move}=previewMove(intent,data.tasks,settings);
  assert.ok(applyReviewedMove({...data,tasks:[{...task,startMinute:600}]},move).error);
  assert.ok(applyReviewedMove({...data,tasks:[task,{...task,id:'b',scheduledDate:next,startMinute:915}]},move).error);
  assert.ok(applyReviewedMove(data,move,[{id:'c',fixed:true,date:next,start:'15:30',duration:60}]).error);
});
test('존재하지 않는 원본·날짜·시간을 이동안으로 만들지 않는다',()=>{
  for(const update of [{taskId:'unknown'},{date:'2026-02-31'},{start:'24:30'}])
    assert.equal(validMove({...intent,...update},data.tasks),false);
});
