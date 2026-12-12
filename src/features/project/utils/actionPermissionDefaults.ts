import type { ActionPermission, ActionPermissionChange, PermissionScope, ProjectAction } from "@/features/project/api/actionPermissionApi";
import type { ProjectActor, ProjectFeature } from "@/features/project/api/projectApi";
import { buildPermissionTable, permissionChanges, permissionKey, type PermissionDraft, type PermissionTable } from "@/features/project/utils/actionPermissionRules";

/**
 * 프로젝트를 만들 때 보여 줄 역할별 권한 기본값(FR-PRJ-15, 요구사항 명세서 3.3).
 * 서버의 생성 선택지에 기본값이 없어 화면이 BE ProjectActionDefaults와 같은 표를 갖는다.
 * 만든 뒤에는 쓰지 않는다(서버가 준 표를 쓴다).
 */

type Definition = Pick<ActionPermission, "action" | "feature" | "pmRequired" | "pmOnly"> & {
  /** 현업 담당자·개발자·QA 순서 */
  software: [PermissionScope, PermissionScope, PermissionScope];
};

const ACTORS: ProjectActor[] = ["pm", "biz", "dev", "qa", "deptStaff", "customerLiaison"];
const SOFTWARE_ACTORS: ProjectActor[] = ["biz", "dev", "qa"];

const row = (
  action: ProjectAction,
  feature: ProjectFeature | null,
  software: Definition["software"],
  { pmRequired = false, pmOnly = false }: Partial<Pick<Definition, "pmRequired" | "pmOnly">> = {},
): Definition => ({ action, feature, software, pmRequired, pmOnly });

const DEFINITIONS: Definition[] = [
  row("permissionManage", null, ["none", "none", "none"], { pmRequired: true, pmOnly: true }),
  row("memberManage", null, ["none", "none", "none"], { pmRequired: true, pmOnly: true }),
  row("projectSettings", null, ["none", "none", "none"], { pmRequired: true, pmOnly: true }),
  row("wbsEdit", "wbs", ["none", "own", "own"], { pmRequired: true }),
  row("milestoneEdit", "wbs", ["none", "none", "none"], { pmRequired: true }),
  row("taskEdit", "wbs", ["none", "own", "own"], { pmRequired: true }),
  row("calendarEdit", "calendar", ["none", "own", "own"], { pmRequired: true }),
  row("issueWorkflow", "issue", ["none", "own", "all"], { pmRequired: true }),
  row("kanbanMove", "kanban", ["none", "own", "own"]),
  row("commentWrite", "kanban", ["all", "all", "all"]),
  row("meetingEdit", "meeting", ["own", "own", "own"]),
  row("boardPost", "board", ["own", "own", "own"]),
  row("deliverableSubmit", "deliverable", ["none", "own", "own"]),
  row("deliverableReview", "deliverable", ["all", "none", "all"]),
  row("issueEdit", "issue", ["own", "own", "own"]),
  row("fileUpload", "file", ["all", "all", "all"]),
  row("noteEdit", "note", ["own", "own", "own"], { pmRequired: true }),
];

const defaultScope = function (actor: ProjectActor, { action, software }: Definition): PermissionScope {
  // PM은 자기 승인을 막기 위해 산출물 승인만 갖지 않는다
  if (actor === "pm") return action === "deliverableReview" ? "none" : "all";
  return software[SOFTWARE_ACTORS.indexOf(actor)] ?? "none";
};

export const defaultActionPermissions = (templatePermissions: ActionPermissionChange[] = []): ActionPermission[] => {
  const overrides = new Map(templatePermissions.map(({ actor, action, scope }) => [`${actor}:${action}`, scope]));
  return DEFINITIONS.flatMap((definition) => {
    const { action, feature, pmRequired, pmOnly } = definition;
    return ACTORS.map((actor) => ({
      actor, action, feature, pmRequired, pmOnly,
      scope: overrides.get(`${actor}:${action}`) ?? defaultScope(actor, definition),
    }));
  });
};

export interface CreationPermissions {
  table: PermissionTable;
  /** 화면에 보일 값. 게이트 승인 역할의 산출물 승인은 항상 전체다 */
  draft: PermissionDraft;
  /** 생성 요청에 담을, 기본값과 달라진 칸 */
  changes: ActionPermissionChange[];
}

/** 저장된 칸 목록 → 표가 읽는 바꾼 값 */
export const permissionDraftOf = (permissions: readonly ActionPermissionChange[]): PermissionDraft =>
  Object.fromEntries(permissions.map((permission) => [permissionKey(permission), permission.scope]));

/**
 * 관리자 템플릿의 역할별 기본 권한 표(SCRUM-188). 공통 기본값에서 시작하고, 템플릿이 고른 역할·기능의 칸만 보인다.
 * changes는 저장할 명시 칸이다. 보이지 않거나 잠긴 칸, 공통 기본값과 같은 칸은 보내지 않는다(서버가 지정되지 않은 역할·꺼진 기능의 칸을 거부한다).
 */
export const templatePermissions = function ({
  actors,
  features,
  permissions,
}: {
  actors: ProjectActor[];
  features: ProjectFeature[];
  permissions: readonly ActionPermissionChange[];
}): CreationPermissions {
  const table = buildPermissionTable({ permissions: defaultActionPermissions(), actors, features });
  const draft = permissionDraftOf(permissions);
  return { table, draft, changes: permissionChanges(table, draft) };
};

/** 생성 화면의 권한 표. 고르지 않은 역할과 꺼진 기능의 칸은 보여 주지도 보내지도 않는다 */
export const creationPermissions = function ({
  actors,
  features,
  draft,
  gateApprover,
  templatePermissions = [],
}: {
  actors: ProjectActor[];
  features: ProjectFeature[];
  draft: PermissionDraft;
  gateApprover: ProjectActor | null;
  templatePermissions?: ActionPermissionChange[];
}): CreationPermissions {
  const table = buildPermissionTable({ permissions: defaultActionPermissions(templatePermissions), actors, features });
  // 승인 역할에 승인 권한이 없으면 아무도 검수할 수 없어 서버도 거부한다
  const next = gateApprover === null ? draft : { ...draft, [permissionKey({ actor: gateApprover, action: "deliverableReview" })]: "all" as const };
  return { table, draft: next, changes: permissionChanges(table, next) };
};
