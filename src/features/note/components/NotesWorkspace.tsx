import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { Editor } from "@tiptap/react";
import { useAuth } from "@/features/auth/authContext";
import {
  KNOWLEDGE_HUB_ADMIN_ROLE,
  deleteCompanyNote,
  listCompanyNotes,
  listMyRegistrations,
  requestHubRegistration,
  searchHub,
  type HubCompanyNote,
  type HubEntry,
  type HubRegistration,
} from "@/features/knowledge/api/knowledgeHubApi";
import { HUB_TEXT } from "@/features/knowledge/i18n/serverHub";
import * as noteApi from "@/features/note/api/noteApi";
import type { NoteTemplate } from "@/features/note/api/noteTemplateApi";
import { createTemplate, deleteSystemTemplate, deleteTemplate, TEMPLATE_CONTENT_MAX, TEMPLATE_NAME_MAX } from "@/features/note/api/noteTemplateApi";
import Modal from "@/components/ui/Modal";
import HubAdminDialog from "@/features/note/components/HubAdminDialog";
import CompanyNoteEditor from "@/features/note/components/CompanyNoteEditor";
import NoteEditor from "@/features/note/components/NoteEditor";
import NoteFolderPanel from "@/features/note/components/NoteFolderPanel";
import NoteHubStatus from "@/features/note/components/NoteHubStatus";
import NoteLinkBar from "@/features/note/components/NoteLinkBar";
import NoteReadOnlyDoc, { type ReadOnlyDoc } from "@/features/note/components/NoteReadOnlyDoc";
import NoteSideSections, { type BulkToggle, type HubListState, type SectionsOpen, type SideDocKey } from "@/features/note/components/NoteSideSections";
import NoteTabBar from "@/features/note/components/NoteTabBar";
import NoteTagBar from "@/features/note/components/NoteTagBar";
import NoteTemplateEditor, { type TemplateEditTarget } from "@/features/note/components/NoteTemplateEditor";
import NoteTemplatePicker from "@/features/note/components/NoteTemplatePicker";
import NoteTemplateWriter from "@/features/note/components/NoteTemplateWriter";
import NoteToolbar from "@/features/note/components/NoteToolbar";
import { useLinkTargets } from "@/features/note/hooks/useLinkTargets";
import { useNoteSaver } from "@/features/note/hooks/useNoteSaver";
import { NOTE_SECTION_TEXT as PROJECT_NOTE_TEXT, NOTE_HUB_TEXT, NOTE_TEMPLATE_TEXT, NOTE_TEXT } from "@/features/note/i18n/ko";
import { useAssistantNote } from "@/features/assistant/assistantContext";
import type { LinkCandidate, Note, NoteFolder, NoteLink, NoteRelationLink, NotesState } from "@/features/note/types";
import { noteFailureMessage } from "@/features/note/utils/noteFailure";
import { checkImportFile, folderPath, markdownFileName, noteDisplayTitle, noteMarkdownForExport, NOTES_QUERY_MAX, NOTES_QUERY_PARAM, titleFromFileName } from "@/features/note/utils/noteRules";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { useDemoStore } from "@/stores/DemoStore";
import { isSystemAdmin } from "@/utils/permission";
import "@/features/note/components/notes.css";
import { useRequestKey } from "@/hooks/useRequestKey";

interface NotesWorkspaceProps {
  /** 데모 API만 지원하는 기능(태그, 끌어서 순서 바꾸기, 노트 ↔ 노트 연결)을 쓴다 */
  demoExtras: boolean;
  /** 연결 후보를 찾는 기준 날짜(YYYY-MM-DD, 한국 날짜) */
  today: string;
  /** 주소의 ?note= 값을 노트 ID로 바꾼다(데모는 예전 문자열 ID도 받는다). 모르는 값이면 null */
  resolveNoteParam: (raw: string) => string | null;
}

type TreeState = { status: "loading" } | { status: "failed"; message: string } | { status: "ready" };
/** 내 지식 허브 등록(노트 ID → 등록). 불러오지 못하면 상태 표시를 숨긴다 */
type RegistrationsState = { status: "loading" | "failed" } | { status: "ready"; byNote: Record<string, HubRegistration> };
type DetailStatus = "loading" | "failed" | "ready";

/**
 * 768px 이상(Tailwind md)이면 폴더 패널을 편집기 옆에 나란히 두고, 1024px 미만(lg 미만)에서는 패널 폭을 줄인다.
 * 768px 미만에서는 패널이 편집기 자리를 대신 차지하고(겹치지 않는다), 노트·문서·템플릿을 열면 패널을 닫아 편집기를 보인다.
 */
const SIDE_BY_SIDE_QUERY = "(min-width: 768px)";
const fitsSideBySide = () => typeof window.matchMedia !== "function" || window.matchMedia(SIDE_BY_SIDE_QUERY).matches;
/** 제목 입력을 멈춘 뒤 저장까지 기다리는 시간 */
const TITLE_SAVE_DELAY_MS = 600;
const SERVER_LINK_KINDS: NoteRelationLink["kind"][] = ["task", "milestone", "schedule"];

const downloadMarkdown = function (fileName: string, markdown: string) {
  const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

const updatedLabel = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

const addUnique = (list: string[], ...ids: string[]) => Array.from(new Set([...list, ...ids]));

const docKeyOf = (doc: ReadOnlyDoc | null): SideDocKey | null =>
  !doc ? null : doc.kind === "entry" ? `entry:${doc.registrationId}` : doc.kind === "company" ? `company:${doc.id}` : `shared:${doc.noteId}`;
const entryDoc = (entry: HubEntry): ReadOnlyDoc => ({ kind: "entry", registrationId: entry.registrationId, noteId: String(entry.noteId), versionId: entry.versionId, versionNo: entry.versionNo, title: entry.title, content: entry.content });
type CompanyDoc = Extract<ReadOnlyDoc, { kind: "company" }>;
const companyDoc = (note: HubCompanyNote): CompanyDoc => ({
  kind: "company", id: note.id, title: note.title, content: note.content, updatedAt: note.updatedAt,
  readOnly: note.readOnly, versionId: note.versionId, versionNo: note.versionNo,
});

/**
 * 개인 노트 화면(FR-PSN-05, SCRUM-178, Figma '노트'). api·데모 모드가 같은 화면을 쓰고
 * 노트 API(/me/note-folders, /me/notes)로 읽고 쓴다(데모는 데모 API가 같은 형식으로 답한다).
 *
 * - 목록은 본문 없이 받고, 노트를 열 때 본문·연결을 받는다. 검색은 제목·태그와 열어 본 노트의 본문에서 찾는다.
 * - 제목·본문은 입력을 멈추면 자동 저장한다(노트마다 요청을 순서대로 보낸다, useNoteSaver).
 * - 서버 API에 없는 기능(태그, 끌어서 순서 바꾸기, 노트 ↔ 노트 연결)은 데모에서만 동작하고, api 모드는 비활성·안내한다.
 * - 지식 허브(FR-KB-05, SCRUM-195)를 노트에 합쳤다: 왼쪽 패널의 템플릿·지식 허브·프로젝트 구역, 노트별 등록 신청·상태,
 *   지식 허브 관리자의 "지식허브 관리" 창, 규칙 기반 AI 질문·요약 패널. 프로젝트 노트 목록은 서버 API가 없어 데모에서만 보인다.
 */
/** 노트 탭 줄에서 템플릿 탭을 가리키는 값(노트 번호와 겹치지 않는다) */
const TEMPLATE_TAB_ID = "template-tab";

type TemplateTab =
  | { mode: "pick" }
  | { mode: "write"; template: NoteTemplate }
  | { mode: "edit"; target: TemplateEditTarget; key: number }
  | { mode: "company"; original: CompanyDoc | null; key: number };

const templateTabTitle = (tab: TemplateTab) => {
  if (tab.mode === "company") return tab.original?.title ?? HUB_TEXT.companyCreate;
  if (tab.mode !== "edit") return NOTE_TEMPLATE_TEXT.newNoteTab;
  return tab.target.kind === "edit" ? formatLabel(NOTE_TEMPLATE_TEXT.editTab, { name: tab.target.template.name }) : NOTE_TEMPLATE_TEXT.newTemplateTab;
};

/** 템플릿 탭이 보여 주는 템플릿(고르기 화면·새 템플릿이면 없음) */
const templateTabTemplateId = (tab: TemplateTab | null) => (tab?.mode === "write" ? tab.template.id : tab?.mode === "edit" && tab.target.kind === "edit" ? tab.target.template.id : null);

export default function NotesWorkspace({ demoExtras, today, resolveNoteParam }: NotesWorkspaceProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  /** 주소의 검색어(?q=)는 들어올 때 한 번만 검색칸에 넣는다 */
  const [initialQuery] = useState(() => searchParams.get(NOTES_QUERY_PARAM)?.slice(0, NOTES_QUERY_MAX) ?? "");
  const { mode, account } = useAuth();
  const { currentUser } = useDemoStore();
  // 버튼만 숨긴다. 관리 API 권한은 서버가 다시 판정한다(아니면 403)
  const hubAdmin = (account?.additionalRoles ?? []).includes(KNOWLEDGE_HUB_ADMIN_ROLE);

  const [tree, setTree] = useState<TreeState>({ status: "loading" });
  const [state, setState] = useState<NotesState>({ folders: [], notes: [] });
  const [defaultFolderId, setDefaultFolderId] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [details, setDetails] = useState<Record<string, DetailStatus>>({});
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [panelOpen, setPanelOpen] = useState(fitsSideBySide);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [projectRefresh, setProjectRefresh] = useState(0);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; path: string } | null>(null);
  const editableTitles = useMemo(() => new Map(state.notes.filter((n) => !n.readOnly).map((n) => [n.id, n.title] as const)), [state.notes]);
  const [linkBusy, setLinkBusy] = useState(false);
  const [saveTemplate, setSaveTemplate] = useState<{ name: string; error: string } | null>(null);
  /** 노트 자리의 템플릿 탭: 고르기("새 노트") → 양식·작성, 또는 템플릿 수정·새로 만들기. 노트 탭을 보는 동안에도 내용을 남겨 둔다 */
  const [templateTab, setTemplateTab] = useState<TemplateTab | null>(null);
  const [templateTabActive, setTemplateTabActive] = useState(false);
  /** 템플릿을 만들거나 고치거나 지우면 늘려 템플릿 목록을 다시 받는다 */
  const [templatesReloadKey, setTemplatesReloadKey] = useState(0);
  /** 삭제를 확인 중인 템플릿 */
  const [deletingTemplate, setDeletingTemplate] = useState<NoteTemplate | null>(null);
  const editSeq = useRef(0);
  /** 템플릿 편집 탭에 저장하지 않은 수정이 있는지 */
  const templateDirty = useRef(false);
  const companySavePending = useRef(false);
  /** 수정 내용을 버릴지 묻는 중이면, 버린 뒤 할 일 */
  const [pendingDiscard, setPendingDiscard] = useState<(() => void) | null>(null);
  const [hub, setHub] = useState<HubListState>({ status: "loading" });
  const [registrations, setRegistrations] = useState<RegistrationsState>({ status: "loading" });
  const [doc, setDoc] = useState<ReadOnlyDoc | null>(null);
  const [deletingCompany, setDeletingCompany] = useState<CompanyDoc | null>(null);
  const [pendingOpenId, setPendingOpenId] = useState<string | null>(null);
  const [hubAdminOpen, setHubAdminOpen] = useState(false);
  /** 왼쪽 "개인" 구역(내 폴더·노트 트리). 처음엔 접고, 노트를 만들거나 열면 펼친다 */
  const [personalOpen, setPersonalOpen] = useState(false);
  /** 위쪽 구역(템플릿·지식 허브·전사 공용·프로젝트) */
  const [sectionsOpen, setSectionsOpen] = useState<SectionsOpen>({ templates: false, hub: true, company: true, projects: true });
  const [bulk, setBulk] = useState<BulkToggle | null>(null);
  const toastTimer = useRef<number | null>(null);
  const opened = useRef(false);
  const busyRef = useRef(false);
  /** 마지막으로 연 읽기 전용 노트 요청. 늦게 온 이전 응답이 지금 화면을 덮지 않게 한다 */
  const sharedRequest = useRef(0);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2800);
  }, []);
  const notifyFailure = useCallback(
    (failure: ApiFailure) => {
      const message = noteFailureMessage(failure);
      if (message) notify(message);
    },
    [notify],
  );

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  // 화면이 나란히 둘 수 있는 폭이 되면 패널을 옆에 펼치고, 그보다 좁아지면 패널을 접어 편집기를 남긴다(노트가 우선)
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(SIDE_BY_SIDE_QUERY);
    const onChange = (event: MediaQueryListEvent) => setPanelOpen(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const patchNote = useCallback((noteId: string, patch: Partial<Note>) => {
    setState((prev) => ({ ...prev, notes: prev.notes.map((note) => (note.id === noteId ? { ...note, ...patch } : note)) }));
  }, []);

  /* ----- 지식 허브 ----- */

  const loadHub = useCallback((signal?: AbortSignal) => {
    setHub({ status: "loading" });
    void Promise.all([searchHub("", signal), listCompanyNotes(signal)]).then(([entries, companies]) => {
      if (signal?.aborted) return;
      if (entries.ok === false || companies.ok === false) return setHub({ status: "failed" });
      setHub({ status: "ready", entries: entries.data, companies: companies.data ?? [] });
    });
  }, []);

  const loadRegistrations = useCallback((signal?: AbortSignal) => {
    void listMyRegistrations(signal).then((result) => {
      if (signal?.aborted) return;
      if (result.ok === false) return setRegistrations({ status: "failed" });
      const byNote: Record<string, HubRegistration> = {};
      (result.data ?? []).forEach((item) => {
        byNote[String(item.noteId)] = item;
      });
      setRegistrations({ status: "ready", byNote });
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadHub(controller.signal);
    loadRegistrations(controller.signal);
    return () => controller.abort();
  }, [loadHub, loadRegistrations]);

  const registrationOf = (noteId: string) => (registrations.status === "ready" ? (registrations.byNote[noteId] ?? null) : undefined);

  const saver = useNoteSaver({
    onSaved: (saved) => {
      patchNote(saved.id, { updatedAt: saved.updatedAt });
      // 공개 중인 노트를 고치면 서버가 재승인 대기로 바꾼다. 안내를 보이려고 등록 상태를 다시 받는다
      const registration = registrations.status === "ready" ? registrations.byNote[saved.id] : undefined;
      if (registration?.status === "APPROVED" && !registration.changedAfterApproval) loadRegistrations();
    },
    onFailed: notifyFailure,
  });

  /** 버튼 작업 하나를 끝날 때까지 다시 누르지 못하게 한다(중복 생성·삭제 방지) */
  const requestKey = useRequestKey();
  const runOnce = useCallback(async (work: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  /* ----- 목록 ----- */

  const loadTree = useCallback(async (signal?: AbortSignal) => {
    const [folders, notes] = await Promise.all([noteApi.fetchFolders({ signal }), noteApi.fetchAllNotes({ signal })]);
    if (signal?.aborted) return null;
    if (folders.ok === false) return folders.failure;
    if (notes.ok === false) return notes.failure;
    setDefaultFolderId(folders.data.defaultFolderId);
    setTruncated(notes.data.truncated);
    // 이미 연 노트는 화면 값(제목·본문·연결)을 그대로 두고 위치·순서·태그·수정 시각만 서버 값으로 맞춘다
    setState((prev) => ({
      folders: folders.data.folders,
      notes: notes.data.notes.map((fresh) => {
        const known = prev.notes.find((note) => note.id === fresh.id);
        return known ? { ...known, folderId: fresh.folderId, order: fresh.order, tags: fresh.tags, updatedAt: fresh.updatedAt } : fresh;
      }),
    }));
    return true;
  }, []);

  const reloadTree = useCallback(
    (signal?: AbortSignal) => {
      setTree({ status: "loading" });
      void loadTree(signal).then((result) => {
        if (result === null) return;
        if (result === true) setTree({ status: "ready" });
        else setTree({ status: "failed", message: noteFailureMessage(result) ?? NOTE_TEXT.treeLoadFailed });
      });
    },
    [loadTree],
  );

  useEffect(() => {
    const controller = new AbortController();
    reloadTree(controller.signal);
    return () => controller.abort();
  }, [reloadTree]);

  /* ----- 노트 열기 ----- */

  const loadDetail = useCallback(
    (noteId: string) => {
      setDetails((prev) => ({ ...prev, [noteId]: "loading" }));
      void Promise.all([noteApi.fetchNote({ noteId }), noteApi.fetchLinks({ noteId })]).then(([note, links]) => {
        if (note.ok === false || links.ok === false) {
          setDetails((prev) => ({ ...prev, [noteId]: "failed" }));
          return;
        }
        patchNote(noteId, { title: note.data.title, markdown: note.data.markdown, createdAt: note.data.createdAt, updatedAt: note.data.updatedAt, tags: note.data.tags, links: links.data });
        setDetails((prev) => ({ ...prev, [noteId]: "ready" }));
      });
    },
    [patchNote],
  );

  /** reveal: 접힌 "개인" 구역을 펼쳐 트리에서 노트를 보인다(처음 자동으로 여는 최근 노트·탭 전환은 펼치지 않는다) */
  const openNote = useCallback(
    (noteId: string, reveal = true) => {
      const note = state.notes.find((item) => item.id === noteId);
      if (!note) return;
      sharedRequest.current += 1;
      setDoc(null);
      setTemplateTabActive(false);
      setOpenIds((prev) => (prev.includes(noteId) ? prev : [...prev, noteId]));
      setActiveId(noteId);
      setSelectedFolderId(note.folderId);
      if (reveal) setPersonalOpen(true);
      setExpandedIds((prev) => addUnique(prev, ...folderPath(state.folders, note.folderId).map((folder) => folder.id)));
      if (!details[noteId] || details[noteId] === "failed") loadDetail(noteId);
    },
    [state, details, loadDetail],
  );

  // 목록을 받으면 한 번, 주소의 노트(?note=) 또는 최근 수정한 노트를 연다
  useEffect(() => {
    if (tree.status !== "ready" || opened.current) return;
    opened.current = true;
    const raw = searchParams.get("note");
    const requested = raw ? resolveNoteParam(raw) : null;
    // 내 노트 목록에 없는 노트(프로젝트 폴더 노트 등)는 최근 노트를 먼저 열고, 아래 효과가 그 노트를 직접 받아 바꿔 연다
    const found = requested ? state.notes.find((note) => note.id === requested) : undefined;
    const first = found || [...state.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (first) openNote(first.id, first.id === requested);
  }, [tree.status, searchParams, resolveNoteParam, state.notes, openNote]);

  // 프로젝트 노트를 새로 만든 뒤 목록을 다시 받으면 연다
  useEffect(() => {
    if (!pendingOpenId || !state.notes.some((note) => note.id === pendingOpenId)) return;
    setPendingOpenId(null);
    openNote(pendingOpenId);
  }, [pendingOpenId, state.notes, openNote]);

  /**
   * 내 노트 목록에 없는 노트를 ID로 받아 연다. 서버 내 노트 목록(/me/notes)은 프로젝트 폴더 노트를 주지 않는다.
   * 내 노트면 목록에 넣어 편집기로, 다른 멤버가 공유한 노트면 읽기 전용으로 연다.
   * quietNotFound: 주소(?note=)로 온 없는·볼 수 없는 노트(404)는 알리지 않고 지금 노트를 둔다.
   */
  const openNoteById = useCallback(
    (noteId: string, quietNotFound = false) => {
      const request = ++sharedRequest.current;
      void noteApi.fetchNote({ noteId }).then((result) => {
        if (request !== sharedRequest.current) return;
        if (result.ok === false) {
          if (quietNotFound && result.failure.kind === "http" && result.failure.status === 404) return;
          return notifyFailure(result.failure);
        }
        if (!result.data.readOnly) {
          setState((prev) => (prev.notes.some((note) => note.id === noteId) ? prev : { ...prev, notes: [...prev.notes, result.data] }));
          setPendingOpenId(noteId);
          return;
        }
        setDoc({ kind: "shared", noteId, title: result.data.title, content: result.data.markdown, updatedAt: result.data.updatedAt });
      });
    },
    [notifyFailure],
  );

  /**
   * 이 화면을 연 채로 주소가 ?note=, ?entry=(지식 허브 문서), ?company=(전사 문서)로 바뀌면(AI 도우미 카드 등) 그 노트·문서를 연다.
   * 연 뒤 주소에서 지워 같은 카드를 다시 눌러도 다시 열리게 한다. 목록에 없는 노트(방금 AI 답을 저장한 노트 등)는 목록을 다시 받아 연다.
   */
  const noteParam = searchParams.get("note");
  const entryParam = searchParams.get("entry");
  const companyParam = searchParams.get("company");
  useEffect(() => {
    if (tree.status !== "ready" || !opened.current || (!noteParam && !entryParam && !companyParam)) return;
    if (entryParam || companyParam) {
      if (hub.status === "loading") return;
      const entry = hub.status === "ready" && entryParam ? hub.entries.find((item) => String(item.registrationId) === entryParam) : undefined;
      const company = hub.status === "ready" && companyParam ? hub.companies.find((item) => String(item.id) === companyParam) : undefined;
      if (entry) setDoc(entryDoc(entry));
      else if (company) setDoc(companyDoc(company));
    } else if (noteParam) {
      const requested = resolveNoteParam(noteParam);
      if (requested && state.notes.some((note) => note.id === requested)) openNote(requested);
      else if (requested) {
        // 방금 AI 답을 저장한 노트처럼 새 폴더에 있을 수 있어 목록을 다시 받은 뒤 그 노트를 직접 받아 연다
        void loadTree().then((result) => {
          if (result === null) return;
          if (result !== true) return notifyFailure(result);
          openNoteById(requested, true);
        });
      }
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("note");
        next.delete("entry");
        next.delete("company");
        return next;
      },
      { replace: true },
    );
  }, [tree.status, noteParam, entryParam, companyParam, hub, resolveNoteParam, state.notes, openNote, openNoteById, loadTree, notifyFailure, setSearchParams]);

  /** 프로젝트 노트: 내 노트면 편집기로, 다른 멤버가 공유한 노트면 읽기 전용으로 연다 */
  const openProjectNote = (noteId: string) => {
    if (state.notes.some((note) => note.id === noteId)) return openNote(noteId);
    openNoteById(noteId);
  };

  const onProjectNoteCreated = (noteId: string) => {
    openProjectNote(noteId);
  };

  /** 하나라도 보이게 펼쳐져 있으면 모든 구역과 폴더를 접고, 아니면 모두 펼친다 */
  const toggleAll = () => {
    const expand = !(personalOpen || sectionsOpen.templates || sectionsOpen.hub || sectionsOpen.projects);
    setExpandedIds(expand ? state.folders.map((folder) => folder.id) : []);
    setPersonalOpen(expand);
    setSectionsOpen({ templates: expand, hub: expand, company: expand, projects: expand });
    setBulk({ expand });
  };

  const requestHub = (noteId: string) =>
    void runOnce(async () => {
      const result = await requestHubRegistration(Number(noteId));
      if (result.ok === false) {
        if (result.failure.kind === "http" && result.failure.status === 409) notify(NOTE_HUB_TEXT.duplicated);
        else notifyFailure(result.failure);
        loadRegistrations();
        return;
      }
      setRegistrations((prev) => (prev.status === "ready" ? { status: "ready", byNote: { ...prev.byNote, [noteId]: result.data } } : prev));
      notify(NOTE_HUB_TEXT.requested);
    });

  const titleOf = useCallback((note: Note) => noteDisplayTitle(note, state.notes, (index) => formatLabel(NOTE_TEXT.untitled, { index })), [state.notes]);
  const activeNote = state.notes.find((note) => note.id === activeId) ?? null;
  const activeStatus: DetailStatus | null = activeId ? (details[activeId] ?? "loading") : null;

  const closeTabs = (ids: readonly string[]) => {
    const index = activeId ? openIds.indexOf(activeId) : -1;
    const rest = openIds.filter((id) => !ids.includes(id));
    setOpenIds(rest);
    if (activeId && ids.includes(activeId)) setActiveId(rest[Math.min(Math.max(index, 0), rest.length - 1)] ?? null);
  };

  /* ----- 만들기·바꾸기 ----- */

  /** 새로 만든 노트(빈 노트·템플릿으로 만든 노트)를 목록에 넣고 연다 */
  const showCreated = (note: Note) => {
    setState((prev) => ({ ...prev, notes: [...prev.notes, note] }));
    setDetails((prev) => ({ ...prev, [note.id]: "ready" }));
    setDoc(null);
    setTemplateTab((current) => current?.mode === "company" ? current : null);
    setTemplateTabActive(false);
    setOpenIds((prev) => [...prev, note.id]);
    setActiveId(note.id);
    setSelectedFolderId(note.folderId);
    setPersonalOpen(true);
    if (note.folderId) setExpandedIds((prev) => addUnique(prev, ...folderPath(state.folders, note.folderId).map((folder) => folder.id), note.folderId as string));
  };

  const createNote = (folderId: string | null) =>
    void runOnce(async () => {
      const noteFolderId = folderId ?? defaultFolderId;
      const result = await noteApi.createNote({
        folderId: noteFolderId,
        title: NOTE_TEXT.newNote,
        requestId: requestKey.keyFor(JSON.stringify({ action: "note", folderId: noteFolderId, title: NOTE_TEXT.newNote })),
      });
      if (result.ok === false) return notifyFailure(result.failure);
      requestKey.done();
      showCreated(result.data);
    });

  const saveHubContentToNote = async (selectedText: string | null) => {
    if (!doc || doc.kind === "shared") return;
    const sourceId = Number(doc.kind === "entry" ? doc.noteId : doc.id);
    if (!Number.isSafeInteger(sourceId) || sourceId <= 0) return notify(NOTE_TEXT.errorUnknown);
    await runOnce(async () => {
      const saved = await noteApi.saveKnowledgeToNote({
        sourceId,
        sourceVersionId: doc.versionId ?? undefined,
        selectedText: selectedText ?? undefined,
        wholeDocument: selectedText === null,
        folderId: selectedFolderId ?? defaultFolderId,
      });
      if (saved.ok === false) return notifyFailure(saved.failure);
      const [note, links] = await Promise.all([
        noteApi.fetchNote({ noteId: String(saved.data.noteId) }),
        noteApi.fetchLinks({ noteId: String(saved.data.noteId) }),
      ]);
      const content = selectedText ?? doc.content;
      const fallbackTitle = content.split(/\r?\n/, 1)[0]?.trim().slice(0, 200) || doc.title;
      const now = new Date().toISOString();
      const fallbackNote: Note = {
        id: String(saved.data.noteId),
        ownerId: "me",
        title: fallbackTitle,
        markdown: content,
        folderId: String(saved.data.folderId),
        order: 0,
        tags: [],
        links: [{ kind: "knowledge", id: String(sourceId), sourceTitle: doc.title, sourceVersionId: doc.versionId ? String(doc.versionId) : undefined, sourceVersionNo: doc.versionNo ?? undefined, createdAt: now }],
        createdAt: now,
        updatedAt: now,
      };
      showCreated(note.ok === true ? { ...note.data, links: links.ok === true ? links.data : fallbackNote.links } : fallbackNote);
      notify(NOTE_TEXT.copySaved);
    });
  };

  /** 지금 노트 본문을 내 템플릿으로 저장한다(편집 중인 본문 그대로. 노트는 바뀌지 않는다) */
  const submitSaveTemplate = () => {
    if (!saveTemplate || !activeNote) return;
    const name = saveTemplate.name.trim();
    if (!name || name.length > TEMPLATE_NAME_MAX) return setSaveTemplate({ ...saveTemplate, error: NOTE_TEMPLATE_TEXT.nameInvalid });
    const content = editor && !editor.isDestroyed ? editor.getMarkdown() : activeNote.markdown;
    if (content.length > TEMPLATE_CONTENT_MAX) return setSaveTemplate({ ...saveTemplate, error: NOTE_TEMPLATE_TEXT.contentTooLong });
    void runOnce(async () => {
      const result = await createTemplate({
        scope: "PERSONAL",
        kind: "CUSTOM",
        name,
        content,
        requestId: requestKey.keyFor(JSON.stringify({ action: "template", name, content })),
      });
      if (result.ok === false) return notifyFailure(result.failure);
      requestKey.done();
      setSaveTemplate(null);
      setTemplatesReloadKey((prev) => prev + 1);
      notify(NOTE_TEMPLATE_TEXT.toastSavedFromNote);
    });
  };

  const replaceFolder = (folder: NoteFolder) => setState((prev) => ({ ...prev, folders: prev.folders.map((item) => (item.id === folder.id ? folder : item)) }));

  const onCreateFolder = (parentId: string | null, name: string) =>
    void runOnce(async () => {
      const result = await noteApi.createFolder({ parentId, name, requestId: requestKey.keyFor(JSON.stringify({ action: "folder", parentId, name })) });
      if (result.ok === false) return notifyFailure(result.failure);
      requestKey.done();
      setState((prev) => ({ ...prev, folders: [...prev.folders, result.data] }));
      setPersonalOpen(true);
      if (parentId) setExpandedIds((prev) => addUnique(prev, parentId));
      notify(NOTE_TEXT.toastFolderCreated);
    });

  const onRenameFolder = (folderId: string, name: string) =>
    void runOnce(async () => {
      const result = await noteApi.renameFolder({ folderId, name });
      if (result.ok === false) return notifyFailure(result.failure);
      replaceFolder(result.data);
      notify(NOTE_TEXT.toastFolderRenamed);
    });

  const onMoveFolder = (folderId: string, parentId: string | null) =>
    void runOnce(async () => {
      const result = await noteApi.moveFolder({ folderId, parentId });
      if (result.ok === false) return notifyFailure(result.failure);
      replaceFolder(result.data);
      if (parentId) setExpandedIds((prev) => addUnique(prev, parentId));
      notify(NOTE_TEXT.toastMoved);
    });

  const onDeleteFolder = (folderId: string) =>
    void runOnce(async () => {
      const result = await noteApi.deleteFolder({ folderId });
      if (result.ok === false) return notifyFailure(result.failure);
      setState((prev) => ({ ...prev, folders: prev.folders.filter((folder) => folder.id !== folderId) }));
      if (selectedFolderId === folderId) setSelectedFolderId(null);
      notify(NOTE_TEXT.toastFolderDeleted);
    });

  const onRenameNote = (noteId: string, title: string) =>
    void runOnce(async () => {
      const result = await noteApi.updateNote({ noteId, patch: { title } });
      if (result.ok === false) return notifyFailure(result.failure);
      patchNote(noteId, { title: result.data.title, updatedAt: result.data.updatedAt });
      notify(NOTE_TEXT.toastNoteRenamed);
    });

  const onMoveNote = (noteId: string, folderId: string | null) =>
    void runOnce(async () => {
      if (folderId === null) return;
      const result = await noteApi.updateNote({ noteId, patch: { folderId } });
      if (result.ok === false) return notifyFailure(result.failure);
      patchNote(noteId, { folderId: result.data.folderId, updatedAt: result.data.updatedAt });
      setProjectRefresh((value) => value + 1);
      notify(NOTE_TEXT.toastMoved);
    });

  const onDeleteNote = (noteId: string) =>
    void runOnce(async () => {
      saver.drop(noteId);
      const result = await noteApi.deleteNote({ noteId });
      if (result.ok === false) return notifyFailure(result.failure);
      setState((prev) => ({ ...prev, notes: prev.notes.filter((note) => note.id !== noteId) }));
      sharedRequest.current += 1;
      setPendingOpenId((current) => current === noteId ? null : current);
      closeTabs([noteId]);
      setProjectRefresh((value) => value + 1);
      setRemoveTarget(null);
      notify(NOTE_TEXT.toastNoteDeleted);
    });

  /** 데모 확장: 끌어서 순서 바꾸기. 서버가 정한 순서를 다시 받는다 */
  const afterReorder = async (result: Awaited<ReturnType<typeof noteApi.reorderTree>>) => {
    if (result.ok === false) return notifyFailure(result.failure);
    const reloaded = await loadTree();
    if (reloaded !== true && reloaded !== null) notifyFailure(reloaded);
  };

  /* ----- 본문 ----- */

  const onTitleChange = (noteId: string, title: string) => {
    patchNote(noteId, { title });
    saver.queue(noteId, { title }, TITLE_SAVE_DELAY_MS);
  };

  const onMarkdownChange = (noteId: string, markdown: string) => {
    if (markdown.length > noteApi.NOTE_CONTENT_MAX) {
      saver.markFailed();
      notify(NOTE_TEXT.contentTooLong);
      return;
    }
    patchNote(noteId, { markdown });
    saver.queue(noteId, { content: markdown });
  };

  const exportNote = () => {
    if (!activeNote) return;
    const markdown = editor && !editor.isDestroyed ? editor.getMarkdown() : activeNote.markdown;
    const title = titleOf(activeNote);
    const fileName = markdownFileName(title);
    downloadMarkdown(fileName, noteMarkdownForExport(title, markdown));
    notify(formatLabel(NOTE_TEXT.toastExported, { file: fileName }));
  };

  const importNote = async (file: File) => {
    if (!activeNote || !editor || editor.isDestroyed) return;
    const check = checkImportFile(file);
    if (check !== "ok") {
      notify(check === "type" ? NOTE_TEXT.toastImportType : check === "size" ? NOTE_TEXT.toastImportSize : NOTE_TEXT.toastImportEmpty);
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      notify(NOTE_TEXT.toastImportFailed);
      return;
    }
    if (!text.trim()) {
      notify(NOTE_TEXT.toastImportEmpty);
      return;
    }
    // 편집기 스키마를 거쳐 허용한 서식만 남긴 뒤 Markdown으로 다시 저장한다
    editor.commands.setContent(text, { contentType: "markdown" });
    const markdown = editor.getMarkdown();
    if (markdown.length > noteApi.NOTE_CONTENT_MAX) {
      saver.markFailed();
      notify(NOTE_TEXT.contentTooLong);
      return;
    }
    const title = activeNote.title.trim() ? undefined : titleFromFileName(file.name);
    patchNote(activeNote.id, { markdown, ...(title ? { title } : {}) });
    saver.queue(activeNote.id, { content: markdown, ...(title ? { title } : {}) });
    notify(NOTE_TEXT.toastImported);
  };

  const openNewWindow = () => {
    if (!activeNote) return;
    const base = __BASE_PATH__.replace(/\/$/, "");
    window.open(`${window.location.origin}${base}/notes?note=${encodeURIComponent(activeNote.id)}`, "_blank", "noopener,noreferrer");
  };

  /* ----- 태그(데모 확장) ----- */

  const saveTags = (noteId: string, makeTags: (tags: string[]) => string[]) =>
    void runOnce(async () => {
      const current = state.notes.find((note) => note.id === noteId);
      if (!current) return;
      const result = await noteApi.updateNote({ noteId, patch: { tags: makeTags(current.tags) } });
      if (result.ok === false) return notifyFailure(result.failure);
      patchNote(noteId, { tags: result.data.tags, updatedAt: result.data.updatedAt });
    });

  /* ----- 연결 ----- */

  const targets = useLinkTargets(today);
  const linkKinds: NoteRelationLink["kind"][] = demoExtras ? [...SERVER_LINK_KINDS, "note"] : SERVER_LINK_KINDS;
  const folderLabel = useCallback((folderId: string | null) => folderPath(state.folders, folderId).map((folder) => folder.name).join(" / ") || NOTE_TEXT.rootFolder, [state.folders]);

  const candidates = useMemo<LinkCandidate[]>(() => {
    const projectTargets = targets.status === "ready" ? targets.targets : [];
    if (!demoExtras) return projectTargets;
    const notes = state.notes.filter((note) => note.id !== activeId).map((note): LinkCandidate => ({ kind: "note", id: note.id, name: titleOf(note), detail: folderLabel(note.folderId) }));
    return [...projectTargets, ...notes];
  }, [targets, demoExtras, state.notes, activeId, titleOf, folderLabel]);

  const resolveLink = (link: NoteRelationLink) => candidates.find((candidate) => candidate.kind === link.kind && candidate.id === link.id);

  const toggleLink = async (note: Note, link: NoteRelationLink) => {
    if (linkBusy) return;
    setLinkBusy(true);
    const existing = note.links.find((item) => item.kind === link.kind && item.id === link.id);
    if (existing) {
      // 서버 연결 ID가 없으면(받은 적 없는 연결) 지울 수 없다. 화면에서만 지우지 않는다
      const result = existing.linkId ? await noteApi.removeLink({ noteId: note.id, linkId: existing.linkId }) : null;
      if (result === null) notify(NOTE_TEXT.errorUnknown);
      else if (result.ok === false) notifyFailure(result.failure);
      else patchNote(note.id, { links: note.links.filter((item) => item !== existing) });
    } else {
      const result = await noteApi.addLink({ noteId: note.id, link });
      if (result.ok === false) notifyFailure(result.failure);
      else patchNote(note.id, { links: [...note.links, result.data] });
    }
    setLinkBusy(false);
  };

  const openLink = (target: LinkCandidate) => {
    if (target.kind === "note") openNote(target.id);
    else if (target.href) navigate(target.href);
  };

  const openPanel = () => setPanelOpen(true);

  // 읽기 전용 문서를 열면 템플릿 탭은 뒤로 보낸다(탭과 입력은 남는다)
  useEffect(() => {
    if (doc) setTemplateTabActive(false);
  }, [doc]);

  // 아주 좁은 화면(768px 미만): 노트·문서·템플릿을 열면(만들기 포함) 패널을 닫아 편집기 자리를 돌려준다
  useEffect(() => {
    if (fitsSideBySide()) return;
    setPanelOpen(false);
  }, [activeId, doc, templateTabActive]);

  // 모든 화면의 AI 도우미(SCRUM-203)에 지금 편집 중인 내 노트를 알려 "이 노트 요약해 줘"를 쓸 수 있게 한다
  const editingNote = !doc && !(templateTab !== null && templateTabActive) && activeNote && activeStatus === "ready" ? activeNote : null;
  useAssistantNote(editingNote && /^\d+$/.test(editingNote.id) ? Number(editingNote.id) : null, editingNote ? titleOf(editingNote) : "");

  // 기본(시스템) 템플릿은 시스템 관리자만 관리 API(/admin/note-templates)로 고친다. 권한은 서버가 다시 판정한다
  const canManageSystemTemplates = mode === "api" ? account?.systemRole === "admin" : isSystemAdmin(currentUser);

  /** 템플릿 편집 탭의 저장하지 않은 수정을 버리게 되면 먼저 묻는다 */
  const guardTemplateEdit = (action: () => void) => {
    if (companySavePending.current) return;
    if ((templateTab?.mode === "edit" || templateTab?.mode === "company") && templateDirty.current) return setPendingDiscard(() => action);
    action();
  };
  /** 템플릿 탭을 노트 자리에 띄운다 */
  const showTemplateTab = (tab: TemplateTab) =>
    guardTemplateEdit(() => {
      templateDirty.current = false;
      setDoc(null);
      setTemplateTab(tab);
      setTemplateTabActive(true);
      if (!fitsSideBySide()) setPanelOpen(false);
    });
  const editTemplate = (target: TemplateEditTarget) => showTemplateTab({ mode: "edit", target, key: ++editSeq.current });
  const closeTemplateTab = () => {
    templateDirty.current = false;
    setTemplateTab(null);
    setTemplateTabActive(false);
  };

  const editCompany = (original: CompanyDoc | null) => {
    if (!hubAdmin) return;
    if (templateTab?.mode === "company" && templateTab.original?.id === original?.id) {
      setDoc(null);
      setTemplateTabActive(true);
      return;
    }
    showTemplateTab({ mode: "company", original, key: ++editSeq.current });
  };

  const removeCompany = (target: CompanyDoc) =>
    void runOnce(async () => {
      const result = await deleteCompanyNote(target.id);
      if (result.ok === false) return notifyFailure(result.failure);
      setDeletingCompany(null);
      setDoc((current) => current?.kind === "company" && current.id === target.id ? null : current);
      if (templateTab?.mode === "company" && templateTab.original?.id === target.id) closeTemplateTab();
      loadHub();
      notify(HUB_TEXT.deleted);
    });

  const removeTemplate = (target: NoteTemplate) =>
    void runOnce(async () => {
      const remover = target.scope === "SYSTEM" ? deleteSystemTemplate : deleteTemplate;
      const result = await remover({ templateId: target.id });
      if (result.ok === false) return notifyFailure(result.failure);
      setDeletingTemplate(null);
      setTemplatesReloadKey((prev) => prev + 1);
      // 지운 템플릿을 띄우고 있던 탭은 닫는다
      if (templateTab && templateTabTemplateId(templateTab) === target.id) closeTemplateTab();
      notify(NOTE_TEMPLATE_TEXT.toastDeleted);
    });

  const folderOptions = useMemo(() => state.folders.map((folder) => ({ id: folder.id, label: folderLabel(folder.id) })).sort((a, b) => a.label.localeCompare(b.label)), [state.folders, folderLabel]);

  const noteBadge = (note: Note) => {
    const registration = registrationOf(note.id);
    if (!registration || (registration.status !== "APPROVED" && registration.status !== "PENDING")) return null;
    const label = registration.status === "PENDING" ? NOTE_HUB_TEXT.statusPending : registration.changedAfterApproval ? NOTE_HUB_TEXT.statusChanged : NOTE_HUB_TEXT.statusApproved;
    return (
      <span title={label} className="flex shrink-0 items-center">
        <i className={`${registration.status === "PENDING" ? "ri-time-line text-warning" : "ri-book-read-line text-success"} text-[12px]`} aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    );
  };

  const noteTabs = openIds
    .map((id) => state.notes.find((note) => note.id === id))
    .filter((note): note is Note => Boolean(note))
    .map((note) => ({ id: note.id, title: titleOf(note) }));
  const tabs = templateTab ? [...noteTabs, { id: TEMPLATE_TAB_ID, title: templateTabTitle(templateTab) }] : noteTabs;
  const showingTemplateTab = templateTab !== null && templateTabActive;

  if (tree.status === "loading" && state.folders.length === 0) {
    return (
      <p role="status" className="px-1 py-6 text-[12.5px] text-fg-subtle">
        {NOTE_TEXT.loading}
      </p>
    );
  }
  if (tree.status === "failed") {
    return (
      <div role="alert" className="card flex flex-col items-start gap-2 px-5 py-5">
        <p className="text-[13px] text-fg">{tree.message}</p>
        <button type="button" className="btn-outline" onClick={() => reloadTree()}>
          {NOTE_TEXT.retry}
        </button>
      </div>
    );
  }

  return (
    // 높이 = 화면 - 상단바(65px) - main 위아래 여백(md 이상 32px, 미만 24px). 남는 띠가 아래에 생기지 않게 맞춘다
    <div className="note-shell flex h-[calc(100dvh-97px)] min-h-[420px] items-stretch gap-3 max-md:h-[calc(100dvh-89px)]">
      {panelOpen && (
        <aside data-testid="note-folder-panel" className="flex w-[260px] shrink-0 flex-col overflow-hidden rounded-xl border border-line bg-surface max-lg:w-[220px] max-md:w-auto max-md:min-w-0 max-md:flex-1">
          <NoteFolderPanel
            state={state}
            titleOf={titleOf}
            selectedFolderId={selectedFolderId}
            activeNoteId={activeId}
            expandedIds={expandedIds}
            manualSort={demoExtras}
            tagSearch={demoExtras}
            initialQuery={initialQuery}
            defaultFolderId={defaultFolderId}
            onToggleFolder={(id) => setExpandedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))}
            onSelectFolder={(id) => {
              setSelectedFolderId(id);
              setExpandedIds((prev) => addUnique(prev, id));
            }}
            onToggleAll={toggleAll}
            onOpenNote={(id) => {
              openNote(id);
              if (!fitsSideBySide()) setPanelOpen(false);
            }}
            onCreateNote={createNote}
            onOpenTemplates={() => showTemplateTab({ mode: "pick" })}
            onCreateFolder={onCreateFolder}
            onRenameFolder={onRenameFolder}
            onRenameNote={onRenameNote}
            onMoveFolder={onMoveFolder}
            onMoveNote={onMoveNote}
            onDeleteFolder={onDeleteFolder}
            onDeleteNote={onDeleteNote}
            onReorder={(dragged, target, position) =>
              void runOnce(async () => {
                await afterReorder(await noteApi.reorderTree({ dragged, target, position }));
                if (position === "inside") setExpandedIds((prev) => addUnique(prev, target.id));
              })
            }
            onShift={(item, direction) => void runOnce(async () => afterReorder(await noteApi.shiftTreeItem({ item, direction })))}
            onClosePanel={() => setPanelOpen(false)}
            noteBadge={noteBadge}
            personalOpen={personalOpen}
            onTogglePersonal={() => setPersonalOpen((prev) => !prev)}
            beforeTree={
              <NoteSideSections
                sectionsOpen={sectionsOpen}
                onToggleSection={(key) => setSectionsOpen((prev) => ({ ...prev, [key]: !prev[key] }))}
                bulk={bulk}
                activeDocKey={docKeyOf(doc)}
                activeNoteId={doc || showingTemplateTab ? null : activeId}
                activeTemplateId={showingTemplateTab ? templateTabTemplateId(templateTab) : null}
                onOpenTemplate={(template) => showTemplateTab({ mode: "write", template })}
                onEditTemplate={(template) => editTemplate({ kind: "edit", template })}
                onDeleteTemplate={setDeletingTemplate}
                onNewTemplate={(scope, projectId) => editTemplate({ kind: "new", scope, projectId })}
                canManageSystem={canManageSystemTemplates}
                templatesReloadKey={templatesReloadKey}
                hub={hub}
                onRetryHub={() => loadHub()}
                onOpenEntry={(entry) => setDoc(entryDoc(entry))}
                onOpenCompany={(note) => setDoc(companyDoc(note))}
                onNewCompany={() => editCompany(null)}
                hubAdmin={hubAdmin}
                onManageHub={() => setHubAdminOpen(true)}
                projectNotesSupported={demoExtras || mode === "api"}
                onOpenProjectNote={openProjectNote}
                onProjectNoteCreated={onProjectNoteCreated}
                editableTitles={editableTitles}
                orderAccount={mode === "demo" ? "demo-" + currentUser.id : "api-" + account?.userId}
                onRenameProjectNote={onRenameNote}
                onMoveProjectNote={onMoveNote}
                projectRefresh={projectRefresh}
                onRemoveProjectNote={(id, path) => setRemoveTarget({ id, path })}
                notifyFailure={notifyFailure}
              />
            }
          />
          {truncated && <p className="border-t border-line-subtle px-3 py-2 text-[10.5px] text-fg-subtle">{NOTE_TEXT.listTruncated}</p>}
        </aside>
      )}

      <section
        aria-label={NOTE_TEXT.panelTitle}
        aria-busy={busy || undefined}
        className={`flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-surface ${panelOpen ? "max-md:hidden" : ""}`}
      >
        <NoteTabBar
          tabs={tabs}
          activeId={showingTemplateTab ? TEMPLATE_TAB_ID : activeId}
          savingId={saver.status === "saving" ? activeId : null}
          panelOpen={panelOpen}
          onSelect={(id) => {
            if (id !== TEMPLATE_TAB_ID) return openNote(id, false);
            setDoc(null);
            setTemplateTabActive(true);
          }}
          onClose={(id) => (id === TEMPLATE_TAB_ID ? guardTemplateEdit(closeTemplateTab) : closeTabs([id]))}
          onNew={() => createNote(selectedFolderId)}
          onOpenPanel={openPanel}
        />
        {templateTab && (
          <div className={templateTabActive ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
            {templateTab.mode === "pick" ? (
              <NoteTemplatePicker reloadKey={templatesReloadKey} onPick={(template) => setTemplateTab({ mode: "write", template })} />
            ) : templateTab.mode === "write" ? (
              <NoteTemplateWriter
                key={templateTab.template.id}
                template={templateTab.template}
                folderId={selectedFolderId ?? defaultFolderId}
                folderOptions={folderOptions}
                onPickOther={() => setTemplateTab({ mode: "pick" })}
                onNoteCreated={showCreated}
                notify={notify}
                notifyFailure={notifyFailure}
              />
            ) : templateTab.mode === "company" ? (
              hubAdmin && (
                <CompanyNoteEditor
                  key={templateTab.key}
                  original={templateTab.original}
                  onCancel={() => guardTemplateEdit(() => {
                    closeTemplateTab();
                    setDoc(templateTab.original);
                  })}
                  onChanged={() => { templateDirty.current = true; }}
                  onSavingChange={(saving) => { companySavePending.current = saving; }}
                  onSaved={(note) => {
                    closeTemplateTab();
                    setDoc(companyDoc(note));
                    loadHub();
                    notify(HUB_TEXT.saved);
                  }}
                  notifyFailure={notifyFailure}
                />
              )
            ) : (
              <NoteTemplateEditor
                key={templateTab.key}
                target={templateTab.target}
                onCancel={closeTemplateTab}
                onChanged={() => {
                  templateDirty.current = true;
                }}
                onSaved={(template, created) => {
                  templateDirty.current = false;
                  setTemplatesReloadKey((prev) => prev + 1);
                  setTemplateTab({ mode: "write", template });
                  notify(created ? NOTE_TEMPLATE_TEXT.toastCreated : NOTE_TEMPLATE_TEXT.toastUpdated);
                }}
                notifyFailure={notifyFailure}
              />
            )}
          </div>
        )}
        {showingTemplateTab ? null : doc ? (
          <NoteReadOnlyDoc
            key={docKeyOf(doc) ?? undefined}
            doc={doc}
            onClose={() => setDoc(null)}
            onSaveToNote={doc.kind === "entry" || doc.kind === "company" ? saveHubContentToNote : undefined}
            onEdit={doc.kind === "company" && hubAdmin && !doc.readOnly ? () => editCompany(doc) : undefined}
            onDelete={doc.kind === "company" && hubAdmin && !doc.readOnly ? () => {
              if (!companySavePending.current) setDeletingCompany(doc);
            } : undefined}
            onOpenOriginal={doc.kind === "entry" && state.notes.some((note) => note.id === doc.noteId) ? () => openNote(doc.noteId) : undefined}
          />
        ) : activeNote && activeStatus === "ready" ? (
          <>
            <div className="min-w-0 max-w-full overflow-hidden border-b border-line-subtle px-3 py-2">
              <NoteToolbar
                editor={editor}
                saveStatus={saver.status}
                onExport={exportNote}
                onImport={(file) => void importNote(file)}
                onOpenNewWindow={openNewWindow}
                onSaveAsTemplate={() => setSaveTemplate({ name: titleOf(activeNote).slice(0, TEMPLATE_NAME_MAX), error: "" })}
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto w-full max-w-[880px] px-4 py-3 md:px-5 md:py-4 xl:py-5">
                <NoteHubStatus registration={registrationOf(activeNote.id)} busy={busy} onRequest={() => requestHub(activeNote.id)} />
                <NoteEditor
                  key={activeNote.id}
                  note={activeNote}
                  onTitleChange={(title) => onTitleChange(activeNote.id, title)}
                  onMarkdownChange={(markdown) => onMarkdownChange(activeNote.id, markdown)}
                  onDirty={saver.markDirty}
                  onEditorReady={setEditor}
                />
                <NoteLinkBar
                  links={activeNote.links.filter((link): link is NoteRelationLink => link.kind !== "knowledge")}
                  resolve={resolveLink}
                  candidates={candidates}
                  kinds={linkKinds}
                  pendingKinds={demoExtras ? [] : ["note"]}
                  candidateStatus={targets.status}
                  busy={linkBusy}
                  onToggle={(link) => void toggleLink(activeNote, link)}
                  onOpen={openLink}
                />
                {activeNote.links.filter((link) => link.kind === "knowledge").map((link) => {
                  const sourceEntry = hub.status === "ready" ? hub.entries.find((entry) => String(entry.noteId) === link.id) : undefined;
                  const sourceCompany = hub.status === "ready" ? hub.companies.find((company) => String(company.id) === link.id) : undefined;
                  const importedAt = link.createdAt ? updatedLabel(link.createdAt) : "";
                  return (
                    <section key={`knowledge-source-${link.id}`} aria-label={NOTE_TEXT.sourceTitle} className="mt-4 rounded-lg border border-line bg-surface px-3 py-2.5">
                      <p className="text-[11px] font-semibold text-fg-subtle">{NOTE_TEXT.sourceTitle}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-fg">
                        {sourceEntry || sourceCompany ? (
                          <button type="button" className="cursor-pointer text-fg-link underline-offset-2 hover:underline" onClick={() => sourceEntry ? setDoc(entryDoc(sourceEntry)) : sourceCompany && setDoc(companyDoc(sourceCompany))}>
                            {link.sourceTitle ?? sourceEntry?.title ?? sourceCompany?.title}
                          </button>
                        ) : <span>{link.sourceTitle ?? NOTE_TEXT.linkMissing}</span>}
                        {link.sourceVersionNo && <span className="text-fg-subtle">{formatLabel(NOTE_TEXT.sourceVersion, { number: link.sourceVersionNo })}</span>}
                        {importedAt && <span className="text-fg-subtle">{formatLabel(NOTE_TEXT.sourceImported, { date: importedAt })}</span>}
                      </div>
                    </section>
                  );
                })}
                <NoteTagBar
                  tags={activeNote.tags}
                  onAdd={(tag) => saveTags(activeNote.id, () => [tag])}
                  onRemove={(tag) => saveTags(activeNote.id, (tags) => tags.filter((item) => item !== tag))}
                />
                <p className="mt-4 flex items-center gap-1.5 text-[10.5px] text-fg-placeholder">
                  <i className="ri-save-3-line" aria-hidden="true" /> {formatLabel(NOTE_TEXT.footerSaved, { at: updatedLabel(activeNote.updatedAt) })}
                </p>
              </div>
            </div>
          </>
        ) : activeNote && activeStatus === "failed" ? (
          <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-[13px] text-fg">{NOTE_TEXT.noteLoadFailed}</p>
            <button type="button" className="btn-outline" onClick={() => loadDetail(activeNote.id)}>
              {NOTE_TEXT.retry}
            </button>
          </div>
        ) : activeNote ? (
          <p role="status" className="flex flex-1 items-center justify-center text-[12.5px] text-fg-subtle">
            {NOTE_TEXT.loading}
          </p>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-subtle text-fg-placeholder">
              <i className="ri-sticky-note-line text-[22px]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-fg-strong">{NOTE_TEXT.emptyTitle}</p>
              <p className="mt-1 text-[12px] leading-5 text-fg-subtle">{NOTE_TEXT.emptyDescription}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="btn-primary" disabled={busy} onClick={() => createNote(selectedFolderId)}>
                <i className="ri-pencil-line" aria-hidden="true" /> {NOTE_TEXT.newNote}
              </button>
              <button type="button" className="btn-outline" onClick={() => showTemplateTab({ mode: "pick" })}>
                <i className="ri-file-copy-2-line" aria-hidden="true" /> {NOTE_TEMPLATE_TEXT.open}
              </button>
            </div>
          </div>
        )}
      </section>

      <HubAdminDialog
        open={hubAdminOpen && hubAdmin}
        onClose={() => setHubAdminOpen(false)}
        onChanged={() => {
          loadHub();
          loadRegistrations();
        }}
        notify={notify}
        notifyFailure={notifyFailure}
      />

      <Modal
        open={deletingCompany !== null && hubAdmin}
        title={HUB_TEXT.confirmDelete}
        onClose={() => { if (!busy) setDeletingCompany(null); }}
        width="max-w-sm"
        footer={
          <>
            <button type="button" className="btn-outline" disabled={busy} onClick={() => setDeletingCompany(null)}>{HUB_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => { if (deletingCompany) removeCompany(deletingCompany); }}>{HUB_TEXT.delete}</button>
          </>
        }
      >
        {deletingCompany && <p className="text-[12.5px] text-fg">{formatLabel(HUB_TEXT.confirmDeleteNamed, { name: deletingCompany.title })}</p>}
      </Modal>

      <Modal
        open={pendingDiscard !== null}
        title={NOTE_TEMPLATE_TEXT.discardTitle}
        onClose={() => setPendingDiscard(null)}
        width="max-w-sm"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setPendingDiscard(null)}>
              {NOTE_TEMPLATE_TEXT.cancel}
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                const action = pendingDiscard;
                templateDirty.current = false;
                setPendingDiscard(null);
                action?.();
              }}
            >
              {NOTE_TEMPLATE_TEXT.discard}
            </button>
          </>
        }
      >
        <p className="text-[12.5px] text-fg">{templateTab?.mode === "company" ? HUB_TEXT.discardCompany : NOTE_TEMPLATE_TEXT.discardBody}</p>
      </Modal>

      <Modal
        open={removeTarget !== null}
        title={NOTE_TEXT.dialogDeleteNote}
        onClose={() => { if (!busy) setRemoveTarget(null); }}
        width="max-w-sm"
        footer={(
          <>
            <button type="button" className="btn-outline" disabled={busy} onClick={() => setRemoveTarget(null)}>{NOTE_TEXT.cancel}</button>
            <button type="button" className="btn-primary" disabled={busy || !removeTarget || !editableTitles.has(removeTarget.id)}
              onClick={() => { if (removeTarget && editableTitles.has(removeTarget.id)) onDeleteNote(removeTarget.id); }}>
              {NOTE_TEXT.confirmDelete}
            </button>
          </>
        )}
      >
        {removeTarget && <p className="break-words text-[12.5px] text-fg">{formatLabel(PROJECT_NOTE_TEXT.deleteProjectNoteBody, { name: removeTarget.path })}</p>}
      </Modal>
      <Modal
        open={deletingTemplate !== null}
        title={NOTE_TEMPLATE_TEXT.deleteTitle}
        onClose={() => setDeletingTemplate(null)}
        width="max-w-sm"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setDeletingTemplate(null)}>
              {NOTE_TEMPLATE_TEXT.cancel}
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => deletingTemplate && removeTemplate(deletingTemplate)}>
              {NOTE_TEMPLATE_TEXT.confirmDelete}
            </button>
          </>
        }
      >
        {deletingTemplate && <p className="text-[12.5px] text-fg">{formatLabel(NOTE_TEMPLATE_TEXT.deleteConfirm, { name: deletingTemplate.name })}</p>}
      </Modal>

      <Modal
        open={saveTemplate !== null}
        title={NOTE_TEMPLATE_TEXT.saveAsTemplateTitle}
        description={NOTE_TEMPLATE_TEXT.saveAsTemplateBody}
        onClose={() => setSaveTemplate(null)}
        width="max-w-sm"
        footer={
          <>
            <button type="button" className="btn-outline" onClick={() => setSaveTemplate(null)}>
              {NOTE_TEMPLATE_TEXT.cancel}
            </button>
            <button type="button" className="btn-primary" disabled={busy} onClick={submitSaveTemplate}>
              {NOTE_TEMPLATE_TEXT.save}
            </button>
          </>
        }
      >
        {saveTemplate && (
          <div>
            <label htmlFor="note-save-template-name" className="mb-1 block text-[11.5px] font-medium text-fg-muted">
              {NOTE_TEMPLATE_TEXT.name}
            </label>
            <input
              id="note-save-template-name"
              autoFocus
              className="field text-[12.5px]"
              value={saveTemplate.name}
              maxLength={TEMPLATE_NAME_MAX + 1}
              aria-invalid={Boolean(saveTemplate.error)}
              aria-describedby={saveTemplate.error ? "note-save-template-error" : undefined}
              onChange={(event) => setSaveTemplate({ name: event.target.value, error: "" })}
              onKeyDown={(event) => {
                if (event.key === "Enter") submitSaveTemplate();
              }}
            />
            {saveTemplate.error && (
              <p id="note-save-template-error" role="alert" className="mt-1 text-[11.5px] text-danger">
                {saveTemplate.error}
              </p>
            )}
          </div>
        )}
      </Modal>

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[70] flex -translate-x-1/2 items-center gap-2 rounded-lg bg-fg-strong px-3.5 py-2 text-[12px] font-medium text-fg-on-action shadow-panel">
          <i className="ri-information-line text-[14px]" aria-hidden="true" /> {toast}
        </div>
      )}
    </div>
  );
}
