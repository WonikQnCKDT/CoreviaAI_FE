/**
 * 파일 종류(08·06-4 목록 type 필터, SCRUM-207). 이름의 마지막 확장자로 대소문자 없이 판정하고, 확장자가 없으면 other다.
 * 서버 필터와 화면 아이콘이 같은 표를 쓰도록 한곳에 둔다(데모 API도 이 표로 거른다).
 */
export const FILE_KINDS = ["pdf", "excel", "word", "ppt", "hwp", "image", "archive", "other"] as const;
export type FileKind = (typeof FILE_KINDS)[number];

const EXTENSIONS: Record<Exclude<FileKind, "other">, readonly string[]> = {
  pdf: ["pdf"],
  excel: ["xls", "xlsx", "csv"],
  word: ["doc", "docx"],
  ppt: ["ppt", "pptx"],
  hwp: ["hwp", "hwpx"],
  image: ["png", "jpg", "jpeg", "gif", "bmp", "webp", "svg"],
  archive: ["zip", "7z", "rar", "tar", "gz"],
};

const KIND_BY_EXTENSION = new Map<string, FileKind>(
  Object.entries(EXTENSIONS).flatMap(([kind, extensions]) => extensions.map((extension) => [extension, kind as FileKind] as const)),
);

export const isFileKind = (value: unknown): value is FileKind => typeof value === "string" && (FILE_KINDS as readonly string[]).includes(value);

/** "보고서.final.PDF" → pdf. 점이 없거나 점으로 끝나면 확장자가 없는 것으로 본다 */
export const fileKindOf = function (name: string): FileKind {
  const dot = name.lastIndexOf(".");
  if (dot < 0 || dot === name.length - 1) return "other";
  return KIND_BY_EXTENSION.get(name.slice(dot + 1).toLowerCase()) ?? "other";
};
