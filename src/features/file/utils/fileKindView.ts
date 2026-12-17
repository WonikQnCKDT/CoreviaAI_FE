import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import type { FileKind } from "@/features/file/utils/fileKinds";

/** 파일 종류별 아이콘·색·이름. 색만으로 구분하지 않도록 아이콘 모양이 다르고, 화면 낭독기에는 종류 이름을 읽어 준다 */
export const FILE_KIND_VIEW: Record<FileKind, { icon: string; tone: string; label: string }> = {
  pdf: { icon: "ri-file-pdf-2-line", tone: "text-rose-600", label: PROJECT_FILE_TEXT.typePdf },
  excel: { icon: "ri-file-excel-2-line", tone: "text-emerald-600", label: PROJECT_FILE_TEXT.typeExcel },
  word: { icon: "ri-file-word-2-line", tone: "text-primary-600", label: PROJECT_FILE_TEXT.typeWord },
  ppt: { icon: "ri-file-ppt-2-line", tone: "text-amber-600", label: PROJECT_FILE_TEXT.typePpt },
  hwp: { icon: "ri-file-text-line", tone: "text-primary-800", label: PROJECT_FILE_TEXT.typeHwp },
  image: { icon: "ri-image-line", tone: "text-violet-700", label: PROJECT_FILE_TEXT.typeImage },
  archive: { icon: "ri-file-zip-line", tone: "text-foreground-600", label: PROJECT_FILE_TEXT.typeArchive },
  other: { icon: "ri-file-line", tone: "text-foreground-500", label: PROJECT_FILE_TEXT.typeOther },
};
