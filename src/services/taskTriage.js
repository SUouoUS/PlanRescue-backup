const unsure = /모르겠|감이\s*안|감이\s*없|막막|너무\s*많/;
const compact = text => text.replace(/\s+/g, '');

function titlesFrom(text) {
  return text.replace(/(?:해야\s*(?:하는데|해|돼)|할\s*(?:게|일이)\s*너무|시간도?\s*없|얼마나\s*걸|소요\s*시간).*/u,'')
    .split(/[,，、\n]|\s+그리고\s+/u).map(s => s.trim()).filter(s => s && !unsure.test(s) && !/^할\s*일/.test(s));
}

function firstStep(title) {
  if (/메일|이메일/.test(title)) return (title.includes('교수') ? '교수님께 전달할 내용을 한 줄 적어볼까요?' : '메일로 전달할 내용을 한 줄 적어볼까요?');
  if (/발표/.test(title)) return '발표의 핵심을 한 문장으로 적어볼까요?';
  if (/과제/.test(title)) return '과제 안내를 열고 첫 번째 요구사항만 읽어볼까요?';
  return '‘' + title + '’에 필요한 자료 하나만 열어볼까요?';
}

export function triageTurn(input, state, drafts, tasks, today) {
  const active = [...drafts, ...tasks.filter(t=>t.status !== 'completed' && (t.scheduledDate >= today || t.deadlineAt?.slice(0,10) >= today))];
  const known = title => active.find(t=>compact(t.title) === compact(title));
  const due = title => (known(title)?.deadlineAt || known(title)?.deadline || '').slice(0,10);
  if (state?.titles.length) {
    const chosen = state.titles.find(title => title.split(/\s+/).some(word=>word.length>=2 && input.includes(word)));
    if (unsure.test(input) || (chosen && /오늘|먼저|마감|급해/.test(input))) {
      const title = chosen || state.focus || state.titles.find(t=>due(t)===today) || state.titles[0];
      const reply = unsure.test(input) ? '5분만 시작해 봐요. ' + firstStep(title) : '그럼 '+title+'부터 시작해요. '+firstStep(title);
      return { state:{...state,focus:title}, changes:[],reply };
    }
  }
  if (!(state?.waiting || (unsure.test(input) && /할\s*일|걸릴|시간|과제|준비/.test(input)))) return null;
  const named = titlesFrom(input);
  const titles = [...new Set(named.length ? named : active.filter(t=>due(t.title)===today || t.scheduledDate===today).map(t=>t.title))];
  if (!titles.length && state?.waiting && unsure.test(input)) {
    return {state,changes:[],reply:'메모를 열고 지금 떠오르는 단어 하나만 적어봐요. 5분이면 충분해요.'};
  }
  if (!titles.length) return { state:{waiting:true,titles:[]}, changes:[], reply:'지금 떠오르는 일부터 이름만 말해줄래요?' };
  const urgent = titles.find(t=>due(t)===today);
  return {
    state:{titles,focus:urgent}, changes:titles.filter(t=>!known(t)).map(title=>({title})),
    reply:titles.map(t=>'· '+t+(due(t)?' (마감 '+due(t)+')':'')).join('\n')+'\n'+
      (urgent ? '오늘 마감인 '+urgent+'부터 시작해 볼까요?' : '이 중 오늘 꼭 끝내야 하는 게 있어요?')
  };
}
