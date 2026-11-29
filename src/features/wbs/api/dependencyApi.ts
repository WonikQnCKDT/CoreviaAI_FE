import { apiRequest, type ApiResult } from "@/shared/api/client";
import type { WbsStatus } from "@/features/wbs/api/wbsApi";

/**
 * 04. WBS·일정 — 선후행 관계(FR-WBS-03, SCRUM-118). 완료→시작(FS) 관계만 있다.
 * 기준: BE develop 814a489 TaskDependencyController·TaskDependenciesResponse·ReplaceTaskPredecessorsRequest.
 * delayed·delayDays·impactsSuccessor는 서버가 업무 시간대(Asia/Seoul) 오늘로 계산한 값이라 FE가 다시 계산하지 않는다.
 * 서버 값은 신뢰하지 않는 입력이라 형태를 확인하고, 모르는 값은 안전한 기본값으로 바꾼다.
 */

/* ===== 서버 DTO (TaskDependenciesResponse 그대로) ===== */

interface PredecessorDto {
  id: number;
  parentTaskId: number | null;
  name: string;
  status: string;
  endDate: string | null;
  delayed: boolean;
  delayDays: number;
  impactsSuccessor: boolean;
}

interface TaskDependenciesDto {
  taskId: number;
  predecessors: PredecessorDto[] | null;
}

/* ===== 화면 모델 ===== */

export interface Predecessor {
  id: number;
  /** 하위작업이면 상위 작업 ID */
  parentTaskId: number | null;
  name: string;
  status: WbsStatus;
  endDate: string;
  /** 완료가 아닌데 종료일이 지났다(서버 계산) */
  delayed: boolean;
  /** 종료일부터 오늘까지 지난 일수. 지연이 아니면 0 */
  delayDays: number;
  /** 선행이 늦어 아직 끝나지 않은 후행 작업이 영향을 받는다(서버 계산) */
  impactsSuccessor: boolean;
}

export interface TaskDependencies {
  taskId: number;
  predecessors: Predecessor[];
}

/** 서버 상한(TaskDependencyService.MAX_PREDECESSORS_PER_TASK): 후행 작업 하나에 선행 작업 200개 */
export const MAX_PREDECESSORS = 200;

/* ===== 변환 ===== */

const STATUS_FROM_DTO: Record<string, WbsStatus> = { TODO: "todo", IN_PROGRESS: "progress", REVIEW: "review", DONE: "done" };

const text = (value: unknown) => (typeof value === "string" ? value : "");
const isoDate = (value: unknown) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "");
const positiveId = (value: unknown) => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null);

const toPredecessor = function (dto: PredecessorDto): Predecessor {
  const delayed = dto.delayed === true;
  const days = typeof dto.delayDays === "number" && Number.isInteger(dto.delayDays) && dto.delayDays > 0 ? dto.delayDays : 0;
  return {
    id: dto.id,
    parentTaskId: positiveId(dto.parentTaskId),
    name: text(dto.name),
    status: typeof dto.status === "string" && Object.hasOwn(STATUS_FROM_DTO, dto.status) ? STATUS_FROM_DTO[dto.status] : "todo",
    endDate: isoDate(dto.endDate),
    delayed,
    // 지연이 아닌데 일수가 오면 무시한다(서버 규칙: 지연이 아니면 0)
    delayDays: delayed ? days : 0,
    // 영향은 지연일 때만 생긴다
    impactsSuccessor: delayed && dto.impactsSuccessor === true,
  };
};

export const toTaskDependencies = function (dto: TaskDependenciesDto, fallbackTaskId: number): TaskDependencies {
  const predecessors = (Array.isArray(dto?.predecessors) ? dto.predecessors : [])
    .filter((p) => p && positiveId(p.id) !== null)
    .slice(0, MAX_PREDECESSORS)
    .map(toPredecessor);
  return { taskId: positiveId(dto?.taskId) ?? fallbackTaskId, predecessors };
};

const mapResult = function <A, B>(result: ApiResult<A>, transform: (data: A) => B): ApiResult<B> {
  return result.ok === true ? { ok: true, data: transform(result.data) } : result;
};

const predecessorsPath = (projectId: number, taskId: number) =>
  `/projects/${encodeURIComponent(String(projectId))}/wbs/tasks/${encodeURIComponent(String(taskId))}/predecessors`;

/* ===== 요청 ===== */

/** GET .../wbs/tasks/{taskId}/predecessors — 프로젝트를 볼 수 있으면 누구나 */
export const fetchTaskPredecessors = async function ({ projectId, taskId, signal }: { projectId: number; taskId: number; signal?: AbortSignal }) {
  const result = await apiRequest<TaskDependenciesDto>({ path: predecessorsPath(projectId, taskId), signal });
  return mapResult(result, (dto) => toTaskDependencies(dto, taskId));
};

/**
 * PUT .../wbs/tasks/{taskId}/predecessors — 보낸 목록이 새 선행 작업 전체다(빈 배열이면 모두 해제).
 * PM, 또는 이 후행 작업을 담당한 개발자·QA. version이 없고, 같은 목록 재전송은 멱등이다.
 * 중복을 빼고 순서를 지킨다(서버도 중복을 한 번만 연결한다).
 */
export const replaceTaskPredecessors = async function ({
  projectId,
  taskId,
  predecessorTaskIds,
  signal,
}: {
  projectId: number;
  taskId: number;
  predecessorTaskIds: number[];
  signal?: AbortSignal;
}) {
  const body = { predecessorTaskIds: [...new Set(predecessorTaskIds)] };
  const result = await apiRequest<TaskDependenciesDto>({ method: "PUT", path: predecessorsPath(projectId, taskId), body, signal });
  return mapResult(result, (dto) => toTaskDependencies(dto, taskId));
};
