/**
 * 개인 노트(FR-PSN-05, SCRUM-178) 도메인 모델.
 * 본문은 Markdown 문자열로 저장한다(.md 저장·내보내기 기준). 노트·폴더는 작성자(ownerId)만 본다(MVP: 본인 전용).
 */

export interface NoteFolder {
  id: string;
  ownerId: string;
  name: string;
  parentId: string | null;
  /** 같은 부모 안에서 폴더·노트를 함께 놓는 순서(작을수록 위) */
  order: number;
}

/** 노트에 연결한 업무·일정·다른 노트. 클릭하면 해당 화면으로 이동한다 */
export interface NoteLink {
  kind: "task" | "schedule" | "note";
  id: string;
}

export interface Note {
  id: string;
  ownerId: string;
  title: string;
  /** Markdown 본문 */
  markdown: string;
  folderId: string | null;
  /** 같은 폴더 안에서 폴더·노트를 함께 놓는 순서(작을수록 위, 끌어서 바꾼다) */
  order: number;
  tags: string[];
  links: NoteLink[];
  createdAt: string;
  updatedAt: string;
}

export interface NotesState {
  folders: NoteFolder[];
  notes: Note[];
}

/** manual: 끌어서 정한 순서(기본) */
export type NotesSortMode = "manual" | "updated" | "name";

/** 왼쪽 목록에서 끌거나 옮기는 항목 */
export interface TreeItemRef {
  kind: "folder" | "note";
  id: string;
}

export type DropPosition = "before" | "after" | "inside";
