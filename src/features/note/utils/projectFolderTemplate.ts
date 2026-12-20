import type { NoteTag, NoteTemplate } from "@/features/note/api/noteTemplateApi";
import type { ProjectNoteFolder } from "@/features/note/api/projectNoteApi";
import { fillTemplate } from "@/features/note/utils/templateFill";

// 기본 폴더명은 번역된 UI 라벨이 아닌 서버 저장값이다. 순서나 ID로 유형을 추정하지 않는다.
export const folderKind = (folder: ProjectNoteFolder): NoteTag | null => {
  if (folder.parentId === null || !folder.defaultFolder) return null;
  switch (folder.name.replace(/\s+/g, "")) {
    case "업무일지": return "WORKLOG";
    case "회의록": return "MEETING";
    case "주간보고서": return "WEEKLY_REPORT";
    case "진행보고서": return "PROGRESS_REPORT";
    default: return null;
  }
};

export const projectDraft = (templates: NoteTemplate[], tag: NoteTag, date: string) => {
  const template = templates.find((item) => item.scope === "SYSTEM" && item.kind === tag);
  if (!template) return null;
  const title = template.name.trim();
  // 프로젝트 폴더에 바로 쓰는 편집용 사본. 업무·공수 등을 추측하지 않는다.
  return { title, tag, content: fillTemplate(template.content, { title, date }) };
};
