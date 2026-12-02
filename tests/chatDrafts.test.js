import assert from 'node:assert/strict';
import test from 'node:test';
import { Readable } from 'node:stream';
import { plannerContext } from '../src/services/chatContext.js';
import { isTodayReset, reconcileDrafts, validChanges } from '../src/services/chatDrafts.js';
import config from '../vite.config.js';
import { chatTool, updateDrafts } from '../src/services/chatDrafts.js';

test('수업·프로그램·과제의 조건을 개별 보존하고 “몰라”로 새 일정을 만들지 않는다', async t => {
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(request.tool_choice.name, chatTool.name);
    assert.equal(JSON.parse(request.messages.at(-1).content).today, '2026-12-02');
    return { ok: true, json: async () => ({ content: [{
      type: 'tool_use', name: chatTool.name, input: { reply: '내일 일정을 정리했어요.', changes: [
        { title: '수업', date: '2026-12-03', start: '09:00', duration: 120, fixed: true },
        { title: '취업 프로그램', date: '2026-12-03', start: '14:00', duration: 60 },
        { title: '과제', date: '2026-12-03', duration: 90, description: '저녁에' }
      ] }
    }] }) };
  });
  const oldKey = process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_API_KEY = 'mock';
  let handler;
  try {
    config({ mode: 'test' }).plugins[0].configureServer({ middlewares: { use: (_, fn) => { handler = fn; } } });
  } finally {
    if (oldKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = oldKey;
  }
  async function turn(content, drafts) {
    const req = Readable.from([Buffer.from(JSON.stringify({
      messages: [{ role: 'user', content }], today: '2026-12-02', drafts
    }))]);
    Object.assign(req, { method: 'POST', headers: {}, socket: { remoteAddress: '127.0.0.1' } });
    let result;
    await handler(req, { writeHead: status => assert.equal(status, 200), end: body => { result = JSON.parse(body); } });
    return result;
  }
  const first = await turn('내일 수업하고 취업 프로그램 다녀와서 저녁에 과제해야 해.', []);
  const drafts = updateDrafts([], first.changes);
  const edited = updateDrafts(drafts, [{ id: drafts[1].id, start: '15:00' }]);
  assert.deepEqual(edited[1], { ...drafts[1], start: '15:00' });
  const last = await turn('몰라', edited);
  assert.doesNotMatch(last.reply, /[?？]/);
  assert.deepEqual(updateDrafts(edited, last.changes), edited);
  assert.equal(globalThis.fetch.mock.callCount(), 1);
  assert.deepEqual(edited.map(d => [d.title, d.start, d.duration]), [
    ['수업', '09:00', 120], ['취업 프로그램', '15:00', 60], ['과제', undefined, 90]
  ]);
});

test('상담 범위에 있는 일정과 월간 메모, 선택일 목표만 제공한다', () => {
  const tasks = ['2026-12-02','2026-12-18','2026-12-25'].map(date => ({
    title: '수업', scheduledDate: date, startMinute: 540, durationMinutes: 60, description: '개인 메모'
  }));
  const storage = {getItem: key => key.endsWith('month')
    ? JSON.stringify([{title:'시험 기간', start:'2026-12-17', end:'2026-12-20'}]) : '과제 마무리'};
  const context = plannerContext('2026-12-18','2026-12-02',tasks,{start:540,end:1260,breaks:[]},storage);
  assert.deepEqual(context.tasks.map(t => t.date), ['2026-12-02','2026-12-18']);
  assert.equal(context.tasks[0].end, '10:00');
  assert.equal(context.tasks[0].description, undefined);
  assert.equal(context.journal[0].title, '시험 기간');
  assert.equal(context.goal, '과제 마무리');
});

test('초안 변경 전체를 검증하고 잘못된 삭제·날짜·시간을 거부한다', () => {
  const drafts = [{id:'a',title:'수업'}];
  for (const change of [{id:'x',remove:true},{id:'a',remove:'false'},{id:'a',date:'2026-02-30'},
    {title:'과제',start:'28:10'}, {id:'a',fixed:'no'}, {id:'a',priority:'x'}]) {
    assert.equal(validChanges([{title:'발표'},change],drafts), false);
  }
  assert.equal(validChanges([{id:'a',priority:'high',start:'06:15',fixed:false}],drafts),true);
  assert.equal(validChanges([{id:'a',remove:true}],drafts),true);
});

test('오늘 초기화는 명확한 단독 명령에만 반응한다', () => {
  for (const text of ['오늘 할 일 초기화', '오늘 일정 다 지워줘', '오늘 시간표를 비워 주세요.'])
    assert.equal(isTodayReset(text),true);
  for (const text of ['오늘 할 일 초기화하지 마', '오늘 일정 초기화하면 어떻게 돼?', '내일 일정 초기화', '오늘 수업만 지워줘'])
    assert.equal(isTodayReset(text),false);
});
test('같은 날짜의 출결·출석 과제를 복구와 추가 시 병합하고 다른 시간대는 보존한다', () => {
  const a={id:'a',title:'출석 과제',date:'2026-12-03',duration:60,start:'19:30'};
  const b={...a,id:'b',title:'출결과제',description:'자료 확인'};
  const c={...a,id:'c',start:'10:00'};
  assert.deepEqual(reconcileDrafts([a,b,c]).map(d=>d.id),['a','c']);
  const next=updateDrafts([a],[{title:b.title,date:b.date,start:b.start,duration:b.duration}]);
  assert.equal(next.length,1);
  assert.equal(next[0].id,'a');
  assert.deepEqual(reconcileDrafts([a,b,c],[{title:a.title,scheduledDate:a.date,startMinute:1170,durationMinutes:60}]),[c]);
});

