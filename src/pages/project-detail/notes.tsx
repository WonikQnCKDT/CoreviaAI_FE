import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/authContext";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { apiRequest } from "@/shared/api/client";
import { fromDemoNumber } from "@/shared/demo/demoIds";

/**
 * 프로젝트 노트 메뉴(FR-PRJ-06). 노트 기능이 꺼지면 상위 레이아웃이 이 화면을 열지 않는다.
 * 조회 API가 기능을 막는다. 노트 본문 편집은 별도 이슈다.
 */
export default function ProjectNotesPage() {
  const { projectId = "" } = useParams();
  const { mode } = useAuth();
  const [failed, setFailed] = useState(false);
  const serverId = mode === "api" ? Number(projectId) : fromDemoNumber("project", projectId);

  useEffect(() => {
    if (mode !== "api" || !Number.isInteger(serverId)) return;
    const controller = new AbortController();
    void apiRequest<number[]>({ path: `/projects/${serverId}/notes`, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok === false) setFailed(true);
    });
    return () => controller.abort();
  }, [mode, serverId]);

  return (
    <EmptyState
      icon="ri-sticky-note-line"
      title={PROJECT_FEATURE_LABEL.note}
      tone={failed ? "danger" : "default"}
    />
  );
}
