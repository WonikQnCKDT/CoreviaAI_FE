import { defineLabelMap, defineLabels } from "@/shared/i18n/defineLabels";

/** pages/project-detail/missing.tsx 화면 문구 (FR-ADM-06) */
export const PROJECT_PROJECTDETAILMISSING_TEXT = defineLabels("screen.project.projectDetailMissing", {
  nurakUisimEopmu: "누락 의심 업무",
  pmeunPeurojekteuJeoncheHangmokeulJohoeha: "PM은 프로젝트 전체 항목을 조회합니다.",
  membeoneunBoninegeBaejeongdoenHangmokman: "멤버는 본인에게 배정된 항목만 조회합니다.",
  gijunil: "기준일",
  pmJeoncheJohoe: "PM 전체 조회",
  boninHangmokman: "본인 항목만",
  nurakUisimHangmokiEopsseupnida: "누락 의심 항목이 없습니다",
  hyeonjaeGijuneuroHwakindoenNurakUisimEop: "현재 기준으로 확인된 누락 의심 업무가 없습니다.",
  seontaekhanSayueHaedanghaneunHangmokiEop: "선택한 사유에 해당하는 항목이 없습니다.",
  damdangjaMijijeong: "담당자 미지정",
  gihan: "기한",
  hoeuirokWonbon: "회의록 원본",
  jincheokGirokEopseumEunJinhaengJungEopmu: "‘진척 기록 없음’은 진행 중 업무 중 기본 3영업일 동안 진척률 변경이나 업무일지 기록이 없는 경우를 의미합니다. 공휴일은 반영하지 않는 데모 규칙입니다.",
  aiDraft: "AI 초안",
  questions: "확인 필요 사항",
  goal: "목표",
  deliverable: "결과물",
  completionConditions: "완료 조건",
});

/** 서버 MissingTaskReason. 표시 문구로 사유를 다시 판정하지 않는다. */
export const MISSING_REASON_LABEL = defineLabelMap("누락 의심 사유", {
  ACTION_ITEM_UNREGISTERED: ["screen.project.missingReason.ACTION_ITEM_UNREGISTERED", "업무로 만들지 않은 액션아이템"],
  MISSING_ASSIGNEE_OR_DUE: ["screen.project.missingReason.MISSING_ASSIGNEE_OR_DUE", "담당 또는 기한 없음"],
  OVERDUE: ["screen.project.missingReason.OVERDUE", "마감 경과"],
  STALE_IN_PROGRESS: ["screen.project.missingReason.STALE_IN_PROGRESS", "3영업일 무기록"],
});

/** 서버 MissingTaskTargetType. */
export const MISSING_TARGET_LABEL = defineLabelMap("누락 의심 대상", {
  TASK: ["screen.project.missingTarget.TASK", "업무"],
  ACTION_ITEM: ["screen.project.missingTarget.ACTION_ITEM", "액션아이템"],
});
