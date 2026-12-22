# SCRUM-89 자동 분석 연동 추가 라벨

기존 label-keys.md 변경은 유지합니다. 아래 키는 이번 추가 패치에서 새로 추가하거나 변경한 한국어 라벨입니다. DB 라벨에 기존 키가 있으면 ko 값을 확인/갱신합니다.

| 구분 | 키 | ko 값 |
| --- | --- | --- |
| 추가 | `risk.dashboard.sourceMixed` | AI·규칙 기반 혼합 설명 |
| 추가 | `risk.dashboard.analysisInputPending` | 이 분석에는 시뮬레이션 원본 입력이 없습니다. 최신 자동 분석이 완료되면 새로고침해 주세요. |
| 추가 | `risk.dashboard.baselineWaiting` | 기준 계획을 확정했습니다. 새 자동 분석 결과를 기다리고 있습니다. |
| 추가 | `risk.dashboard.baselineWaitExpired` | 자동 분석에 시간이 더 필요합니다. 잠시 후 분석 새로고침을 눌러 주세요. |
| 추가 | `risk.dashboard.simOfficialBase` | 기준 분석 #{id} (현재 조회 중인 분석) |
| 추가 | `risk.dashboard.simManualChoice` | 선택한 공수 분석 기간으로 별도 수동 분석 실행(PM) |
| 추가 | `risk.dashboard.simManualHint` | 별도 수동 분석 결과는 현재 공식 점수와 다를 수 있습니다. |
| 추가 | `risk.dashboard.requestTimeout` | 서버 응답 대기 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요. |
| 추가 | `risk.dashboard.responseIdle` | AI 대응안 받기를 누르면 저장된 분석 근거를 설명합니다. |
| 수정 | `risk.dashboard.simDescription` | 현재 분석을 기준으로 적용할 대응안을 고르세요. 실제 업무는 바뀌지 않습니다. |
