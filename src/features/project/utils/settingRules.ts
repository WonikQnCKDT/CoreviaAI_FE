import type { MethodKey, Visibility } from "@/types";
import type { ProjectFeature, ProjectSettingChangeType, ProjectSettingHistory, ProjectSettingSnapshot } from "@/features/project/api/projectApi";
import { PROJECT_SETTINGS_HISTORY_TEXT } from "@/features/project/i18n/settings";
import { actorLabel } from "@/features/project/utils/memberRules";

/**
 * 프로젝트 설정 화면 규칙 (FR-PRJ-14). 화면 표시 문구와 이력 요약만 다룬다.
 * 최종 판정(운영 방식 변경 가능 여부·액터·승인자 규칙)은 서버가 한다.
 */

export const METHOD_LABEL: Record<MethodKey, string> = { none: "단계 없음", waterfall: "폭포수", agile: "애자일" };

export const VISIBILITY_LABEL: Record<Visibility, string> = { company: "전사", department: "주관 부서", members: "멤버만" };

export const FEATURE_LABEL: Record<ProjectFeature, string> = {
  wbs: "WBS",
  kanban: "칸반",
  board: "보드",
  meeting: "회의",
  deliverable: "산출물",
  issue: "이슈",
  file: "파일",
  note: "노트",
  calendar: "캘린더",
  git: "Git",
};

export const SETTING_CHANGE_LABEL: Record<ProjectSettingChangeType, string> = {
  basicInfo: "기본 정보",
  methodology: "운영 방식",
  actors: "액터",
  features: "기능 모듈",
  gateApprover: "게이트 승인 역할",
};

/** 같은 집합인지 순서와 상관없이 본다. 서버는 정렬된 목록을 주지 않으므로 비교 전에 정렬한다. */
export const sameSet = <T extends string>(a: readonly T[], b: readonly T[]) => {
  // 중복을 먼저 걷어야 길이 비교가 맞다
  const left = [...new Set(a)].sort();
  const right = [...new Set(b)].sort();
  if (left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
};

const periodText = (start: string | null | undefined, end: string | null | undefined, emptyText: string) => {
  if (!start && !end) return emptyText;
  return `${start || "-"} ~ ${end || "-"}`;
};

export interface SettingChangeView {
  label: string;
  before: string;
  after: string;
}

/** 이력 한 건을 "변경 전 → 변경 후" 문장으로 줄인다. 모르는 변경 종류는 서버 값을 그대로 보여 준다. */
export const describeSettingChange = function (history: ProjectSettingHistory, noValueText: string): SettingChangeView {
  const { changeType, before, after } = history;
  const known = Object.hasOwn(SETTING_CHANGE_LABEL, changeType) ? (changeType as ProjectSettingChangeType) : null;
  const label = known ? SETTING_CHANGE_LABEL[known] : changeType;
  if (known === "basicInfo") {
    return {
      label,
      before: [periodText(before?.startDate, before?.endDate, noValueText), visibilityText(before?.visibility)].join(" · "),
      after: [periodText(after?.startDate, after?.endDate, noValueText), visibilityText(after?.visibility)].join(" · "),
    };
  }
  if (known === "methodology") {
    return { label, before: methodText(before?.methodology), after: methodText(after?.methodology) };
  }
  if (known === "actors") {
    return { label, before: listText(before?.actors?.map(actorLabel), noValueText), after: listText(after?.actors?.map(actorLabel), noValueText) };
  }
  if (known === "features") {
    return {
      label,
      before: listText(before?.features?.map((feature) => FEATURE_LABEL[feature]), noValueText),
      after: listText(after?.features?.map((feature) => FEATURE_LABEL[feature]), noValueText),
    };
  }
  if (known === "gateApprover") {
    return { label, before: approverText(before, noValueText), after: approverText(after, noValueText) };
  }
  return { label, before: "-", after: "-" };
};

const visibilityText = (visibility: Visibility | undefined) => (visibility ? VISIBILITY_LABEL[visibility] : "-");
const methodText = (method: MethodKey | undefined) => (method ? METHOD_LABEL[method] : "-");
const listText = (items: string[] | undefined, noValueText: string) => (items && items.length > 0 ? items.join(", ") : noValueText);
/** 승인자를 사람으로 지정하던 때의 이력에는 사용자 ID만 있어 이름을 보여 줄 수 없다 */
const approverText = function (snapshot: ProjectSettingSnapshot | null, noValueText: string) {
  if (snapshot?.gateApproverActor) return actorLabel(snapshot.gateApproverActor);
  return typeof snapshot?.gateApproverUserId === "number" ? PROJECT_SETTINGS_HISTORY_TEXT.personApprover : noValueText;
};
