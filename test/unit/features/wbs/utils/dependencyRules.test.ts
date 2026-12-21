import { describe, expect, it } from "vitest";
import type { ApiFailure } from "@/shared/api/client";
import type { Predecessor } from "@/features/wbs/api/dependencyApi";
import type { WbsItem } from "@/features/wbs/api/wbsApi";
import { DEPENDENCY_TEXT, WBS_TEXT } from "@/features/wbs/i18n/ko";
import {
  canEditDependencies,
  interpretDependencyFailure,
  predecessorCandidates,
  predecessorDelayLabel,
  predecessorOptions,
  successorImpactLabel,
  validatePredecessorSelection,
} from "@/features/wbs/utils/dependencyRules";
import type { WbsViewer } from "@/features/wbs/utils/wbsRules";
import { viewerOf } from "@test/support/actionPermissions";

const item = (overrides: Partial<WbsItem> = {}): WbsItem => ({
  assignees: [],
  id: 1,
  phaseId: 10,
  parentTaskId: null,
  sortOrder: 1,
  name: "작업",
  description: "",
  assignee: null,
  startDate: "2026-12-01",
  endDate: "2026-12-05",
  scheduleDerived: false,
  estimatedEffort: null,
  estimatedHours: null,
  progress: 0,
  status: "todo",
  source: "manual",
  version: 0,
  subtasks: [],
  ...overrides,
});

const predecessor = (overrides: Partial<Predecessor> = {}): Predecessor => ({
  id: 1,
  parentTaskId: null,
  name: "선행",
  status: "progress",
  endDate: "2026-11-25",
  delayed: false,
  delayDays: 0,
  impactsSuccessor: false,
  ...overrides,
});

const PM: WbsViewer = viewerOf(5, ["pm"]);
const DEV: WbsViewer = viewerOf(5, ["dev"]);
const QA: WbsViewer = viewerOf(5, ["qa"]);
const BIZ: WbsViewer = viewerOf(5, ["biz"]);
const OUTSIDER: WbsViewer = viewerOf(5, []);

const http = (status: number, message = ""): ApiFailure => ({ kind: "http", status, message }) as ApiFailure;

/** 작업 A(1) > 하위 A-1(11)·A-2(12), 작업 B(2) > 하위 B-1(21), 작업 C(3) */
const tree = [
  item({ id: 1, name: "A", subtasks: [item({ id: 11, parentTaskId: 1, name: "A-1" }), item({ id: 12, parentTaskId: 1, name: "A-2" })] }),
  item({ id: 2, name: "B", subtasks: [item({ id: 21, parentTaskId: 2, name: "B-1" })] }),
  item({ id: 3, name: "C" }),
];

describe("canEditDependencies", () => {
  it("PM은 누구 작업이든 바꿀 수 있다", () => {
    expect(canEditDependencies(PM, item({ assignee: { id: 99, name: "남" } }))).toBe(true);
  });

  it("개발자·QA는 본인 담당 작업만 바꿀 수 있다", () => {
    const mine = item({ assignee: { id: 5, name: "나" } });
    const others = item({ assignee: { id: 99, name: "남" } });
    expect(canEditDependencies(DEV, mine)).toBe(true);
    expect(canEditDependencies(QA, mine)).toBe(true);
    expect(canEditDependencies(DEV, others)).toBe(false);
    expect(canEditDependencies(DEV, item({ assignee: null }))).toBe(false);
  });

  it("현업 담당자·멤버 아닌 열람자는 본인 담당이어도 바꿀 수 없다", () => {
    const mine = item({ assignee: { id: 5, name: "나" } });
    expect(canEditDependencies(BIZ, mine)).toBe(false);
    expect(canEditDependencies(OUTSIDER, mine)).toBe(false);
  });
});

describe("predecessorCandidates", () => {
  it("최상위 작업이면 자기 자신과 자기 하위작업을 빼고 나머지를 트리 순서로 준다", () => {
    expect(predecessorCandidates(tree, tree[0]).map((o) => o.id)).toEqual([2, 21, 3]);
  });

  it("하위작업이면 자기 자신과 상위 작업을 빼고, 형제 하위작업은 고를 수 있다", () => {
    const sub = tree[0].subtasks[0];
    expect(predecessorCandidates(tree, sub).map((o) => o.id)).toEqual([12, 2, 21, 3]);
  });

  it("하위작업은 depth 1로 표시한다", () => {
    expect(predecessorCandidates(tree, tree[2]).find((o) => o.id === 21)?.depth).toBe(1);
    expect(predecessorCandidates(tree, tree[2]).find((o) => o.id === 2)?.depth).toBe(0);
  });

  it("작업이 하나뿐이면 고를 것이 없다", () => {
    const only = [item({ id: 1 })];
    expect(predecessorCandidates(only, only[0])).toEqual([]);
  });

  it("빈 트리면 빈 목록이다", () => {
    expect(predecessorCandidates([], item({ id: 1 }))).toEqual([]);
  });
});

describe("predecessorOptions", () => {
  it("이미 연결됐지만 후보에 없는 선행(트리에 아직 없음·계층 관계)은 끝에 붙여 보여 준다", () => {
    const candidates = predecessorCandidates(tree, tree[0]);
    const linked = [predecessor({ id: 2, name: "B" }), predecessor({ id: 11, parentTaskId: 1, name: "A-1" }), predecessor({ id: 900, name: "새 작업" })];
    const options = predecessorOptions(candidates, linked);
    expect(options.map((o) => o.id)).toEqual([2, 21, 3, 11, 900]);
    expect(options.find((o) => o.id === 11)?.depth).toBe(1);
    expect(options.find((o) => o.id === 900)?.depth).toBe(0);
  });

  it("연결이 없으면 후보 그대로다", () => {
    const candidates = predecessorCandidates(tree, tree[0]);
    expect(predecessorOptions(candidates, [])).toEqual(candidates);
  });
});

describe("validatePredecessorSelection", () => {
  it("자기 자신·0·음수·소수를 빼고 중복은 하나로, 순서는 지킨다", () => {
    expect(validatePredecessorSelection(1, [3, 1, 0, -2, 2.5, 3, 2])).toEqual({ ok: true, ids: [3, 2] });
  });

  it("빈 선택은 모두 해제다", () => {
    expect(validatePredecessorSelection(1, [])).toEqual({ ok: true, ids: [] });
  });

  it("200개는 되고 201개는 거부한다", () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 2);
    expect(validatePredecessorSelection(1, ids(200))).toMatchObject({ ok: true });
    expect(validatePredecessorSelection(1, ids(201))).toEqual({ ok: false, message: "선행 작업은 최대 200개까지 고를 수 있습니다." });
  });

  it("중복을 빼고 200개면 통과한다", () => {
    const ids = [...Array.from({ length: 200 }, (_, i) => i + 2), 2];
    expect(validatePredecessorSelection(1, ids)).toMatchObject({ ok: true });
  });
});

describe("지연·영향 문구", () => {
  it("지연이면 일수를, 아니면 null을 준다", () => {
    expect(predecessorDelayLabel({ delayed: true, delayDays: 3 })).toBe("3일 지연");
    expect(predecessorDelayLabel({ delayed: false, delayDays: 0 })).toBeNull();
  });

  it("영향 주는 선행 수와 가장 긴 지연 일수로 요약한다", () => {
    const list = [
      predecessor({ id: 1, delayed: true, delayDays: 2, impactsSuccessor: true }),
      predecessor({ id: 2, delayed: true, delayDays: 5, impactsSuccessor: true }),
      // 지연이지만 후행이 이미 끝나 영향이 없다
      predecessor({ id: 3, delayed: true, delayDays: 9, impactsSuccessor: false }),
    ];
    expect(successorImpactLabel(list)).toBe("늦어진 선행 작업 2건이 이 작업에 영향을 줍니다(최대 5일 지연).");
  });

  it("영향 주는 선행이 없으면 null이다(빈 목록 포함)", () => {
    expect(successorImpactLabel([])).toBeNull();
    expect(successorImpactLabel([predecessor({ delayed: false })])).toBeNull();
  });
});

describe("interpretDependencyFailure", () => {
  it("저장 400(순환 등)은 서버 메시지를 그대로, 메시지가 없으면 기본 문구를 보인다", () => {
    expect(interpretDependencyFailure("save", http(400, "선후행 관계에 순환이 있습니다"))).toEqual({ message: "선후행 관계에 순환이 있습니다", reload: false });
    expect(interpretDependencyFailure("save", http(400))).toEqual({ message: DEPENDENCY_TEXT.invalid, reload: false });
  });

  it("저장 403은 권한 안내와 함께 WBS를 다시 받는다", () => {
    expect(interpretDependencyFailure("save", http(403))).toEqual({ message: DEPENDENCY_TEXT.forbidden, reload: true });
  });

  it("404는 조회·저장 모두 작업이 없어졌다고 보고 다시 받는다", () => {
    expect(interpretDependencyFailure("load", http(404))).toEqual({ message: DEPENDENCY_TEXT.notFound, reload: true });
    expect(interpretDependencyFailure("save", http(404))).toEqual({ message: DEPENDENCY_TEXT.notFound, reload: true });
  });

  it("5xx·네트워크·시간 초과는 공통 문구이고 다시 받지 않는다", () => {
    expect(interpretDependencyFailure("load", http(500))).toEqual({ message: WBS_TEXT.serverError, reload: false });
    expect(interpretDependencyFailure("save", { kind: "network" } as ApiFailure)).toEqual({ message: WBS_TEXT.network, reload: false });
    expect(interpretDependencyFailure("save", { kind: "timeout" } as ApiFailure)).toEqual({ message: WBS_TEXT.timeout, reload: false });
  });

  it("조회의 400·403은 공통 문구로 처리한다(조회에서 나오지 않는 상태)", () => {
    expect(interpretDependencyFailure("load", http(400, "x"))).toEqual({ message: WBS_TEXT.unknown, reload: false });
    expect(interpretDependencyFailure("load", http(403))).toEqual({ message: WBS_TEXT.unknown, reload: false });
  });
});
