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

/**
 * 노트에 연결한 업무·개인 일정·마일스톤·다른 노트. 클릭하면 해당 화면으로 이동한다.
 * 노트 ↔ 노트 연결은 데모에서만 된다(서버 연결 API는 업무·개인 일정·마일스톤만).
 */
export interface NoteLink {
  kind: "task" | "schedule" | "milestone" | "note" | "knowledge";
  id: string;
  /** 서버의 연결 ID(연결 해제에 쓴다). 저장소의 데모 시드에는 없다 */
  linkId?: string;
  /** 지식 허브에서 가져온 출처 스냅샷 */
  sourceTitle?: string;
  sourceVersionId?: string;
  sourceVersionNo?: number;
  createdAt?: string;
}

export type NoteRelationLink = Omit<NoteLink, "kind"> & { kind: "task" | "schedule" | "milestone" | "note" };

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
  readOnly?: boolean;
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

/** 연결할 수 있는(또는 연결된) 항목의 표시 정보 */
export interface LinkCandidate {
  kind: NoteLink["kind"];
  id: string;
  name: string;
  /** 업무 마감일, 일정·마일스톤 날짜, 노트가 있는 폴더 경로 */
  detail: string;
  /** 누르면 이동할 화면 주소. 노트는 이 화면에서 열어 없다 */
  href?: string;
}
