import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/authContext";
import { PROJECT_FEATURE_DESC, PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { apiRequest } from "@/shared/api/client";
import { fromDemoNumber } from "@/shared/demo/demoIds";

interface FileItem {
  id: number;
  originalName: string;
}

/**
 * 프로젝트 파일 메뉴(FR-PRJ-06). 파일 기능이 꺼지면 상위 레이아웃이 이 화면을 열지 않는다.
 * 목록은 기존 파일 API를 사용한다.
 */
export default function ProjectFilesPage() {
  const { projectId = "" } = useParams();
  const { mode } = useAuth();
  const [files, setFiles] = useState<FileItem[]>([]);
  const [failed, setFailed] = useState(false);
  const serverId = mode === "api" ? Number(projectId) : fromDemoNumber("project", projectId);

  useEffect(() => {
    if (mode !== "api" || !Number.isInteger(serverId)) return;
    const controller = new AbortController();
    void apiRequest<{ items: FileItem[] }>({ path: `/projects/${serverId}/files`, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === false) {
        setFailed(true);
        return;
      }
      setFiles(result.data?.items ?? []);
    });
    return () => controller.abort();
  }, [mode, serverId]);

  if (mode !== "api") {
    return <EmptyState icon="ri-folder-3-line" title={PROJECT_FEATURE_LABEL.file} description={PROJECT_FEATURE_DESC.file} />;
  }
  if (failed) {
    return <EmptyState icon="ri-folder-3-line" title={PROJECT_FEATURE_LABEL.file} tone="danger" />;
  }
  if (files.length === 0) {
    return <EmptyState icon="ri-folder-3-line" title={PROJECT_FEATURE_LABEL.file} />;
  }
  return (
    <ul className="card divide-y divide-background-200">
      {files.map((file) => (
        <li key={file.id} className="px-4 py-3 text-[13px] text-foreground-900">
          {file.originalName}
        </li>
      ))}
    </ul>
  );
}
