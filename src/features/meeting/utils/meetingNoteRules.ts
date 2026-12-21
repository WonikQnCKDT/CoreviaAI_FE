import type { ProjectNoteFolder, ProjectNoteSummary } from "@/features/note/api/projectNoteApi";

/** 프로젝트를 만들 때 서버가 만드는 기본 폴더 이름(BE ProjectNoteFolderInitializer) */
export const MEETING_FOLDER_NAME = "회의록";

/** 새 회의록을 넣을 프로젝트 '회의록' 폴더. 루트 아래 같은 이름 폴더가 없으면(이름을 바꾸거나 지움) null */
export const meetingFolderOf = (folders: ProjectNoteFolder[]) =>
  folders.find((folder) => folder.parentId !== null && folder.name.trim() === MEETING_FOLDER_NAME) ?? null;

/** 회의록 태그 노트만 최근 수정순으로. 서버가 태그 조건을 받지 않아 FE에서 거르고, 정렬도 서버 순서에 기대지 않는다 */
export const meetingNotesOf = (notes: ProjectNoteSummary[]) =>
  notes.filter((note) => note.tags.includes("MEETING")).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
