import { describe, expect, it } from "vitest";
import type { ApiFailure } from "@/shared/api/client";
import { toOverload } from "@/features/risk/api/overloadApi";
import { OVERLOAD_TEXT } from "@/features/risk/i18n/ko";
import { interpretOverloadFailure, overBy } from "@/features/risk/utils/overloadRules";

const http = (status: number, message: string | null = null): ApiFailure => ({ kind: "http", status, code: null, message });
const assignee = (overrides: Record<string, unknown> = {}) => ({ userId: 11, name: "이개발", allocationPercent: 150.0, allocatedEffort: 15.0, availableDays: 10, ...overrides });

describe("인력 편중 응답 변환 (FR-AIR-03, SCRUM-137)", () => {
  it("담당자 범위: 숫자·문자열 BigDecimal을 숫자로 바꾸고, 많이 넘친 사람부터 정렬한다", () => {
    const result = toOverload({
      scope: "ASSIGNEES", thresholdPercent: 120, runDate: "2026-11-28",
      assignees: [assignee({ userId: 12, name: "박QA", allocationPercent: "125.5", allocatedEffort: "12.55" }), assignee()],
      departments: [],
    } as never);
    expect(result).toEqual({
      scope: "assignees", thresholdPercent: 120, runDate: "2026-11-28",
      assignees: [
        { userId: 11, name: "이개발", allocationPercent: 150, allocatedEffort: 15, availableDays: 10 },
        { userId: 12, name: "박QA", allocationPercent: 125.5, allocatedEffort: 12.55, availableDays: 10 },
      ],
    });
  });

  it("부서 범위(경영진): 서버가 사람 목록을 실어 보내도 버린다(개인 단위 업무량 비노출)", () => {
    const result = toOverload({
      scope: "DEPARTMENTS", thresholdPercent: 120, runDate: "2026-11-28",
      assignees: [assignee()],
      departments: [{ departmentId: 3, name: "개발팀", overloadedCount: 2 }, { departmentId: null, name: "소속 없음", overloadedCount: 1 }],
    } as never);
    expect(result).toEqual({
      scope: "departments", thresholdPercent: 120, runDate: "2026-11-28",
      departments: [{ departmentId: 3, name: "개발팀", overloadedCount: 2 }, { departmentId: null, name: "소속 없음", overloadedCount: 1 }],
    });
    expect(JSON.stringify(result)).not.toContain("이개발");
  });

  it("계산한 적이 없으면(runDate null) 빈 목록, 깨진 행은 버리고, 모르는 scope는 null(실패)", () => {
    expect(toOverload({ scope: "ASSIGNEES", thresholdPercent: 120, runDate: null, assignees: null, departments: null } as never)).toEqual({
      scope: "assignees", thresholdPercent: 120, runDate: null, assignees: [],
    });
    const broken = toOverload({
      scope: "ASSIGNEES", thresholdPercent: 120, runDate: "2026/11/28",
      assignees: [assignee({ userId: 0 }), assignee({ allocationPercent: "abc" }), assignee({ availableDays: -1 })],
      departments: [],
    } as never);
    expect(broken).toMatchObject({ runDate: null, assignees: [{ userId: 11, availableDays: 0 }] });
    expect(toOverload({ scope: "PEOPLE", thresholdPercent: 120, runDate: null, assignees: [], departments: [] } as never)).toBeNull();
  });
});

describe("인력 편중 실패 해석·표시", () => {
  it("403은 권한 안내(데이터 없음), 404·5xx·네트워크·시간 초과·그 밖은 문구", () => {
    expect(interpretOverloadFailure(http(403, "인력 편중은 PM…"))).toEqual({ kind: "forbidden" });
    expect(interpretOverloadFailure(http(404))).toEqual({ kind: "message", message: OVERLOAD_TEXT.notFound });
    expect(interpretOverloadFailure(http(502))).toEqual({ kind: "message", message: OVERLOAD_TEXT.serverError });
    expect(interpretOverloadFailure({ kind: "network" })).toEqual({ kind: "message", message: OVERLOAD_TEXT.network });
    expect(interpretOverloadFailure({ kind: "timeout" })).toEqual({ kind: "message", message: OVERLOAD_TEXT.timeout });
    expect(interpretOverloadFailure(http(400, "잘못된 요청"))).toEqual({ kind: "message", message: "잘못된 요청" });
  });

  it("임계값 초과분: 넘으면 차이, 같거나 아래면 0", () => {
    expect(overBy(150, 120)).toBe(30);
    expect(overBy(120, 120)).toBe(0);
    expect(overBy(90, 120)).toBe(0);
  });
});
