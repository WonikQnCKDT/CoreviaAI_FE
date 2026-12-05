import { useCallback, useState } from "react";
import { useAuth } from "@/features/auth/authContext";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import NotesWorkspace from "@/features/note/components/NotesWorkspace";
import ServerNotesPage from "@/features/note/components/ServerNotesPage";
import { SERVER_NOTES_TEXT } from "@/features/note/i18n/serverNotes";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { useDemoStore } from "@/stores/DemoStore";
import { TODAY } from "@/utils/date";

/**
 * 개인 노트(FR-PSN-05). api·데모 모드가 같은 화면을 쓰고, 데모는 데모 API가 서버 노트 API 형식으로 답한다.
 * 데모 계정을 바꾸면 그 사람 노트로 처음부터 다시 그린다(본인만 조회).
 */
export default function NotesPage() {
  const { mode } = useAuth();
  const { currentUser } = useDemoStore();
  const demo = mode === "demo";
  const [apiView, setApiView] = useState<"notes" | "templates">("notes");
  // 노트 ID는 숫자. 데모는 업무 상세의 연결 노트가 넘기는 예전 문자열 ID(nt-…)도 받는다
  const resolveNoteParam = useCallback((raw: string) => (/^\d+$/.test(raw) ? raw : demo && /^nt-[\w-]+$/.test(raw) ? String(toDemoNumber("note", raw)) : null), [demo]);
  if (!demo) {
    return (
      <div className="space-y-4">
        <div role="tablist" className="flex gap-2">
          <button type="button" role="tab" aria-selected={apiView === "notes"} className={apiView === "notes" ? "btn-primary" : "btn-outline"} onClick={() => setApiView("notes")}>{NOTE_TEXT.myNotes}</button>
          <button type="button" role="tab" aria-selected={apiView === "templates"} className={apiView === "templates" ? "btn-primary" : "btn-outline"} onClick={() => setApiView("templates")}>{SERVER_NOTES_TEXT.templates}</button>
        </div>
        {apiView === "notes" ? <NotesWorkspace key="api" demoExtras={false} today={kstToday()} resolveNoteParam={resolveNoteParam} /> : <ServerNotesPage templatesOnly />}
      </div>
    );
  }
  return <NotesWorkspace key={currentUser.id} demoExtras today={TODAY} resolveNoteParam={resolveNoteParam} />;
}
