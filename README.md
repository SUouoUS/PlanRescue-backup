# PlanRescue

**“오늘은 밤 11시 30분까지만 할래.”** PlanRescue는 계획이 틀어졌을 때 남은 하루를 다시 짜 주는 한국어 AI 일정 도우미입니다. 오늘 마칠 시각을 말하면 고정 수업과 마감을 고려해 옮길 수 있는 일을 보여줍니다. 시간표에서 변경안을 비교하고 승인하면 일정에 반영됩니다.

[사용 예시](#사용-예시) · [시스템 구성도](#시스템-구성도) · [로컬 실행](#로컬-실행) · [활용 내역과 출처](#오픈소스-및-ai-도구-활용-내역)

## 플래너 화면

| 화면 | 사용 방법 |
| --- | --- |
| 월간 (Month) | 한 달 일정을 달력에서 확인합니다. 날짜를 두 번 누르면 그날의 플래너가 열립니다. |
| 주간 (Week) | 요일별 일정을 살펴보고 원하는 날의 ＋ 버튼으로 할 일을 추가합니다. |
| 일간 (Day) | 고정 일정, 휴식, 남은 작업 시간을 보면서 시간표 옆 도우미와 대화합니다. |

## 사용 예시

### 오늘 마칠 시각에 맞춰 재계획하기

발표 검토와 자료 조사 사이에 고정 수업이 있는 날의 예시입니다.

| 단계 | 사용자 입력 | 도우미의 응답과 시간표 |
| --- | --- | --- |
| 남은 시간 계산 | “오늘은 밤 11시 30분까지만 할래.” | 종료 전 가용 시간은 57분이고 남은 일은 77분입니다. **20분이 부족**해 자료 조사 20분만 내일로 옮기는 안과 40분 전부를 옮기는 안을 제안합니다. |
| 조건 추가 | “자료 조사는 나누기 싫고 내일 오전도 바빠.” | 발표 검토는 오늘 21:54–22:30에 배치하고, 자료 조사 40분은 내일 **13:00–13:40**에 한 번에 배치하는 안을 보여줍니다. |
| 변경 승인 | ‘선택한 안 승인’ 클릭 | 점선으로 미리 본 변경안을 시간표에 저장합니다. |

### 무엇부터 해야 할지 모를 때

> “발표 준비도 해야 하고 지능시스템 과제도 있고 교수님께 메일도 보내야 해. 얼마나 걸릴지 모르겠고 뭐부터 해야 할지 모르겠어.”

도우미는 **발표 준비**, **지능시스템 과제**, **교수님께 메일 보내기**를 각각 초안으로 정리하고 “이 중 오늘 꼭 끝내야 하는 일이 있어요?”라고 묻습니다. 날짜와 소요시간은 미정으로 두고, “메일만 오늘까지야”라고 답하면 메일 초안에만 오늘 마감을 표시합니다.

### 빈 시간에 할 일 찾기

> “지금 20분 정도 비는데 뭐 하나 끝낼 수 있을까?”

이 예시에서 도우미는 23:10–24:00의 빈 구간을 찾고, “그때 뭐 하는 게 좋을까?”라는 후속 질문에 교수님께 메일 보내기를 추천했습니다. **현재 한계**는 ‘지금’이라고 물어도 그날 늦게 비는 시간을 먼저 안내할 수 있다는 점입니다.

### 그 밖의 기능

| 상황 | 할 수 있는 일 |
| --- | --- |
| 하루를 시작할 때 | 브리핑에서 다음 고정 일정과 가까운 마감, 이전에 남긴 다음 행동을 확인합니다. |
| 회의가 길어졌을 때 | 뒤에 겹치는 일정을 확인하고 고정 수업을 지키면서 옮길 수 있는 작업을 찾습니다. |
| 일을 일부 마쳤을 때 | 남은 분량과 다음 행동을 기록하고 남은 분량만 다시 배치합니다. |
| 쉬고 싶을 때 | 연속 작업에 대한 휴식 제안을 보고 쉴지 그대로 진행할지 선택합니다. |
| 장소 사이를 이동할 때 | 네이버 지도 연동으로 자동차 이동 거리와 예상 소요시간을 확인합니다. |

## 시스템 구성도

```mermaid
flowchart LR
    subgraph browser["사용자 브라우저"]
        ui["월·주·일 플래너"] <--> planner["일정 계산 · 대화 처리"]
        planner <--> store[("브라우저 저장소")]
    end
    subgraph server["Vite 서버"]
        chat["POST /api/chat"]
        route["GET /api/route"]
    end
    planner <--> chat
    planner <--> route
    chat <--> claude["Claude Messages API"]
    route <--> search["네이버 지역 검색"]
    route <--> driving["네이버 자동차 경로"]
```

**Claude**가 자연어 대화를 지원하고, **앱의 일정 계산 로직**이 고정 일정·휴식·마감을 확인해 실제로 비어 있는 구간을 찾습니다. 화면은 React와 Vite로 구현했으며, 일정과 대화 기록은 브라우저의 localStorage에 저장합니다.

## 로컬 실행

Node.js와 npm이 설치된 환경에서 저장소 루트에서 실행하고, 터미널에 표시된 주소를 엽니다.

```sh
npm ci
npm run dev
```

<details>
<summary>Claude · 네이버 API 연결 설정</summary>

저장소 루트의 개인 설정 파일 `.env.local`에 사용할 서비스의 키를 설정하고 개발 서버를 다시 시작합니다.

| 서비스 | 환경 변수 |
| --- | --- |
| Claude 대화 | `ANTHROPIC_API_KEY`, 선택 사항 `ANTHROPIC_MODEL` |
| 네이버 장소 검색 | `NAVER_SEARCH_CLIENT_ID`, `NAVER_SEARCH_CLIENT_SECRET` |
| 네이버 자동차 경로 | `NAVER_MAPS_CLIENT_ID`, `NAVER_MAPS_CLIENT_SECRET` |

</details>

<details>
<summary>테스트 실행 방법과 검증 범위</summary>

```sh
npm test
npm run build
```

Windows에서는 빌드 후 `python tests/browser_day_plan.py`로 격리된 Edge에서 하루 재계획 시나리오를 실행할 수 있습니다.

Edge 시나리오는 모의 Claude 응답으로 후속 요청, 변경안 승인, 새로고침 후 저장 유지, 되돌리기를 확인합니다. 실제 Claude 답변 품질과 네이버 경로의 예상 소요시간 정확도는 별도 검증 대상입니다.

</details>

## 오픈소스 및 AI 도구 활용 내역

| 도구·자료 | PlanRescue에서 활용한 내용 | 출처 |
| --- | --- | --- |
| OpenAI Codex · 개발 지원 | 대화에서 할 일이 합쳐지는 오류의 재현·수정, 화면 배치 수정, 회귀 테스트 작성·실행, README와 시스템 구성도 작성에 활용했습니다. | [OpenAI Codex](https://openai.com/index/introducing-codex/) |
| Anthropic Claude · 앱 기능 | 일정 도우미가 자연어 요청을 해석하고 답변과 체크리스트 초안을 제안할 때 Messages API를 호출합니다. | [Claude Messages API](https://platform.claude.com/docs/en/api/messages/create) |
| React · React DOM | 월·주·일 플래너, 채팅창, 변경안 승인 화면을 구현하고 브라우저에 렌더링합니다. | [React](https://react.dev/) · [React DOM](https://react.dev/reference/react-dom) |
| Vite | 개발 서버와 프로덕션 빌드에 사용하고, 개발·미리보기 서버에 채팅 및 경로 조회 API를 연결했습니다. | [Vite](https://vite.dev/) |
| Lucide React | 달력, 시계, 일정 고정 상태 등의 아이콘을 표시합니다. | [Lucide React](https://lucide.dev/guide/packages/lucide-react) |
| Poor Story · Noto Sans KR | 다이어리 화면에 적용한 한글 글꼴을 Google Fonts에서 불러옵니다. | [Poor Story](https://fonts.google.com/specimen/Poor+Story) · [Noto Sans KR](https://fonts.google.com/specimen/Noto+Sans+KR) |
| 네이버 지역 검색 · Directions 5 | 지역 검색으로 출발지와 도착지의 좌표를 찾고, 자동차 경로 API에서 거리와 예상 소요시간을 받아옵니다. | [지역 검색](https://api.ncloud-docs.com/docs/naver-api-hub-search-local) · [Directions 5](https://api.ncloud-docs.com/docs/application-maps-directions5) |
| Mermaid | GitHub README 안에 시스템 구성도를 그립니다. | [Mermaid](https://mermaid.js.org/) |
| WikiCredit의 *Content Persistence Project* 구성도 | 시스템 경계와 외부 API를 구분해 그리는 방식을 참고했습니다. 구성요소와 연결 관계는 PlanRescue 코드에 맞춰 작성했습니다. | [Wikimedia Meta-Wiki · System components](https://meta.wikimedia.org/wiki/Research:WikiCredit#System_components) |


https://title-vacation-andy-snap.trycloudflare.com
