import type { ProjectActor, ServerProjectMember } from "@/features/project/api/projectApi";
import type { RoleKey } from "@/types";
import { ROLE_LABEL } from "@/shared/i18n/catalog/status";
import { MEMBER_CHANGE_LABEL, MEMBER_EXTRA_ACTOR_LABEL, PROJECT_MEMBER_TEXT } from "@/features/project/i18n/member";

/**
 * 멤버·역할 관리 화면 규칙 (FR-PRJ-04, BE ProjectMemberPolicy와 같은 기준).
 * 화면은 미리 막아 실수를 줄이고, 최종 판정(마지막 PM·승인자·지정 액터)은 서버가 한다.
 */

/** BE ProjectMemberPolicy.MIN_PM_COUNT */
export const MIN_PM_COUNT = 1;

const ROLE_KEYS: readonly string[] = ["pm", "biz", "dev", "qa"];

export const actorLabel = function (actor: ProjectActor | null): string {
  if (actor === null) return PROJECT_MEMBER_TEXT.noActor;
  if (ROLE_KEYS.includes(actor)) return ROLE_LABEL[actor as RoleKey];
  return MEMBER_EXTRA_ACTOR_LABEL[actor as keyof typeof MEMBER_EXTRA_ACTOR_LABEL] ?? actor;
};

/** BE ProjectActor 순서. 대표 역할은 이 순서에서 가장 앞이다(PM이 있으면 PM) */
const ACTOR_ORDER: readonly ProjectActor[] = ["pm", "biz", "dev", "qa", "deptStaff", "customerLiaison"];

/** 중복을 빼고 서버와 같은 순서로 맞춘다. 첫 번째가 대표 역할이다. */
export const sortActors = <T extends ProjectActor>(actors: readonly T[]): T[] =>
  [...new Set(actors)].sort((a, b) => ACTOR_ORDER.indexOf(a) - ACTOR_ORDER.indexOf(b));

export const actorsLabel = (actors: readonly ProjectActor[]) => sortActors(actors).map(actorLabel).join(", ");

export const sameActors = (a: readonly ProjectActor[], b: readonly ProjectActor[]) => sortActors(a).join() === sortActors(b).join();

/** 모르는 변경 유형은 서버 값을 그대로 보여 준다. */
export const changeTypeLabel = (changeType: string) => MEMBER_CHANGE_LABEL[changeType] ?? changeType;

export const pmCountOf = (members: ServerProjectMember[]) => members.filter(({ actor }) => actor === "pm").length;

/**
 * 멤버를 관리(역할 변경·제외)할 수 있는지. 서버 멤버 목록에서 본인이 PM일 때만이다.
 * 경영진은 프로젝트에서 읽기 전용이라 PM이 될 수 없지만, 화면에서도 한 번 더 막는다.
 */
export const canManageServerMembers = function ({
  members,
  viewerUserId,
  viewerIsExecutive,
}: {
  members: ServerProjectMember[];
  viewerUserId: number | null;
  viewerIsExecutive: boolean;
}) {
  if (viewerUserId === null || viewerIsExecutive) return false;
  return members.some(({ userId, actor }) => userId === viewerUserId && actor === "pm");
};

/** 마지막 PM은 해제·제외할 수 없다(409 LAST_PM_REQUIRED를 미리 막는다). */
export const isLastPm = (member: ServerProjectMember, pmCount: number) => member.actor === "pm" && pmCount <= MIN_PM_COUNT;

/**
 * 멤버가 맡은 역할 중 프로젝트에 지정된 것만. 지정에서 빠진 역할을 함께 보내면 서버가 변경 전체를 거부하므로(400),
 * 역할을 바꿀 때는 이 값에서 시작한다.
 */
export const assignedActorsOf = (member: ServerProjectMember, projectActors: readonly ProjectActor[]) =>
  member.actors.filter((actor) => projectActors.includes(actor));

export type RoleChangeKind = "pmAdd" | "pmRelease" | "role";

/** PM이 새로 들어오면 PM 추가, 빠지면 PM 해제, PM은 그대로면 역할 변경(BE ProjectMemberService.changeTypeOf) */
export const roleChangeKind = function (before: readonly ProjectActor[], after: readonly ProjectActor[]): RoleChangeKind {
  const wasPm = before.includes("pm");
  const becomesPm = after.includes("pm");
  if (wasPm === becomesPm) return "role";
  return becomesPm ? "pmAdd" : "pmRelease";
};

const pageLocale = function () {
  if (typeof document === "undefined") return "ko-KR";
  return document.documentElement.lang || "ko-KR";
};

/** 서버 시각(UTC ISO)을 화면 locale 기준 날짜·시각으로 표시한다. 읽을 수 없으면 원래 값을 그대로 둔다. */
export const formatOccurredAt = function ({ iso, locale = pageLocale() }: { iso: string; locale?: string }) {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

/** 한 번에 초대할 수 있는 최대 인원 (BE InviteMembersRequest, CreateProjectRequest.MAX_INITIAL_MEMBERS) */
export const MAX_INVITE_MEMBERS = 100;

/** 초대 역할 선택지: 지정한 액터 중 PM 제외(서버는 초대로 PM을 주면 400 PM_ROLE_NOT_INVITABLE), 중복 없이 지정 순서대로 */
export const inviteRoleOptions = (actors: ProjectActor[]): ProjectActor[] => [...new Set(actors)].filter((actor) => actor !== "pm");
