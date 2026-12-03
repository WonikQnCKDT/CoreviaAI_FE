import type { ActionPermission, ActionPermissionChange, PermissionScope, ProjectAction } from "@/features/project/api/actionPermissionApi";
import type { ProjectActor, ProjectFeature } from "@/features/project/api/projectApi";

/**
 * 역할별 권한 표 규칙 (FR-PRJ-15). 화면에서 미리 막는 용도이고 최종 판정은 서버가 한다.
 * BE ProjectActionPolicy.validateChange와 같은 규칙이다.
 */

const ACTOR_ORDER: ProjectActor[] = ["pm", "biz", "dev", "qa", "deptStaff", "customerLiaison"];

/** 바꾼 칸의 새 값. 키는 permissionKey */
export type PermissionDraft = Record<string, PermissionScope>;

export type PermissionLock = "pmRequired" | "pmOnly" | "selfApproval" | "gateApprover";

export interface PermissionRow {
  action: ProjectAction;
  /** 표의 액터 순서와 같다. 서버가 주지 않은 칸은 null */
  cells: (ActionPermission | null)[];
}

export interface PermissionTable {
  actors: ProjectActor[];
  /** feature가 null이면 프로젝트 공통 */
  groups: { feature: ProjectFeature | null; rows: PermissionRow[] }[];
}

export const permissionKey = ({ actor, action }: Pick<ActionPermission, "actor" | "action">) => `${actor}:${action}`;

/** 바꿀 수 없는 칸이면 이유, 바꿀 수 있으면 null. 게이트 승인 역할은 산출물 승인 권한이 '전체'여야 한다 */
export const permissionLock = function ({ actor, action, pmRequired, pmOnly }: ActionPermission, gateApprover: ProjectActor | null = null): PermissionLock | null {
  if (actor !== "pm" && pmOnly) return "pmOnly";
  if (actor !== "pm") return actor === gateApprover && action === "deliverableReview" ? "gateApprover" : null;
  if (pmRequired) return "pmRequired";
  return action === "deliverableReview" ? "selfApproval" : null;
};

/** 프로젝트가 쓰는 액터와 켜진 기능만 남긴 표. 행위와 기능은 서버가 준 순서를 따른다 */
export const buildPermissionTable = function ({
  permissions,
  actors,
  features,
}: {
  permissions: ActionPermission[];
  actors: ProjectActor[];
  features: ProjectFeature[];
}): PermissionTable {
  // PM은 지정 목록에 없어도 항상 있다(서버와 같은 기준)
  const columns = ACTOR_ORDER.filter((actor) => actor === "pm" || actors.includes(actor));
  const byKey = new Map(permissions.map((permission) => [permissionKey(permission), permission]));
  const groups = new Map<ProjectFeature | null, Map<ProjectAction, PermissionRow>>();
  permissions.forEach(({ action, feature }) => {
    if (feature !== null && !features.includes(feature)) return;
    const rows = groups.get(feature) ?? new Map<ProjectAction, PermissionRow>();
    groups.set(feature, rows);
    if (!rows.has(action)) rows.set(action, { action, cells: columns.map((actor) => byKey.get(permissionKey({ actor, action })) ?? null) });
  });
  return { actors: columns, groups: [...groups].map(([feature, rows]) => ({ feature, rows: [...rows.values()] })) };
};

/** 저장할 변경. 표에 보이고 잠기지 않았고 서버 값과 다른 칸만 */
export const permissionChanges = (table: PermissionTable, draft: PermissionDraft): ActionPermissionChange[] =>
  table.groups
    .flatMap(({ rows }) => rows.flatMap(({ cells }) => cells))
    .flatMap((cell) => {
      if (cell === null || permissionLock(cell) !== null) return [];
      const scope = draft[permissionKey(cell)];
      return scope === undefined || scope === cell.scope ? [] : [{ actor: cell.actor, action: cell.action, scope }];
    });
