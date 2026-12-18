import { isRecord, storedData, type DemoContext } from "@/mocks/demoApi/http";

/**
 * 데모 업무 API들이 함께 쓰는 값(데모 저장소에 없는 명세 필드). 업무·마일스톤 version, 마일스톤 연결 작업, 칸반 컬럼, 카드의 컬럼.
 * 업무 자체(이름·기간·담당자·상태·진척률)는 데모 저장소(DemoStore)에 두고, 여기에는 명세가 요구하는 부가 값만 둔다.
 */
/** v2: 시드 마일스톤 연결 작업 추가(이전 저장값은 쓰지 않는다) */
export const DEMO_WORK_STORAGE_KEY = "coreviaai-demo-api-work-v2";

export type StatusCategory = "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE";

export interface ColumnRow {
  id: number;
  name: string | null;
  statusCategory: StatusCategory;
  sortOrder: number;
  wipLimit: number | null;
}

export interface WorkMeta {
  /** 데모 업무 ID → version */
  taskVersions: Record<string, number>;
  /** 데모 마일스톤 ID → version */
  milestoneVersions: Record<string, number>;
  /** 데모 마일스톤 ID → 연결 작업(데모 업무 ID) */
  milestoneTasks: Record<string, string[]>;
  /** 데모 프로젝트 ID → 칸반 컬럼(없으면 기본 4개로 시작) */
  columns: Record<string, ColumnRow[]>;
  /** 데모 업무 ID → 놓인 컬럼 ID(같은 상태의 다른 컬럼으로 옮긴 경우) */
  cardColumns: Record<string, number>;
  /** AI 초안으로 반영한 업무·마일스톤(응답 source = AI_DRAFT). 예전 저장값에는 없을 수 있다 */
  aiTasks?: string[];
  aiMilestones?: string[];
  /** ai_drafts 행 번호 흉내(응답·감사용) */
  aiDraftSeq?: number;
}

/**
 * 시드 마일스톤 연결 작업. 전체 현황의 주요 일정 위험·다가오는 일정이 데모 기준일(12/17)에 보이도록 단계에 맞는 작업을 잇는다.
 * p1 설계 완료(11/24, 미완료 설계 작업 → 지연), p2 개발 완료(12/15 → 지연), p3 요구사항 확정(12/22 → 사전 확인), p1 개발 완료·p5 설계 완료(기간 밖)
 */
const SEED_MILESTONE_TASKS: Record<string, string[]> = {
  m2: ["t112", "t1122"],
  m3: ["t121", "t122", "t123"],
  p2m3: ["t222"],
  p3m1: ["t301", "t302"],
  p5m2: ["t512", "t513"],
};

const empty = (): WorkMeta => ({ taskVersions: {}, milestoneVersions: {}, milestoneTasks: structuredClone(SEED_MILESTONE_TASKS), columns: {}, cardColumns: {} });

const parse = (raw: unknown): WorkMeta | null => {
  if (!isRecord(raw)) return null;
  const keys: (keyof WorkMeta)[] = ["taskVersions", "milestoneVersions", "milestoneTasks", "columns", "cardColumns"];
  return keys.every((key) => isRecord(raw[key])) ? (raw as unknown as WorkMeta) : null;
};

export const workMetaStore = (context: DemoContext) => storedData(context.storage, DEMO_WORK_STORAGE_KEY, parse, empty);

export const taskVersionOf = (meta: WorkMeta, taskId: string) => meta.taskVersions[taskId] ?? 0;
export const bumpTaskVersion = (meta: WorkMeta, taskId: string) => {
  meta.taskVersions[taskId] = taskVersionOf(meta, taskId) + 1;
};
