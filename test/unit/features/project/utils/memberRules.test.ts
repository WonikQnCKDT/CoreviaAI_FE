import { describe, expect, it } from "vitest";
import type { ServerProjectMember } from "@/features/project/api/projectApi";
import {
  actorLabel,
  actorsLabel,
  assignedActorsOf,
  canManageServerMembers,
  changeTypeLabel,
  formatOccurredAt,
  inviteRoleOptions,
  isLastPm,
  pmCountOf,
  roleChangeKind,
  sameActors,
  sortActors,
} from "@/features/project/utils/memberRules";
import { PROJECT_MEMBER_TEXT } from "@/features/project/i18n/member";

const member = (userId: number, actor: ServerProjectMember["actor"], actors: ServerProjectMember["actors"] = [actor]): ServerProjectMember => ({
  userId,
  name: `u${userId}`,
  actor,
  actors,
  assignedTaskCount: 0,
});

describe("canManageServerMembers", () => {
  const members = [member(5, "pm"), member(11, "dev")];

  it("서버 멤버 목록에서 본인이 PM이면 관리할 수 있다", () => {
    expect(canManageServerMembers({ members, viewerUserId: 5, viewerIsExecutive: false })).toBe(true);
  });

  it("PM이 아닌 멤버·멤버가 아닌 사용자는 읽기 전용이다", () => {
    expect(canManageServerMembers({ members, viewerUserId: 11, viewerIsExecutive: false })).toBe(false);
    expect(canManageServerMembers({ members, viewerUserId: 99, viewerIsExecutive: false })).toBe(false);
  });

  it("경영진은 PM으로 보이더라도 읽기 전용이다", () => {
    expect(canManageServerMembers({ members, viewerUserId: 5, viewerIsExecutive: true })).toBe(false);
  });

  it("로그인 정보가 없거나 멤버가 비어 있으면 관리할 수 없다", () => {
    expect(canManageServerMembers({ members, viewerUserId: null, viewerIsExecutive: false })).toBe(false);
    expect(canManageServerMembers({ members: [], viewerUserId: 5, viewerIsExecutive: false })).toBe(false);
  });
});

describe("PM 수와 마지막 PM", () => {
  it("PM 수를 센다 (0명 포함)", () => {
    expect(pmCountOf([])).toBe(0);
    expect(pmCountOf([member(1, "pm"), member(2, "pm"), member(3, "qa")])).toBe(2);
  });

  it("PM이 1명 이하일 때 그 PM만 마지막 PM이다", () => {
    expect(isLastPm(member(1, "pm"), 1)).toBe(true);
    expect(isLastPm(member(1, "pm"), 0)).toBe(true);
    expect(isLastPm(member(1, "pm"), 2)).toBe(false);
    expect(isLastPm(member(2, "dev"), 1)).toBe(false);
  });
});

describe("복수 역할", () => {
  it("중복을 빼고 서버 순서로 맞춰 첫 번째가 대표 역할이 된다(입력은 바꾸지 않는다)", () => {
    const input = ["qa", "dev", "pm", "dev"] as const;
    expect(sortActors(input)).toEqual(["pm", "dev", "qa"]);
    expect(input).toEqual(["qa", "dev", "pm", "dev"]);
    expect(sortActors(["customerLiaison", "biz"])).toEqual(["biz", "customerLiaison"]);
    expect(sortActors([])).toEqual([]);
  });

  it("순서·중복과 관계없이 같은 역할 묶음인지 본다", () => {
    expect(sameActors(["qa", "dev"], ["dev", "qa", "qa"])).toBe(true);
    expect(sameActors(["dev"], ["dev", "qa"])).toBe(false);
    expect(sameActors(["dev"], [])).toBe(false);
  });

  it("이름은 대표 역할부터 나열한다", () => {
    expect(actorsLabel(["dev", "biz"])).toBe("현업 담당자, 개발자");
  });

  it("프로젝트 지정에서 빠진 역할은 변경 시작값에서 뺀다(모두 빠졌으면 빈 값)", () => {
    expect(assignedActorsOf(member(1, "biz", ["biz", "dev"]), ["pm", "dev"])).toEqual(["dev"]);
    expect(assignedActorsOf(member(1, "biz"), ["pm", "dev"])).toEqual([]);
  });
});

describe("roleChangeKind", () => {
  it("PM이 새로 들어오면 PM 추가, 빠지면 PM 해제, PM이 그대로면 역할 변경", () => {
    expect(roleChangeKind(["dev"], ["pm", "dev"])).toBe("pmAdd");
    expect(roleChangeKind(["pm", "qa"], ["qa"])).toBe("pmRelease");
    expect(roleChangeKind(["dev"], ["dev", "qa"])).toBe("role");
    expect(roleChangeKind(["pm"], ["pm", "dev"])).toBe("role");
  });
});

describe("라벨", () => {
  it("화면 역할·추가 액터·없음을 이름으로 바꾼다", () => {
    expect(actorLabel("dev")).toBe("개발자");
    expect(actorLabel("deptStaff")).toBe("부서 담당자");
    expect(actorLabel(null)).toBe(PROJECT_MEMBER_TEXT.noActor);
  });

  it("알려진 변경 유형은 이름으로, 모르는 유형은 원래 값으로", () => {
    expect(changeTypeLabel("pmReleased")).toBe("PM 해제");
    expect(changeTypeLabel("FUTURE_TYPE")).toBe("FUTURE_TYPE");
  });

  it("시각을 locale 형식으로 바꾸고 읽을 수 없는 값은 그대로 둔다", () => {
    expect(formatOccurredAt({ iso: "2026-11-27T01:00:00Z", locale: "ko-KR" })).toMatch(/2026/);
    expect(formatOccurredAt({ iso: "not-a-date", locale: "ko-KR" })).toBe("not-a-date");
    expect(formatOccurredAt({ iso: "", locale: "ko-KR" })).toBe("");
  });
});

describe("inviteRoleOptions", () => {
  it("지정한 액터 중 PM을 빼고 중복 없이 준다", () => {
    expect(inviteRoleOptions(["pm", "dev", "qa", "dev"])).toEqual(["dev", "qa"]);
  });

  it("PM만 지정했거나 비어 있으면 고를 역할이 없다", () => {
    expect(inviteRoleOptions(["pm"])).toEqual([]);
    expect(inviteRoleOptions([])).toEqual([]);
  });
});
