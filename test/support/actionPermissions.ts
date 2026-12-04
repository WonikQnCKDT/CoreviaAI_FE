import type { ActionPermission, PermissionScope, ProjectAction } from "@/features/project/api/actionPermissionApi";
import type { ProjectActor } from "@/features/project/api/projectApi";
import { defaultActionPermissions } from "@/features/project/utils/actionPermissionDefaults";
import { actionScopesOf } from "@/features/project/utils/actionScopes";
import type { WbsViewer } from "@/features/wbs/utils/wbsRules";
import { actionPermissionRows } from "@/mocks/demoApi/actionPermissions";

/** 명세 3.3 기본값에서 몇 칸만 바꾼 권한 표. 키는 "역할:행위" */
export const permissionsWith = (changes: Partial<Record<`${ProjectActor}:${ProjectAction}`, PermissionScope>> = {}): ActionPermission[] =>
  defaultActionPermissions().map((row) => ({ ...row, scope: changes[`${row.actor}:${row.action}`] ?? row.scope }));

export const viewerOf = (userId: number | null, actors: readonly ProjectActor[], changes: Parameters<typeof permissionsWith>[0] = {}): WbsViewer => ({
  userId,
  actors,
  scopes: actionScopesOf({ permissions: permissionsWith(changes), actors }),
});

/** GET /action-permissions 응답. changes는 서버 값("DEVELOPER:WBS_EDIT": "NONE") */
export const permissionsDto = (changes: Record<string, "ALL" | "OWN" | "NONE"> = {}) => actionPermissionRows(changes);
