import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { actionPermissionRows, type DemoAction, type DemoActionScopes } from "@/mocks/demoApi/actionPermissions";
import { fail, isRecord, type DemoContext, type DemoResult } from "@/mocks/demoApi/http";
import { demoMemberRoles } from "@/mocks/demoApi/projectMembers";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import type { DemoState, Project, ProjectFeatureKey, RoleKey } from "@/types";

/** 프로젝트 설정 데모 API의 저장 키. 권한 표도 여기에 있다 */
export const DEMO_PROJECT_STORAGE_KEY = "coreviaai-demo-api-project-v1";

const ACTOR_TO_DTO: Record<RoleKey, string> = { pm: "PM", biz: "BUSINESS_OWNER", dev: "DEVELOPER", qa: "QA" };

/** 기본값에서 바꾼 권한. 멤버·설정에서 저장한 적이 없으면 생성 화면에서 고른 값 */
export const demoActionScopesOf = function (saved: unknown, project: Project): DemoActionScopes {
  const scopes = isRecord(saved) ? saved[project.id] : undefined;
  if (isRecord(scopes)) return scopes;
  return isRecord(project.initialActionScopes) ? project.initialActionScopes : {};
};

const readSaved = function (context: DemoContext): unknown {
  try {
    const meta: unknown = JSON.parse(context.storage.getItem(DEMO_PROJECT_STORAGE_KEY) ?? "null");
    return isRecord(meta) ? meta.actionScopes : undefined;
  } catch {
    // 프로젝트 설정 데모 API도 깨진 저장값은 없는 것으로 보고 기본값을 쓴다
    return undefined;
  }
};

export type DemoGate = { pass: true; isPm: boolean; all: boolean } | { pass: false; result: DemoResult };

/**
 * 변경 요청의 행위 권한(BE ProjectActionGate, NFR-05 1~4단계). 프로젝트를 볼 수 있는지는 먼저 확인하고 부른다.
 * 시스템 역할 → 프로젝트 참여 → 기능 활성 → 역할들의 가장 넓은 범위 순서로 보고, 어느 단계에서도 허용되지 않으면 거부한다.
 * 통과해도 담당·작성 여부와 PM 전용 같은 업무 규칙은 부르는 쪽이 확인한다.
 */
export const demoActionGate = function (context: DemoContext, scope: { state: DemoState; project: Project; me: string }, action: DemoAction): DemoGate {
  const { state, project, me } = scope;
  const deny = (): DemoGate => ({ pass: false, result: fail(403, DEMO_TEXT.actionForbidden, "PROJECT_ACTION_FORBIDDEN") });
  if (state.users.find((user) => user.id === me)?.systemRole !== "user") return deny();
  const roles = demoMemberRoles(project, me);
  if (roles.length === 0) return deny();
  const rows = actionPermissionRows(demoActionScopesOf(readSaved(context), project)).filter((row) => row.action === action);
  const feature = rows[0]?.feature?.toLowerCase() as ProjectFeatureKey | undefined;
  if (feature && !effectiveFeatures(project).includes(feature)) return { pass: false, result: fail(404, DEMO_TEXT.featureDisabled, "FEATURE_DISABLED") };
  const actors = roles.map((role) => ACTOR_TO_DTO[role]);
  const scopes = rows.filter((row) => actors.includes(row.actor)).map((row) => row.scope);
  const isPm = roles.includes("pm");
  if (scopes.includes("ALL")) return { pass: true, isPm, all: true };
  return scopes.includes("OWN") ? { pass: true, isPm, all: false } : deny();
};
