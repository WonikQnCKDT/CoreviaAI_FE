# SCRUM-89 리스크 분석 회차 및 대응안 화면 라벨

DB 관리 라벨에 아래 ko 값을 신규 등록 또는 갱신합니다. 기존 계산식·LLM·권한은 변경하지 않습니다.

| 키 | ko |
| --- | --- |
| risk.dashboard.analysisRequest | AI 리스크 분석 실행 |
| risk.dashboard.analysisRunning | 리스크 분석 중… |
| risk.dashboard.analysisQueued | 최신 업무 데이터로 분석을 요청했습니다. 분석이 완료되면 갱신됩니다. |
| risk.dashboard.analysisWaitExpired | 분석이 아직 완료되지 않았습니다. 잠시 후 분석 새로고침으로 확인해 주세요. |
| risk.dashboard.analysisRequestFailed | 분석 요청 접수 정보를 확인하지 못했습니다. |
| risk.dashboard.analysisFirstHint | 업무 일정·담당자·공수를 등록한 뒤 AI 리스크 분석을 실행해 주세요. 최초 실행 시 기준 계획이 확정됩니다. |
| risk.dashboard.analysisPmHint | PM이 AI 리스크 분석을 실행하면 결과를 확인할 수 있습니다. |
| risk.dashboard.analysisTime | 마지막 분석 시각: {time} (KST) |
| risk.dashboard.analysisBusinessDate | 일정 판정 기준일: {date} |
| risk.dashboard.analysisUnavailable | 이 분석에서는 가상 계산을 사용할 수 없습니다. PM에게 최신 분석 실행을 요청하거나 새로고침해 주세요. |
| risk.dashboard.trendLatest | 최신 위험 점수 |
| risk.dashboard.trendChange | 직전 분석 대비 |
| risk.dashboard.trendRound | {count}회차 |
| risk.dashboard.trendScoreUnit | / 100점 |
| risk.dashboard.trendTimeUnknown | 생성 일시 미제공 |
| risk.dashboard.trendVersionUnknown | 회차 미제공 |
| risk.dashboard.trendRecentCount | 최근 {count}회 |
| risk.dashboard.trendNoPrevious | 비교 점수 없음 |
| risk.dashboard.responseReady | AI 대응안 생성 완료 |
| risk.dashboard.responseTargetTask | 업무 #{id} |
| risk.dashboard.responseTargetPerson | 담당자 #{id} |
| risk.dashboard.responseTargetUnknown | 대상 정보 미제공 |
| risk.dashboard.responseActionTitle | 권장 대응 |
| risk.dashboard.responseCheckTitle | 적용 전 확인 사항 |
| risk.dashboard.responseEvidenceTitle | 상세 산정 근거 보기 |
| risk.dashboard.responseTypeCount | {type} {count}건 |
| risk.dashboard.responseNameContext | 업무·담당자 표시명은 현재 WBS 기준입니다. |
| risk.dashboard.responseRequired | 필요 공수 |
| risk.dashboard.responseAvailable | 가용 공수 |
| risk.dashboard.responseLoad | 업무 부하율 |
| risk.dashboard.responseActual | 실제 진척률 |
| risk.dashboard.responseProgressGap | 계획 대비 차이 |
| risk.dashboard.responseShortage | 부족 공수 |
| risk.dashboard.responseSuccessors | 영향 후행 업무 |
| risk.dashboard.responseMilestones | 영향 마일스톤 |
| risk.dashboard.responseEndImpact | 종료일 영향 |
| risk.dashboard.responseNoType | 이 유형의 대응안이 없습니다. |
| risk.dashboard.trendDescription | 분석 회차별 위험 점수와 생성 일시(KST)를 확인할 수 있습니다. |
| risk.dashboard.refresh | 결과 새로고침 |
| risk.dashboard.responseDelay | 일정 지연 |
| risk.dashboard.responseOverload | 업무 과부하 |
| risk.dashboard.responseImpact | 일정 영향도 |
