import { Component, lazy, Suspense, type ReactNode } from "react";
import { NOTE_TEXT } from "@/features/note/i18n/ko";

/**
 * 노트 화면을 처음 들어갈 때 내려받는다. 편집기(tiptap)가 커서 다른 화면의 첫 로딩에 넣지 않는다.
 * 내려받는 동안은 불러오는 중 상태를, 받지 못하면(네트워크 오류·배포 교체) 안내와 다시 시도를 보인다.
 */
const NotesPage = lazy(() => import("@/pages/notes/page"));

class LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="card flex flex-col items-start gap-2 px-5 py-5">
        <p className="text-[13px] text-fg">{NOTE_TEXT.loadFailed}</p>
        <button type="button" className="btn-outline" onClick={() => window.location.reload()}>
          {NOTE_TEXT.retry}
        </button>
      </div>
    );
  }
}

export default function LazyNotesPage() {
  return (
    <LoadBoundary>
      <Suspense fallback={<p role="status" className="px-1 py-6 text-[12.5px] text-fg-subtle">{NOTE_TEXT.loading}</p>}>
        <NotesPage />
      </Suspense>
    </LoadBoundary>
  );
}
