import type { Deliverable, GateRecord, Project, RoleKey, StageKey, User } from "@/types";
import { canReviewDeliverable, isGateApprover } from "@/utils/permission";
import { STAGES } from "@/utils/ui";
import { GATE_TEXT_TEXT } from "@/features/gate/i18n/literal/text";
import { formatLabel } from "@/shared/i18n/store";


export type GateStateKey = "unassigned" | "waiting" | "rejected" | "ready" | "approved" | "in_progress";

export interface GateStateMeta {
  key: GateStateKey;
  label: string;
  className: string;
}

export const GATE_STATE_CLASS: Record<GateStateKey, string> = {
  unassigned: "border-rose-200 bg-rose-50 text-rose-700",
  waiting: "border-primary-200 bg-primary-50 text-primary-700",
  rejected: "border-rose-200 bg-rose-50 text-rose-700",
  ready: "border-emerald-200 bg-emerald-50 text-emerald-700",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  in_progress: "border-background-300 bg-background-100 text-foreground-600",
};

/** 게이트 승인 역할. 지정 전이면 null이며, 자동 승인으로 처리하지 않습니다. */
export const gateApproverRole = (project: Project | null | undefined): RoleKey | null => project?.gateApproverRole ?? null;

/** 승인 역할을 맡아 실제로 승인할 수 있는 활성 멤버(PM 제외) */
export const gateApproverUsers = (project: Project, users: User[]): User[] => users.filter((user) => user.active && isGateApprover(project, user.id));

/** 마지막으로 제출한 사람. 제출한 버전이 없으면 null */
export const submitterOf = ({ versions }: Deliverable): string | null => versions[versions.length - 1]?.submitterId ?? null;

export interface GateStageInfo {
  stage: StageKey;
  label: string;
  state: GateStateMeta;
  requiredTotal: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  decided: boolean;
  isCurrent: boolean;
}

/** 단계별 승인 상태를 한 번에 계산합니다. */
export function gateStageInfo(
  project: Project,
  stage: StageKey,
  deliverables: Deliverable[],
  gateRecords: GateRecord[],
): GateStageInfo {
  const stageItems = deliverables.filter((d) => d.projectId === project.id && d.stage === stage);
  const requiredItems = stageItems.filter((d) => d.required);
  const approvedCount = requiredItems.filter((d) => d.status === "approved").length;
  const pendingCount = stageItems.filter((d) => d.status === "submitted").length;
  const rejectedCount = stageItems.filter((d) => d.status === "rejected").length;
  const decided = gateRecords.some(
    (record) => record.projectId === project.id && record.stage === stage && record.decision === "approved",
  );

  let state: GateStateMeta;
  if (decided) {
    state = { key: "approved", label: GATE_TEXT_TEXT.seunginWanryo, className: GATE_STATE_CLASS.approved };
  } else if (!gateApproverRole(project)) {
    state = { key: "unassigned", label: GATE_TEXT_TEXT.seunginjaMijijeong, className: GATE_STATE_CLASS.unassigned };
  } else if (pendingCount > 0) {
    state = { key: "waiting", label: formatLabel(GATE_TEXT_TEXT.geomsuDaegiP1Geon, { p1: pendingCount }), className: GATE_STATE_CLASS.waiting };
  } else if (rejectedCount > 0) {
    state = { key: "rejected", label: formatLabel(GATE_TEXT_TEXT.banryeoP1Geon, { p1: rejectedCount }), className: GATE_STATE_CLASS.rejected };
  } else if (requiredItems.length > 0 && approvedCount === requiredItems.length) {
    state = { key: "ready", label: GATE_TEXT_TEXT.jeonhwanGaneung, className: GATE_STATE_CLASS.ready };
  } else {
    state = { key: "in_progress", label: GATE_TEXT_TEXT.jinhaengJung, className: GATE_STATE_CLASS.in_progress };
  }

  return {
    stage,
    label: STAGES.find((item) => item.key === stage)?.label || stage,
    state,
    requiredTotal: requiredItems.length,
    approvedCount,
    pendingCount,
    rejectedCount,
    decided,
    isCurrent: project.stage === stage,
  };
}

export function gateStageInfos(
  project: Project,
  deliverables: Deliverable[],
  gateRecords: GateRecord[],
): GateStageInfo[] {
  return STAGES.map((stage) => gateStageInfo(project, stage.key, deliverables, gateRecords));
}

export interface ApprovalRequestItem {
  deliverable: Deliverable;
  project: Project;
  stage: StageKey;
  requestedAt: string;
  submittedBy: string | null;
}

/**
 * 나에게 온 승인 요청 목록입니다.
 * 업무 담당자 배정과는 완전히 별개이며, 게이트 승인 역할을 맡은 멤버에게만, 본인이 제출하지 않은 산출물만 표시됩니다.
 */
export function approvalRequestsForUser(
  projects: Project[],
  deliverables: Deliverable[],
  user: User | undefined,
): ApprovalRequestItem[] {
  const result: ApprovalRequestItem[] = [];
  deliverables
    .filter((deliverable) => deliverable.status === "submitted")
    .forEach((deliverable) => {
      const project = projects.find((item) => item.id === deliverable.projectId);
      if (!project || !canReviewDeliverable(project, user, submitterOf(deliverable))) return;
      const latest = deliverable.versions[deliverable.versions.length - 1];
      result.push({
        deliverable,
        project,
        stage: deliverable.stage,
        requestedAt: latest?.submittedAt || deliverable.plannedDate,
        submittedBy: submitterOf(deliverable),
      });
    });
  return result.sort((a, b) => (a.requestedAt < b.requestedAt ? 1 : -1));
}
