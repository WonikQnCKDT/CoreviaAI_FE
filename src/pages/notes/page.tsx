import { useAuth } from "@/features/auth/authContext";
import DemoNotesPage from "@/features/note/components/DemoNotesPage";
import ApiNotesPage from "@/features/note/components/ApiNotesPage";
import { useDemoStore } from "@/stores/DemoStore";

/**
 * 개인 노트(FR-PSN-05). 서버 노트 API가 아직 없어 데모 모드에서만 동작하고, 서버(api) 모드는 준비 중 화면을 보인다.
 * 데모 계정을 바꾸면 그 사람 노트로 처음부터 다시 그린다(본인만 조회).
 */
export default function NotesPage() {
  const { mode } = useAuth();
  const { currentUser } = useDemoStore();
  if (mode !== "demo") return <ApiNotesPage />;
  return <DemoNotesPage key={currentUser.id} />;
}
