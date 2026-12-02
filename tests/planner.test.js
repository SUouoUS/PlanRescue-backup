import test from 'node:test';import assert from 'node:assert/strict';import{validate,propose,defaults}from'../src/services/planner.js';import{restore,persist,KEY}from'../src/services/storage.js';
const t=(p={})=>({id:'new',title:'과제',scheduledDate:'2026-11-17',startMinute:600,durationMinutes:60,deadlineAt:null,fixed:false,priority:'high',...p});const existing=t({id:'old',startMinute:540});
test('기존 일정 종료 시각에 시작하면 허용',()=>assert.deepEqual(validate(t(),[existing]),[]));
test('1분 겹치면 거절',()=>assert.ok(validate(t({startMinute:599}),[existing]).some(e=>e.includes('겹쳐'))));
test('종료가 마감과 같으면 허용',()=>assert.deepEqual(validate(t({deadlineAt:'2026-11-17T11:00'}),[]),[]));
test('마감을 1분 넘으면 거절',()=>assert.ok(validate(t({deadlineAt:'2026-11-17T10:59'}),[]).some(e=>e.includes('마감'))));
test('고정 시작 시간 이동 금지',()=>assert.equal(propose(t({fixed:true,startMinute:570}),[existing]).task,null));
test('작업 가능 시간 준수',()=>assert.ok(validate(t({startMinute:480}),[]).length));
test('휴식 구간 준수',()=>assert.ok(validate(t({startMinute:720}),[]).some(e=>e.includes('휴식'))));
test('빈 시간이 없으면 미배치',()=>assert.equal(propose(t({durationMinutes:1080,startMinute:null}),[]).task,null));
test('날짜가 다르면 충돌 없음',()=>assert.deepEqual(validate(t(),[t({id:'other',scheduledDate:'2026-11-18'})]),[]));
test('가까운 후보가 동률이면 이른 시간',()=>assert.equal(propose(t({startMinute:630,durationMinutes:30}),[t({id:'old',startMinute:630,durationMinutes:30})]).task.startMinute,600));
test('시작 미지정이면 가장 이른 후보',()=>assert.equal(propose(t({startMinute:null}),[]).task.startMinute,540));
test('24시는 시작 불가',()=>assert.equal(propose(t({startMinute:1440}),[]).task,null));
test('취소한 제안은 저장되지 않음',()=>{const m=new Map();const storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};persist(storage,{tasks:[existing],settings:defaults});const before=m.get(KEY);propose(t(),[existing]);assert.equal(m.get(KEY),before);assert.equal(restore(storage,()=>[]).tasks.length,1)});
test('손상된 JSON도 복구',()=>assert.deepEqual(restore({getItem:()=>'{broken'},()=>[]).tasks,[]));
test('잘못된 레코드는 제외',()=>assert.deepEqual(restore({getItem:()=>JSON.stringify({tasks:[null,{title:'bad'}]})},()=>[]).tasks,[]));

test('잘못된 필드 타입도 안전하게 복구',()=>assert.deepEqual(restore({getItem:()=>JSON.stringify({tasks:[t({title:3}),t({description:{bad:true}})]})},()=>[]).tasks,[]));
