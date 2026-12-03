/**
 * 데모 i18n_labels 시드 중 번역이 들어 있는 행(ERD 02. 관리 · BE Flyway V9 공통 코드 라벨 18행, V24 메뉴 라벨 5행, V36 메뉴 라벨 1행과 같은 값).
 * 그 밖의 FE 라벨(V29~V32)은 text_en·text_zh_tw가 NULL이라 여기에 두지 않는다(비어 있으면 한국어로 보인다).
 * 화면 코드의 한국어 기본 문구가 text_ko와 같으므로 데모는 영어·번체만 시드로 넣는다.
 */
export interface I18nLabelSeed {
  labelKey: string;
  textKo: string;
  textEn: string;
  textZhTw: string;
}

export const i18nLabelSeeds: I18nLabelSeed[] = [
  // V9: 공통 코드 그룹·코드 라벨
  { labelKey: "codeGroup.RISK_LEVEL", textKo: "위험 수준", textEn: "Risk level", textZhTw: "風險等級" },
  { labelKey: "code.RISK_LEVEL.NORMAL", textKo: "정상", textEn: "Normal", textZhTw: "正常" },
  { labelKey: "code.RISK_LEVEL.CAUTION", textKo: "주의", textEn: "Caution", textZhTw: "注意" },
  { labelKey: "code.RISK_LEVEL.DANGER", textKo: "위험", textEn: "Danger", textZhTw: "危險" },
  { labelKey: "codeGroup.TASK_STATUS", textKo: "업무 진행 상태", textEn: "Task status", textZhTw: "任務狀態" },
  { labelKey: "code.TASK_STATUS.TODO", textKo: "대기", textEn: "To do", textZhTw: "待辦" },
  { labelKey: "code.TASK_STATUS.IN_PROGRESS", textKo: "진행", textEn: "In progress", textZhTw: "進行中" },
  { labelKey: "code.TASK_STATUS.REVIEW", textKo: "검토", textEn: "In review", textZhTw: "審查中" },
  { labelKey: "code.TASK_STATUS.DONE", textKo: "완료", textEn: "Done", textZhTw: "已完成" },
  { labelKey: "codeGroup.REQUEST_RESULT", textKo: "요청 처리 결과", textEn: "Request result", textZhTw: "請求處理結果" },
  { labelKey: "code.REQUEST_RESULT.SUCCESS", textKo: "성공", textEn: "Success", textZhTw: "成功" },
  { labelKey: "code.REQUEST_RESULT.FAILURE", textKo: "실패", textEn: "Failure", textZhTw: "失敗" },
  { labelKey: "codeGroup.PROJECT_STATUS", textKo: "프로젝트 상태", textEn: "Project status", textZhTw: "專案狀態" },
  { labelKey: "code.PROJECT_STATUS.PLANNED", textKo: "계획", textEn: "Planned", textZhTw: "規劃中" },
  { labelKey: "code.PROJECT_STATUS.IN_PROGRESS", textKo: "진행 중", textEn: "In progress", textZhTw: "進行中" },
  { labelKey: "code.PROJECT_STATUS.ON_HOLD", textKo: "보류", textEn: "On hold", textZhTw: "暫停" },
  { labelKey: "code.PROJECT_STATUS.COMPLETED", textKo: "완료", textEn: "Completed", textZhTw: "已完成" },
  { labelKey: "code.PROJECT_STATUS.CANCELLED", textKo: "취소", textEn: "Cancelled", textZhTw: "已取消" },
  // V24: 주 메뉴 라벨(menus.label_key)
  { labelKey: "menu.nav.myWork", textKo: "내 업무", textEn: "My work", textZhTw: "我的工作" },
  { labelKey: "menu.nav.projects", textKo: "프로젝트", textEn: "Projects", textZhTw: "專案" },
  { labelKey: "menu.nav.knowledge", textKo: "지식 허브", textEn: "Knowledge", textZhTw: "知識中心" },
  { labelKey: "menu.nav.portfolio", textKo: "전체 현황", textEn: "Portfolio", textZhTw: "整體現況" },
  { labelKey: "menu.nav.admin", textKo: "시스템 관리", textEn: "Administration", textZhTw: "系統管理" },
  // V36: 프로젝트 관리 메뉴 라벨(SCRUM-192)
  { labelKey: "menu.nav.projectAdmin", textKo: "프로젝트 관리", textEn: "Project administration", textZhTw: "專案管理" },
];
