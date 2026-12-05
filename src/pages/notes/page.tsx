import { useState } from "react";
import { useAuth } from "@/features/auth/authContext";
import DemoNotesPage from "@/features/note/components/DemoNotesPage";
import ApiNotesPage from "@/features/note/components/ApiNotesPage";
import ServerNotesPage from "@/features/note/components/ServerNotesPage";
import { SERVER_NOTES_TEXT } from "@/features/note/i18n/serverNotes";
import { useDemoStore } from "@/stores/DemoStore";

/**
 * 개인 노트(FR-PSN-05). 서버 노트 API가 아직 없어 데모 모드에서만 동작하고, 서버(api) 모드는 준비 중 화면을 보인다.
 * 데모 계정을 바꾸면 그 사람 노트로 처음부터 다시 그린다(본인만 조회).
 */
export default function NotesPage() {
  const { mode } = useAuth();
  const { currentUser } = useDemoStore();
  const [apiView, setApiView] = useState<"notes" | "templates">("notes");
  if (mode !== "demo") {
    return (
      <div className="space-y-4">
        <div role="tablist" className="flex gap-2">
          <button type="button" role="tab" aria-selected={apiView === "notes"} className={apiView === "notes" ? "btn-primary" : "btn-outline"} onClick={() => setApiView("notes")}>내 노트</button>
          <button type="button" role="tab" aria-selected={apiView === "templates"} className={apiView === "templates" ? "btn-primary" : "btn-outline"} onClick={() => setApiView("templates")}>{SERVER_NOTES_TEXT.templates}</button>
        </div>
        {apiView === "notes" ? <ApiNotesPage /> : <ServerNotesPage templatesOnly />}
      </div>
    );
  }
  return <DemoNotesPage key={currentUser.id} />;
}
