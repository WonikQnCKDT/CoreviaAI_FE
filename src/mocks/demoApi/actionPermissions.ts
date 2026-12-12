import { isRecord } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";

/**
 * 데모 행위 권한 표(FR-PRJ-15). BE ProjectAction·ProjectActionDefaults·ProjectActionPolicy와 같은 값·규칙이다.
 * 저장값은 기본값과 달라진 칸만 갖는다.
 */

type Scope = "ALL" | "OWN" | "NONE";

const ACTORS = ["PM", "BUSINESS_OWNER", "DEVELOPER", "QA", "DEPT_STAFF", "CUSTOMER_LIAISON"] as const;
type Actor = (typeof ACTORS)[number];
const SOFTWARE_ACTORS: readonly Actor[] = ["BUSINESS_OWNER", "DEVELOPER", "QA"];
const SCOPES: readonly unknown[] = ["ALL", "OWN", "NONE"];

/** software: 현업 담당자·개발자·QA 순서의 기본값(요구사항 명세서 3.3) */
const ACTIONS = [
  { action: "PERMISSION_MANAGE", feature: null, pmRequired: true, pmOnly: true, software: ["NONE", "NONE", "NONE"] },
  { action: "MEMBER_MANAGE", feature: null, pmRequired: true, pmOnly: true, software: ["NONE", "NONE", "NONE"] },
  { action: "PROJECT_SETTINGS", feature: null, pmRequired: true, pmOnly: true, software: ["NONE", "NONE", "NONE"] },
  { action: "WBS_EDIT", feature: "WBS", pmRequired: true, pmOnly: false, software: ["NONE", "OWN", "OWN"] },
  { action: "MILESTONE_EDIT", feature: "WBS", pmRequired: true, pmOnly: false, software: ["NONE", "NONE", "NONE"] },
  { action: "TASK_EDIT", feature: "WBS", pmRequired: true, pmOnly: false, software: ["NONE", "OWN", "OWN"] },
  { action: "CALENDAR_EDIT", feature: "CALENDAR", pmRequired: true, pmOnly: false, software: ["NONE", "OWN", "OWN"] },
  { action: "ISSUE_WORKFLOW", feature: "ISSUE", pmRequired: true, pmOnly: false, software: ["NONE", "OWN", "ALL"] },
  { action: "KANBAN_MOVE", feature: "KANBAN", pmRequired: false, pmOnly: false, software: ["NONE", "OWN", "OWN"] },
  { action: "COMMENT_WRITE", feature: "KANBAN", pmRequired: false, pmOnly: false, software: ["ALL", "ALL", "ALL"] },
  { action: "MEETING_EDIT", feature: "MEETING", pmRequired: false, pmOnly: false, software: ["OWN", "OWN", "OWN"] },
  { action: "NOTE_EDIT", feature: "NOTE", pmRequired: true, pmOnly: false, software: ["OWN", "OWN", "OWN"] },
  { action: "BOARD_POST", feature: "BOARD", pmRequired: false, pmOnly: false, software: ["OWN", "OWN", "OWN"] },
  { action: "DELIVERABLE_SUBMIT", feature: "DELIVERABLE", pmRequired: false, pmOnly: false, software: ["NONE", "OWN", "OWN"] },
  { action: "DELIVERABLE_REVIEW", feature: "DELIVERABLE", pmRequired: false, pmOnly: false, software: ["ALL", "NONE", "ALL"] },
  { action: "ISSUE_EDIT", feature: "ISSUE", pmRequired: false, pmOnly: false, software: ["OWN", "OWN", "OWN"] },
  { action: "FILE_UPLOAD", feature: "FILE", pmRequired: false, pmOnly: false, software: ["ALL", "ALL", "ALL"] },
] as const satisfies readonly { action: string; feature: string | null; pmRequired: boolean; pmOnly: boolean; software: readonly [Scope, Scope, Scope] }[];

export type DemoAction = (typeof ACTIONS)[number]["action"];

/** "액터:행위" → 범위. 저장소에서 읽은 값이라 쓸 때 다시 확인한다 */
export type DemoActionScopes = Record<string, unknown>;

const isScope = (value: unknown): value is Scope => SCOPES.includes(value);
const keyOf = (actor: unknown, action: unknown) => `${String(actor)}:${String(action)}`;

const defaultScope = function (actor: Actor, { action, software }: (typeof ACTIONS)[number]): Scope {
  // PM은 자기 승인을 막기 위해 산출물 승인만 갖지 않는다
  if (actor === "PM") return action === "DELIVERABLE_REVIEW" ? "NONE" : "ALL";
  return software[SOFTWARE_ACTORS.indexOf(actor)] ?? "NONE";
};

export const actionPermissionRows = (saved: DemoActionScopes) =>
  ACTIONS.flatMap((definition) =>
    ACTORS.map((actor) => {
      const { action, feature, pmRequired, pmOnly } = definition;
      const scope = saved[keyOf(actor, action)];
      return { actor, action, feature, pmRequired, pmOnly, scope: isScope(scope) ? scope : defaultScope(actor, definition) };
    }),
  );

export type ActionPermissionUpdate = { ok: true; next: DemoActionScopes; changed: boolean } | { ok: false; message: string; code: string | null };

/** 요청 전체를 검사하고 다음 저장값을 만든다. 한 칸이라도 어긋나면 아무것도 바꾸지 않는다(모두 400) */
export const applyActionPermissions = function ({
  saved,
  changes,
  actors,
  features,
  gateApprover,
}: {
  saved: DemoActionScopes;
  changes: unknown;
  /** 프로젝트에 지정한 액터·켜진 기능(서버 enum 이름) */
  actors: string[];
  features: string[];
  /** 게이트 승인 액터. 이 액터의 산출물 승인 권한은 낮출 수 없다 */
  gateApprover: string | null;
}): ActionPermissionUpdate {
  const reject = (message: string, code: string | null = null): ActionPermissionUpdate => ({ ok: false, message, code });
  if (!Array.isArray(changes) || changes.length === 0) return reject(DEMO_TEXT.invalidRequest);
  const rows = new Map(actionPermissionRows(saved).map((row) => [keyOf(row.actor, row.action), row]));

  const parsed: { key: string; scope: Scope; row: ReturnType<typeof actionPermissionRows>[number] }[] = [];
  for (const change of changes as unknown[]) {
    const key = isRecord(change) ? keyOf(change.actor, change.action) : "";
    const row = rows.get(key);
    if (!isRecord(change) || !isScope(change.scope) || !row) return reject(DEMO_TEXT.invalidRequest);
    parsed.push({ key, scope: change.scope, row });
  }

  const requested = new Set<string>();
  const next = { ...saved };
  let changed = false;
  for (const { key, scope, row } of parsed) {
    if (requested.has(key)) return reject(DEMO_TEXT.duplicateActionPermission, "DUPLICATE_ACTION_PERMISSION");
    requested.add(key);
    const isPm = row.actor === "PM";
    if (!isPm && !actors.includes(row.actor)) return reject(DEMO_TEXT.actorNotAvailable, "ACTOR_NOT_AVAILABLE");
    if (row.feature !== null && !features.includes(row.feature)) return reject(DEMO_TEXT.actionFeatureDisabled, "ACTION_FEATURE_DISABLED");
    if (row.pmRequired && isPm && scope !== "ALL") return reject(DEMO_TEXT.pmRequiredPermissionLocked, "PM_REQUIRED_PERMISSION_LOCKED");
    if (row.pmOnly && !isPm && scope !== "NONE") return reject(DEMO_TEXT.pmOnlyPermission, "PM_ONLY_PERMISSION");
    if (row.action === "DELIVERABLE_REVIEW" && isPm && scope !== "NONE") return reject(DEMO_TEXT.pmCannotReviewDeliverable, "PM_CANNOT_REVIEW_DELIVERABLE");
    if (row.action === "DELIVERABLE_REVIEW" && row.actor === gateApprover && scope !== "ALL") return reject(DEMO_TEXT.gateApproverRequired, "GATE_APPROVER_REQUIRED");
    if (row.scope === scope) continue;
    next[key] = scope;
    changed = true;
  }
  return { ok: true, next, changed };
};
