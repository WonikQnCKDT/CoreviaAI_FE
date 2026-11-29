/**
 * 개인 노트(FR-PSN-05, SCRUM-178) 도메인 모델.
 * 본문은 Markdown 문자열로 저장한다(.md 저장·내보내기 기준). 노트·폴더는 작성자(ownerId)만 본다(MVP: 본인 전용).
 */

export interface NoteFolder {
  id: string;
  ownerId: string;
  name: string;
  parentId: string | null;
  /** 같은 부모 안에서의 순서(작을수록 위) */
  order: number;
}

/** 노트에 연결한 업무·일정. 클릭하면 해당 화면으로 이동한다 */
export interface NoteLink {
  kind: "task" | "schedule";
  id: string;
}

export interface Note {
  id: string;
  ownerId: string;
  title: string;
  /** Markdown 본문 */
  markdown: string;
  folderId: string | null;
  tags: string[];
  links: NoteLink[];
  createdAt: string;
  updatedAt: string;
}

export interface NotesState {
  folders: NoteFolder[];
  notes: Note[];
}

export type NotesSortMode = "updated" | "name";
