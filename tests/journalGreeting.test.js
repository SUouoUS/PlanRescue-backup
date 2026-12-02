import test from 'node:test';
import assert from 'node:assert/strict';
import { greetingPeriod, makeGreeting } from '../src/services/journalGreeting.js';

const at = (day,hour,min=0) => new Date(2026,11,day,hour,min);
const tasks = [
  { scheduledDate:'2026-12-03', title:'발표 준비', status:'confirmed', startMinute:630 },
  { scheduledDate:'2026-12-03', title:'출석', status:'completed', startMinute:540 },
  { scheduledDate:'2026-12-04', title:'다른 날짜', status:'scheduled', startMinute:600 }
];
test('아침과 밤 접속 시간대를 구분한다',()=>{
  for (const [h,m,period] of [[5,59,null],[6,0,'morning'],[11,59,'morning'],[12,0,null],
    [20,59,null],[21,0,'evening'],[23,59,'evening'],[0,0,null]])
    assert.equal(greetingPeriod(at(3,h,m)),period);
});
test('오늘 일정과 미완료 일정에 맞춰 말을 건넨다',()=>{
  assert.match(makeGreeting(at(3,7),[]).message,/할 일을 체크해 볼까요/);
  const morning=makeGreeting(at(3,7),tasks);
  assert.match(morning.message,/오늘 할 일은 ‘출석’, ‘발표 준비’입니다/);
  const night=makeGreeting(at(3,21),tasks,morning.seen);
  assert.match(night.message,/발표 준비/);
  assert.doesNotMatch(night.message,/출석|다른 날짜/);
  assert.equal(makeGreeting(at(3,22),tasks,night.seen),null);
  assert.equal(makeGreeting(at(3,16),tasks),null);
});
test('일일 미션은 날짜마다, 주간 미션은 월요일이 시작되는 주마다 한 번 제공한다',()=>{
  const sunday=makeGreeting(at(6,7),[]);
  assert.equal(sunday.missions.length,2);
  assert.equal(makeGreeting(at(6,21),[],sunday.seen).missions.length,0);
  const monday=makeGreeting(at(7,8),[],sunday.seen);
  assert.equal(monday.missions.length,2);
  assert.equal(makeGreeting(at(8,8),[],monday.seen).missions.length,1);
});
