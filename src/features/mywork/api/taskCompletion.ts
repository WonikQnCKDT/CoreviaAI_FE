import { fetchBoard, moveBoardCard } from "@/features/board/api/boardApi";
import { firstColumnOfStatus } from "@/features/wbs/utils/wbsRules";
import type { ApiFailure } from "@/shared/api/client";

/**
 * 진척률을 100%로 저장한 업무를 완료 상태로 바꾼다(FR-TSK-04, 2026-12-07 결정).
 * 서버의 진척률 API는 상태를 바꾸지 않아, WBS 화면과 같이 칸반의 첫 '완료' 컬럼으로 카드를 옮긴다.
 * - kanbanOff: 칸반 기능이 꺼져 보드가 404
 * - noColumn: 완료 상태의 컬럼이 없음
 */
export type TaskCompletion = { kind: "done" } | { kind: "kanbanOff" } | { kind: "noColumn" } | { kind: "failed"; failure: ApiFailure };

export const completeTaskOnBoard = async function ({
  projectId,
  taskId,
  version,
  signal,
}: {
  projectId: number;
  taskId: number;
  version: number;
  signal?: AbortSignal;
}): Promise<TaskCompletion> {
  const board = await fetchBoard({ projectId, signal });
  if (board.ok === false) {
    if (board.failure.kind === "http" && board.failure.status === 404) return { kind: "kanbanOff" };
    return { kind: "failed", failure: board.failure };
  }
  const columnId = firstColumnOfStatus(board.data, "done");
  if (columnId === null) return { kind: "noColumn" };
  const moved = await moveBoardCard({ projectId, taskId, columnId, version, signal });
  return moved.ok === true ? { kind: "done" } : { kind: "failed", failure: moved.failure };
};
