import { useMemo } from "react";
import { projectFileSpace } from "@/features/file/api/projectFileApi";
import FileBrowser, { type FileAccess } from "@/features/file/components/FileBrowser";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { canDeleteFile, canUploadFile } from "@/features/file/utils/projectFileRules";
import { fetchActionPermissions } from "@/features/project/api/actionPermissionApi";
import { fetchAllProjectMembers } from "@/features/project/api/projectApi";
import { useViewerAccess } from "@/features/project/hooks/useViewerAccess";
import { wbsViewerOf } from "@/features/wbs/utils/wbsRules";
import type { ApiResult } from "@/shared/api/client";

/**
 * 프로젝트 파일 화면(FR-DOC-09). 프로젝트 상세의 파일 메뉴와 왼쪽 파일 메뉴(SCRUM-206)가 같이 쓴다.
 * 응답에는 올린 사람 ID만 있어 멤버 목록에서 이름과 PM 여부를 찾고, 올리기 권한은 행위 권한에서 판정한다.
 */
export default function ServerProjectFilesView({ projectId }: { projectId: number }) {
  const { userId, readOnly } = useViewerAccess(projectId);
  const space = useMemo(() => projectFileSpace(projectId), [projectId]);

  const loadAccess = async (signal: AbortSignal): Promise<ApiResult<FileAccess>> => {
    const [members, permissions] = await Promise.all([fetchAllProjectMembers({ projectId, signal }), fetchActionPermissions({ projectId, signal })]);
    if (members.ok === false) return members;
    if (permissions.ok === false) return permissions;
    const viewer = wbsViewerOf({ members: members.data, userId, permissions: permissions.data, readOnly });
    const nameOf = (id: number | undefined) => members.data.find((member) => member.userId === id)?.name;
    return {
      ok: true,
      data: {
        canUpload: canUploadFile(viewer),
        canDelete: (file) => canDeleteFile(viewer, file),
        uploaderOf: (file) => nameOf(file.uploaderId) ?? PROJECT_FILE_TEXT.unknownUploader,
      },
    };
  };

  return <FileBrowser space={space} loadAccess={loadAccess} />;
}
