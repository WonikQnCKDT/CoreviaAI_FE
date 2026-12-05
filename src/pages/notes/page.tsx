import DemoNotesPage from "@/features/note/components/DemoNotesPage";
import { useAuth } from "@/features/auth/authContext";
import { NOTE_TEXT } from "@/features/note/i18n/ko";
import { useDemoStore } from "@/stores/DemoStore";
import ServerNotesPage from "@/features/note/components/ServerNotesPage";

/**
 * 개인 노트(FR-PSN-05, FR-PSN-08). API 모드는 서버 노트·템플릿을 사용하고, 데모 모드는 브라우저 저장소를 쓴다.
 * 데모 계정을 바꾸면 그 사람 노트로 처음부터 다시 그린다(본인만 조회).
 */
export default function NotesPage() {
  const { mode } = useAuth();
  const { currentUser } = useDemoStore();
  if (mode !== "demo") {
    return <ServerNotesPage />;
  }
  return <DemoNotesPage key={currentUser.id} />;
}
