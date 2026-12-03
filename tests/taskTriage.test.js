import assert from 'node:assert/strict';
import test from 'node:test';
import { triageTurn } from '../src/services/taskTriage.js';

test('오늘 마감인 등록 일정을 활용하고 미정 소요시간을 유지한다', () => {
  const today='2026-12-03';
  const tasks=[{title:'자바 과제', scheduledDate:today, deadlineAt:today+'T18:00'}];
  const start=triageTurn('발표 준비, 자바 과제, 교수님 메일 해야 하는데 얼마나 걸릴지 모르겠어',null,[],tasks,today);
  assert.deepEqual(start.changes,[{title:'발표 준비'},{title:'교수님 메일'}]);
  assert.match(start.reply,/오늘 마감인 자바 과제/);
  const follow=triageTurn('그것도 모르겠어',start.state,[],tasks,today);
  assert.match(follow.reply,/5분.*과제 안내/);
  assert.deepEqual(follow.changes,[]);
});
