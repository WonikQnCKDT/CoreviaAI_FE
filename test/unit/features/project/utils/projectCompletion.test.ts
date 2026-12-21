import { describe, expect, it } from "vitest";
import { PROJECT_COMPLETION_TEXT as T } from "@/features/project/i18n/ko";
import { completionFailureView, openLeafCount } from "@/features/project/utils/projectCompletion";

const http = (status: number, code: string | null = null) => ({ kind: "http" as const, status, code, message: null });

describe("프로젝트 완료 실패 안내 (SCRUM-133)", () => {
  it("409 PROJECT_HAS_ACTIVE_TASKS는 남은 업무 안내와 WBS 링크, 다시 받지 않는다", () => {
    expect(completionFailureView(http(409, "PROJECT_HAS_ACTIVE_TASKS"))).toEqual({ message: T.activeTasks, activeTasks: true, reload: false });
  });

  it("409 PROJECT_ARCHIVED_READ_ONLY는 보관 안내만 하고 다시 받지 않는다(다시 받아도 같은 결과)", () => {
    expect(completionFailureView(http(409, "PROJECT_ARCHIVED_READ_ONLY"))).toEqual({ message: T.archived, activeTasks: false, reload: false });
  });

  it("그 밖의 409(버전 충돌)는 충돌 안내와 함께 화면 프로젝트를 다시 받는다", () => {
    expect(completionFailureView(http(409, "CONCURRENT_MODIFICATION"))).toEqual({ message: T.conflict, activeTasks: false, reload: true });
    expect(completionFailureView(http(409))).toEqual({ message: T.conflict, activeTasks: false, reload: true });
  });

  it("403은 PM 전용 안내, 404·500·네트워크·시간 초과는 일반 실패 안내", () => {
    expect(completionFailureView(http(403)).message).toBe(T.forbidden);
    for (const failure of [http(404), http(500), { kind: "network" as const }, { kind: "timeout" as const }]) {
      expect(completionFailureView(failure)).toEqual({ message: T.failed, activeTasks: false, reload: false });
    }
  });
});

describe("완료되지 않은 말단 업무 수", () => {
  it("빈 목록은 0, 완료가 아닌 것만 센다(첫·마지막 항목 포함)", () => {
    expect(openLeafCount([])).toBe(0);
    expect(openLeafCount([{ status: "done" }, { status: "done" }])).toBe(0);
    expect(openLeafCount([{ status: "todo" }, { status: "done" }, { status: "review" }])).toBe(2);
  });
});
