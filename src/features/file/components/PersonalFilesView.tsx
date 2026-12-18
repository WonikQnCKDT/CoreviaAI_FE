import { personalFileSpace } from "@/features/file/api/personalFileApi";
import FileBrowser, { type FileAccess } from "@/features/file/components/FileBrowser";
import { PERSONAL_FILE_TEXT } from "@/features/file/i18n/ko";
import { fileFailureMessage, type ListFailure } from "@/features/file/utils/projectFileRules";
import type { ApiFailure, ApiResult } from "@/shared/api/client";

/** 본인 파일이라 모두 할 수 있다. 남의 파일은 서버가 목록에 주지 않는다 */
const OWNER_ACCESS: FileAccess = { canUpload: true, canDelete: () => true };
const loadOwnerAccess = async (): Promise<ApiResult<FileAccess>> => ({ ok: true, data: OWNER_ACCESS });
/** 프로젝트와 달리 멤버·기능 구분이 없어 목록을 못 받으면 모두 다시 시도할 수 있는 오류다 */
const personalListFailure = (failure: ApiFailure): ListFailure => ({ phase: "error", message: fileFailureMessage(failure) });

/** 내 파일(06-4 개인 파일, SCRUM-206). 로그인한 누구나(시스템 관리자 포함) 본인 파일만 다룬다 */
export default function PersonalFilesView() {
  return (
    <FileBrowser
      space={personalFileSpace}
      loadAccess={loadOwnerAccess}
      listFailureOf={personalListFailure}
      text={{
        title: PERSONAL_FILE_TEXT.title,
        description: PERSONAL_FILE_TEXT.description,
        empty: PERSONAL_FILE_TEXT.empty,
        emptyHint: PERSONAL_FILE_TEXT.emptyHint,
        listAria: PERSONAL_FILE_TEXT.listAria,
        deleteBody: PERSONAL_FILE_TEXT.deleteBody,
      }}
    />
  );
}
