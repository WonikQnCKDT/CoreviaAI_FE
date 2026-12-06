import { useCallback, useEffect, useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import * as templateApi from "@/features/note/api/noteTemplateApi";
import type { NoteTemplate, TemplateScope } from "@/features/note/api/noteTemplateApi";
import NoteTemplatePreviewHint from "@/features/note/components/NoteTemplatePreviewHint";
import { useAuth } from "@/features/auth/authContext";
import { useTemplateProjects } from "@/features/note/hooks/useTemplateProjects";
import { fillTemplate } from "@/features/note/utils/templateFill";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import { NOTE_TEMPLATE_TEXT as T, NOTE_TEXT } from "@/features/note/i18n/ko";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { isSystemAdmin } from "@/utils/permission";

interface NoteTemplateDialogProps {
  open: boolean;
  onClose: () => void;
  /** 만들기·고치기·지우기가 끝나면 부른다(왼쪽 목록을 다시 받고, 노트 자리에 띄운 양식도 맞춘다) */
  onChanged: (change: TemplateChange) => void;
  notify: (message: string) => void;
  notifyFailure: (failure: ApiFailure) => void;
}

export type TemplateChange = { kind: "saved"; template: NoteTemplate } | { kind: "deleted"; templateId: string };
type ListState = { status: "loading" } | { status: "failed" } | { status: "ready"; items: NoteTemplate[] };
type Form = { templateId: string | null; name: string; content: string; error: string };

const TABS: { scope: TemplateScope; label: () => string }[] = [
  { scope: "SYSTEM", label: () => T.tabSystem },
  { scope: "PERSONAL", label: () => T.tabPersonal },
  { scope: "PROJECT", label: () => T.tabProject },
];
const ICON_BTN = "inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50";

/**
 * 노트 템플릿 관리 창(FR-PSN-08, SCRUM-194): 기본·내·프로젝트 템플릿을 만들고 고치고 지운다.
 * 템플릿으로 노트를 만드는 것은 왼쪽 패널 템플릿 목록 → 노트 자리(NoteTemplateWriter)에서 한다.
 * 내 템플릿은 본인이, 프로젝트 템플릿은 PM이, 기본 템플릿은 시스템 관리자가 관리한다. 권한은 서버가 다시 판정한다.
 */
export default function NoteTemplateDialog({ open, onClose, onChanged, notify, notifyFailure }: NoteTemplateDialogProps) {
  const [scope, setScope] = useState<TemplateScope>("SYSTEM");
  const [projectId, setProjectId] = useState<number | null>(null);
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [form, setForm] = useState<Form | null>(null);
  /** 삭제를 확인 중인 템플릿 */
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const projects = useTemplateProjects(open && scope === "PROJECT");
  const project = (projects.status === "ready" ? projects.projects : []).find((item) => item.id === projectId) ?? null;
  const { mode, account } = useAuth();
  const { currentUser } = useDemoStore();
  // 기본(시스템) 템플릿은 시스템 관리자만 관리 API(/admin/note-templates)로 고친다. 권한은 서버가 다시 판정한다
  const systemAdmin = mode === "api" ? account?.systemRole === "admin" : isSystemAdmin(currentUser);
  const writable = scope === "PERSONAL" || (scope === "PROJECT" && Boolean(project?.canManage)) || (scope === "SYSTEM" && systemAdmin);
  const items = list.status === "ready" ? list.items : [];
  const today = kstToday();

  // 창을 열 때마다 기본 템플릿 탭에서 시작한다
  useEffect(() => {
    if (!open) return;
    setScope("SYSTEM");
    setForm(null);
    setConfirmDeleteId(null);
  }, [open]);

  // 프로젝트 탭을 열면 첫 프로젝트를 고른다
  useEffect(() => {
    if (scope !== "PROJECT" || projects.status !== "ready") return;
    if (projectId === null || !projects.projects.some((item) => item.id === projectId)) setProjectId(projects.projects[0]?.id ?? null);
  }, [scope, projects, projectId]);

  const loadList = useCallback(
    (signal?: AbortSignal) => {
      if (scope === "PROJECT" && projectId === null) {
        setList({ status: "ready", items: [] });
        return;
      }
      setList({ status: "loading" });
      void templateApi.fetchTemplates({ scope, projectId: projectId ?? undefined, signal }).then((result) => {
        if (signal?.aborted) return;
        if (result.ok === false) {
          if (result.failure.kind !== "aborted") setList({ status: "failed" });
          return;
        }
        setList({ status: "ready", items: result.data });
      });
    },
    [scope, projectId],
  );

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    loadList(controller.signal);
    return () => controller.abort();
  }, [open, loadList]);

  const runOnce = async (work: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const changeScope = (next: TemplateScope) => {
    if (next === scope) return;
    setScope(next);
    setForm(null);
    setConfirmDeleteId(null);
  };

  // 입력 검사는 요청 잠금(runOnce) 밖에서 한다. 잘못 입력해 막힌 뒤 바로 고쳐 다시 눌러도 받는다
  const saveForm = () => {
    if (!form) return;
    const name = form.name.trim();
    if (!name || name.length > templateApi.TEMPLATE_NAME_MAX) return setForm({ ...form, error: T.nameInvalid });
    if (form.content.length > templateApi.TEMPLATE_CONTENT_MAX) return setForm({ ...form, error: T.contentTooLong });
    void runOnce(async () => {
      const input = { name, content: form.content };
      const result =
        form.templateId === null
          ? scope === "SYSTEM"
            ? await templateApi.createSystemTemplate(input)
            : await templateApi.createTemplate({ ...input, scope: scope === "PROJECT" ? "PROJECT" : "PERSONAL", projectId: projectId ?? undefined })
          : scope === "SYSTEM"
            ? await templateApi.updateSystemTemplate({ ...input, templateId: form.templateId })
            : await templateApi.updateTemplate({ ...input, templateId: form.templateId });
      if (result.ok === false) return notifyFailure(result.failure);
      const saved = result.data;
      setList((prev) =>
        prev.status === "ready" ? { status: "ready", items: form.templateId === null ? [saved, ...prev.items] : prev.items.map((item) => (item.id === saved.id ? saved : item)) } : prev,
      );
      setForm(null);
      onChanged({ kind: "saved", template: saved });
      notify(form.templateId === null ? T.toastCreated : T.toastUpdated);
    });
  };

  const remove = (target: NoteTemplate) =>
    void runOnce(async () => {
      const remover = target.scope === "SYSTEM" ? templateApi.deleteSystemTemplate : templateApi.deleteTemplate;
      const result = await remover({ templateId: target.id });
      if (result.ok === false) return notifyFailure(result.failure);
      setList({ status: "ready", items: items.filter((item) => item.id !== target.id) });
      setConfirmDeleteId(null);
      onChanged({ kind: "deleted", templateId: target.id });
      notify(T.toastDeleted);
    });

  // 프로젝트 탭에서 프로젝트를 고를 수 없으면(불러오는 중·실패·없음) 목록 자리는 비워 두고 위의 안내만 보인다
  const projectBlocked = scope === "PROJECT" && (projects.status !== "ready" || projectId === null);

  return (
    <Modal open={open} title={T.manageTitle} onClose={onClose} width="max-w-xl">
      <div role="tablist" aria-label={T.manageTitle} className="mb-3 flex gap-1 border-b border-line-subtle">
        {TABS.map((tab) => (
          <button
            key={tab.scope}
            type="button"
            role="tab"
            aria-selected={scope === tab.scope}
            onClick={() => changeScope(tab.scope)}
            className={`-mb-px min-h-8 cursor-pointer border-b-2 px-3 text-[12.5px] ${scope === tab.scope ? "border-action-primary font-semibold text-fg-strong" : "border-transparent text-fg-subtle hover:text-fg"}`}
          >
            {tab.label()}
          </button>
        ))}
      </div>

      {scope === "PROJECT" && (
        <div className="mb-3">
          {projects.status === "ready" && projects.projects.length > 0 ? (
            <label className="flex items-center gap-2 text-[12px] text-fg-muted">
              {T.project}
              <select
                className="field max-w-xs text-[12.5px]"
                value={projectId ?? ""}
                onChange={(event) => {
                  setProjectId(Number(event.target.value));
                  setForm(null);
                  setConfirmDeleteId(null);
                }}
              >
                {projects.projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          ) : projects.status === "failed" ? (
            <p role="alert" className="text-[12px] text-danger">
              {T.projectsFailed}
            </p>
          ) : projects.status === "ready" ? (
            <p className="text-[12px] text-fg-subtle">{T.noProjects}</p>
          ) : (
            <p role="status" className="text-[12px] text-fg-subtle">
              {T.loading}
            </p>
          )}
        </div>
      )}

      {form ? (
        <div className="space-y-3">
          <div>
            <label htmlFor="note-template-name" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
              {T.name}
            </label>
            <input
              id="note-template-name"
              autoFocus
              className="field text-[12.5px]"
              value={form.name}
              maxLength={templateApi.TEMPLATE_NAME_MAX + 1}
              aria-invalid={Boolean(form.error)}
              aria-describedby={form.error ? "note-template-error" : undefined}
              onChange={(event) => setForm({ ...form, name: event.target.value, error: "" })}
            />
          </div>
          <div>
            <label htmlFor="note-template-content" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
              {T.content}
            </label>
            <textarea
              id="note-template-content"
              className="field min-h-[240px] font-mono text-[12px] leading-5"
              value={form.content}
              aria-describedby="note-template-content-hint"
              onChange={(event) => setForm({ ...form, content: event.target.value, error: "" })}
            />
            <p id="note-template-content-hint" className="mt-1 text-[11px] text-fg-subtle">
              {T.placeholderHint}
            </p>
          </div>
          {form.error && (
            <p id="note-template-error" role="alert" className="text-[11.5px] text-danger">
              {form.error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-outline" onClick={() => setForm(null)}>
              {T.cancel}
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={saveForm}>
              {T.save}
            </button>
          </div>
        </div>
      ) : (
        <>
          {writable && (
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                className="btn-outline"
                disabled={busy}
                onClick={() => {
                  setForm({ templateId: null, name: "", content: "", error: "" });
                  setConfirmDeleteId(null);
                }}
              >
                <i className="ri-add-line" aria-hidden="true" /> {T.newTemplate}
              </button>
            </div>
          )}
          {projectBlocked ? null : list.status === "loading" ? (
            <p role="status" className="px-1 py-4 text-[12px] text-fg-subtle">
              {T.loading}
            </p>
          ) : list.status === "failed" ? (
            <div role="alert" className="flex flex-col items-start gap-2 px-1 py-4">
              <p className="text-[12px] text-fg">{T.listFailed}</p>
              <button type="button" className="btn-outline" onClick={() => loadList()}>
                {NOTE_TEXT.retry}
              </button>
            </div>
          ) : items.length === 0 ? (
            <p className="px-1 py-4 text-[12px] text-fg-subtle">{T.empty}</p>
          ) : (
            <ul aria-label={T.manageTitle} className="divide-y divide-line-subtle rounded-md border border-line">
              {items.map((item) => (
                <li key={item.id} className="px-2 py-1.5">
                  <div className="flex min-h-8 items-center gap-1">
                    <span className="min-w-0 flex-1 truncate px-1 text-[12.5px] font-medium text-fg">{item.name}</span>
                    <NoteTemplatePreviewHint name={item.name} markdown={fillTemplate(item.content, { date: today, title: item.name })} />
                    {writable && (
                      <>
                        <button
                          type="button"
                          aria-label={formatLabel(T.editOf, { name: item.name })}
                          title={formatLabel(T.editOf, { name: item.name })}
                          disabled={busy}
                          className={`${ICON_BTN} hover:text-fg`}
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setForm({ templateId: item.id, name: item.name, content: item.content, error: "" });
                          }}
                        >
                          <i className="ri-edit-line text-[14px]" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={formatLabel(T.deleteOf, { name: item.name })}
                          title={formatLabel(T.deleteOf, { name: item.name })}
                          disabled={busy}
                          className={`${ICON_BTN} hover:text-danger`}
                          onClick={() => setConfirmDeleteId(item.id)}
                        >
                          <i className="ri-delete-bin-line text-[14px]" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                  {confirmDeleteId === item.id && (
                    <div role="alert" className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface-subtle px-3 py-2">
                      <p className="text-[12px] text-fg">{formatLabel(T.deleteConfirm, { name: item.name })}</p>
                      <div className="flex gap-1">
                        <button type="button" className="btn-outline" onClick={() => setConfirmDeleteId(null)}>
                          {T.cancel}
                        </button>
                        <button type="button" className="btn-primary" disabled={busy} onClick={() => remove(item)}>
                          {T.confirmDelete}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Modal>
  );
}
