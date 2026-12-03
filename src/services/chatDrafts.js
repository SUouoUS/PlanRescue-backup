import { clock } from '../utils/time.js';

export function isTodayReset(text) {
  const command = text.trim().replace(/\s+/g, '').replace(/[.!]+$/, '');
  return /^(?:오늘|금일)(?:의)?(?:전체|모든)?(?:일정|할일|시간표)(?:들)?(?:을|를)?(?:전부|모두|전체|다)?(?:초기화(?:해(?:줘|주세요|줄래)?|해주세요)?|비워(?:줘|주세요)?|(?:지워|없애)(?:줘|주세요)?|삭제(?:해(?:줘|주세요)?|해주세요)?)$/.test(command);
}

function sameDraft(a, b) {
  const titleKey = title => title.normalize('NFC').replace(/\s+/g, '').replace(/출결과제/g, '출석과제');
  if (titleKey(a.title) !== titleKey(b.title) || a.date !== b.date) return false;
  return ['start','duration','fixed','priority','description','deadline'].every(key =>
    a[key] == null || a[key] === '' || b[key] == null || b[key] === '' || a[key] === b[key]);
}

export function reconcileDrafts(drafts, tasks = []) {
  const result = [];
  for (const draft of drafts) {
    if (tasks.some(t => draft.start && draft.duration === t.durationMinutes &&
      draft.start === clock(t.startMinute) && sameDraft(draft, {title:t.title,date:t.scheduledDate,
        description:t.description,deadline:t.deadlineAt,priority:t.priority,fixed:t.fixed}))) continue;
    const existing = result.find(d => sameDraft(d, draft));
    if (existing) {
      for (const [key,value] of Object.entries(draft)) {
        if (key !== 'id' && value != null && value !== '') existing[key] = value;
      }
    } else result.push({ ...draft });
  }
  return result;
}

// Each turn edits only the fields the user supplied. Other drafts stay intact.
export function updateDrafts(previous, changes) {
  const next = [...previous];
  for (const change of changes) {
    const index = change.id ? next.findIndex(draft => draft.id === change.id) : -1;
    if (change.id && index < 0) continue;
    if (change.remove) {
      if (index >= 0) next.splice(index, 1);
      continue;
    }
    const draft = index >= 0 ? { ...next[index] } : { id: crypto.randomUUID() };
    for (const field of ['title', 'date', 'start', 'duration', 'description', 'fixed', 'deadline', 'priority']) {
      if (Object.hasOwn(change, field)) draft[field] = change[field];
    }
    if (!draft.title?.trim()) continue;
    if (index >= 0) next[index] = draft;
    else next.push(draft);
  }
  return reconcileDrafts(next);
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

export function validChanges(changes, drafts) {
  const ids = new Set(drafts.map(d => d.id));
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  return Array.isArray(changes) && changes.every(c => {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
    if ('id' in c && !ids.has(c.id)) return false;
    if ('remove' in c && typeof c.remove !== 'boolean') return false;
    if (c.remove) return ids.delete(c.id);
    if ((!c.id || 'title' in c) && (typeof c.title !== 'string' || !c.title.trim() || c.title.length > 100)) return false;
    return (!('date' in c) || validDate(c.date)) &&
      (!('duration' in c) || Number.isInteger(c.duration) && c.duration >= 1 && c.duration <= 1080) &&
      (!('start' in c) || c.start === '' || typeof c.start === 'string' && time.test(c.start) && c.start >= '06:00') &&
      (!('deadline' in c) || c.deadline === '' || typeof c.deadline === 'string' && c.deadline.length === 16 &&
        validDate(c.deadline.slice(0, 10)) && c.deadline[10] === 'T' && time.test(c.deadline.slice(11))) &&
      (!('description' in c) || typeof c.description === 'string') &&
      (!('fixed' in c) || typeof c.fixed === 'boolean') &&
      (!('priority' in c) || ['normal','low','high'].includes(c.priority));
  });
}

export const chatTool = {
  name: 'reply_with_drafts',
  description: '일정 상담 답변과 이번 사용자 발언에서 명시한 일정별 변경 사항을 전달한다.',
  input_schema: {
    type: 'object', required: ['reply', 'changes'],
    properties: {
      reply: { type: 'string' },
      action: {type:'object',required:['kind','date'],properties:{
        kind:{type:'string',enum:['remaining','free','edit','delete','extend','shift','delay','travel','dayCutoff','progress','reviseDay','chooseDay','rejectSlot']},
        cutoff:{type:'string',description:'사용자가 말한 종료 시각. 오전·오후가 모호하면 원문 유지'}, noMorning:{type:'boolean'}, noSplit:{type:'boolean'}, choice:{type:'integer',minimum:1,maximum:2},
        date:{type:'string',format:'date',description:'원본 일정 또는 조회 날짜'},
        id:{type:'string',description:'context.tasks에서 식별한 기존 일정 ID'},
        title:{type:'string',description:'원본 제목 또는 이동 경로'},at:{type:'string',description:'원래 시작 HH:mm'},
        start:{type:'string',description:'이동 경로의 출발 HH:mm'},minutes:{type:'integer',minimum:1,maximum:1080},
        patch:{type:'object',additionalProperties:false,properties:{title:{type:'string'},start:{type:'string'},scheduledDate:{type:'string',format:'date'},
          durationMinutes:{type:'integer',minimum:1,maximum:1080},fixed:{type:'boolean'},status:{enum:['scheduled','confirmed','completed']},
          priority:{enum:['normal','high','low']},description:{type:'string'},deadlineAt:{type:['string','null']}}}
      }},
      split: {type:'object',additionalProperties:false,required:['draftId'],
        description:'기존 미적용 초안 한 건을 사용자가 여러 날이나 빈 시간에 나눠 달라고 요청한 경우',
        properties:{draftId:{type:'string'},dailyLimit:{type:'integer',minimum:1,maximum:1080,description:'사용자가 명시한 하루 최대 분 수'}}},
      move: {
        type: 'object', additionalProperties: false, required: ['taskId','date','start'],
        description: '사용자가 이미 등록된 일정 한 건의 이동을 요청했고 대상과 목적지가 명확할 때만 작성한다.',
        properties: { taskId: { type: 'string' }, date: { type: 'string', format: 'date' },
          start: { type: 'string', description: '사용자가 요청한 현지 시작 시각 HH:mm' } }
      },
      planDate: { type: 'string', format: 'date', description: '해당 날짜의 배치·재배치·소요시간을 논의할 때 제공한다.' },
      timingQuestion: { type: 'string', description: '배치에 필요한 이동·식사·휴식 조건이 알려지지 않았을 때 가장 중요한 질문 한 문장. 이미 답한 내용은 묻지 않는다.' },
      changes: { type: 'array', items: {
        type: 'object', additionalProperties: false,
        properties: {
          id: { type: 'string', description: '기존 초안을 수정하거나 취소할 때만 해당 id를 복사한다.' },
          remove: { type: 'boolean', description: '사용자가 해당 일정을 명시적으로 취소한 경우만 true.' },
          title: { type: 'string' },
          date: { type: 'string', format: 'date' },
          startEvidence: { type: 'string', description: '사용자가 직접 정한 시작 시각이라면 해당 발언에서 시각 표현을 그대로 복사한다.' },
          start: { type: 'string', description: '명시된 시작 시각 HH:mm' },
          durationEvidence: { type: 'string', description: '소요시간을 입력하거나 정정할 때 이번 사용자 발언에서 수량과 단위를 함께 그대로 복사한다(예: 한 시간 반, 90분). 종료 시각 정정은 전체 시각 표현을 복사한다.' },
          duration: { type: 'integer', minimum: 1, maximum: 1080, description: '소요시간(분)' },
          fixed: { type: 'boolean' },
          priority: { type: 'string', enum: ['low', 'normal', 'high'] },
          deadline: { type: 'string', description: '마감 YYYY-MM-DDTHH:mm' },
          description: { type: 'string', description: '저녁, 수업 후 등 정확한 시각으로 환산할 수 없는 조건과 메모' }
        }
      }}
    }
  }
};
