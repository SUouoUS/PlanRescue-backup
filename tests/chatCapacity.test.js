import test from 'node:test';
import assert from 'node:assert/strict';
import { checkedChatReply, dayCapacity, sharedAssignmentCorrection } from '../src/services/chatCapacity.js';
import { updateDrafts } from '../src/services/chatDrafts.js';

const date = '2026-12-03';
const context = { today:'2026-12-02', selectedDate:date, through:date, tasks:[],
  workingHours:['09:00','21:00'], breaks:[['12:00','13:00'],['18:00','18:30']] };
const drafts = [
  { id:'class',title:'임베디드 시스템 수업',date,start:'09:00',duration:210,fixed:true },
  { id:'program',title:'취업 프로그램',date,start:'14:00',duration:180,fixed:true },
  { id:'code',title:'컴퓨터 프로그래밍 기초 과제',date,duration:60 },
  { id:'attendance',title:'출석 과제',date,duration:60 }
];
test('수업과 점심의 겹침을 한 번만 빼고 빈 시간의 상한을 구한다', () => {
  assert.deepEqual(dayCapacity(date,drafts,context), {date,demand:120,available:270,
    gaps:[['13:00','14:00'],['17:00','18:00'],['18:30','21:00']]});
  assert.equal(dayCapacity(date,drafts,{...context,incomplete:true}),null);
});
test('실제 정정 문장에서 잘못된 1시간 답변을 걸러내고 6시간씩 총 12시간으로 검토한다', () => {
  const result = checkedChatReply({reply:'두 과제 모두 1시간씩 넣었어요.',
    changes:[{id:'attendance',duration:30},{id:'code',duration:60}]},
    '아니 출석과제랑 그냥 과제 6시간씩 소요된다니까? 왜 30분이야?',drafts,context);
  assert.deepEqual(updateDrafts(drafts,result.changes).slice(2).map(d=>d.duration),[360,360]);
  assert.match(result.reply,/각각 6시간/);
  assert.match(result.reply,/12시간/);
  assert.match(result.reply,/최대 4시간 30분/);
});
test('이동시간 질문에서 과제를 줄이거나 프로그램 직후로 배치하지 않는다', () => {
  const question='프로그램이 끝난 뒤 귀가하는 데 얼마나 걸려요?';
  const result=checkedChatReply({reply:'17시에 넣었어요.',planDate:date,timingQuestion:question,
    changes:[{id:'code',start:'17:00',duration:30}]},'프로그램 끝나자마자 어떻게 해?',drafts,context);
  assert.equal(result.reply,question);
  assert.deepEqual(updateDrafts(drafts,result.changes),drafts);
});
test('점심과 겹치는 자동 배치안을 초안에 남기지 않는다', () => {
  const result=checkedChatReply({reply:'12시 반부터 하면 돼요.',planDate:date,
    changes:[{id:'code',start:'12:30'}]},'과제를 다시 배치해줘',drafts,context);
  assert.equal(updateDrafts(drafts,result.changes)[2].start,undefined);
  assert.doesNotMatch(result.reply,/12시 반/);
});
test('모호한 한 시간이나 부정된 시간은 두 과제에 일괄 적용하지 않는다', () => {
  for (const msg of ['음 1시간 정도','두 과제 6시간씩 말고 2시간씩 잡아줘','출석 과제만 6시간씩 잡아줘'])
    assert.equal(sharedAssignmentCorrection(msg,drafts),null);
});
test('단일 소요시간 응답을 여러 일정에 복제하기 전에 합계인지 확인한다', () => {
  const result = checkedChatReply({reply:'각각 한 시간으로 했어요.',
    changes:[{id:'code',duration:60},{id:'attendance',duration:60}]},'음 1시간정도',drafts,context);
  assert.match(result.reply,/모두 합친/);
  assert.ok(result.changes.every(c => !('duration' in c)));
});


test('한 과제의 시간 정정이 숫자·한글 표현 모두 실제 초안에 반영된다', () => {
  for (const [quote, expected] of [['90분',90],['한 시간 반',90],['2시간 15분',135],['1.5시간',90]]) {
    const result = checkedChatReply({reply:'30분으로 줄였어요.',changes:[
      {id:'code',duration:30,durationEvidence:quote}
    ]}, '프로그래밍 과제는 '+quote+' 걸려', drafts,context);
    assert.equal(updateDrafts(drafts,result.changes)[2].duration,expected);
    assert.doesNotMatch(result.reply,/30분으로 줄였/);
  }
});
test('종료 시각 정정은 단순 분 단위 소요시간으로 해석하지 않는다', () => {
  const result = checkedChatReply({reply:'수업 종료 시각을 정정했어요.',changes:[
    {id:'class',duration:225,durationEvidence:'12시 45분'}
  ]}, '수업이 12시 45분까지야', drafts,context);
  assert.equal(updateDrafts(drafts,result.changes)[0].duration,225);
});
test('총 여유가 충분해도 연속된 세 시간 블록이 없으면 알린다', () => {
  const result=checkedChatReply({reply:'충분해요.',planDate:date,changes:[]},'언제 할 수 있어?',
    drafts.map(d=>d.id==='code'?{...d,duration:180}:d),context);
  assert.match(result.reply,/연속 3시간/);
  assert.match(result.reply,/2시간 30분/);
});
test('마감과 같은 종료 시각을 허용하고 마감 이후의 자동 배치는 제외한다', () => {
  const list=drafts.map(d=>d.id==='code'?{...d,deadline:date+'T14:00'}:d);
  const suggest=start=>checkedChatReply({reply:'제안했어요.',changes:[{id:'code',start}]},'시간 잡아 줘',list,context);
  assert.equal(suggest('13:00').changes[0].start,'13:00');
  assert.equal(suggest('17:00').changes[0].start,undefined);
  const tight=list.map(d=>d.id==='code'?{...d,deadline:date+'T13:30'}:d);
  assert.match(checkedChatReply({reply:'가능해요.',planDate:date,changes:[]},'마감 전 가능해?',tight,context).reply,/마감 전 가장 긴 빈 시간은 30분/);
});
