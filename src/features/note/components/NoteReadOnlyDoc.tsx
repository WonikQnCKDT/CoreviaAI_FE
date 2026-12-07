import { useEffect, useState } from "react";
import { listHubVersions, type HubVersion } from "@/features/knowledge/api/knowledgeHubApi";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import { NOTE_SECTION_TEXT as S } from "@/features/note/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

export type ReadOnlyDoc =
  | { kind: "entry"; registrationId: number; noteId: string; versionNo: number; title: string; content: string }
  | { kind: "company"; id: number; title: string; content: string; updatedAt: string }
  | { kind: "shared"; noteId: string; title: string; content: string; updatedAt: string };

interface NoteReadOnlyDocProps {
  doc: ReadOnlyDoc;
  /** 지식 허브 문서의 원본이 내 노트면 연다. 아니면 undefined */
  onOpenOriginal?: () => void;
  onClose: () => void;
}

type VersionsState = { status: "loading" } | { status: "failed" } | { status: "ready"; items: HubVersion[] };

const dateLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

/**
 * 읽기 전용 문서 보기: 지식 허브 승인 버전(버전 이력 포함), 회사 문서, 다른 멤버가 프로젝트에 공유한 노트.
 * 본문은 Markdown 파서가 만든 React 노드로 그린다(HTML 직접 삽입 없음).
 */
export default function NoteReadOnlyDoc({ doc, onOpenOriginal, onClose }: NoteReadOnlyDocProps) {
  const [versions, setVersions] = useState<VersionsState>({ status: "loading" });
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

  const meta =
    doc.kind === "entry" ? `${S.hubCompany} · ${formatLabel(S.version, { number: doc.versionNo })}` : doc.kind === "company" ? `${S.companyDoc} · ${dateLabel(doc.updatedAt)}` : `${S.readOnly} · ${dateLabel(doc.updatedAt)}`;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <article className="mx-auto w-full max-w-[700px] px-5 py-8 md:px-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="mb-1 text-[11px] text-fg-subtle">{meta}</p>
            <h2 className="break-words text-[22px] font-bold text-fg-strong">{doc.title}</h2>
          </div>
          <div className="flex shrink-0 gap-1.5">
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
        {doc.kind === "shared" && (
          <p role="note" className="mb-4 rounded-lg border border-line bg-surface-subtle px-3 py-2 text-[12px] text-fg-muted">
            <i className="ri-lock-line mr-1" aria-hidden="true" />
            {S.readOnlyShared}
          </p>
        )}
        <MarkdownPreview source={doc.content} />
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
