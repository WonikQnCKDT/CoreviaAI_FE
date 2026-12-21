import { buildWbsDraft } from "@/features/knowledge/utils/aiDraft";
import { DEMO_TEXT, demoText } from "@/mocks/demoApi/text";
import { phaseName, stagesOf } from "@/mocks/demoApi/phases";
import type { BuiltInStageKey, Project, RoleKey, StageKey } from "@/types";
import { addDays, diffDays } from "@/utils/date";
import { MAX_DRAFT_NOTES } from "@/features/wbs/utils/wbsRules";
import { isBuiltInStage } from "@/utils/stages";
import { HOURS_PER_MD } from "@/features/wbs/utils/effortHours";
import { readDemoHours } from "@/mocks/demoApi/effortHours";

/**
 * 데모 AI WBS 초안(04 명세 POST .../wbs/ai-draft, .../ai-draft/apply)의 계산 부분.
 * 실제 AI 대신 단계별 작업 틀(buildWbsDraft)로 제안을 만들고, 그 사실을 warnings로 알린다.
 * 반영 요청 검증은 04 명세 표(필드 제약·오류 코드)를 그대로 따른다. 저장은 projects.ts가 한다.
 * 응답 모양은 BE develop WbsDraftResponse(stages[].phaseId·phaseName)를 따른다(Confluence 04의 stageCode가 아님).
 */

/** 단계별 제안 역할(BE ProjectActor 값). 직접 정한 단계는 PM */
const STAGE_ROLE: Record<BuiltInStageKey, RoleKey> = { analysis: "pm", design: "dev", dev: "dev", test: "qa", deploy: "pm" };
const roleOfStage = (stage: StageKey): RoleKey => (isBuiltInStage(stage) ? STAGE_ROLE[stage] : "pm");
const ACTOR: Record<RoleKey, string> = { pm: "PM", biz: "BUSINESS_OWNER", dev: "DEVELOPER", qa: "QA" };

const MAX_TASKS = 200;
const MAX_SUBTASKS = 50;
const MAX_MILESTONES = 50;
const TEMP_ID_MAX = 50;
const NAME_MAX = 200;
const TEXT_MAX = 2000;
// eslint-disable-next-line no-control-regex -- 제어 문자를 찾으려는 정규식이다
const CONTROL = /[\u0000-\u001f\u007f]/;

const isDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const blank = (value: unknown) => typeof value !== "string" || value.trim() === "";
const textWithin = (value: unknown, max: number) => value === null || value === undefined || (typeof value === "string" && value.length <= max);

/* =====================================================================
 * 생성
 * ===================================================================== */

export interface DraftInputBody {
  projectPurpose: string;
  requirementsText: string;
  constraints: string[];
  userInstruction: string;
  noteIds: number[];
  /** 지식 허브 공개 문서 등록 번호. 노트와 합쳐 MAX_DRAFT_NOTES개까지(같은 번호는 한 번만 센다) */
  knowledgeIds: number[];
  /** 회사 문서(전사 공용) ID. 세 종류를 합쳐 MAX_DRAFT_NOTES개까지 */
  companyNoteIds: number[];
}

/** 생성 요청 검증(04 표): 목적·요구사항 중 하나 이상, 길이·개수 제한. 통과하면 정리한 값 */
export const readDraftInput = function (body: Record<string, unknown> | null): DraftInputBody | null {
  if (!body) return null;
  const { projectPurpose, requirementsText, constraints, userInstruction, noteIds, knowledgeIds, companyNoteIds } = body;
  if (!textWithin(projectPurpose, 2000) || !textWithin(requirementsText, 20000) || !textWithin(userInstruction, 1000)) return null;
  if (blank(projectPurpose) && blank(requirementsText)) return null;
  const list = constraints ?? [];
  if (!Array.isArray(list) || list.length > 20 || !list.every((c) => typeof c === "string" && c.length <= 200)) return null;
  const ids = (value: unknown) => (Array.isArray(value) && value.length <= MAX_DRAFT_NOTES && value.every((id) => Number.isInteger(id) && id > 0) ? (value as number[]) : null);
  const notes = ids(noteIds ?? []);
  const knowledge = ids(knowledgeIds ?? []);
  const company = ids(companyNoteIds ?? []);
  if (!notes || !knowledge || !company || new Set(notes).size + new Set(knowledge).size + new Set(company).size > MAX_DRAFT_NOTES) return null;
  return {
    projectPurpose: typeof projectPurpose === "string" ? projectPurpose.trim() : "",
    requirementsText: typeof requirementsText === "string" ? requirementsText.trim() : "",
    constraints: (list as string[]).map((c) => c.trim()).filter(Boolean),
    userInstruction: typeof userInstruction === "string" ? userInstruction.trim() : "",
    noteIds: [...new Set(notes)],
    knowledgeIds: [...new Set(knowledge)],
    companyNoteIds: [...new Set(company)],
  };
};

export interface DraftContext {
  project: Project;
  /** 오늘(데모 기준일) */
  today: string;
  phaseIdOf: (stage: StageKey) => number | null;
  /** 프로젝트 멤버(숫자 사용자 ID, 맡은 역할 전체) */
  members: { userNo: number; roles: RoleKey[] }[];
}

/**
 * 단계별 작업 틀로 제안을 만든다. 기간은 프로젝트 기간(없으면 오늘부터 90일)을 프로젝트 단계 수로 나눈다.
 * 첨부 노트(noteTitles)는 본문을 분석하지 않고, 참고했다는 사실만 가정(assumptions)에 남긴다
 */
export const buildDraftProposal = function (context: DraftContext, input: DraftInputBody, noteTitles: string[] = []) {
  const { project, today } = context;
  const template = buildWbsDraft(project, input.projectPurpose || input.requirementsText);
  const start = isDate(project.startDate) && project.startDate > today ? project.startDate : addDays(today, 1);
  const end = isDate(project.endDate) && project.endDate > start ? project.endDate : addDays(start, 90);
  const total = Math.max(diffDays(start, end), 20);
  const projectStageKeys = stagesOf(project);
  const segment = Math.floor(total / projectStageKeys.length);
  const lastDay = (offset: number) => (addDays(start, offset) > end ? end : addDays(start, offset));
  const suggest = (stage: StageKey) => context.members.find((m) => m.roles.includes(roleOfStage(stage)))?.userNo ?? null;

  let seq = 0;
  let previousLast: string | null = null;
  const stages = projectStageKeys.map((stage, index) => {
    const items = template.tasks.filter((t) => t.stage === stage);
    const stageStart = index * segment;
    const share = Math.max(Math.floor(segment / Math.max(items.length, 1)), 1);
    const tasks = items.map((item, itemIndex) => {
      seq += 1;
      const tempId = `T-${String(seq).padStart(3, "0")}`;
      const from = lastDay(stageStart + itemIndex * share);
      const to = lastDay(stageStart + (itemIndex + 1) * share - 1);
      // 단계의 첫 작업은 앞 단계의 마지막 작업 뒤에 시작한다(완료 → 시작)
      const dependencies: string[] = itemIndex === 0 && previousLast ? [previousLast] : [];
      previousLast = tempId;
      return {
        tempId,
        name: item.name,
        description: item.description,
        estimatedPersonDays: item.estimate,
        // BE PR 206: 제안에는 MD와 함께 시간(MD × 8)을 준다. 0.3 × 8 = 2.4000000000000004 같은 오차는 반올림해 없앤다
        estimatedHours: item.estimate > 0 ? Math.round(item.estimate * HOURS_PER_MD * 1e6) / 1e6 : null,
        suggestedAssigneeId: suggest(stage),
        suggestedRole: ACTOR[roleOfStage(stage)],
        startDate: from,
        endDate: to < from ? from : to,
        dependencies,
        subtasks: [],
        reason: demoText(DEMO_TEXT.draftStageReason, { stage: phaseName(stage) }),
      };
    });
    return { phaseId: context.phaseIdOf(stage), phaseName: phaseName(stage), tasks };
  });

  const milestones = template.milestones.map((m, index) => ({
    tempId: `M-${String(index + 1).padStart(3, "0")}`,
    name: m.name,
    targetDate: lastDay((index + 1) * segment - 1),
    relatedTaskIds: stages[index]?.tasks.map((t) => t.tempId) ?? [],
    reason: demoText(DEMO_TEXT.draftMilestoneReason, { stage: phaseName(m.stage) }),
  }));

  const effort = stages.flatMap((s) => s.tasks).reduce((sum, t) => sum + t.estimatedPersonDays, 0);
  const people = Math.max(context.members.length, 1);
  const feasible = effort <= total * people;
  return {
    stages,
    milestones,
    feasibility: {
      status: feasible ? "FEASIBLE" : "AT_RISK",
      reason: feasible ? DEMO_TEXT.draftFeasible : DEMO_TEXT.draftAtRisk,
    },
    warnings: [DEMO_TEXT.ruleBasedDraft],
    suggestions: input.constraints.length > 0 ? [DEMO_TEXT.draftConstraintsNote] : [],
    assumptions: [
      demoText(DEMO_TEXT.draftPeriodAssumption, { start, end, count: projectStageKeys.length }),
      ...noteTitles.map((title) => demoText(DEMO_TEXT.draftNoteAssumption, { title })),
    ],
    clarificationQuestions: input.requirementsText ? [] : [DEMO_TEXT.draftNeedsRequirements],
  };
};

/* =====================================================================
 * 반영 요청 검증 (04 표)
 * ===================================================================== */

export interface ApplySubtask {
  tempId: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  estimate: number | null;
  /** 예상 소요 시간(h). 없으면 null */
  hours: number | null;
  assigneeNo: number | null;
}

export interface ApplyTask extends Omit<ApplySubtask, "startDate" | "endDate"> {
  startDate: string;
  endDate: string;
  phaseId: unknown;
  dependencies: string[];
  subtasks: ApplySubtask[];
}

export interface ApplyPlan {
  tasks: ApplyTask[];
  milestones: { tempId: string; name: string; targetDate: string; relatedTaskIds: string[] }[];
  rejectedCount: number;
}

export type ApplyError = { status: number; message: string };

const tempIdOk = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= TEMP_ID_MAX;
const nameOk = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.trim().length <= NAME_MAX && !CONTROL.test(value.trim());
/** 반영 요청의 예상 소요 시간. 예전 MD 필드(estimatedPersonDays)를 숫자로 보내면 400(BE와 같게) */
const readEffort = (item: Record<string, unknown>): { estimate: number | null; hours: number | null } | undefined => {
  if ((item.estimatedPersonDays ?? null) !== null) return undefined;
  const hours = readDemoHours(item.estimatedHours);
  if (hours === undefined) return undefined;
  return hours === null ? { estimate: null, hours: null } : { estimate: hours.md, hours: hours.hours };
};
const readAssignee = (value: unknown): number | null | undefined => {
  if (value === null || value === undefined) return null;
  return Number.isInteger(value) && (value as number) > 0 ? (value as number) : undefined;
};

/** 프로젝트 기간이 있으면 그 안(시작일·종료일 중 있는 쪽만) */
const insideProject = (project: Pick<Project, "startDate" | "endDate">, from: string, to: string) =>
  (!isDate(project.startDate) || from >= project.startDate) && (!isDate(project.endDate) || to <= project.endDate);

export const validateApplyBody = function (body: Record<string, unknown> | null, project: Pick<Project, "startDate" | "endDate">): ApplyPlan | ApplyError {
  const invalid: ApplyError = { status: 400, message: DEMO_TEXT.invalidRequest };
  if (!body || !Array.isArray(body.tasks) || !Array.isArray(body.milestones)) return invalid;
  const rejected = body.rejectedCount;
  if (!Number.isInteger(rejected) || (rejected as number) < 0 || (rejected as number) > 1000) return invalid;
  if (body.tasks.length > MAX_TASKS || body.milestones.length > MAX_MILESTONES) return invalid;
  if (body.tasks.length === 0 && body.milestones.length === 0) return invalid;

  const schedule: ApplyError = { status: 400, message: DEMO_TEXT.invalidDraftSchedule };
  const tasks: ApplyTask[] = [];
  for (const raw of body.tasks as unknown[]) {
    if (!raw || typeof raw !== "object") return invalid;
    const t = raw as Record<string, unknown>;
    const effort = readEffort(t);
    const assigneeNo = readAssignee(t.assigneeUserId);
    if (!tempIdOk(t.tempId) || !nameOk(t.name) || !textWithin(t.description, TEXT_MAX) || !isDate(t.startDate) || !isDate(t.endDate)) return invalid;
    if (effort === undefined || assigneeNo === undefined) return invalid;
    if (t.dependencies !== undefined && t.dependencies !== null && (!Array.isArray(t.dependencies) || !t.dependencies.every((d) => typeof d === "string"))) return invalid;
    if (t.startDate > t.endDate || !insideProject(project, t.startDate, t.endDate)) return schedule;
    const rawSubtasks = t.subtasks ?? [];
    if (!Array.isArray(rawSubtasks) || rawSubtasks.length > MAX_SUBTASKS) return invalid;
    const subtasks: ApplySubtask[] = [];
    for (const rawSub of rawSubtasks as unknown[]) {
      if (!rawSub || typeof rawSub !== "object") return invalid;
      const s = rawSub as Record<string, unknown>;
      const subEffort = readEffort(s);
      const subAssignee = readAssignee(s.assigneeUserId);
      if (!tempIdOk(s.tempId) || !nameOk(s.name) || !textWithin(s.description, TEXT_MAX) || subEffort === undefined || subAssignee === undefined) return invalid;
      const datesGiven = s.startDate !== null && s.startDate !== undefined;
      const endGiven = s.endDate !== null && s.endDate !== undefined;
      if (datesGiven !== endGiven || (datesGiven && (!isDate(s.startDate) || !isDate(s.endDate)))) return invalid;
      // 기간을 비우면 상위 작업 기간, 지정하면 상위 작업 기간 안
      const from = datesGiven ? (s.startDate as string) : t.startDate;
      const to = datesGiven ? (s.endDate as string) : t.endDate;
      if (from > to || from < t.startDate || to > t.endDate) return schedule;
      subtasks.push({ tempId: s.tempId, name: s.name.trim(), description: typeof s.description === "string" ? s.description.trim() : "", startDate: from, endDate: to, ...subEffort, assigneeNo: subAssignee });
    }
    tasks.push({
      tempId: t.tempId,
      phaseId: t.phaseId,
      name: t.name.trim(),
      description: typeof t.description === "string" ? t.description.trim() : "",
      startDate: t.startDate,
      endDate: t.endDate,
      ...effort,
      assigneeNo,
      dependencies: Array.isArray(t.dependencies) ? [...new Set(t.dependencies as string[])] : [],
      subtasks,
    });
  }

  const milestones: ApplyPlan["milestones"] = [];
  for (const raw of body.milestones as unknown[]) {
    if (!raw || typeof raw !== "object") return invalid;
    const m = raw as Record<string, unknown>;
    if (!tempIdOk(m.tempId) || !nameOk(m.name) || !isDate(m.targetDate)) return invalid;
    const related = m.relatedTaskIds ?? [];
    if (!Array.isArray(related) || !related.every((r) => typeof r === "string")) return invalid;
    if (!insideProject(project, m.targetDate, m.targetDate)) return schedule;
    milestones.push({ tempId: m.tempId, name: m.name.trim(), targetDate: m.targetDate, relatedTaskIds: [...new Set(related as string[])] });
  }

  // tempId 중복(작업·하위작업은 한 묶음, 마일스톤은 따로)
  const itemIds = tasks.flatMap((t) => [t.tempId, ...t.subtasks.map((s) => s.tempId)]);
  const milestoneIds = milestones.map((m) => m.tempId);
  if (new Set(itemIds).size !== itemIds.length || new Set(milestoneIds).size !== milestoneIds.length) return { status: 400, message: DEMO_TEXT.duplicateDraftItem };

  // 참조: 선행·마일스톤 연결은 같은 요청의 작업 tempId만(하위작업·자기 자신 불가)
  const taskIds = new Set(tasks.map((t) => t.tempId));
  const reference: ApplyError = { status: 400, message: DEMO_TEXT.invalidDraftReference };
  if (tasks.some((t) => t.dependencies.some((d) => d === t.tempId || !taskIds.has(d)))) return reference;
  if (milestones.some((m) => m.relatedTaskIds.some((r) => !taskIds.has(r)))) return reference;

  // 순환
  const graph = new Map(tasks.map((t) => [t.tempId, t.dependencies]));
  const visiting = new Set<string>();
  const done = new Set<string>();
  const cyclic = (id: string): boolean => {
    if (done.has(id)) return false;
    if (visiting.has(id)) return true;
    visiting.add(id);
    const found = (graph.get(id) ?? []).some(cyclic);
    visiting.delete(id);
    done.add(id);
    return found;
  };
  if (tasks.some((t) => cyclic(t.tempId))) return { status: 400, message: DEMO_TEXT.dependencyCycle };

  return { tasks, milestones, rejectedCount: rejected as number };
};

export const isApplyError = (value: ApplyPlan | ApplyError): value is ApplyError => "status" in value;
