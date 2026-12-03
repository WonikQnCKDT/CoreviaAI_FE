import { apiRequest, type ApiResult } from "@/shared/api/client";
import { ACTOR_FROM_DTO, ACTOR_TO_DTO, FEATURE_FROM_DTO, type ActorDto, type FeatureDto, type ProjectActor, type ProjectFeature } from "@/features/project/api/projectApi";

/**
 * 프로젝트 액터별 행위 권한 API (FR-PRJ-15, BE PR #77).
 * 조회는 프로젝트를 볼 수 있는 사용자, 변경은 PM만 한다(403). 서버는 값을 저장만 하고 아직 실제 기능의 판정에는 쓰지 않는다.
 */

type ScopeDto = "ALL" | "OWN" | "NONE";

/** all 모든 항목, own 본인이 작성한 항목, none 할 수 없음 */
export type PermissionScope = "all" | "own" | "none";

const SCOPE_FROM_DTO: Record<ScopeDto, PermissionScope> = { ALL: "all", OWN: "own", NONE: "none" };
const SCOPE_TO_DTO: Record<PermissionScope, ScopeDto> = { all: "ALL", own: "OWN", none: "NONE" };

const ACTION_FROM_DTO = {
  PERMISSION_MANAGE: "permissionManage",
  MEMBER_MANAGE: "memberManage",
  PROJECT_SETTINGS: "projectSettings",
  WBS_EDIT: "wbsEdit",
  MILESTONE_EDIT: "milestoneEdit",
  TASK_EDIT: "taskEdit",
  ISSUE_WORKFLOW: "issueWorkflow",
  KANBAN_MOVE: "kanbanMove",
  COMMENT_WRITE: "commentWrite",
  MEETING_EDIT: "meetingEdit",
  BOARD_POST: "boardPost",
  DELIVERABLE_SUBMIT: "deliverableSubmit",
  DELIVERABLE_REVIEW: "deliverableReview",
  ISSUE_EDIT: "issueEdit",
  FILE_UPLOAD: "fileUpload",
} as const;

type ActionDto = keyof typeof ACTION_FROM_DTO;
export type ProjectAction = (typeof ACTION_FROM_DTO)[ActionDto];

const ACTION_TO_DTO = Object.fromEntries(Object.entries(ACTION_FROM_DTO).map(([dto, action]) => [action, dto])) as Record<ProjectAction, ActionDto>;

interface ActionPermissionDto {
  actor: ActorDto;
  action: ActionDto;
  /** null이면 기능과 무관한 프로젝트 공통 행위 */
  feature: FeatureDto | null;
  pmRequired: boolean;
  pmOnly: boolean;
  scope: ScopeDto;
}

export interface ActionPermission {
  actor: ProjectActor;
  action: ProjectAction;
  feature: ProjectFeature | null;
  /** PM 필수 권한. PM은 all로 고정된다 */
  pmRequired: boolean;
  /** PM 전용 행위. 다른 액터는 none으로 고정된다 */
  pmOnly: boolean;
  scope: PermissionScope;
}

export type ActionPermissionChange = Pick<ActionPermission, "actor" | "action" | "scope">;

const has = <T extends string>(map: Record<T, unknown>, value: unknown): value is T => typeof value === "string" && Object.hasOwn(map, value);

/** 화면이 모르는 액터·행위·기능·범위가 있는 행은 뜻을 알 수 없어 보여 주지도 바꾸지도 않는다 */
const toPermission = function ({ actor, action, feature, pmRequired, pmOnly, scope }: ActionPermissionDto): ActionPermission[] {
  if (!has(ACTOR_FROM_DTO, actor) || !has(ACTION_FROM_DTO, action) || !has(SCOPE_FROM_DTO, scope)) return [];
  if (feature !== null && !has(FEATURE_FROM_DTO, feature)) return [];
  return [
    {
      actor: ACTOR_FROM_DTO[actor],
      action: ACTION_FROM_DTO[action],
      feature: feature === null ? null : FEATURE_FROM_DTO[feature],
      pmRequired: Boolean(pmRequired),
      pmOnly: Boolean(pmOnly),
      scope: SCOPE_FROM_DTO[scope],
    },
  ];
};

const toResult = (result: ApiResult<ActionPermissionDto[]>): ApiResult<ActionPermission[]> =>
  result.ok === true ? { ok: true, data: (result.data ?? []).flatMap(toPermission) } : result;

const permissionPath = (projectId: number) => `/projects/${encodeURIComponent(String(projectId))}/action-permissions`;

/** GET /api/projects/{projectId}/action-permissions — 모든 (액터, 행위) 조합 */
export const fetchActionPermissions = async function ({ projectId, signal }: { projectId: number; signal?: AbortSignal }) {
  return toResult(await apiRequest<ActionPermissionDto[]>({ path: permissionPath(projectId), signal }));
};

/**
 * PATCH /api/projects/{projectId}/action-permissions — 바꾼 칸만 보내고 바뀐 표 전체를 받는다.
 * 한 칸이라도 규칙에 어긋나면 서버가 전부 거부한다. 같은 값을 다시 보내도 결과가 같아 재시도해도 된다.
 */
export const updateActionPermissions = async function ({
  projectId,
  changes,
  signal,
}: {
  projectId: number;
  changes: ActionPermissionChange[];
  signal?: AbortSignal;
}) {
  return toResult(
    await apiRequest<ActionPermissionDto[]>({
      method: "PATCH",
      path: permissionPath(projectId),
      body: { changes: changes.map(({ actor, action, scope }) => ({ actor: ACTOR_TO_DTO[actor], action: ACTION_TO_DTO[action], scope: SCOPE_TO_DTO[scope] })) },
      signal,
    }),
  );
};
