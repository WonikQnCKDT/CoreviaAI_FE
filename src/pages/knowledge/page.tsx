import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import KnowledgeDocs from "@/features/knowledge/components/KnowledgeDocs";
import { KNOWLEDGE_PAGE_TEXT } from "@/features/knowledge/i18n/literal/page";

/**
 * 지식 허브는 노트 화면에 합쳤다(SCRUM-195, FR-KB-05). 이 주소는 노트로 보낸다.
 * 데모 모드에서 회의록·이슈가 저장한 지식 문서 링크(?doc=)만 그 문서를 보여 준다(서버에는 이 문서 API가 없다).
 */
export default function KnowledgePage() {
  const { mode } = useAuth();
  const [searchParams] = useSearchParams();
  if (mode === "api" || !searchParams.get("doc")) return <Navigate to="/notes" replace />;
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-center gap-2 text-[12px] text-foreground-500">
        {KNOWLEDGE_PAGE_TEXT.demoDocNotice}
        <Link to="/notes" className="text-primary-700 underline">
          {KNOWLEDGE_PAGE_TEXT.goNotes}
        </Link>
      </p>
      <KnowledgeDocs />
    </div>
  );
}
