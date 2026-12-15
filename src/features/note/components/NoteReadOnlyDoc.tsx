import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { listHubVersions, type HubVersion } from "@/features/knowledge/api/knowledgeHubApi";
import { HUB_TEXT } from "@/features/knowledge/i18n/serverHub";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import { NOTE_SECTION_TEXT as S, NOTE_TEXT } from "@/features/note/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

export type ReadOnlyDoc =
  | { kind: "entry"; registrationId: number; noteId: string; versionId: number; versionNo: number; title: string; content: string }
  | { kind: "company"; id: number; title: string; content: string; updatedAt: string; readOnly: boolean; versionId?: number | null; versionNo?: number | null }
  | { kind: "shared"; noteId: string; title: string; content: string; updatedAt: string };

interface NoteReadOnlyDocProps {
  doc: ReadOnlyDoc;
  /** 지식 허브 문서의 원본이 내 노트면 연다. 아니면 undefined */
  onOpenOriginal?: () => void;
  onClose: () => void;
  onSaveToNote?: (selectedText: string | null) => Promise<void>;
  onEdit?: () => void;
  onDelete?: () => void;
}

type VersionsState = { status: "loading" } | { status: "failed" } | { status: "ready"; items: HubVersion[] };
type SelectionMenuState = { text: string; x: number; y: number };

function selectionIn(content: HTMLElement | null) {
  const selection = window.getSelection();
  if (!content || !selection || selection.isCollapsed || !content.contains(selection.anchorNode) || !content.contains(selection.focusNode)) return null;
  return selection;
}

const dateLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

/**
 * 읽기 전용 문서 보기: 지식 허브 승인 버전(버전 이력 포함), 회사 문서, 다른 멤버가 프로젝트에 공유한 노트.
 * 본문은 Markdown 파서가 만든 React 노드로 그린다(HTML 직접 삽입 없음).
 */
export default function NoteReadOnlyDoc({ doc, onOpenOriginal, onClose, onSaveToNote, onEdit, onDelete }: NoteReadOnlyDocProps) {
  const [versions, setVersions] = useState<VersionsState>({ status: "loading" });
  const [selectedText, setSelectedText] = useState("");
  const [copying, setCopying] = useState(false);
  const [selectionMenu, setSelectionMenu] = useState<SelectionMenuState | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const menuActionRef = useRef<HTMLButtonElement>(null);
  const canSaveToNote = Boolean(onSaveToNote);
  const registrationId = doc.kind === "entry" ? doc.registrationId : null;

  useEffect(() => {
    if (registrationId === null) return;
    const controller = new AbortController();
    setVersions({ status: "loading" });
    void listHubVersions(registrationId, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setVersions(result.ok === true ? { status: "ready", items: result.data ?? [] } : { status: "failed" });
    });
    return () => controller.abort();
  }, [registrationId]);
  useEffect(() => {
    if (!canSaveToNote) return;
    const updateSelection = () => {
      setSelectedText(selectionIn(contentRef.current)?.toString().trim() ?? "");
    };
    document.addEventListener("selectionchange", updateSelection);
    return () => document.removeEventListener("selectionchange", updateSelection);
  }, [canSaveToNote]);

  useEffect(() => {
    if (!selectionMenu) return;
    menuActionRef.current?.focus({ preventScroll: true });
    const dismiss = () => setSelectionMenu(null);
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuActionRef.current?.contains(event.target)) dismiss();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [selectionMenu]);

  const openSelectionMenu = (text: string, x: number, y: number) => {
    if (!canSaveToNote || copying || !text) return false;
    setSelectionMenu({ text, x, y });
    return true;
  };

  const saveToNote = async (text: string | null) => {
    if (!onSaveToNote || copying) return;
    setCopying(true);
    try {
      await onSaveToNote(text);
    } finally {
      setCopying(false);
    }
  };

  const meta = doc.kind === "entry"
    ? `${S.hubCompany} · ${formatLabel(S.version, { number: doc.versionNo })}`
    : doc.kind === "company"
      ? [S.companyDoc, doc.versionNo ? formatLabel(S.version, { number: doc.versionNo }) : null, dateLabel(doc.updatedAt)].filter(Boolean).join(" · ")
      : `${S.projectNote} · ${dateLabel(doc.updatedAt)}`;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <article className="mx-auto w-full max-w-[880px] px-4 py-5 md:px-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="mb-1 text-[11px] text-fg-subtle">{meta}</p>
            <h2 className="break-words text-[22px] font-bold text-fg-strong">{doc.title}</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {onEdit && <button type="button" className="btn-outline h-8 text-[12px]" onClick={onEdit}>{HUB_TEXT.edit}</button>}
            {onDelete && <button type="button" className="btn-outline h-8 text-[12px]" onClick={onDelete}>{HUB_TEXT.delete}</button>}
            {onSaveToNote && (
              <>
                <button type="button" className="btn-outline h-8 text-[12px]" disabled={!selectedText || copying} onClick={() => void saveToNote(selectedText)}>
                  <i className="ri-text" aria-hidden="true" /> {copying ? NOTE_TEXT.copying : NOTE_TEXT.copySelected}
                </button>
                <button type="button" className="btn-primary h-8 text-[12px]" disabled={copying} onClick={() => void saveToNote(null)}>
                  <i className="ri-file-copy-line" aria-hidden="true" /> {copying ? NOTE_TEXT.copying : NOTE_TEXT.copyWhole}
                </button>
              </>
            )}
            {onOpenOriginal && (
              <button type="button" className="btn-outline h-8 text-[12px]" onClick={onOpenOriginal}>
                <i className="ri-external-link-line" aria-hidden="true" /> {S.openOriginal}
              </button>
            )}
            <button type="button" className="btn-outline h-8 text-[12px]" onClick={onClose}>
              {S.close}
            </button>
          </div>
        </div>
        <div
          ref={contentRef}
          tabIndex={canSaveToNote ? 0 : undefined}
          aria-haspopup={canSaveToNote ? "menu" : undefined}
          onContextMenu={(event) => {
            const text = selectionIn(contentRef.current)?.toString().trim() ?? "";
            if (openSelectionMenu(text, event.clientX, event.clientY)) event.preventDefault();
          }}
          onKeyDown={(event) => {
            if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
            const selection = selectionIn(contentRef.current);
            const text = selection?.toString().trim();
            if (!selection || !text) return;
            const rect = selection.getRangeAt(0).getBoundingClientRect();
            if (openSelectionMenu(text, rect.left, rect.bottom)) event.preventDefault();
          }}
        >
          <MarkdownPreview source={doc.content} />
        </div>
        {canSaveToNote && selectionMenu && createPortal(
          <div
            role="menu"
            aria-label={NOTE_TEXT.copySelected}
            className="fixed z-50 w-52 max-w-[calc(100vw-16px)] rounded-lg border border-line bg-surface p-1 shadow-panel"
            style={{ left: `clamp(8px, ${selectionMenu.x}px, calc(100vw - 13.5rem))`, top: `clamp(8px, ${selectionMenu.y}px, calc(100dvh - 3rem))` }}
          >
            <button
              ref={menuActionRef}
              type="button"
              role="menuitem"
              className="flex min-h-8 w-full items-center gap-2 rounded px-2 text-left text-[12px] text-fg hover:bg-surface-hover focus-visible:bg-surface-hover"
              onBlur={() => setSelectionMenu(null)}
              onKeyDown={(event) => {
                if (event.key !== "Escape") return;
                event.preventDefault();
                setSelectionMenu(null);
                contentRef.current?.focus({ preventScroll: true });
              }}
              onClick={() => {
                setSelectionMenu(null);
                contentRef.current?.focus({ preventScroll: true });
                void saveToNote(selectionMenu.text);
              }}
            >
              <i className="ri-file-copy-line" aria-hidden="true" /> {NOTE_TEXT.copySelected}
            </button>
          </div>,
          document.body,
        )}
        {doc.kind === "entry" && (
          <details className="mt-8 rounded-lg border border-line px-3 py-2">
            <summary className="cursor-pointer text-[12px] font-medium text-fg">{S.versionHistory}</summary>
            {versions.status === "loading" && (
              <p role="status" className="mt-2 text-[11.5px] text-fg-subtle">
                {S.loading}
              </p>
            )}
            {versions.status === "failed" && (
              <p role="alert" className="mt-2 text-[11.5px] text-danger">
                {S.hubFailed}
              </p>
            )}
            {versions.status === "ready" && (
              <ol className="mt-2 space-y-1.5">
                {versions.items.map((version) => (
                  <li key={version.versionId} className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-fg">
                    <strong>{formatLabel(S.version, { number: version.versionNo })}</strong>
                    <span className="min-w-0 truncate">{version.title}</span>
                    <span className="text-[11px] text-fg-subtle">{dateLabel(version.createdAt)}</span>
                  </li>
                ))}
              </ol>
            )}
          </details>
        )}
      </article>
    </div>
  );
}
