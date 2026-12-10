import { canDoOn, type ActionScopes } from "@/features/project/utils/actionScopes";
import type { Issue, IssueKind, IssueSeverity, IssueStatus, RoleKey } from "@/types";
import { ISSUE_STATUS_LABEL } from "@/shared/i18n/catalog/status";import { ISSUE_TEXT_TEXT } from "@/features/issue/i18n/literal/text";


/** 이슈 문구는 다국어 라벨 카탈로그에 있다. 기존 import 경로를 유지하려고 다시 내보낸다. */
export { ISSUE_KIND_LABEL, ISSUE_SEVERITY_LABEL, ISSUE_STATUS_LABEL } from "@/shared/i18n/catalog/status";

export const ISSUE_KIND_CLASS: Record<IssueKind, string> = {
  defect: "bg-rose-50 text-rose-700 border-rose-200",
  issue: "bg-primary-50 text-primary-700 border-primary-200",
  request: "bg-accent-50 text-accent-700 border-accent-200",
};

export const ISSUE_SEVERITY_CLASS: Record<IssueSeverity, string> = {
  critical: "bg-rose-50 text-rose-700 border-rose-200",
  high: "bg-orange-50 text-orange-700 border-orange-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  low: "bg-background-100 text-foreground-500 border-background-300",
};

export const ISSUE_STATUS_CLASS: Record<IssueStatus, string> = {
  registered: "bg-secondary-100 text-secondary-600 border-secondary-200",
  confirmed: "bg-primary-50 text-primary-700 border-primary-200",
  fixing: "bg-amber-50 text-amber-700 border-amber-200",
  verifying: "bg-accent-50 text-accent-700 border-accent-200",
  closed: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export const ISSUE_FLOW: IssueStatus[] = ["registered", "confirmed", "fixing", "verifying", "closed"];

export function nextIssueStatus(status: IssueStatus): IssueStatus | null {
  const index = ISSUE_FLOW.indexOf(status);
  if (index < 0 || index >= ISSUE_FLOW.length - 1) return null;
  return ISSUE_FLOW[index + 1];
}

export interface IssueViewer {
  userId: string;
  /** 이 프로젝트에서 맡은 역할 전체. 멤버가 아니면 빈 배열 */
  roles: readonly RoleKey[];
  scopes: ActionScopes;
}

/** 이슈 상태 처리 권한이 있는지. 본인 범위면 담당하거나 등록한 이슈만 */
export const canProcessIssue = ({ userId, scopes }: IssueViewer, issue: Issue) =>
  canDoOn(scopes, "issueWorkflow", issue.assigneeId === userId || issue.reporterId === userId);

/** 다음 상태로 넘어갈 권한이 있는지. 권한 표가 허용해도 결함 검증·종결은 QA, 일반 이슈 종결은 PM만 한다 */
export function canMoveIssue(issue: Issue, viewer: IssueViewer): { allowed: boolean; reason: string } {
  const next = nextIssueStatus(issue.status);
  if (!next) return { allowed: false, reason: ISSUE_TEXT_TEXT.imiJonggyeoldoenIsyuipnida };
  if (!canProcessIssue(viewer, issue)) return { allowed: false, reason: ISSUE_TEXT_TEXT.noWorkflow };
  if (next === "verifying" && issue.kind === "defect" && !viewer.roles.includes("qa")) {
    return { allowed: false, reason: ISSUE_TEXT_TEXT.gyeolhamGeomjeungeunQamanSuhaenghalSuIss };
  }
  if (next === "closed") {
    if (issue.kind === "defect" && !viewer.roles.includes("qa")) {
      return { allowed: false, reason: ISSUE_TEXT_TEXT.gyeolhamJonggyeoleunQamanSuhaenghalSuIss };
    }
    if (issue.kind !== "defect" && !viewer.roles.includes("pm")) {
      return { allowed: false, reason: ISSUE_TEXT_TEXT.ilbanIsyuYocheongJonggyeoleunPmmanSuhaen };
    }
  }
  return { allowed: true, reason: "" };
}

export function canReopenIssue(issue: Issue, viewer: IssueViewer): boolean {
  if (issue.status !== "closed" || !canProcessIssue(viewer, issue)) return false;
  return viewer.roles.includes("pm") || (issue.kind === "defect" && viewer.roles.includes("qa"));
}