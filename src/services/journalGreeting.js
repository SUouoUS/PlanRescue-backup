import { dateKey } from '../utils/time.js';

const daily = ['일찍 일어나기', '아침 일찍 햇빛 보기', '하루 계획하기', '스트레칭 하기', '이부자리 정리하기', '5분 일기 쓰기', '10분 독서', '찬물 샤워', '깊은 대화 나누기'];
const weekly = ['영상일기 남기기', '작은 성과 축하하기', '목표 상기하기', '내 공간 청소', '친구에게 전화하기', '새로운 활동 해보기', '한 주 계획하기', '밤에 폰 멀리하기', '식단 준비하기'];

export function greetingPeriod(now) {
  const hour = now.getHours();
  return hour >= 21 ? 'evening' : hour >= 6 && hour < 12 ? 'morning' : null;
}

export function makeGreeting(now, tasks, seen = {}) {
  const period = greetingPeriod(now);
  const date = dateKey(now);
  const slot = date + '/' + period;
  if (!period || seen.slot === slot) return null;
  const today = tasks.filter(t => t.scheduledDate === date).sort((a,b) => a.startMinute-b.startMinute);
  const remaining = today.filter(t => t.status !== 'completed');
  const names = items => items.map(t => '‘' + t.title + '’').join(', ');
  let message;
  if (period === 'morning') {
    message = today.length ? '좋은 아침이에요. 오늘 할 일은 ' + names(today) + '입니다. 하나씩 천천히 해봐요.'
      : '좋은 아침이에요. 할 일을 체크해 볼까요?';
  } else if (remaining.length) {
    message = '오늘도 수고했어요. 아직 완료 표시가 없는 일은 ' + names(remaining) + '예요. 이미 마친 일이 있는지 확인해 볼까요?';
  } else {
    message = today.length ? '오늘 할 일을 모두 마쳤네요. 이제 편안하게 쉬어요.' : '오늘 하루도 수고했어요. 마음 편히 하루를 마무리해요.';
  }
  const dayNumber = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  const week = Math.floor((dayNumber + 3) / 7); // Monday starts a new week.
  const missions = [];
  if (seen.date !== date) missions.push('오늘의 작은 미션 · ' + daily[dayNumber % daily.length]);
  if (seen.week !== week) missions.push('이번 주 작은 미션 · ' + weekly[week % weekly.length]);
  return { message, missions, seen: { slot, date, week } };
}
