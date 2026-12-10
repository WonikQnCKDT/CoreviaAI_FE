import type { ProjectFile } from "@/features/file/api/projectFileApi";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { commonFailureMessage } from "@/features/auth/utils/authFailure";
import { canDo } from "@/features/project/utils/actionScopes";
import { isWbsPm, type WbsViewer } from "@/features/wbs/utils/wbsRules";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";

/**
 * 파일 하나의 최대 크기(BE app.file-storage.max-size-bytes 기본값 20MiB).
 * 큰 파일을 다 보낸 뒤에야 거절당하지 않게 미리 거르는 값이며, 최종 판정은 서버가 한다(413).
 */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

const pageLocale = () => (typeof document === "undefined" ? "ko-KR" : document.documentElement.lang || "ko-KR");
const SIZE_UNITS = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;

/** 1024 단위로 줄인 크기(예: 1.5MB). 표기는 locale을 따른다 */
export const formatFileSize = function (bytes: number, locale = pageLocale()): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return new Intl.NumberFormat(locale, { style: "unit", unit: SIZE_UNITS[unit], unitDisplay: "narrow", maximumFractionDigits: 1 }).format(value);
};

/** 보내기 전에 거를 이유. 보낼 수 있으면 null */
export const uploadBlockReason = function (file: Pick<File, "size">): string | null {
  if (file.size === 0) return PROJECT_FILE_TEXT.emptyFile;
  if (file.size > MAX_FILE_BYTES) return formatLabel(PROJECT_FILE_TEXT.tooLarge, { size: formatFileSize(MAX_FILE_BYTES) });
  return null;
};

/** 올리기 버튼을 보일지. 최종 판정은 서버가 한다 */
export const canUploadFile = (viewer: WbsViewer) => canDo(viewer.scopes, "fileUpload");

/** 삭제 버튼을 보일지. 올릴 수 있는 사람 중 올린 사람 또는 PM(BE ProjectFileService.delete) */
export const canDeleteFile = (viewer: WbsViewer, file: Pick<ProjectFile, "uploaderId">): boolean =>
  canUploadFile(viewer) && viewer.userId !== null && (file.uploaderId === viewer.userId || isWbsPm(viewer));

const statusOf = (failure: ApiFailure) => (failure.kind === "http" ? failure.status : null);

/** 목록을 열 수 없는 이유. 403 = 멤버 아님, 404 = 기능 꺼짐·볼 수 없는 프로젝트 */
export type ListFailure = { phase: "memberOnly" } | { phase: "unavailable" } | { phase: "error"; message: string };
export const interpretListFailure = function (failure: ApiFailure): ListFailure {
  const status = statusOf(failure);
  if (status === 403) return { phase: "memberOnly" };
  if (status === 404) return { phase: "unavailable" };
  return { phase: "error", message: fileFailureMessage(failure) };
};

/** 서버 메시지가 있으면 그대로, 없으면 공통 문구 */
export const fileFailureMessage = (failure: ApiFailure): string => (failure.kind === "http" && failure.message) || commonFailureMessage(failure);

export interface UploadFailureView {
  message: string;
  /** 서버에 저장됐을 수 있어 목록을 다시 받아야 하는지 */
  uncertain: boolean;
  /** 남은 파일도 같은 이유로 실패하므로 더 보내지 않을지(세션 종료·멤버 제외·기능 꺼짐) */
  stop: boolean;
}

export const interpretUploadFailure = function (failure: ApiFailure): UploadFailureView {
  // 응답을 받지 못했거나 중간 프록시가 끊었으면(502·504) 서버가 저장했는지 알 수 없다
  const status = statusOf(failure);
  if (failure.kind === "aborted") return { message: PROJECT_FILE_TEXT.cancelled, uncertain: true, stop: true };
  if (status === null || status === 502 || status === 504) return { message: PROJECT_FILE_TEXT.resultUnknown, uncertain: true, stop: false };
  // 여기까지 온 413은 서버 한도가 MAX_FILE_BYTES보다 작은 환경이라 숫자를 말하지 않는다(nginx가 막으면 서버 메시지도 없다)
  if (status === 413) return { message: PROJECT_FILE_TEXT.serverTooLarge, uncertain: false, stop: false };
  return { message: fileFailureMessage(failure), uncertain: false, stop: status === 401 || status === 403 || status === 404 };
};
