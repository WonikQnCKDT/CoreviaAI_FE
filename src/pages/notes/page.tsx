import { useCallback } from "react";
import { useAuth } from "@/features/auth/authContext";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import NotesWorkspace from "@/features/note/components/NotesWorkspace";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { useDemoStore } from "@/stores/DemoStore";
import { TODAY } from "@/utils/date";

/**
 * 개인 노트(FR-PSN-05)와 노트 템플릿(FR-PSN-08). api·데모 모드가 같은 화면을 쓰고, 데모는 데모 API가 서버 노트 API 형식으로 답한다.
 * 템플릿은 노트 화면 안의 템플릿 창에서 고르고 관리한다.
 * 데모 계정을 바꾸면 그 사람 노트로 처음부터 다시 그린다(본인만 조회).
 */
export default function NotesPage() {
  const { mode } = useAuth();
  const { currentUser } = useDemoStore();
  const demo = mode === "demo";
  // 노트 ID는 숫자. 데모는 업무 상세의 연결 노트가 넘기는 예전 문자열 ID(nt-…)도 받는다
  const resolveNoteParam = useCallback((raw: string) => (/^\d+$/.test(raw) ? raw : demo && /^nt-[\w-]+$/.test(raw) ? String(toDemoNumber("note", raw)) : null), [demo]);
  return <NotesWorkspace key={demo ? currentUser.id : "api"} demoExtras={demo} today={demo ? TODAY : kstToday()} resolveNoteParam={resolveNoteParam} />;
}
