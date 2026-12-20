import type { ProjectNoteSummary } from "@/features/note/api/projectNoteApi";

/** 회의록 태그 노트만 최근 수정순으로. 서버가 태그 조건을 받지 않아 FE에서 거르고, 정렬도 서버 순서에 기대지 않는다 */
export const meetingNotesOf = (notes: ProjectNoteSummary[]) =>
  notes.filter((note) => note.tags.includes("MEETING")).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
