import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { HubCompanyNote, HubEntry } from "@/features/knowledge/api/knowledgeHubApi";
import { HUB_TEXT } from "@/features/knowledge/i18n/serverHub";
import { fetchTemplates, type NoteTemplate, type TemplateScope } from "@/features/note/api/noteTemplateApi";
import { createProjectNote, deleteProjectNoteFolder, fetchProjectNoteFolders, fetchProjectNotes, renameProjectNoteFolder, type ProjectNoteFolder, type ProjectNoteSummary } from "@/features/note/api/projectNoteApi";
import ProjectNoteRows from "@/features/note/components/ProjectNoteRows";
import Modal from "@/components/ui/Modal";
import NotePanelSection from "@/features/note/components/NotePanelSection";
import { useTemplateProjects } from "@/features/note/hooks/useTemplateProjects";
import { NOTE_SECTION_TEXT as S, NOTE_TEMPLATE_TEXT, NOTE_TEXT } from "@/features/note/i18n/ko";
import { folderKind, projectDraft } from "@/features/note/utils/projectFolderTemplate";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import { groupByDepartment } from "@/features/note/utils/companyFolders";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { useRequestKey } from "@/hooks/useRequestKey";

/** 노트 화면에서 지금 보고 있는 읽기 전용 문서(지식 허브 문서, 회사 문서, 남이 공유한 프로젝트 노트) */
export type SideDocKey = `entry:${number}` | `company:${number}` | `shared:${string}`;

/** 노트 패널 위쪽 구역(템플릿 목록·지식 허브·그 안의 전사 공용·프로젝트)이 펼쳐졌는지 */
export interface SectionsOpen {
  templates: boolean;
  hub: boolean;
  company: boolean;
  projects: boolean;
}

/** 패널의 "전체 접기 또는 펼치기". 누를 때마다 새 값이 와서 구역 안의 묶음(템플릿 묶음·부서 폴더)도 같이 접고 편다 */
export interface BulkToggle {
  expand: boolean;
}

/** 묶음 하나의 펼침을 "전체 접기 또는 펼치기"에 맞춘다(새로 그려질 때도 마지막 명령을 따른다) */
const useBulkToggle = function (bulk: BulkToggle | null, setOpen: (open: boolean) => void) {
  useEffect(() => {
    if (bulk) setOpen(bulk.expand);
  }, [bulk, setOpen]);
};

export type HubListState = { status: "loading" } | { status: "failed" } | { status: "ready"; entries: HubEntry[]; companies: HubCompanyNote[] };

interface ProjectNoteActions {
  editableTitles: ReadonlyMap<string, string>;
  orderAccount: string;
  onRenameProjectNote: (id: string, title: string) => void;
  onMoveProjectNote: (id: string, folderId: string) => void;
  onRemoveProjectNote: (id: string, path: string) => void;
  projectRefresh: number;
}

interface NoteSideSectionsProps extends ProjectNoteActions {
  sectionsOpen: SectionsOpen;
  onToggleSection: (key: keyof SectionsOpen) => void;
  bulk: BulkToggle | null;
  /** 지금 열린 읽기 전용 문서 */
  activeDocKey: SideDocKey | null;
  activeNoteId: string | null;
  /** 왼쪽 목록에서 고른 템플릿(노트 자리에 양식을 띄운다) */
  activeTemplateId: string | null;
  onOpenTemplate: (template: NoteTemplate) => void;
  /** 템플릿을 노트 자리에서 고친다 / 지운다(확인은 화면이 받는다) / 새로 만든다 */
  onEditTemplate: (template: NoteTemplate) => void;
  onDeleteTemplate: (template: NoteTemplate) => void;
  onNewTemplate: (scope: TemplateScope, projectId: number | null) => void;
  /** 시스템 관리자면 기본 템플릿도 관리한다(서버가 다시 판정한다) */
  canManageSystem: boolean;
  /** 바뀌면 펼친 템플릿 목록을 다시 받는다(관리 창에서 고친 뒤) */
  templatesReloadKey: number;
  hub: HubListState;
  onRetryHub: () => void;
  onOpenEntry: (entry: HubEntry) => void;
  onOpenCompany: (note: HubCompanyNote) => void;
  onNewCompany: () => void;
  /** 지식 허브 관리자면 관리 창을 여는 버튼을 보인다 */
  hubAdmin: boolean;
  onManageHub: () => void;
  /** 프로젝트 노트 API를 지원하는 모드 */
  projectNotesSupported: boolean;
  onOpenProjectNote: (noteId: string) => void;
  onProjectNoteCreated: (noteId: string) => void;
  notifyFailure: (failure: ApiFailure) => void;
}

const ROW = "flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-left text-[12px]";
/** 펼침 화살표가 없는 항목(노트·템플릿·문서). 화살표 자리만큼 들여 같은 단계 폴더의 아이콘에 맞추고, 상위 제목보다 안쪽에서 시작한다 */
const LEAF_ROW = "flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md py-1 pl-[26px] pr-2 text-left text-[12px]";
/** 지금 열어 둔 항목 표시. 개인 노트 트리와 같은 파란 선택 표시를 쓴다 */
const rowTone = (active: boolean) => (active ? "bg-surface-selected font-semibold text-fg-selected" : "text-fg hover:bg-surface-hover");

type TemplateListState = { status: "loading" } | { status: "failed" } | { status: "ready"; items: NoteTemplate[] };

const ICON_BTN = "flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-strong hover:text-fg";

interface TemplateHandlers {
  reloadKey: number;
  bulk: BulkToggle | null;
  activeId: string | null;
  onOpen: (template: NoteTemplate) => void;
  onEdit: (template: NoteTemplate) => void;
  onDelete: (template: NoteTemplate) => void;
  onNew: (scope: TemplateScope, projectId: number | null) => void;
}

/** 템플릿 묶음 하나(기본·내·프로젝트 하나). 펼칠 때 받는다. 관리할 수 있으면 + 와 행마다 수정·삭제 버튼을 둔다 */
function TemplateGroup({ label, icon, scope, projectId, defaultOpen = false, canManage, handlers }: { label: string; icon: string; scope: TemplateScope; projectId?: number; defaultOpen?: boolean; canManage: boolean; handlers: TemplateHandlers }) {
  const [open, setOpen] = useState(defaultOpen);
  useBulkToggle(handlers.bulk, setOpen);
  const [state, setState] = useState<TemplateListState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const { reloadKey, activeId } = handlers;

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setState({ status: "loading" });
    void fetchTemplates({ scope, projectId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { status: "ready", items: result.data } : { status: "failed" });
    });
    return () => controller.abort();
  }, [open, scope, projectId, reloadKey, attempt]);

  return (
    <li>
      <div className="flex items-center gap-0.5">
        <button type="button" aria-expanded={open} onClick={() => setOpen((prev) => !prev)} className={`${ROW} text-fg hover:bg-surface-hover`} aria-label={formatLabel(S.toggle, { name: label })}>
          <i className={`${open ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} text-[12px] text-fg-subtle`} aria-hidden="true" />
          <i className={`${icon} text-[13px] text-fg-subtle`} aria-hidden="true" />
          <span className="truncate">{label}</span>
        </button>
        {canManage && (
          <button type="button" onClick={() => handlers.onNew(scope, projectId ?? null)} aria-label={formatLabel(NOTE_TEMPLATE_TEXT.newTemplateIn, { name: label })} title={formatLabel(NOTE_TEMPLATE_TEXT.newTemplateIn, { name: label })} className={ICON_BTN}>
            <i className="ri-add-line text-[13px]" aria-hidden="true" />
          </button>
        )}
      </div>
      {open && (
        <ul className="pl-4">
          {state.status === "loading" && (
            <li role="status" className="px-2 py-1 text-[11px] text-fg-subtle">
              {S.loading}
            </li>
          )}
          {state.status === "failed" && (
            <li role="alert" className="flex items-center gap-2 px-2 py-1 text-[11px] text-danger">
              {NOTE_TEMPLATE_TEXT.listFailed}
              <button type="button" className="cursor-pointer underline" onClick={() => setAttempt((prev) => prev + 1)}>
                {S.retry}
              </button>
            </li>
          )}
          {state.status === "ready" && state.items.length === 0 && <li className="px-2 py-1 text-[11px] text-fg-subtle">{NOTE_TEMPLATE_TEXT.empty}</li>}
          {state.status === "ready" &&
            state.items.map((template) => (
              <li key={template.id} className="group flex items-center gap-0.5">
                <button type="button" data-testid={`note-template-${template.id}`} onClick={() => handlers.onOpen(template)} aria-current={template.id === activeId ? "page" : undefined} className={`${LEAF_ROW} ${rowTone(template.id === activeId)}`}>
                  <i className="ri-file-list-3-line text-[13px] text-fg-subtle" aria-hidden="true" />
                  <span className="truncate">{template.name}</span>
                </button>
                {canManage && (
                  <span className="flex shrink-0 opacity-0 focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">
                    <button type="button" onClick={() => handlers.onEdit(template)} aria-label={formatLabel(NOTE_TEMPLATE_TEXT.editOf, { name: template.name })} title={formatLabel(NOTE_TEMPLATE_TEXT.editOf, { name: template.name })} className={ICON_BTN}>
                      <i className="ri-edit-line text-[13px]" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => handlers.onDelete(template)} aria-label={formatLabel(NOTE_TEMPLATE_TEXT.deleteOf, { name: template.name })} title={formatLabel(NOTE_TEMPLATE_TEXT.deleteOf, { name: template.name })} className={`${ICON_BTN} hover:text-danger`}>
                      <i className="ri-delete-bin-line text-[13px]" aria-hidden="true" />
                    </button>
                  </span>
                )}
              </li>
            ))}
        </ul>
      )}
    </li>
  );
}

/** 프로젝트 템플릿: 내 프로젝트를 펼치면 프로젝트별 템플릿 묶음을 보인다(PM인 프로젝트만 관리) */
function ProjectTemplateGroups({ handlers }: { handlers: TemplateHandlers }) {
  const [open, setOpen] = useState(false);
  useBulkToggle(handlers.bulk, setOpen);
  const projects = useTemplateProjects(open);
  const label = NOTE_TEMPLATE_TEXT.tabProject;
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen((prev) => !prev)} className={`${ROW} text-fg hover:bg-surface-hover`} aria-label={formatLabel(S.toggle, { name: label })}>
        <i className={`${open ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} text-[12px] text-fg-subtle`} aria-hidden="true" />
        <i className="ri-briefcase-4-line text-[13px] text-fg-subtle" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </button>
      {open && (
        <ul className="pl-4">
          {projects.status === "ready" ? (
            projects.projects.length === 0 ? (
              <li className="px-2 py-1 text-[11px] text-fg-subtle">{NOTE_TEMPLATE_TEXT.noProjects}</li>
            ) : (
              projects.projects.map((project) => (
                <TemplateGroup key={project.id} label={project.name} icon="ri-folder-2-line" scope="PROJECT" projectId={project.id} canManage={project.canManage} handlers={handlers} />
              ))
            )
          ) : projects.status === "failed" ? (
            <li role="alert" className="px-2 py-1 text-[11px] text-danger">
              {S.projectsFailed}
            </li>
          ) : (
            <li role="status" className="px-2 py-1 text-[11px] text-fg-subtle">
              {S.loading}
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

type ProjectNotesState = { status: "loading" } | { status: "failed" } | { status: "ready"; folders: ProjectNoteFolder[]; items: ProjectNoteSummary[] };
type ProjectFolderDialog = { mode: "rename"; folder: ProjectNoteFolder; name: string } | { mode: "delete"; folder: ProjectNoteFolder } | null;

/** 프로젝트 폴더와 그 안의 기본 분류·노트를 표시한다. */
function ProjectNotes({ projectId, name, activeNoteId, focused, onOpen, onCreated, notifyFailure, editableTitles, orderAccount, onRenameProjectNote, onMoveProjectNote, onRemoveProjectNote, projectRefresh }: ProjectNoteActions & { projectId: number; name: string; activeNoteId: string | null; focused: boolean; onOpen: (id: string) => void; onCreated: (id: string) => void; notifyFailure: (failure: ApiFailure) => void }) {
  const createKey = useRequestKey();
  const [open, setOpen] = useState(focused);
  const rowRef = useRef<HTMLLIElement | null>(null);
  const autoOpened = useRef(!focused);
  const [state, setState] = useState<ProjectNotesState>({ status: "loading" });
  const [creatingFolderId, setCreatingFolderId] = useState<number | null>(null);
  const [folderDialog, setFolderDialog] = useState<ProjectFolderDialog>(null);
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderError, setFolderError] = useState("");
  const load = useCallback((signal?: AbortSignal) => {
    setState({ status: "loading" });
    void Promise.all([fetchProjectNoteFolders(projectId, signal), fetchProjectNotes(projectId, signal)]).then(([folders, notes]) => {
      if (signal?.aborted) return;
      setState(folders.ok && folders.data.length === 0 ? { status: "ready", folders: [], items: [] } : folders.ok && notes.ok ? { status: "ready", folders: folders.data, items: notes.data } : { status: "failed" });
    });
  }, [projectId]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [open, load, projectRefresh]);
  useEffect(() => { if (focused) rowRef.current?.scrollIntoView?.({ block: "nearest" }); }, [focused]);
  useEffect(() => {
    if (autoOpened.current || state.status !== "ready") return;
    autoOpened.current = true;
    const latest = [...state.items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (latest) onOpen(latest.id);
  }, [state, onOpen]);

  const creating = useRef(false);
  const [creationError, setCreationError] = useState("");
  const create = async (folder: ProjectNoteFolder) => {
    if (creating.current || folderBusy) return;
    creating.current = true;
    setCreatingFolderId(folder.id);
    setCreationError("");
    try {
      const tag = folderKind(folder);
      let draft: { title: string; content: string; tag?: NonNullable<typeof tag> } = { title: S.newProjectNoteTitle, content: "" };
      if (tag) {
        const templates = await fetchTemplates({ scope: "SYSTEM" });
        if (templates.ok === false) return notifyFailure(templates.failure);
        const filled = projectDraft(templates.data, tag, kstToday());
        if (!filled) return setCreationError(S.projectTemplateMissing);
        draft = filled;
      }
      const input = { projectId, folderId: folder.id, ...draft };
      const result = await createProjectNote({ ...input, requestId: createKey.keyFor(JSON.stringify(input)) });
      if (result.ok === false) return notifyFailure(result.failure);
      createKey.done();
      load();
      onCreated(result.data);
    } catch {
      setCreationError(NOTE_TEXT.errorUnknown);
    } finally {
      creating.current = false;
      setCreatingFolderId(null);
    }
  };

  const openFolderDialog = (dialog: ProjectFolderDialog) => {
    setFolderError("");
    setFolderDialog(dialog);
  };

  const submitFolderDialog = async () => {
    if (!folderDialog || folderBusy) return;
    if (folderDialog.mode === "rename") {
      const name = folderDialog.name.trim();
      if (!name) return setFolderError(NOTE_TEXT.folderNameEmpty);
      if (name.length > 100) return setFolderError(NOTE_TEXT.folderNameTooLong);
      setFolderBusy(true);
      const result = await renameProjectNoteFolder(projectId, folderDialog.folder.id, name);
      setFolderBusy(false);
      if (result.ok === false) return notifyFailure(result.failure);
    } else {
      setFolderBusy(true);
      const result = await deleteProjectNoteFolder(projectId, folderDialog.folder.id);
      setFolderBusy(false);
      if (result.ok === false) return notifyFailure(result.failure);
    }
    setFolderDialog(null);
    load();
  };

  if (state.status === "ready" && !state.folders.some((folder) => folder.parentId === null)) return null;
  const root = state.status === "ready" ? state.folders.find((folder) => folder.parentId === null) : null;
  const children = state.status === "ready" ? state.folders.filter((folder) => folder.parentId === (root?.id ?? -1)).sort((a, b) => a.sortOrder - b.sortOrder) : [];
  return (
    <li ref={rowRef}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((prev) => !prev)} className={`${ROW} text-fg hover:bg-surface-hover`} aria-label={formatLabel(S.toggle, { name })}>
        <i className={`${open ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} text-[12px] text-fg-subtle`} aria-hidden="true" />
        <i className="ri-folder-2-line text-[13px] text-fg-subtle" aria-hidden="true" />
        <span className="truncate">{name}</span>
      </button>
      {open && state.status === "loading" && <p role="status" className="pl-7 py-1 text-[11px] text-fg-subtle">{S.loading}</p>}
      {open && state.status === "failed" && <p role="alert" className="flex items-center gap-2 pl-7 py-1 text-[11px] text-danger">{S.projectNotesFailed}<button type="button" className="cursor-pointer underline" onClick={() => load()}>{S.retry}</button></p>}
      {open && creationError && <p role="alert" className="pl-7 py-1 text-[11px] text-danger">{creationError}</p>}
      {open && state.status === "ready" && (
        <ul className="pl-4">
          {children.map((folder) => (
            <li key={folder.id}>
              <div className="flex items-center gap-0.5">
                <span className={`${ROW} cursor-default`}><i className="ri-folder-3-line text-[13px] text-fg-subtle" aria-hidden="true" /><span className="truncate">{folder.name}</span></span>
                <button type="button" disabled={creatingFolderId !== null || folderBusy} onClick={() => void create(folder)} aria-label={formatLabel(S.newProjectNote, { name: folder.name })} title={formatLabel(S.newProjectNote, { name: folder.name })} className={ICON_BTN}><i className="ri-add-line text-[13px]" aria-hidden="true" /></button>
                <button type="button" disabled={folderBusy || creatingFolderId !== null} onClick={() => openFolderDialog({ mode: "rename", folder, name: folder.name })} aria-label={NOTE_TEXT.rename} title={NOTE_TEXT.rename} className={ICON_BTN}><i className="ri-edit-2-line text-[13px]" aria-hidden="true" /></button>
                <button type="button" disabled={folderBusy || creatingFolderId !== null} onClick={() => openFolderDialog({ mode: "delete", folder })} aria-label={NOTE_TEXT.delete} title={NOTE_TEXT.delete} className={ICON_BTN}><i className="ri-delete-bin-line text-[13px]" aria-hidden="true" /></button>
              </div>
              <ProjectNoteRows
                key={[orderAccount, projectId, folder.id].join(":")}
                storageKey={["project-note-order-v1", orderAccount, projectId, folder.id].join(":")}
                projectName={name}
                folder={folder}
                folders={children}
                items={state.items.filter((note) => note.folderId === folder.id)}
                titles={editableTitles}
                activeId={activeNoteId}
                onOpen={onOpen}
                onRename={onRenameProjectNote}
                onMove={onMoveProjectNote}
                onRemove={onRemoveProjectNote}
              />
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={folderDialog !== null}
        title={folderDialog?.mode === "rename" ? NOTE_TEXT.dialogRenameFolder : NOTE_TEXT.dialogDeleteFolder}
        onClose={() => { if (!folderBusy) setFolderDialog(null); }}
        width="max-w-sm"
        footer={(
          <>
            <button type="button" className="btn-outline" disabled={folderBusy} onClick={() => setFolderDialog(null)}>{NOTE_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={folderBusy} onClick={() => void submitFolderDialog()}>
              {folderDialog?.mode === "delete" ? NOTE_TEXT.confirmDelete : NOTE_TEXT.save}
            </button>
          </>
        )}
      >
        {folderDialog?.mode === "rename" ? (
          <div>
            <label htmlFor={`project-folder-name-${folderDialog.folder.id}`} className="mb-1 block text-[11.5px] font-medium text-fg-muted">{NOTE_TEXT.folderName}</label>
            <input
              id={`project-folder-name-${folderDialog.folder.id}`}
              autoFocus
              className="field text-[12.5px]"
              value={folderDialog.name}
              maxLength={101}
              aria-invalid={Boolean(folderError)}
              aria-describedby={folderError ? "project-folder-error" : undefined}
              onChange={(event) => { setFolderDialog({ ...folderDialog, name: event.target.value }); setFolderError(""); }}
              onKeyDown={(event) => { if (event.key === "Enter") void submitFolderDialog(); }}
            />
            {folderError && <p id="project-folder-error" role="alert" className="mt-1 text-[11.5px] text-danger">{folderError}</p>}
          </div>
        ) : folderDialog?.mode === "delete" ? (
          <p className="text-[12.5px] leading-6 text-fg-secondary">{formatLabel(NOTE_TEXT.deleteFolderBody, { name: folderDialog.folder.name })}</p>
        ) : null}
      </Modal>
    </li>
  );
}
/**
 * 노트 왼쪽 패널의 개인 트리 위 구역(Figma): 템플릿 / 지식 허브 > 전사 공용 / 프로젝트.
 * 템플릿을 고르면 노트 자리에 양식과 "이 양식으로 작성" 버튼이 뜬다(SCRUM-194). 관리할 수 있는 묶음은 + 와 수정·삭제 버튼으로 노트 자리에서 고친다.
 * 분류·공개 범위(부서/전사)는 서버 API에 없어 지식 허브는 전사 공용 하나만 둔다.
 * 전사 공용 안에서 제목이 "[부서명] "으로 시작하는 회사 문서는 부서 폴더로 묶고, 폴더 안에서는 부서명을 뺀 제목을 보인다.
 */
export default function NoteSideSections(props: NoteSideSectionsProps) {
  const { sectionsOpen: open, onToggleSection: toggle, bulk } = props;
  const projects = useTemplateProjects(open.projects && props.projectNotesSupported, "note");
  const { hub } = props;
  const [openDepartments, setOpenDepartments] = useState<ReadonlySet<string>>(() => new Set());
  const companyGroups = useMemo(() => groupByDepartment(hub.status === "ready" ? hub.companies : []), [hub]);
  const toggleDepartment = (department: string) =>
    setOpenDepartments((prev) => {
      const next = new Set(prev);
      if (!next.delete(department)) next.add(department);
      return next;
    });
  // AI 근거 등으로 부서 문서를 열면 그 부서 폴더를 펼쳐 지금 문서를 보인다
  const activeDepartment = companyGroups.folders.find((folder) => folder.notes.some(({ note }) => props.activeDocKey === `company:${note.id}`))?.department ?? null;
  // 전체 접기·펼치기는 누를 때 한 번만 적용한다(지식 허브를 다시 받아도 사용자가 바꾼 부서 폴더를 되돌리지 않는다).
  // 지식 허브를 받는 중이면 다 받은 뒤 적용한다
  const appliedBulk = useRef<BulkToggle | null>(null);
  const departmentFolders = companyGroups.folders;
  useEffect(() => {
    if (!bulk || appliedBulk.current === bulk || hub.status !== "ready") return;
    appliedBulk.current = bulk;
    setOpenDepartments(bulk.expand ? new Set(departmentFolders.map((folder) => folder.department)) : new Set());
  }, [bulk, departmentFolders, hub.status]);
  useEffect(() => {
    if (activeDepartment) setOpenDepartments((prev) => (prev.has(activeDepartment) ? prev : new Set(prev).add(activeDepartment)));
  }, [activeDepartment]);
  const companyRow = (note: HubCompanyNote, title: string) => {
    const active = props.activeDocKey === `company:${note.id}`;
    return (
      <li key={`company-${note.id}`}>
        <button type="button" onClick={() => props.onOpenCompany(note)} aria-current={active ? "page" : undefined} title={note.title} className={`${LEAF_ROW} ${rowTone(active)}`}>
          <i className="ri-file-shield-2-line text-[13px] text-fg-subtle" aria-hidden="true" />
          <span className="truncate">{title}</span>
        </button>
      </li>
    );
  };
  const templateHandlers: TemplateHandlers = {
    reloadKey: props.templatesReloadKey,
    bulk,
    activeId: props.activeTemplateId,
    onOpen: props.onOpenTemplate,
    onEdit: props.onEditTemplate,
    onDelete: props.onDeleteTemplate,
    onNew: props.onNewTemplate,
  };

  return (
    <div>
      <NotePanelSection id="note-section-templates" icon="ri-file-copy-2-line" title={S.templates} open={open.templates} onToggle={() => toggle("templates")}>
        <ul>
          <TemplateGroup label={NOTE_TEMPLATE_TEXT.tabSystem} icon="ri-file-copy-2-line" scope="SYSTEM" defaultOpen canManage={props.canManageSystem} handlers={templateHandlers} />
          <TemplateGroup label={NOTE_TEMPLATE_TEXT.tabPersonal} icon="ri-user-3-line" scope="PERSONAL" canManage handlers={templateHandlers} />
          <ProjectTemplateGroups handlers={templateHandlers} />
        </ul>
      </NotePanelSection>

      <NotePanelSection
        id="note-section-hub"
        icon="ri-book-read-line"
        title={S.hub}
        open={open.hub}
        onToggle={() => toggle("hub")}
        action={
          props.hubAdmin ? (
            <button type="button" onClick={props.onManageHub} title={S.hubManage} aria-label={S.hubManage} className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-fg-subtle hover:bg-surface-strong hover:text-fg">
              <i className="ri-settings-3-line text-[13px]" aria-hidden="true" />
            </button>
          ) : undefined
        }
      >
        <button type="button" aria-expanded={open.company} onClick={() => toggle("company")} className={`${ROW} text-fg hover:bg-surface-hover`}>
          <i className={`${open.company ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} text-[12px] text-fg-subtle`} aria-hidden="true" />
          <i className="ri-building-line text-[13px] text-fg-subtle" aria-hidden="true" />
          <span className="truncate">{S.hubCompany}</span>
        </button>
        {open.company && (
          <ul className="pl-4">
            {props.hubAdmin && (
              <li>
                <button type="button" onClick={props.onNewCompany} className={`${LEAF_ROW} text-fg-link hover:bg-surface-hover`}>
                  <i className="ri-add-line text-[13px]" aria-hidden="true" />
                  <span>{HUB_TEXT.companyCreate}</span>
                </button>
              </li>
            )}
            {hub.status === "loading" && (
              <li role="status" className="px-2 py-1 text-[11px] text-fg-subtle">
                {S.loading}
              </li>
            )}
            {hub.status === "failed" && (
              <li role="alert" className="flex items-center gap-2 px-2 py-1 text-[11px] text-danger">
                {S.hubFailed}
                <button type="button" className="cursor-pointer underline" onClick={props.onRetryHub}>
                  {S.retry}
                </button>
              </li>
            )}
            {hub.status === "ready" && hub.entries.length === 0 && hub.companies.length === 0 && <li className="px-2 py-1 text-[11px] text-fg-subtle">{S.hubEmpty}</li>}
            {companyGroups.common.map((note) => companyRow(note, note.title))}
            {companyGroups.folders.map((folder) => {
              const expanded = openDepartments.has(folder.department);
              return (
                <li key={`department-${folder.department}`}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-label={formatLabel(S.toggle, { name: folder.department })}
                    onClick={() => toggleDepartment(folder.department)}
                    className={`${ROW} text-fg hover:bg-surface-hover`}
                  >
                    <i className={`${expanded ? "ri-arrow-down-s-line" : "ri-arrow-right-s-line"} text-[12px] text-fg-subtle`} aria-hidden="true" />
                    <i className={`${expanded ? "ri-folder-open-line" : "ri-folder-3-line"} text-[13px] text-fg-subtle`} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{folder.department}</span>
                    <span className="shrink-0 text-[10.5px] tabular-nums text-fg-subtle" aria-hidden="true">
                      {folder.notes.length}
                    </span>
                  </button>
                  {expanded && <ul className="pl-4">{folder.notes.map(({ note, title }) => companyRow(note, title))}</ul>}
                </li>
              );
            })}
            {hub.status === "ready" &&
              hub.entries.map((entry) => {
                const active = props.activeDocKey === `entry:${entry.registrationId}`;
                return (
                  <li key={`entry-${entry.registrationId}`}>
                    <button type="button" onClick={() => props.onOpenEntry(entry)} aria-current={active ? "page" : undefined} className={`${LEAF_ROW} ${rowTone(active)}`}>
                      <i className="ri-file-text-line text-[13px] text-fg-subtle" aria-hidden="true" />
                      <span className="truncate">{entry.title}</span>
                    </button>
                  </li>
                );
              })}
          </ul>
        )}
      </NotePanelSection>

      <NotePanelSection id="note-section-projects" icon="ri-briefcase-4-line" title={S.projects} open={open.projects} onToggle={() => toggle("projects")}>
        {!props.projectNotesSupported ? (
          <p className="px-2 py-1 text-[11px] leading-4 text-fg-subtle">{S.projectNotesPending}</p>
        ) : projects.status === "ready" ? (
          projects.projects.length === 0 ? (
            <p className="px-2 py-1 text-[11px] text-fg-subtle">{S.projectsEmpty}</p>
          ) : (
            <ul>
              {projects.projects.map((project) => (
                <ProjectNotes
                  key={project.id}
                  projectId={project.id}
                  name={project.name}
                  activeNoteId={props.activeDocKey?.startsWith("shared:") ? props.activeDocKey.slice("shared:".length) : props.activeNoteId}
                  focused={false}
                  onOpen={props.onOpenProjectNote}
                  onCreated={props.onProjectNoteCreated}
                  projectRefresh={props.projectRefresh}
                  editableTitles={props.editableTitles}
                  orderAccount={props.orderAccount}
                  onRenameProjectNote={props.onRenameProjectNote}
                  onMoveProjectNote={props.onMoveProjectNote}
                  onRemoveProjectNote={props.onRemoveProjectNote}
                  notifyFailure={props.notifyFailure}
                />
              ))}
            </ul>
          )
        ) : projects.status === "failed" ? (
          <p role="alert" className="px-2 py-1 text-[11px] text-danger">{S.projectsFailed}</p>
        ) : (
          <p role="status" className="px-2 py-1 text-[11px] text-fg-subtle">{S.loading}</p>
        )}
      </NotePanelSection>

    </div>
  );
}
