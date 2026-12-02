import type { ApiFailure } from "@/shared/api/client";
import { AUTH_TEXT } from "@/features/auth/i18n/ko";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";

/**
 * 설정 변경 API 실패 → 화면 문구 (03. 프로젝트 API, FR-PRJ-14).
 * 서버 오류 본문의 error.code(BE ErrorCode 이름)로 상황을 고르고, 코드가 없으면 HTTP status만 본다.
 * 코드가 화면에 정해 둔 문구가 없으면 서버 메시지(한국어 안내)를 그대로 보여 준다.
 */

export interface SettingsFailureView {
  message: string;
  /** 화면 데이터가 낡았을 수 있어 프로젝트 정보를 다시 받아야 하는지 */
  stale: boolean;
}

const CODE_TEXT: Record<string, string> = {
  METHODOLOGY_CHANGE_NOT_ALLOWED: PROJECT_SETTINGS_EDIT_TEXT.methodologyLocked,
  PROJECT_FEATURES_IMMUTABLE: PROJECT_SETTINGS_EDIT_TEXT.featuresImmutable,
  ACTOR_HAS_MEMBERS: "멤버가 있는 액터는 해제할 수 없습니다. 해당 역할의 멤버를 먼저 바꾸거나 제외해 주세요.",
  PM_ACTOR_REQUIRED: "PM은 필수 액터라 선택을 해제할 수 없습니다.",
  PM_TARGET_IS_GATE_APPROVER: "게이트 승인자는 PM이 될 수 없습니다. 승인자 지정을 먼저 해제해 주세요.",
};

const STALE_TEXT = "다른 사용자가 먼저 수정했습니다. 새로고침한 뒤 다시 시도해 주세요.";
const PM_ONLY_TEXT = "프로젝트 PM만 설정을 바꿀 수 있습니다.";
const GONE_TEXT = "프로젝트를 찾을 수 없거나 접근 권한이 없습니다.";

export const interpretSettingsFailure = function (failure: ApiFailure): SettingsFailureView {
  if (failure.kind === "timeout") return { message: AUTH_TEXT.timeout, stale: false };
  if (failure.kind === "network") return { message: AUTH_TEXT.network, stale: false };
  if (failure.kind === "aborted") return { message: "", stale: false };
  const { status, code, message } = failure;
  if (code === "CONCURRENT_MODIFICATION" || (status === 409 && code === null)) return { message: STALE_TEXT, stale: true };
  if (status === 403) return { message: PM_ONLY_TEXT, stale: true };
  if (status === 404) return { message: GONE_TEXT, stale: true };
  if (code !== null && Object.hasOwn(CODE_TEXT, code)) return { message: CODE_TEXT[code], stale: false };
  return { message: message || AUTH_TEXT.unknown, stale: false };
};
