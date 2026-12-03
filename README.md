# PlanRescue

PlanRescue는 **계획이 틀어졌을 때 남은 하루를 다시 짜 주는 한국어 AI 일정 도우미**입니다. 시간표 옆 채팅에 달라진 상황을 말하면 고정 일정과 마감을 고려한 변경안을 제안합니다. 내가 검토하고 승인하면 시간표에 반영됩니다.

## 기본 화면

| Month · 월간 | Week · 주간 | Day · 일간 |
| --- | --- | --- |
| <a href="./PlanRescue-발표캡처/month.png"><img src="./PlanRescue-발표캡처/month.png" alt="Month 탭의 12월 달력" width="420"></a> | <a href="./PlanRescue-발표캡처/week.png"><img src="./PlanRescue-발표캡처/week.png" alt="Week 탭의 요일별 일정과 추가 버튼" width="420"></a> | <a href="./PlanRescue-발표캡처/day.png"><img src="./PlanRescue-발표캡처/day.png" alt="Day 탭의 시간표와 오른쪽 일정 도우미" width="420"></a> |
| 한 달 일정을 달력에서 보고, 날짜를 두 번 눌러 하루 플래너를 엽니다. | 요일별 일정을 펼쳐 보고, 원하는 날의 ＋ 버튼으로 할 일을 추가합니다. | 시간표와 남은 작업 시간을 보면서 오른쪽 일정 도우미와 대화합니다. |

## 기능별 사용 예시

### 할 일이 너무 많아서 뭐부터 해야 할지 모를 때

> “발표 준비도 해야 하고 지능시스템 과제도 있고 교수님께 메일도 보내야 해. 얼마나 걸릴지 모르겠고 뭐부터 해야 할지 모르겠어.”

도우미는 **발표 준비 · 지능시스템 과제 · 교수님께 메일 보내기**로 나눈 뒤 “이 중 오늘 꼭 끝내야 하는 일이 있어요?”라고 묻습니다. 날짜와 소요시간은 비워 둔 채, 원하는 일부터 골라 검토할 수 있습니다.

| 대화에서 할 일 정리 | 작업별 초안 검토 |
| --- | --- |
| <a href="./PlanRescue-발표캡처/triage-chat.png"><img src="./PlanRescue-발표캡처/triage-chat.png" alt="사용자가 한 문장으로 말한 세 가지 일을 나눈 대화" width="300"></a> | <a href="./PlanRescue-발표캡처/triage-cards.png"><img src="./PlanRescue-발표캡처/triage-cards.png" alt="하단에 날짜와 소요시간이 미정인 세 작업의 검토 카드" width="265"></a> |
| 한 문장으로 말한 세 가지 일이 목록으로 정리됩니다. | 위에는 이전 초안이 남아 있고, 맨 아래 세 카드는 이번에 나눈 작업입니다. 각 카드에서 ‘검토하기’를 누를 수 있습니다. |

### 종료 시각에 맞춰 하루를 다시 짤 때

> “오늘은 밤 11시 30분까지만 할래.”

<details>
<summary>재계획 전 시간표와 종료 시각 입력 보기</summary>

발표 검토와 자료 조사 사이에 고정 수업이 있습니다.

![재계획 전 발표 검토, 고정 수업, 자료 조사가 있는 시간표](./PlanRescue-발표캡처/original-timetable.png)

같은 시간표를 보면서 채팅창에 오늘 마칠 시각을 입력합니다.

![오늘은 밤 11시 30분까지만 할래가 입력된 채팅창과 시간표](./PlanRescue-발표캡처/cutoff-request.png)
</details>

고정 수업을 지키면서 오늘 쓸 수 있는 시간은 **57분**, 남은 일은 **77분**입니다. 도우미는 부족한 20분을 근거로 두 가지 안을 보여줍니다. 자료 조사를 나눠 **20분만 내일로 옮기거나**, **40분 전체를 옮겨** 오늘 20분의 여유를 남길 수 있습니다.

| 종료 시각을 기준으로 두 안 비교 | 원하는 조건 추가 |
| --- | --- |
| <a href="./PlanRescue-발표캡처/plan-options.png"><img src="./PlanRescue-발표캡처/plan-options.png" alt="23시 30분 종료 기준으로 자료 조사 20분 또는 40분을 내일로 옮기는 두 제안" width="470"></a> | <a href="./PlanRescue-발표캡처/followup-chat.png"><img src="./PlanRescue-발표캡처/followup-chat.png" alt="자료 조사를 나누지 않고 내일 오후로 옮겨 달라는 후속 요청" width="330"></a> |

사용자는 “자료 조사는 나누기 싫고 내일 오전도 바빠. 내일 오후로 옮겨줘.”라고 조건을 더합니다. 새 제안에서는 **발표 검토는 오늘 21:54–22:30에**, **자료 조사는 내일 13:00–13:40에** 배치합니다.

<a href="./PlanRescue-발표캡처/tomorrow-preview.png"><img src="./PlanRescue-발표캡처/tomorrow-preview.png" alt="12월 4일 13시부터 13시 40분까지 자료 조사를 배치한 미리보기와 승인 버튼" width="820"></a>

*승인 전 미리보기. 다음 날 시간표의 점선 블록에서 자료 조사 40분을 확인하고 ‘선택한 안 승인’을 누르면 변경을 적용합니다.*

<details>
<summary>오늘 시간표에서 기존 일정과 제안 비교하기</summary>

발표 검토의 기존 블록 옆에 21:54 시작 제안이 점선으로 보입니다. 자물쇠가 붙은 수업은 원래 자리에 있습니다.

![기존 발표 검토와 21:54 시작 제안을 나란히 표시한 시간표](./PlanRescue-발표캡처/today-preview.png)

이전 버전에서 짧은 분할 제안이 연달아 표시된 모습입니다. 21:46과 22:06 제안의 글자가 잘리던 배치를 이후 수정했습니다.

![수정 전 화면에서 연속된 짧은 제안의 글자가 잘린 모습](./PlanRescue-발표캡처/short-preview-earlier.png)
</details>

<details>
<summary>15:00 테스트 일정으로 승인 후 저장까지 보기</summary>

격리된 Edge에서 테스트 일정과 모의 API 응답으로 촬영한 예시입니다. [17시까지 10분 부족](./PlanRescue-발표캡처/01-shortfall.png) → [내일 오후로 옮기는 변경안](./PlanRescue-발표캡처/02-followup.png) → [승인·새로고침 후 14:00–14:40 자료 조사](./PlanRescue-발표캡처/03-applied.png) 순으로 확인할 수 있습니다.

</details>

### 빈 시간에 무엇을 할지 물어볼 때

> “지금 20분 정도 비는데 뭐 하나 끝낼 수 있을까?”

<details>
<summary>추천을 묻기 전의 시간표 보기</summary>

고정 수업과 교수님께 메일 보내기가 이미 시간표에 있습니다.

![빈 시간 추천 대화를 시작하기 전의 시간표와 일정 도우미](./PlanRescue-발표캡처/free-time-before.png)
</details>

이 대화에서 도우미는 **23:10–24:00에 50분이 빈다**고 답합니다. 사용자가 “그때 뭐 하는 게 좋을까”라고 이어 묻자 **교수님께 메일 보내기**를 추천합니다.

<a href="./PlanRescue-발표캡처/free-time-reply.png"><img src="./PlanRescue-발표캡처/free-time-reply.png" alt="왼쪽에는 수업과 메일 일정이 있고 오른쪽에는 23시 10분부터의 빈 시간과 메일을 추천한 대화가 보이는 일간 화면" width="820"></a>

*개선할 점은 첫 질문의 ‘지금’을 반영하는 것입니다. 이 화면에서는 수업 전 남은 시간에 할 수 있는 일을 바로 안내해야 하는데, 앱은 그날 늦게 비는 구간을 먼저 안내했습니다.*

## 그 밖의 기능

| 이런 순간에 | 할 수 있는 일 |
| --- | --- |
| 아침에 하루를 시작할 때 | 다음 고정 일정, 가까운 마감, 전날 남긴 다음 행동을 브리핑으로 확인합니다. |
| 회의가 길어졌을 때 | 뒤에 겹치는 일정을 확인하고, 고정 수업을 지키면서 옮길 수 있는 작업을 찾습니다. |
| 일을 일부 끝냈거나 쉬고 싶을 때 | 남은 분량만 다시 배치합니다. 연속 작업에는 휴식을 제안하고 사용자의 선택을 기억합니다. |
| 장소 사이를 이동할 때 | 네이버 지도 연동 시 자동차 경로의 거리와 예상 소요시간을 이동 일정에 채웁니다. |

## 시스템 구성도

[![브라우저의 일정 계산·저장, Vite 서버와 Claude·네이버 API의 연결](./docs/architecture/planrescue-system.svg)](./docs/architecture/planrescue-system.svg)

[발표용 PNG 다운로드](./docs/architecture/planrescue-system.png)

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
