import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import Modal from "@/components/ui/Modal";
import { MEETING_TEXT } from "@/features/meeting/i18n/ko";
import { meetingFolderOf } from "@/features/meeting/utils/meetingNoteRules";
import { createProjectNote, fetchProjectNoteFolders } from "@/features/note/api/projectNoteApi";
import { NOTE_TITLE_MAX } from "@/features/note/utils/noteRules";
import { noteFailureMessage } from "@/features/note/utils/noteFailure";
import { PROJECT_NOTES_PATH } from "@/features/project/utils/projectRef";
import { useRequestKey } from "@/hooks/useRequestKey";
import type { ApiFailure } from "@/shared/api/client";

/**
 * 만들기 실패 문구. 목록이 보인 뒤라 노트 기능은 켜져 있으므로, 서버(ProjectNoteController)의
 * 404 PROJECT_NOT_FOUND는 멤버가 아님, 403은 작성 권한 없음, 404 NOTE_FOLDER_NOT_FOUND는 그사이 폴더가 지워짐이다.
 */
const createFailureMessage = (failure: ApiFailure) => {
  if (failure.kind === "http" && failure.status === 404 && failure.code === "NOTE_FOLDER_NOT_FOUND") return MEETING_TEXT.folderMissing;
  if (failure.kind === "http" && (failure.status === 403 || failure.status === 404)) return MEETING_TEXT.createForbidden;
  return noteFailureMessage(failure);
};

/**
 * 새 회의록: 제목만 받아 프로젝트 '회의록' 폴더에 회의록 태그를 단 노트를 만들고(POST /projects/{id}/project-notes, tag=MEETING)
 * 노트 편집기에서 연다. 권한(멤버 + 프로젝트 노트 작성)은 서버가 판단하고, 실패 문구로 알린다.
 */
export default function MeetingCreateDialog({ projectId, open, onClose }: { projectId: number; open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const requestKey = useRequestKey();

  const close = () => {
    if (busyRef.current) return;
    requestKey.done();
    setTitle("");
    setError("");
    onClose();
  };

  const finish = (message: string | null) => {
    busyRef.current = false;
    setBusy(false);
    if (message) setError(message);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyRef.current) return;
    const trimmed = title.trim();
    if (!trimmed) return setError(MEETING_TEXT.titleRequired);
    busyRef.current = true;
    setBusy(true);
    setError("");

    const folders = await fetchProjectNoteFolders(projectId);
    if (folders.ok === false) return finish(createFailureMessage(folders.failure));
    const folder = meetingFolderOf(folders.data);
    if (!folder) return finish(MEETING_TEXT.folderMissing);

    const result = await createProjectNote({
      projectId,
      folderId: folder.id,
      title: trimmed,
      tag: "MEETING",
      requestId: requestKey.keyFor(JSON.stringify({ projectId, folderId: folder.id, title: trimmed })),
    });
    if (result.ok === false) {
      // 입력이 잘못됐거나 충돌이면 다음 시도는 새 요청으로 보낸다
      if (result.failure.kind === "http" && (result.failure.status === 400 || result.failure.status === 409)) requestKey.done();
      return finish(createFailureMessage(result.failure));
    }
    requestKey.done();
    finish(null);
    navigate(`${PROJECT_NOTES_PATH}?${new URLSearchParams({ note: result.data })}`);
  };

  return (
    <Modal
      open={open}
      title={MEETING_TEXT.newMeeting}
      description={MEETING_TEXT.createDescription}
      onClose={close}
      dismissible={!busy}
      footer={
        <>
          <button type="button" className="btn-outline" onClick={close} disabled={busy}>
            {MEETING_TEXT.cancel}
          </button>
          <button type="submit" form="meeting-create-form" className="btn-primary" disabled={busy}>
            {busy ? MEETING_TEXT.creating : MEETING_TEXT.create}
          </button>
        </>
      }
    >
      <form id="meeting-create-form" onSubmit={(event) => void submit(event)} className="space-y-1.5" noValidate>
        <label htmlFor="meeting-create-title" className="block text-[12.5px] font-medium text-foreground-800">
          {MEETING_TEXT.titleLabel}
        </label>
        <input
          id="meeting-create-title"
          className="field w-full"
          maxLength={NOTE_TITLE_MAX}
          placeholder={MEETING_TEXT.titlePlaceholder}
          value={title}
          autoFocus
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "meeting-create-error" : undefined}
          onChange={(event) => setTitle(event.target.value)}
        />
        {error && (
          <p id="meeting-create-error" role="alert" className="text-[12px] text-rose-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
