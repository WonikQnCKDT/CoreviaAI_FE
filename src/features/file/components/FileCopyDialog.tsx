import { useEffect, useRef, useState } from "react";
import { copyFile, foldersOfSpace } from "@/features/file/api/fileCopyApi";
import { fetchFileMenuProjects } from "@/features/file/api/fileMenuApi";
import { sameSpace, type FileEntry, type FileFolder, type FileSpaceRef } from "@/features/file/api/fileSpace";
import { FILE_MENU_TEXT, PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { fileFailureMessage } from "@/features/file/utils/projectFileRules";
import MemberConfirmDialog from "@/features/project/components/members/MemberConfirmDialog";
import { formatLabel } from "@/shared/i18n/store";
import { useRequestKey } from "@/hooks/useRequestKey";

/** 보낼 수 있는 곳 하나. key는 select 값으로 쓴다 */
interface CopyTarget {
  key: string;
  ref: FileSpaceRef;
  label: string;
}

type Targets = { phase: "loading" } | { phase: "ready"; items: CopyTarget[]; partial: boolean };
type Folders = { phase: "loading" } | { phase: "ready"; items: FileFolder[]; failed: boolean };

const keyOf = (ref: FileSpaceRef) => (ref.kind === "personal" ? "personal" : `project-${ref.projectId}`);
const byName = (folders: FileFolder[]) => [...folders].sort((left, right) => left.name.localeCompare(right.name, "ko") || left.id - right.id);

interface FileCopyDialogProps {
  /** 복사할 파일. null이면 창이 닫혀 있다 */
  file: FileEntry | null;
  /** 파일이 있는 공간 */
  source: FileSpaceRef;
  /** 처음 고를 곳(파일 메뉴 왼쪽에 놓아 연 경우). 보낼 수 없는 곳이면 첫 곳을 고른다 */
  initialTarget?: FileSpaceRef | null;
  onClose: () => void;
  /** 복사가 끝나면 보낸 곳 이름을 받는다 */
  onCopied: (file: FileEntry, targetLabel: string) => void;
}

/**
 * 파일을 다른 공간(내 파일·다른 프로젝트)으로 복사하는 창(SCRUM-209). 원본은 그대로 남는다.
 * 보낼 곳은 내가 멤버이고 올릴 권한이 있는 프로젝트(파일 메뉴 목록의 canUpload)와, 원본이 프로젝트일 때의 내 파일이다.
 * 목록은 고르기 편하게 거른 것일 뿐이고, 원본을 볼 수 있는지와 대상에 올릴 수 있는지는 서버가 복사할 때 다시 판정한다.
 */
export default function FileCopyDialog({ file, source, initialTarget = null, onClose, onCopied }: FileCopyDialogProps) {
  const open = file !== null;
  const copyKey = useRequestKey();
  const [targets, setTargets] = useState<Targets>({ phase: "loading" });
  const [targetKey, setTargetKey] = useState("");
  const [folders, setFolders] = useState<Folders>({ phase: "loading" });
  const [folderId, setFolderId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 원본·처음 고를 곳은 창을 여는 시점의 값만 쓴다
  const openedWith = useRef({ source, initialKey: initialTarget ? keyOf(initialTarget) : null });
  openedWith.current = { source, initialKey: initialTarget ? keyOf(initialTarget) : null };

  // 창을 열 때마다 보낼 곳을 새로 받는다. 권한은 그사이 바뀔 수 있다
  useEffect(() => {
    if (!open) return;
    const { source, initialKey } = openedWith.current;
    const controller = new AbortController();
    setTargets({ phase: "loading" });
    setError(null);
    void fetchFileMenuProjects({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      const items: CopyTarget[] = [];
      if (source.kind === "project") items.push({ key: "personal", ref: { kind: "personal" }, label: FILE_MENU_TEXT.myFiles });
      if (result.ok === true) {
        for (const project of result.data) {
          const ref: FileSpaceRef = { kind: "project", projectId: project.projectId };
          if (project.canUpload && !sameSpace(ref, source)) items.push({ key: keyOf(ref), ref, label: project.name });
        }
      }
      setTargets({ phase: "ready", items, partial: result.ok === false });
      setTargetKey(items.find((item) => item.key === initialKey)?.key ?? items[0]?.key ?? "");
    });
    return () => controller.abort();
  }, [open]);

  const target = targets.phase === "ready" ? (targets.items.find((item) => item.key === targetKey) ?? null) : null;

  // 고른 곳의 폴더. 못 받으면 폴더 없음으로만 보낸다
  useEffect(() => {
    const chosen = targets.phase === "ready" ? targets.items.find((item) => item.key === targetKey) : undefined;
    if (!chosen) return;
    const controller = new AbortController();
    setFolders({ phase: "loading" });
    setFolderId(null);
    void foldersOfSpace(chosen.ref, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setFolders(result.ok === true ? { phase: "ready", items: byName(result.data), failed: false } : { phase: "ready", items: [], failed: true });
    });
    return () => controller.abort();
  }, [targets, targetKey]);

  const close = () => {
    if (submitting) return;
    copyKey.done();
    onClose();
  };

  const submit = async () => {
    if (!file || !target || submitting || folders.phase !== "ready") return;
    setSubmitting(true);
    setError(null);
    const requestId = copyKey.keyFor(`${file.id}|${target.key}|${folderId ?? ""}`);
    const result = await copyFile({ source, fileId: file.id, target: target.ref, folderId, requestId });
    setSubmitting(false);
    if (result.ok === false) {
      // 응답을 받지 못했으면 같은 값으로 다시 보내 서버가 같은 요청으로 알아보게 키를 남긴다
      if (result.failure.kind === "http") copyKey.done();
      setError(fileFailureMessage(result.failure));
      return;
    }
    copyKey.done();
    onCopied(file, target.label);
  };

  const ready = targets.phase === "ready";
  const empty = ready && targets.items.length === 0;

  return (
    <MemberConfirmDialog
      open={open}
      title={PROJECT_FILE_TEXT.copyTitle}
      confirmLabel={PROJECT_FILE_TEXT.copy}
      submitting={submitting}
      confirmDisabled={!target || folders.phase !== "ready"}
      onConfirm={() => void submit()}
      onClose={close}
    >
      <p className="break-all">{file && formatLabel(PROJECT_FILE_TEXT.copyLead, { name: file.name })}</p>
      {!ready && (
        <p role="status" className="text-xs text-foreground-500">
          {PROJECT_FILE_TEXT.copyTargetsLoading}
        </p>
      )}
      {empty && <p className="text-xs text-foreground-600">{PROJECT_FILE_TEXT.copyNoTarget}</p>}
      {ready && targets.partial && !empty && <p className="text-xs text-foreground-600">{PROJECT_FILE_TEXT.copyTargetsFailed}</p>}
      {ready && !empty && (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-foreground-700">{PROJECT_FILE_TEXT.copyTarget}</span>
            <select className="field w-full" value={targetKey} disabled={submitting} onChange={(event) => {
                setTargetKey(event.target.value);
                setError(null);
              }}>
              {targets.items.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-foreground-700">{PROJECT_FILE_TEXT.copyFolder}</span>
            <select
              className="field w-full"
              value={folderId ?? ""}
              disabled={submitting || folders.phase !== "ready"}
              onChange={(event) => {
                setFolderId(event.target.value === "" ? null : Number(event.target.value));
                setError(null);
              }}
            >
              <option value="">{PROJECT_FILE_TEXT.folderNone}</option>
              {folders.phase === "ready" &&
                folders.items.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
            </select>
          </label>
          {folders.phase === "loading" && (
            <p role="status" className="text-xs text-foreground-500">
              {PROJECT_FILE_TEXT.copyFoldersLoading}
            </p>
          )}
          {folders.phase === "ready" && folders.failed && <p className="text-xs text-foreground-600">{PROJECT_FILE_TEXT.copyFoldersFailed}</p>}
        </div>
      )}
      {error && (
        <p role="alert" className="break-all text-xs text-rose-700">
          {error}
        </p>
      )}
    </MemberConfirmDialog>
  );
}
