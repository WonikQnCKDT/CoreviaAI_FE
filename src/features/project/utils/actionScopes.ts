import type { ActionPermission, PermissionScope, ProjectAction } from "@/features/project/api/actionPermissionApi";
import type { ProjectActor, ProjectFeature } from "@/features/project/api/projectApi";

/**
 * 내가 맡은 역할로 할 수 있는 행위와 범위 (NFR-05, FR-PRJ-15. BE ProjectActionPolicy.resolve와 같은 규칙).
 * 화면에서 버튼을 미리 숨기는 용도이고 최종 판정은 서버가 한다.
 * 들어 있지 않은 행위는 할 수 없다(기본 거부).
 */
export type ActionScopes = Partial<Record<ProjectAction, PermissionScope>>;

const WIDTH: Record<PermissionScope, number> = { none: 0, own: 1, all: 2 };

export const actionScopesOf = function ({
  permissions,
  actors,
  features,
}: {
  permissions: readonly ActionPermission[];
  /** 맡은 역할 전체. 멤버가 아니거나 경영진이면 빈 배열 */
  actors: readonly ProjectActor[];
  /** 켜진 기능. 화면이 그 기능을 이미 확인했으면(기능 API가 404를 주지 않았으면) 생략한다 */
  features?: readonly ProjectFeature[];
}): ActionScopes {
  const scopes: ActionScopes = {};
  permissions.forEach(({ actor, action, feature, scope }) => {
    if (!actors.includes(actor)) return;
    if (features && feature !== null && !features.includes(feature)) return;
    // 역할이 여러 개면 가장 넓은 범위를 쓴다
    if (WIDTH[scope] > WIDTH[scopes[action] ?? "none"]) scopes[action] = scope;
  });
  return scopes;
};

export const canDo = (scopes: ActionScopes, action: ProjectAction) => (scopes[action] ?? "none") !== "none";

/** 항목 하나에 대한 행위. 전체면 모두, 본인이면 own일 때만 */
export const canDoOn = (scopes: ActionScopes, action: ProjectAction, own: boolean) => scopes[action] === "all" || (scopes[action] === "own" && own);
