import { describe, expect, it } from "vitest";
import type { ApiFailure } from "@/shared/api/client";
import type { DraftTask, WbsItem } from "@/features/wbs/api/wbsApi";
import { WBS_DRAFT_TEXT, WBS_FORM_TEXT, WBS_TEXT } from "@/features/wbs/i18n/ko";
import {
  buildApplyBody,
  canAddSubtask,
  canChangeStatus,
  canEditItem,
  canEditProgress,
  canManageWbs,
  canReparent,
  deriveDisplayStatus,
  derivePhaseSummary,
  filterDraftSources,
  firstColumnOfStatus,
  interpretDraftFailure,
  interpretWbsFailure,
  mergeDraftSources,
  moveTarget,
  parseProgress,
  reparentCandidates,
  resolveDropMove,
  resolveDropPosition,
  toReview,
  validateDraftInput,
  validateWbsForm,
  viewerNote,
  type WbsFormValues,
  wbsViewerOf,
  type WbsViewer,
} from "@/features/wbs/utils/wbsRules";
import { permissionsWith, viewerOf } from "@test/support/actionPermissions";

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

const PM: WbsViewer = viewerOf(5, ["pm"]);
const DEV: WbsViewer = viewerOf(11, ["dev"]);
const QA: WbsViewer = viewerOf(12, ["qa"]);
const BIZ: WbsViewer = viewerOf(13, ["biz"]);
const OUTSIDER: WbsViewer = viewerOf(99, []);

const http = (status: number, message: string | null = null): ApiFailure => ({ kind: "http", status, code: null, message });

describe("WBS에서 상태 바꾸기 (2026-11-30 결정, 칸반 카드 이동 API 사용)", () => {
  const mine = item({ assignee: { id: 12, name: "박QA" }, assignees: [{ id: 12, name: "박QA" }, { id: 11, name: "이개발" }] });

  it("PM과 담당자 여러 명 중 누구든(개발자·QA) 바꿀 수 있고, 현업 담당자·외부인은 못 바꾼다", () => {
    expect(canChangeStatus(PM, item())).toBe(true);
    expect(canChangeStatus(DEV, mine)).toBe(true);
    expect(canChangeStatus(QA, mine)).toBe(true);
    expect(canChangeStatus(DEV, item({ assignee: { id: 12, name: "" }, assignees: [{ id: 12, name: "" }] }))).toBe(false);
    expect(canChangeStatus(BIZ, item({ assignee: { id: 13, name: "" }, assignees: [{ id: 13, name: "" }] }))).toBe(false);
    expect(canChangeStatus(OUTSIDER, mine)).toBe(false);
  });

  it("하위작업이 있는 항목은 상태가 자동 계산이라 PM도 못 바꾼다", () => {
    expect(canChangeStatus(PM, item({ subtasks: [item({ id: 2, parentTaskId: 1 })] }))).toBe(false);
  });

  it("그 상태의 첫 컬럼(정렬 순서, 같으면 ID)을 고르고, 없으면 null", () => {
    const columns = [
      { id: 7, statusCategory: "progress" as const, sortOrder: 3 },
      { id: 5, statusCategory: "progress" as const, sortOrder: 2 },
      { id: 4, statusCategory: "progress" as const, sortOrder: 2 },
      { id: 1, statusCategory: "todo" as const, sortOrder: 1 },
    ];
    expect(firstColumnOfStatus(columns, "progress")).toBe(4);
    expect(firstColumnOfStatus(columns, "todo")).toBe(1);
    expect(firstColumnOfStatus(columns, "done")).toBeNull();
    expect(firstColumnOfStatus([], "todo")).toBeNull();
  });
});

describe("권한 표시 (3.3 WBS-01)", () => {
  const mine = item({ assignee: { id: 11, name: "이개발" } });
  const others = item({ assignee: { id: 12, name: "박품질" } });

  it("PM은 전부 할 수 있다", () => {
    expect(canManageWbs(PM)).toBe(true);
    expect(canAddSubtask(PM, others)).toBe(true);
    expect(canEditItem(PM, others)).toBe(true);
  });

  it("개발자는 본인 담당 작업만 수정하고 그 아래에만 하위작업을 추가한다", () => {
    expect(canManageWbs(DEV)).toBe(false);
    expect(canAddSubtask(DEV, mine)).toBe(true);
    expect(canEditItem(DEV, mine)).toBe(true);
    expect(canAddSubtask(DEV, others)).toBe(false);
    expect(canEditItem(DEV, others)).toBe(false);
  });

  it("QA도 개발자와 같다", () => {
    expect(canEditItem(QA, others)).toBe(true);
    expect(canEditItem(QA, mine)).toBe(false);
  });

  it("현업 담당자·멤버 아님은 담당이어도 조회만", () => {
    const bizOwned = item({ assignee: { id: 13, name: "최현업" } });
    expect(canEditItem(BIZ, bizOwned)).toBe(false);
    expect(canAddSubtask(BIZ, bizOwned)).toBe(false);
    expect(canEditItem(OUTSIDER, item())).toBe(false);
    expect(viewerNote(BIZ)).toBe(WBS_TEXT.viewerNote);
    expect(viewerNote(DEV)).toBe(WBS_TEXT.memberNote);
    expect(viewerNote(PM)).toBeNull();
  });

  it("역할이 여러 개면 가장 넓은 권한을 따른다: 현업 담당자를 함께 맡아도 개발자·QA 권한이 남는다", () => {
    const members = [
      { userId: 11, name: "이개발", actor: "biz" as const, actors: ["biz" as const, "dev" as const], assignedTaskCount: 1 },
      { userId: 12, name: "박품질", actor: "biz" as const, actors: ["biz" as const, "qa" as const], assignedTaskCount: 1 },
    ];
    const permissions = permissionsWith();
    const bizDev = wbsViewerOf({ members, userId: 11, permissions });
    expect(canEditItem(bizDev, mine)).toBe(true);
    expect(canAddSubtask(bizDev, mine)).toBe(true);
    expect(canEditItem(bizDev, others)).toBe(false);
    expect(canManageWbs(bizDev)).toBe(false);
    expect(viewerNote(bizDev)).toBe(WBS_TEXT.memberNote);
    expect(canEditItem(wbsViewerOf({ members, userId: 12, permissions }), others)).toBe(true);
    expect(wbsViewerOf({ members, userId: 99, permissions }).actors).toEqual([]);
    expect(wbsViewerOf({ members, userId: null, permissions }).actors).toEqual([]);
    // 경영진은 멤버로 들어가 있어도 조회만
    expect(wbsViewerOf({ members, userId: 11, permissions, readOnly: true })).toEqual({ userId: 11, actors: [], scopes: {} });
  });

  it("권한 표를 바꾸면 따른다: 전체는 남의 업무까지, 없음은 담당 업무도 못 고친다. PM 전용은 전체여도 PM만", () => {
    const all = viewerOf(11, ["dev"], { "dev:wbsEdit": "all" });
    expect(canEditItem(all, others)).toBe(true);
    expect(canAddSubtask(all, others)).toBe(true);
    expect(canManageWbs(all)).toBe(false);
    expect(viewerNote(all)).toBeNull();
    const none = viewerOf(11, ["dev"], { "dev:wbsEdit": "none" });
    expect(canEditItem(none, mine)).toBe(false);
    // WBS 편집만 막혔고 진척률·상태는 그대로 바꿀 수 있다
    expect(canEditProgress(none, mine)).toBe(true);
    expect(canChangeStatus(none, mine)).toBe(true);
    const noTask = viewerOf(11, ["dev"], { "dev:taskEdit": "none", "dev:kanbanMove": "none" });
    expect(canEditItem(noTask, mine)).toBe(true);
    expect(canEditProgress(noTask, mine)).toBe(false);
    expect(canChangeStatus(noTask, mine)).toBe(false);
  });

  it("로그인 사용자 ID를 모르면 담당 판단을 하지 않는다", () => {
    expect(canEditItem(viewerOf(null, ["dev"]), item({ assignee: null }))).toBe(false);
  });

  it("하위작업 아래에는 하위작업을 추가할 수 없고, 하위작업이 있는 작업은 진척률을 직접 고칠 수 없다", () => {
    const sub = item({ id: 2, parentTaskId: 1 });
    expect(canAddSubtask(PM, sub)).toBe(false);
    expect(canEditProgress(PM, item({ subtasks: [sub] }))).toBe(false);
    expect(canEditProgress(PM, sub)).toBe(true);
    expect(canEditProgress(DEV, item({ assignee: { id: 11, name: "" } }))).toBe(true);
  });
});

describe("moveTarget (index는 자신을 뺀 형제 목록 기준)", () => {
  // 서버 최상위 순서: A(단계10) B(단계20) C(단계10) D(단계10)
  const A = item({ id: 1, phaseId: 10 });
  const B = item({ id: 2, phaseId: 20 });
  const C = item({ id: 3, phaseId: 10 });
  const D = item({ id: 4, phaseId: 10 });
  const tree = [A, B, C, D];

  it("같은 단계의 이웃 기준으로 서버 index를 계산한다", () => {
    // C를 위로: 화면 이웃은 A. 자신 뺀 목록 [A,B,D]에서 A 앞 → 0
    expect(moveTarget(tree, C, "up")).toEqual({ parentTaskId: null, index: 0 });
    // C를 아래로: 이웃 D. [A,B,D]에서 D 뒤 → 3
    expect(moveTarget(tree, C, "down")).toEqual({ parentTaskId: null, index: 3 });
    // A를 아래로: 이웃 C. [B,C,D]에서 C 뒤 → 2
    expect(moveTarget(tree, A, "down")).toEqual({ parentTaskId: null, index: 2 });
  });

  it("단계의 처음·끝, 혼자인 항목은 옮기지 않는다", () => {
    expect(moveTarget(tree, A, "up")).toBeNull();
    expect(moveTarget(tree, D, "down")).toBeNull();
    expect(moveTarget(tree, B, "up")).toBeNull();
  });

  it("하위작업은 같은 상위 작업 안에서만", () => {
    const s1 = item({ id: 11, parentTaskId: 5 });
    const s2 = item({ id: 12, parentTaskId: 5 });
    const parent = item({ id: 5, subtasks: [s1, s2] });
    expect(moveTarget([parent], s2, "up")).toEqual({ parentTaskId: 5, index: 0 });
    expect(moveTarget([parent], s1, "down")).toEqual({ parentTaskId: 5, index: 1 });
  });
});

describe("입력 검증", () => {
  const values = (overrides: Partial<WbsFormValues> = {}): WbsFormValues => ({
    name: "작업",
    description: "",
    phaseId: 10,
    assigneeUserIds: [],
    startDate: "2026-12-01",
    endDate: "2026-12-01",
    hours: "",
    ...overrides,
  });

  it("이름 200자는 통과, 201자·공백은 거부", () => {
    expect(validateWbsForm(values({ name: "가".repeat(200) })).ok).toBe(true);
    expect(validateWbsForm(values({ name: "가".repeat(201) }))).toEqual({ ok: false, message: WBS_FORM_TEXT.nameTooLong });
    expect(validateWbsForm(values({ name: "   " }))).toEqual({ ok: false, message: WBS_FORM_TEXT.nameRequired });
  });

  it("설명 2000자 경계", () => {
    expect(validateWbsForm(values({ description: "a".repeat(2000) })).ok).toBe(true);
    expect(validateWbsForm(values({ description: "a".repeat(2001) }))).toEqual({ ok: false, message: WBS_FORM_TEXT.descriptionTooLong });
  });

  it("완료 조건 2000자 경계 및 유형·우선순위 기본값", () => {
    const ok = validateWbsForm(values({ completionCriteria: "c".repeat(2000) }));
    expect(ok).toMatchObject({
      ok: true,
      attributes: { taskType: "task", priority: "medium", completionCriteria: "c".repeat(2000) },
    });
    expect(validateWbsForm(values({ completionCriteria: "c".repeat(2001) }))).toEqual({
      ok: false,
      message: WBS_FORM_TEXT.completionCriteriaTooLong,
    });
    const custom = validateWbsForm(values({ taskType: "defect", priority: "high", completionCriteria: "QA 통과" }));
    expect(custom).toMatchObject({
      ok: true,
      attributes: { taskType: "defect", priority: "high", completionCriteria: "QA 통과" },
    });
  });

  it("기간: 필수, 같은 날은 통과, 시작 > 종료는 거부", () => {
    expect(validateWbsForm(values({ endDate: "" }))).toEqual({ ok: false, message: WBS_FORM_TEXT.dateRequired });
    expect(validateWbsForm(values({ startDate: "2026-12-02" }))).toEqual({ ok: false, message: WBS_FORM_TEXT.dateOrder });
  });

  it.each([
    ["0", false],
    ["-1", false],
    ["799999.3", false],
    ["abc", false],
    ["0.8", true],
    ["799999.2", true],
  ])("예상 소요 시간 %s → 통과 %s", (hours, passes) => {
    const result = validateWbsForm(values({ hours }));
    expect(result.ok).toBe(passes);
    if (!passes) expect(result).toEqual({ ok: false, message: WBS_FORM_TEXT.hoursInvalid });
  });

  it("예상 소요 시간: 처음 값과 같으면 바꾸지 않음, 비우면 삭제, 새 값은 숫자로", () => {
    const same = validateWbsForm(values({ hours: " 16 " }), "16");
    expect(same).toMatchObject({ ok: true, fields: { estimatedHours: 16, hoursChanged: false } });
    const cleared = validateWbsForm(values({ hours: "" }), "16");
    expect(cleared).toMatchObject({ ok: true, fields: { estimatedHours: null, hoursChanged: true } });
    const changed = validateWbsForm(values({ hours: "12.5" }), "16");
    expect(changed).toMatchObject({ ok: true, fields: { estimatedHours: 12.5, hoursChanged: true } });
    // 예전 MD만 있는 업무(처음 값 빈칸)를 그대로 두면 시간을 보내지 않는다
    expect(validateWbsForm(values({ hours: "" }), "")).toMatchObject({ ok: true, fields: { estimatedHours: null, hoursChanged: false } });
  });

  it.each([
    ["0", 0],
    ["100", 100],
    ["101", null],
    ["-1", null],
    ["1.5", null],
    ["", null],
  ])("진척률 %s → %s", (raw, expected) => {
    expect(parseProgress(raw)).toBe(expected);
  });

  it("AI 초안 입력: 목적·요구사항 중 하나 필수, 길이·개수 상한", () => {
    const base = { projectPurpose: "", requirementsText: "", constraints: [], userInstruction: "", noteIds: [] as number[], knowledgeIds: [] as number[], companyNoteIds: [] as number[] };
    expect(validateDraftInput(base)).toBe(WBS_DRAFT_TEXT.inputRequired);
    expect(validateDraftInput({ ...base, requirementsText: "발주" })).toBeNull();
    expect(validateDraftInput({ ...base, projectPurpose: "a".repeat(2001) })).toBe(WBS_DRAFT_TEXT.purposeTooLong);
    expect(validateDraftInput({ ...base, projectPurpose: "a", constraints: Array(21).fill("c") })).toBe(WBS_DRAFT_TEXT.constraintsInvalid);
    expect(validateDraftInput({ ...base, projectPurpose: "a", constraints: Array(20).fill("c") })).toBeNull();
    expect(validateDraftInput({ ...base, projectPurpose: "a", constraints: ["c".repeat(201)] })).toBe(WBS_DRAFT_TEXT.constraintsInvalid);
    expect(validateDraftInput({ ...base, projectPurpose: "a", noteIds: [1, 2, 3, 4, 5] })).toBeNull();
    expect(validateDraftInput({ ...base, projectPurpose: "a", noteIds: [1, 2, 3, 4, 5, 6] })).toBe(WBS_DRAFT_TEXT.notesLimit);
    // 노트와 지식 허브 문서는 합쳐서 5개까지(같은 번호는 한 번만 센다)
    expect(validateDraftInput({ ...base, projectPurpose: "a", noteIds: [1, 2, 3], knowledgeIds: [7, 8] })).toBeNull();
    expect(validateDraftInput({ ...base, projectPurpose: "a", noteIds: [1, 2, 3], knowledgeIds: [7, 8, 9] })).toBe(WBS_DRAFT_TEXT.notesLimit);
    expect(validateDraftInput({ ...base, projectPurpose: "a", noteIds: [1, 1, 2, 3], knowledgeIds: [7, 7, 8] })).toBeNull();
    expect(validateDraftInput({ ...base, projectPurpose: "a", knowledgeIds: [1, 2, 3, 4, 5, 6] })).toBe(WBS_DRAFT_TEXT.notesLimit);
    // 회사 문서도 합산에 들어간다
    expect(validateDraftInput({ ...base, projectPurpose: "a", noteIds: [1, 2], knowledgeIds: [7], companyNoteIds: [1, 2] })).toBeNull();
    expect(validateDraftInput({ ...base, projectPurpose: "a", noteIds: [1, 2], knowledgeIds: [7], companyNoteIds: [1, 2, 3] })).toBe(WBS_DRAFT_TEXT.notesLimit);
    expect(validateDraftInput({ ...base, projectPurpose: "a", companyNoteIds: [1, 2, 3, 4, 5, 5] })).toBeNull();
  });
});

describe("실패 해석 (status 기준, code 없음)", () => {
  it("조회 404는 사용할 수 없음, 네트워크·5xx는 공통 문구", () => {
    expect(interpretWbsFailure("load", http(404)).message).toBe(WBS_TEXT.unavailable);
    expect(interpretWbsFailure("load", { kind: "network" }).message).toBe(WBS_TEXT.network);
    expect(interpretWbsFailure("load", http(500)).message).toBe(WBS_TEXT.serverError);
  });

  it("400은 서버 메시지를 보여 주고 다시 불러오지 않는다", () => {
    expect(interpretWbsFailure("update", http(400, "하위작업이 있는 작업의 기간은 ..."))).toEqual({ message: "하위작업이 있는 작업의 기간은 ...", reload: false });
    expect(interpretWbsFailure("create", http(400))).toEqual({ message: WBS_TEXT.invalid, reload: false });
  });

  it("403·404는 권한·대상이 바뀌었을 수 있어 다시 불러온다", () => {
    expect(interpretWbsFailure("update", http(403))).toEqual({ message: WBS_TEXT.forbidden, reload: true });
    expect(interpretWbsFailure("move", http(404))).toEqual({ message: WBS_TEXT.notFound, reload: true });
  });

  it("409는 API마다 뜻이 다르다", () => {
    expect(interpretWbsFailure("update", http(409))).toEqual({ message: WBS_TEXT.concurrent, reload: true });
    expect(interpretWbsFailure("move", http(409))).toEqual({ message: WBS_TEXT.concurrent, reload: true });
    expect(interpretWbsFailure("progress", http(409))).toEqual({ message: WBS_TEXT.concurrent, reload: true });
    expect(interpretWbsFailure("delete", http(409))).toEqual({ message: WBS_TEXT.inUse, reload: true });
    expect(interpretWbsFailure("create", http(409))).toEqual({ message: WBS_TEXT.limitExceeded, reload: false });
  });

  it("AI 초안 생성 404: 노트·지식 허브 공개 문서·회사 문서마다 안내를 나눈다", () => {
    const notFound = (code: string): ApiFailure => ({ kind: "http", status: 404, code, message: "없음" });
    expect(interpretDraftFailure("generate", notFound("NOTE_NOT_FOUND"))).toEqual({ message: WBS_DRAFT_TEXT.noteNotFound, discardDraft: false });
    expect(interpretDraftFailure("generate", notFound("KNOWLEDGE_REGISTRATION_NOT_FOUND"))).toEqual({ message: WBS_DRAFT_TEXT.hubNotFound, discardDraft: false });
    expect(interpretDraftFailure("generate", notFound("KNOWLEDGE_COMPANY_NOTE_NOT_FOUND"))).toEqual({ message: WBS_DRAFT_TEXT.companyNotFound, discardDraft: false });
    // 반영(apply)의 404는 코드와 상관없이 초안 만료로 본다
    expect(interpretDraftFailure("apply", notFound("KNOWLEDGE_REGISTRATION_NOT_FOUND"))).toEqual({ message: WBS_DRAFT_TEXT.expired, discardDraft: true });
  });

  it("AI 초안: 503 준비 중, 502 실패, 504 시간 초과, 반영 404·409는 초안을 버린다", () => {
    expect(interpretDraftFailure("generate", http(503)).message).toBe(WBS_DRAFT_TEXT.aiUnavailable);
    expect(interpretDraftFailure("generate", http(502)).message).toBe(WBS_DRAFT_TEXT.aiFailed);
    expect(interpretDraftFailure("generate", http(504)).message).toBe(WBS_DRAFT_TEXT.aiTimeout);
    expect(interpretDraftFailure("generate", { kind: "http", status: 422, code: "AI_SOURCE_EXPORT_BLOCKED", message: "막힘" }).message).toBe(
      WBS_DRAFT_TEXT.sourceBlocked,
    );
    expect(interpretDraftFailure("generate", http(403)).message).toBe(WBS_DRAFT_TEXT.pmOnly);
    // 첨부 노트를 볼 수 없으면 노트 안내, 같은 404라도 다른 코드는 기존 안내
    expect(interpretDraftFailure("generate", { kind: "http", status: 404, code: "NOTE_NOT_FOUND", message: null })).toEqual({ message: WBS_DRAFT_TEXT.noteNotFound, discardDraft: false });
    expect(interpretDraftFailure("generate", { kind: "http", status: 404, code: "PROJECT_NOT_FOUND", message: null }).message).toBe(WBS_TEXT.unavailable);
    expect(interpretDraftFailure("apply", http(404))).toEqual({ message: WBS_DRAFT_TEXT.expired, discardDraft: true });
    expect(interpretDraftFailure("apply", http(409))).toEqual({ message: WBS_DRAFT_TEXT.alreadyApplied, discardDraft: true });
    expect(interpretDraftFailure("apply", http(400, "선후행 관계에 순환이 있습니다"))).toEqual({ message: "선후행 관계에 순환이 있습니다", discardDraft: false });
  });
});

describe("AI 초안 검토·반영 본문", () => {
  const draftTask = (overrides: Partial<DraftTask> = {}): DraftTask => ({
    tempId: "T-001",
    phaseId: 10,
    name: "분석",
    description: "",
    estimatedPersonDays: 3,
    estimatedHours: 24,
    suggestedAssigneeId: 11,
    suggestedRole: "DEVELOPER",
    startDate: "2026-12-01",
    endDate: "2026-12-05",
    dependencies: [],
    subtasks: [],
    reason: "",
    ...overrides,
  });

  it("toReview: 없는 단계는 첫 단계로, 멤버가 아닌 담당 제안은 비우고, 처음엔 아무것도 선택하지 않는다", () => {
    const review = toReview({
      tasks: [draftTask(), draftTask({ tempId: "T-002", phaseId: 999, suggestedAssigneeId: 777 })],
      milestones: [{ tempId: "M-1", name: "m", targetDate: "2026-12-05", relatedTaskIds: [], reason: "" }],
      phaseIds: [10, 20],
      memberIds: [5, 11],
    });
    expect(review.tasks.map((t) => [t.phaseId, t.assigneeUserId, t.selected])).toEqual([
      [10, 11, false],
      [10, null, false],
    ]);
    expect(review.milestones[0].selected).toBe(false);
  });

  it("아무것도 고르지 않으면 반영하지 않는다", () => {
    const { tasks, milestones } = toReview({ tasks: [draftTask()], milestones: [], phaseIds: [10], memberIds: [] });
    expect(buildApplyBody({ draftToken: "tok", tasks, milestones })).toEqual({ ok: false, message: WBS_DRAFT_TEXT.nothingSelected });
  });

  it("선택한 작업만 보내고, 고르지 않은 작업을 가리키는 선행·마일스톤 연결은 뺀다", () => {
    const { tasks, milestones } = toReview({
      tasks: [
        draftTask({ tempId: "T-001", subtasks: [{ tempId: "ST-1", name: " 정리 ", description: "", estimatedPersonDays: 0.5, estimatedHours: 4 }, { tempId: "ST-2", name: " ", description: "", estimatedPersonDays: null, estimatedHours: null }] }),
        draftTask({ tempId: "T-002", dependencies: ["T-001", "T-003", "T-002"] }),
        draftTask({ tempId: "T-003" }),
      ],
      milestones: [
        { tempId: "M-1", name: "설계 완료", targetDate: "2026-12-20", relatedTaskIds: ["T-002", "T-003"], reason: "" },
        { tempId: "M-2", name: "제외", targetDate: "2026-12-21", relatedTaskIds: [], reason: "" },
      ],
      phaseIds: [10],
      memberIds: [11],
    });
    const chosen = tasks.map((t) => ({ ...t, selected: t.tempId !== "T-003" }));
    const chosenMilestones = milestones.map((m) => ({ ...m, selected: m.tempId === "M-1" }));
    const built = buildApplyBody({ draftToken: "tok", tasks: chosen, milestones: chosenMilestones });
    if (built.ok !== true) throw new Error(built.message);
    expect(built.body.tasks.map((t) => t.tempId)).toEqual(["T-001", "T-002"]);
    expect(built.body.tasks[1].dependencies).toEqual(["T-001"]);
    expect(built.body.tasks[0].subtasks).toEqual([
      { tempId: "ST-1", name: "정리", description: null, startDate: null, endDate: null, estimatedHours: 4, assigneeUserId: null },
    ]);
    expect(built.body.milestones).toEqual([{ tempId: "M-1", name: "설계 완료", targetDate: "2026-12-20", relatedTaskIds: ["T-002"] }]);
    expect(built.body.rejectedCount).toBe(2);
    expect(built.body.tasks[0]).toMatchObject({ phaseId: 10, assigneeUserId: 11, estimatedHours: 24 });
    expect(built.body.tasks[0]).not.toHaveProperty("estimatedPersonDays");
  });

  it("선택한 작업의 기간이 비었거나 거꾸로면 막는다", () => {
    const noDate = buildApplyBody({ draftToken: "tok", tasks: [{ ...draftTask({ endDate: "" }), selected: true, assigneeUserId: null }], milestones: [] });
    expect(noDate).toMatchObject({ ok: false });
    const reversed = buildApplyBody({ draftToken: "tok", tasks: [{ ...draftTask({ startDate: "2026-12-09" }), selected: true, assigneeUserId: null }], milestones: [] });
    expect(reversed).toMatchObject({ ok: false });
  });
});

describe("상위 작업 변경 후보 (reparentCandidates) & 파생 상태 (deriveDisplayStatus)", () => {
  it("하위작업이 있는 최상위 작업은 2단계 제한으로 다른 작업 아래로 옮길 수 없다", () => {
    const child = item({ id: 2, parentTaskId: 1, name: "하위" });
    const parent = item({ id: 1, name: "상위", subtasks: [child] });
    const other = item({ id: 3, name: "다른 작업" });
    const tree = [parent, other];

    expect(canReparent(tree, parent)).toBe(false);
    expect(reparentCandidates(tree, parent)).toEqual([]);

    // 하위작업은 최상위로 올리거나 다른 최상위 작업 아래로 옮길 수 있다
    expect(reparentCandidates(tree, child)).toEqual([
      { parentTaskId: null, phaseId: 10, name: "", index: 2 },
      { parentTaskId: 3, phaseId: 10, name: "다른 작업", index: 0 },
    ]);

    // 하위작업이 없는 최상위 작업은 다른 최상위 작업 아래로 옮길 수 있다
    expect(reparentCandidates(tree, other)).toEqual([
      { parentTaskId: 1, phaseId: 10, name: "상위", index: 1 },
    ]);
  });

  it("상위 작업 표시 상태는 하위작업 상태 기준으로 계산한다", () => {
    const leaf = item({ id: 1, status: "progress", subtasks: [] });
    expect(deriveDisplayStatus(leaf)).toBe("progress");

    const allDone = item({
      id: 2,
      status: "todo",
      subtasks: [item({ id: 21, parentTaskId: 2, status: "done" }), item({ id: 22, parentTaskId: 2, status: "done" })],
    });
    expect(deriveDisplayStatus(allDone)).toBe("done");

    const allTodo = item({
      id: 3,
      status: "progress",
      subtasks: [item({ id: 31, parentTaskId: 3, status: "todo" }), item({ id: 32, parentTaskId: 3, status: "todo" })],
    });
    expect(deriveDisplayStatus(allTodo)).toBe("todo");

    const reviewAndDone = item({
      id: 4,
      status: "todo",
      subtasks: [item({ id: 41, parentTaskId: 4, status: "review" }), item({ id: 42, parentTaskId: 4, status: "done" })],
    });
    expect(deriveDisplayStatus(reviewAndDone)).toBe("review");

    const mixed = item({
      id: 5,
      status: "todo",
      subtasks: [item({ id: 51, parentTaskId: 5, status: "todo" }), item({ id: 52, parentTaskId: 5, status: "done" })],
    });
    expect(deriveDisplayStatus(mixed)).toBe("progress");
  });
});

describe("드래그 드롭 위치 계산 및 유효성 검증 (resolveDropPosition, resolveDropMove)", () => {
  it("포인터 비율에 따라 before / inside / after를 판정하고 높이가 0이면 before를 반환한다", () => {
    const rect = { top: 100, height: 40 };
    expect(resolveDropPosition(105, rect)).toBe("before");
    expect(resolveDropPosition(110, rect)).toBe("inside");
    expect(resolveDropPosition(120, rect)).toBe("inside");
    expect(resolveDropPosition(130, rect)).toBe("inside");
    expect(resolveDropPosition(131, rect)).toBe("after");
    expect(resolveDropPosition(0, { top: 0, height: 0 })).toBe("before");
    expect(resolveDropPosition(Number.NaN, rect)).toBe("before");
  });

  const sub1 = item({ id: 11, phaseId: 10, parentTaskId: 1, name: "하위 1" });
  const sub2 = item({ id: 12, phaseId: 10, parentTaskId: 1, name: "하위 2" });
  const parentA = item({ id: 1, phaseId: 10, name: "작업 A", subtasks: [sub1, sub2] });
  const otherPhase = item({ id: 2, phaseId: 20, name: "타단계 작업 B" });
  const leafC = item({ id: 3, phaseId: 10, name: "작업 C" });
  const leafD = item({ id: 4, phaseId: 10, name: "작업 D" });
  const tree = [parentA, otherPhase, leafC, leafD];

  it("같은 단계 내 최상위 순서 변경은 서버 전체 형제 목록 기준 index를 계산한다", () => {
    // leafC를 parentA 앞으로 → [parentA, otherPhase, leafD]에서 parentA 앞 = 0
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 3, targetId: 1, position: "before" })).toEqual({
      ok: true,
      parentTaskId: null,
      index: 0,
    });
    // parentA를 leafC 뒤로 → [otherPhase, leafC, leafD]에서 leafC 뒤 = 2
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 1, targetId: 3, position: "after" })).toEqual({
      ok: true,
      parentTaskId: null,
      index: 2,
    });
  });

  it("하위작업이 없는 최상위 작업을 다른 최상위 작업 아래(inside)로 옮길 수 있다(다른 단계 포함)", () => {
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 3, targetId: 1, position: "inside" })).toEqual({
      ok: true,
      parentTaskId: 1,
      index: 2,
    });
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 3, targetId: 2, position: "inside" })).toEqual({
      ok: true,
      parentTaskId: 2,
      index: 0,
    });
  });

  it("하위작업의 같은 부모 내 순서 변경, 다른 부모로 이동, 최상위 승격을 계산한다", () => {
    // 같은 부모 내: sub2를 sub1 앞으로
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 12, targetId: 11, position: "before" })).toEqual({
      ok: true,
      parentTaskId: 1,
      index: 0,
    });
    // 다른 최상위 작업 아래로 이동
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 11, targetId: 3, position: "inside" })).toEqual({
      ok: true,
      parentTaskId: 3,
      index: 0,
    });
    // 같은 단계 최상위 작업 뒤로 승격
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 11, targetId: 1, position: "after" })).toEqual({
      ok: true,
      parentTaskId: null,
      index: 1,
    });
  });

  it("권한 없는 사용자는 드롭을 거부한다", () => {
    expect(resolveDropMove({ tree, viewer: DEV, draggedId: 3, targetId: 1, position: "before" })).toEqual({
      ok: false,
      reason: "forbidden",
      message: WBS_TEXT.dragForbidden,
    });
    expect(resolveDropMove({ tree, viewer: OUTSIDER, draggedId: 3, targetId: 1, position: "before" }).ok).toBe(false);
  });

  it("자기 자신 드롭과 같은 위치 드롭을 거부한다", () => {
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 3, targetId: 3, position: "before" })).toEqual({
      ok: false,
      reason: "sameItem",
      message: WBS_TEXT.dragSamePosition,
    });
    // 같은 단계에서 leafC는 이미 parentA 바로 다음이므로 parentA after는 변화 없음
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 3, targetId: 1, position: "after" })).toEqual({
      ok: false,
      reason: "samePosition",
      message: WBS_TEXT.dragSamePosition,
    });
    // sub1을 sub2 앞으로 놓으면 현재 위치와 동일
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 11, targetId: 12, position: "before" })).toEqual({
      ok: false,
      reason: "samePosition",
      message: WBS_TEXT.dragSamePosition,
    });
    // sub2는 이미 parentA의 마지막 하위작업이므로 parentA inside는 변화 없음
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 12, targetId: 1, position: "inside" })).toEqual({
      ok: false,
      reason: "samePosition",
      message: WBS_TEXT.dragSamePosition,
    });
  });

  it("자손(자신의 하위작업) 아래·앞·뒤로 드롭하는 것을 거부한다", () => {
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 1, targetId: 11, position: "inside" })).toEqual({
      ok: false,
      reason: "descendant",
      message: WBS_TEXT.dragDescendant,
    });
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 1, targetId: 11, position: "before" })).toEqual({
      ok: false,
      reason: "descendant",
      message: WBS_TEXT.dragDescendant,
    });
  });

  it("3레벨 초과(하위작업 아래로 이동, 하위작업 보유 작업의 하위 편입)를 거부한다", () => {
    // 하위작업 아래(inside)로 이동 시도
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 3, targetId: 11, position: "inside" })).toEqual({
      ok: false,
      reason: "maxDepth",
      message: WBS_TEXT.dragMaxDepth,
    });
    // 하위작업이 있는 parentA를 leafC 아래로 이동 시도
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 1, targetId: 3, position: "inside" })).toEqual({
      ok: false,
      reason: "maxDepth",
      message: WBS_TEXT.dragMaxDepth,
    });
    // 하위작업이 있는 parentA를 다른 부모의 하위작업 옆으로 이동 시도
    const otherParentSub = item({ id: 21, phaseId: 20, parentTaskId: 2, name: "타부모 하위" });
    const treeWithSub = [parentA, item({ id: 2, phaseId: 20, name: "타단계", subtasks: [otherParentSub] })];
    expect(resolveDropMove({ tree: treeWithSub, viewer: PM, draggedId: 1, targetId: 21, position: "after" })).toEqual({
      ok: false,
      reason: "maxDepth",
      message: WBS_TEXT.dragMaxDepth,
    });
  });

  it("다른 단계의 최상위 작업 앞/뒤로의 순서 이동과 존재하지 않는 ID를 거부한다", () => {
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 3, targetId: 2, position: "before" })).toEqual({
      ok: false,
      reason: "crossPhase",
      message: WBS_TEXT.dragCrossPhase,
    });
    expect(resolveDropMove({ tree, viewer: PM, draggedId: 999, targetId: 1, position: "before" })).toEqual({
      ok: false,
      reason: "notFound",
      message: WBS_TEXT.notFound,
    });
  });
});

describe("단계 기간·예상공수 자동 산출 (derivePhaseSummary)", () => {
  it("빈 단계는 기간과 공수가 null이다", () => {
    expect(derivePhaseSummary([])).toEqual({
      taskCount: 0,
      startDate: null,
      endDate: null,
      totalEffort: null,
    });
  });

  it("정렬되지 않은 소속 작업들에서 최소 시작일·최대 종료일·예상공수 합계(소수 오차 보정)를 계산한다", () => {
    const tasks = [
      item({ id: 1, startDate: "2026-12-10", endDate: "2026-12-20", estimatedEffort: 0.1 }),
      item({ id: 2, startDate: "2026-12-01", endDate: "2026-12-12", estimatedEffort: 0.2 }),
      item({ id: 3, startDate: "2026-12-05", endDate: "2026-12-25", estimatedEffort: null }),
    ];
    expect(derivePhaseSummary(tasks)).toEqual({
      taskCount: 3,
      startDate: "2026-12-01",
      endDate: "2026-12-25",
      totalEffort: 0.3,
    });
  });

  it("하위작업이 있는 작업은 하위작업 기간과 말단 공수 기준으로 중복 없이 산출한다", () => {
    const parentWithSubEffort = item({
      id: 1,
      startDate: "2026-12-03",
      endDate: "2026-12-10",
      estimatedEffort: 99,
      subtasks: [
        item({ id: 11, parentTaskId: 1, startDate: "2026-12-02", endDate: "2026-12-06", estimatedEffort: 1.5 }),
        item({ id: 12, parentTaskId: 1, startDate: "2026-12-07", endDate: "2026-12-15", estimatedEffort: 2.5 }),
      ],
    });
    const parentWithoutSubEffort = item({
      id: 2,
      startDate: "2026-12-05",
      endDate: "2026-12-12",
      estimatedEffort: 3,
      subtasks: [item({ id: 21, parentTaskId: 2, startDate: "2026-12-05", endDate: "2026-12-12", estimatedEffort: null })],
    });
    expect(derivePhaseSummary([parentWithSubEffort, parentWithoutSubEffort])).toEqual({
      taskCount: 2,
      startDate: "2026-12-02",
      endDate: "2026-12-15",
      totalEffort: 7,
    });
  });

  it("날짜가 비었거나 공수가 모두 null인 경계값을 안전하게 처리한다", () => {
    const tasks = [
      item({ id: 1, startDate: "", endDate: "", estimatedEffort: null }),
      item({ id: 2, startDate: "2026-12-04", endDate: "2026-12-09", estimatedEffort: null }),
    ];
    expect(derivePhaseSummary(tasks)).toEqual({
      taskCount: 2,
      startDate: "2026-12-04",
      endDate: "2026-12-09",
      totalEffort: null,
    });
  });
});

describe("AI 초안 근거 자료 목록 (개인 노트·프로젝트 노트·지식 허브)", () => {
  it("개인 → 프로젝트 → 지식 허브 → 회사 문서 순으로 합치고, 개인 노트와 번호가 같은 프로젝트 노트는 한 번만 둔다", () => {
    const merged = mergeDraftSources({
      personal: [{ id: 3, title: "내 메모" }],
      project: [{ id: 3, title: "내 메모(공유)" }, { id: 9, title: "회의록" }],
      hub: [{ id: 3, title: "허브 문서" }],
      company: [{ id: 3, title: "회사 문서" }],
    });
    // 노트·등록 번호·회사 문서 id는 서로 다른 체계라 같은 3이어도 따로 둔다
    expect(merged).toEqual([
      { kind: "personal", id: 3, title: "내 메모" },
      { kind: "project", id: 9, title: "회의록" },
      { kind: "hub", id: 3, title: "허브 문서" },
      { kind: "company", id: 3, title: "회사 문서" },
    ]);
  });

  it("빈 목록이면 빈 배열, 번호가 양의 정수가 아니거나 같은 목록에서 겹치면 뺀다", () => {
    expect(mergeDraftSources({ personal: [], project: [], hub: [], company: [] })).toEqual([]);
    const merged = mergeDraftSources({
      personal: [{ id: 0, title: "0" }, { id: -1, title: "음수" }, { id: 1.5, title: "소수" }, { id: Number.NaN, title: "NaN" }, { id: 1, title: "첫" }],
      project: [],
      hub: [{ id: 2, title: "a" }, { id: 2, title: "a 중복" }],
      company: [{ id: 0, title: "0" }, { id: 9, title: "b" }, { id: 9, title: "b 중복" }],
    });
    expect(merged.map((item) => `${item.kind}:${item.id}`)).toEqual(["personal:1", "hub:2", "company:9"]);
  });

  it("제목 검색은 대소문자·앞뒤 공백을 무시하고, 이미 고른 자료는 검색어와 맞지 않아도 남긴다", () => {
    const sources = mergeDraftSources({ personal: [{ id: 1, title: "API 설계" }, { id: 2, title: "회의록" }], project: [], hub: [{ id: 5, title: "Api 가이드" }], company: [] });
    const none = () => false;
    expect(filterDraftSources(sources, "", none)).toHaveLength(3);
    expect(filterDraftSources(sources, "   ", none)).toHaveLength(3);
    expect(filterDraftSources(sources, " api ", none).map((item) => item.id)).toEqual([1, 5]);
    expect(filterDraftSources(sources, "없는 제목", none)).toEqual([]);
    expect(filterDraftSources(sources, "api", (item) => item.kind === "personal" && item.id === 2).map((item) => item.id)).toEqual([1, 2, 5]);
  });
});
