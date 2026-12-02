import { defineLabels } from "@/shared/i18n/defineLabels";

/**
 * api 모드 프로젝트 설정 변경·이력 문구 (03. 프로젝트 API, FR-PRJ-14). {count} 등은 FE가 값을 넣는 자리.
 * 객체에서 값을 읽을 때마다 현재 언어로 바뀌므로 모듈 상단에서 값을 미리 꺼내 두지 않는다.
 */
export const PROJECT_SETTINGS_EDIT_TEXT = defineLabels("project.settingsEdit", {
  title: "프로젝트 설정",
  readOnlyNote: "읽기 전용 · 설정 변경은 PM만 할 수 있습니다",
  loading: "설정을 불러오는 중입니다",
  loadFailed: "설정을 불러오지 못했습니다",
  retry: "다시 시도",
  save: "변경 저장",
  saving: "저장 중",
  saved: "설정을 저장했습니다",
  noChange: "바뀐 항목이 없습니다",

  basicInfoTitle: "기본 정보",
  startDate: "시작일",
  endDate: "종료일",
  visibility: "공개 범위",
  periodOptional: "기간은 비워 둘 수 있습니다",

  methodologyTitle: "운영 방식",
  methodologyNote: "업무가 있는 프로젝트의 운영 방식은 바꿀 수 없습니다.",
  methodologyLocked: "업무가 있는 프로젝트의 운영 방식은 바꿀 수 없습니다. 업무를 모두 지운 뒤 다시 시도해 주세요.",
  startAfterEnd: "시작일은 종료일보다 늦을 수 없습니다.",
  methodologyUnavailable: "준비 중",

  actorsTitle: "액터",
  actorRequired: "필수",
  featuresTitle: "기능 모듈",
  featureNeedsPhases: "단계가 있어야 사용할 수 있습니다",
  featureRemoveNote: "기능을 끄면 기존 데이터는 지워지지 않습니다.",
  featuresImmutable: "프로젝트 생성 후에는 기능 구성을 변경할 수 없습니다",

  gateTitle: "게이트 승인자 (전체 단계)",
  gateNone: "지정 안 함",
  gateNoPhases: "단계가 없는 운영 방식에서는 게이트 승인자를 지정할 수 없습니다.",
  gateHint: "승인자는 PM을 제외한 멤버 중에서 지정합니다. 모든 단계에 같은 승인자가 지정됩니다.",
});

export const PROJECT_SETTINGS_HISTORY_TEXT = defineLabels("project.settingsHistory", {
  title: "설정 변경 이력",
  description: "기본 정보·운영 방식·액터·기능·게이트 승인자 변경 전후 값과 처리자, 일시를 보여 줍니다.",
  loading: "이력을 불러오는 중입니다",
  failed: "설정 변경 이력을 불러오지 못했습니다",
  retry: "다시 시도",
  empty: "아직 설정 변경 이력이 없습니다",
  loadMore: "더 보기",
  loadingMore: "불러오는 중",
  by: "처리자 {name}",
  unknownName: "알 수 없음",
  noValue: "없음",
});
