import { describe, expect, it } from "vitest";
import type { TodoItem } from "@/features/mywork/api/todoApi";
import { MY_RISK_TEXT as T, TODO_TEXT } from "@/features/mywork/i18n/ko";
import { canEditProgress, completionFailureReason, parseProgress, progressFailureView, riskLinkOf } from "@/features/mywork/utils/todoRisk";

const task = (overrides: Partial<TodoItem> = {}): TodoItem => ({
  id: 11, source: "task", key: "task-11", title: "t", dueDate: null, done: false, projectId: 77, taskStatus: "progress", urgency: 4, overdue: false,
  taskProgress: 40, taskVersion: 5, leafTask: true, risk: { snapshotId: 301, baseDate: "2026-12-16", delayJudgment: "delayRisk" }, ...overrides,
});

describe("todoRisk", () => {
  it("판정 링크는 지연 탭·업무·분석을 담고, 판정이나 프로젝트가 없으면 null", () => {
    expect(riskLinkOf(task())).toBe("/projects/77/risk?tab=delay&taskId=11&snapshotId=301");
    expect(riskLinkOf(task({ risk: null }))).toBeNull();
    expect(riskLinkOf(task({ projectId: null }))).toBeNull();
  });

  it("진척률 수정은 말단 배정 업무이고 version을 알 때만", () => {
    expect(canEditProgress(task())).toBe(true);
    expect(canEditProgress(task({ taskVersion: 0 }))).toBe(true);
    expect(canEditProgress(task({ leafTask: false }))).toBe(false);
    expect(canEditProgress(task({ taskVersion: null }))).toBe(false);
    expect(canEditProgress(task({ source: "personal" }))).toBe(false);
    expect(canEditProgress(task({ projectId: null }))).toBe(false);
  });

  it("진척률 입력은 0~100 정수만", () => {
    expect(parseProgress("0")).toBe(0);
    expect(parseProgress(" 100 ")).toBe(100);
    for (const raw of ["", "101", "-1", "1.5", "abc", "1e2", "0100"]) expect(parseProgress(raw), raw).toBeNull();
  });

  it("실패 안내: 409·404·시간 초과는 다시 받고, 403·400·네트워크·5xx는 그대로", () => {
    const http = (status: number, message: string | null = null) => ({ kind: "http" as const, status, code: null, message });
    expect(progressFailureView(http(409))).toEqual({ message: T.progressConflict, reload: true });
    expect(progressFailureView(http(404))).toEqual({ message: T.progressNotFound, reload: true });
    expect(progressFailureView({ kind: "timeout" })).toEqual({ message: T.progressTimeout, reload: true });
    expect(progressFailureView(http(403))).toEqual({ message: T.progressForbidden, reload: false });
    expect(progressFailureView(http(400, "완료 업무는 100%만"))).toEqual({ message: "완료 업무는 100%만", reload: false });
    expect(progressFailureView({ kind: "network" })).toEqual({ message: TODO_TEXT.network, reload: false });
    expect(progressFailureView(http(503))).toEqual({ message: TODO_TEXT.serverError, reload: false });
  });
});

describe("100% 저장 뒤 완료 처리 실패 이유", () => {
  const http = (status: number) => ({ kind: "failed" as const, failure: { kind: "http" as const, status, code: null, message: null } });

  it("완료되면 null, 칸반 꺼짐·완료 컬럼 없음은 각자의 안내", () => {
    expect(completionFailureReason({ kind: "done" })).toBeNull();
    expect(completionFailureReason({ kind: "kanbanOff" })).toBe(T.statusKanbanOff);
    expect(completionFailureReason({ kind: "noColumn" })).toBe(T.statusNoColumn);
  });

  it("카드 이동 403은 권한, 409는 충돌, 그 밖의 실패는 다시 시도 안내", () => {
    expect(completionFailureReason(http(403))).toBe(T.statusForbidden);
    expect(completionFailureReason(http(409))).toBe(T.statusConflict);
    expect(completionFailureReason(http(500))).toBe(T.statusFailed);
    expect(completionFailureReason({ kind: "failed", failure: { kind: "network" } })).toBe(T.statusFailed);
    expect(completionFailureReason({ kind: "failed", failure: { kind: "timeout" } })).toBe(T.statusFailed);
  });
});
