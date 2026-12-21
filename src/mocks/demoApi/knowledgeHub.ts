import type { Note, NoteLink, NotesState } from "@/features/note/types";
import { parseNotesState } from "@/features/note/utils/noteRules";
import { NOTES_STORAGE_KEY } from "@/features/note/utils/noteStorage";
import { readDemoDirectory } from "@/mocks/demoApi/directory";
import { descendingPage, everyOrNull, fail, isRecord, ok, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { COMPANY_NOTE_SEED } from "@/mocks/knowledgeHubSeed";
import { noteSeed } from "@/mocks/notes";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { inboxIdOf } from "@/mocks/demoApi/notes";
import { demoStoreBridge } from "@/stores/demoStoreBridge";

/**
 * 데모 지식 허브 API — 서버 FR-KB-05(등록·승인 관리)와 같은 경로·본문·오류로 답한다.
 * - POST /me/knowledge-hub/registrations {noteId}: 내 개인 노트만(남의 것·없는 것 404). 대기·공개 중이면 409, 반려·해제면 다시 대기.
 * - GET /knowledge-hub/registrations[?status], GET .../{id}/note, POST .../{id}/approve|reject|revoke: 지식 허브 관리자만(403).
 *   본인 요청은 승인할 수 없다(403). 승인은 대기 또는 공개 후 원본이 바뀐 경우만, 반려는 대기만, 해제는 공개 중만(아니면 409).
 * - GET /knowledge-hub/entries[?q,cursor,size], /entries/{id}, /entries/{id}/versions: 공개 중인 승인 버전 스냅샷만.
 * - /knowledge-hub/company-notes: 읽기는 모두, 쓰기는 관리자만. 저장할 때마다 버전을 남긴다.
 *
 * 서버는 노트를 고칠 때 "원본 변경" 표시를 남긴다. 데모는 노트 저장값을 따로 고치지 않고, 공개 버전과 지금 노트를 비교해 계산한다.
 * 원본 노트가 지워지면(서버: 등록과 버전도 삭제) 그 등록은 없는 것으로 본다.
 */

export const DEMO_KNOWLEDGE_HUB_STORAGE_KEY = "coreviaai-demo-api-knowledge-hub-v2";
export const KNOWLEDGE_HUB_ADMIN = "KNOWLEDGE_HUB_ADMIN";

type Status = "PENDING" | "APPROVED" | "REJECTED" | "REVOKED";
const STATUSES: readonly Status[] = ["PENDING", "APPROVED", "REJECTED", "REVOKED"];
const TITLE_MAX = 200;
const CONTENT_MAX = 50_000;
const REASON_MAX = 500;
const SEED_AT = "2026-12-29T01:00:00.000Z";

interface StoredRegistration {
  id: number;
  /** 데모 노트 ID(nt-…) */
  noteId: string;
  requesterId: string;
  status: Status;
  approvedVersionId: number | null;
  rejectReason: string | null;
  reviewerId: string | null;
  reviewedAt: string | null;
}

interface StoredVersion {
  id: number;
  /** 개인 노트면 데모 노트 ID, 회사 노트면 "company:{id}" */
  noteKey: string;
  versionNo: number;
  title: string;
  content: string;
  createdAt: string;
}

interface StoredCompanyNote {
  id: number;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

interface HubData {
  nextId: number;
  registrations: StoredRegistration[];
  versions: StoredVersion[];
  companyNotes: StoredCompanyNote[];
}

const isRegistration = (value: unknown) =>
  isRecord(value) &&
  typeof value.id === "number" &&
  typeof value.noteId === "string" &&
  typeof value.requesterId === "string" &&
  STATUSES.includes(value.status as Status);
const isVersion = (value: unknown) => isRecord(value) && typeof value.id === "number" && typeof value.noteKey === "string" && typeof value.title === "string" && typeof value.content === "string";
const isCompanyNote = (value: unknown) => isRecord(value) && typeof value.id === "number" && typeof value.title === "string" && typeof value.content === "string";

const parse = (raw: unknown): HubData | null => {
  if (!isRecord(raw) || typeof raw.nextId !== "number") return null;
  const registrations = everyOrNull<StoredRegistration>(raw.registrations, isRegistration);
  const versions = everyOrNull<StoredVersion>(raw.versions, isVersion);
  const companyNotes = everyOrNull<StoredCompanyNote>(raw.companyNotes, isCompanyNote);
  return registrations && versions && companyNotes ? { nextId: raw.nextId, registrations, versions, companyNotes } : null;
};

const companyKey = (id: number) => `company:${id}`;

/** 지식 허브 저장소. 핸들러와 다른 데모 API(AI WBS 초안 첨부)가 같은 데이터를 읽는다 */
const demoHubStore = function (context: DemoContext) {
  const notesStore = storedData<NotesState>(context.storage, NOTES_STORAGE_KEY, parseNotesState, () => structuredClone(noteSeed));

  /** 시드: 회사 문서 22건(공통 6건 + 부서별 2건씩), 김서연(u1)의 공개 2건(1건은 원본 변경)·대기 1건·반려 1건 */
  const seed = (): HubData => {
    const notes = notesStore.read().notes;
    const noteOf = (id: string) => notes.find((note) => note.id === id);
    let nextId = 1;
    const versions: StoredVersion[] = [];
    const registrations: StoredRegistration[] = [];
    const companyNotes = COMPANY_NOTE_SEED.map(([title, content]) => {
      const id = nextId++;
      versions.push({ id: nextId++, noteKey: companyKey(id), versionNo: 1, title, content, createdAt: SEED_AT });
      return { id, title, content, createdAt: SEED_AT, updatedAt: SEED_AT };
    });
    const register = (noteId: string, status: Status, snapshot?: { title: string; content: string }, rejectReason: string | null = null) => {
      const note = noteOf(noteId);
      if (!note) return;
      let approvedVersionId: number | null = null;
      if (status === "APPROVED") {
        approvedVersionId = nextId++;
        versions.push({ id: approvedVersionId, noteKey: noteId, versionNo: 1, title: snapshot?.title ?? note.title, content: snapshot?.content ?? note.markdown, createdAt: SEED_AT });
      }
      const reviewed = status === "PENDING" ? null : "u13";
      registrations.push({ id: nextId++, noteId, requesterId: note.ownerId, status, approvedVersionId, rejectReason, reviewerId: reviewed, reviewedAt: reviewed ? SEED_AT : null });
    };
    register("nt-ai-1", "APPROVED");
    const api = noteOf("nt-api-1");
    // 공개한 뒤 원본을 고친 상태(재승인 대기)
    if (api) register("nt-api-1", "APPROVED", { title: api.title, content: api.markdown.split("\n").slice(0, 3).join("\n") });
    register("nt-api-2", "PENDING");
    register("nt-mentor-1", "REJECTED", undefined, "개인 회의 메모가 섞여 있습니다. 공유할 내용만 남기고 다시 요청해 주세요.");
    return { nextId, registrations, versions, companyNotes };
  };
  const stored = storedData<HubData>(context.storage, DEMO_KNOWLEDGE_HUB_STORAGE_KEY, parse, seed);
  // 시드는 노트 저장값을 읽어 만든다. 처음 읽을 때 저장해 두어야 노트를 지운 뒤에도 등록 번호가 바뀌지 않는다
  const store = {
    read: (): HubData => {
      let saved: string | null = null;
      try {
        saved = context.storage.getItem(DEMO_KNOWLEDGE_HUB_STORAGE_KEY);
      } catch {
        // 저장소를 쓸 수 없으면 시드로 답한다(저장 실패는 write가 500으로 알린다)
      }
      const data = stored.read();
      if (saved === null) stored.write(data);
      return data;
    },
    write: stored.write,
  };
  return { notesStore, store };
};

export const createKnowledgeHubHandler = function (context: DemoContext): DemoHandler {
  const { notesStore, store } = demoHubStore(context);
  const nowIso = () => context.now().toISOString();
  const save = (data: HubData, success: DemoResult) => (store.write(data) ? success : fail(500, DEMO_TEXT.storageFailed));

  const copyToNote = (me: string, body: Record<string, unknown> | null): DemoResult => {
    const sourceId = typeof body?.sourceId === "number" && Number.isInteger(body.sourceId) && body.sourceId > 0 ? body.sourceId : null;
    if (!sourceId || body?.sourceType !== "KNOWLEDGE") return fail(400, DEMO_TEXT.invalidRequest);

    const data = store.read();
    const notesState = notesStore.read();
    const notes = notesState.notes;
    const requestedVersionId = typeof body.sourceVersionId === "number" && Number.isInteger(body.sourceVersionId) ? body.sourceVersionId : null;
    let source: { title: string; content: string; sourceId: string; versionId?: string; versionNo?: number } | null = null;
    const company = data.companyNotes.find((item) => item.id === sourceId);
    if (company) {
      const version = latestCompanyVersion(data, company.id);
      if (requestedVersionId !== null && requestedVersionId !== version?.id) return fail(404, DEMO_TEXT.noteNotFound);
      source = { title: company.title, content: company.content, sourceId: String(company.id), versionId: version ? String(version.id) : undefined, versionNo: version?.versionNo };
    } else if (requestedVersionId !== null) {
      const registration = liveRegistrations(data, notes).find((item) => toDemoNumber("note", item.noteId) === sourceId && item.status === "APPROVED");
      const version = registration && registration.approvedVersionId === requestedVersionId ? approvedVersion(data, registration) : null;
      if (registration && version) source = { title: version.title, content: version.content, sourceId: String(sourceId), versionId: String(version.id), versionNo: version.versionNo };
    }
    if (!source) return fail(404, DEMO_TEXT.noteNotFound);

    const wholeDocument = body.wholeDocument === true;
    const selectedText = typeof body.selectedText === "string" ? body.selectedText.trim() : "";
    const content = wholeDocument ? source.content : selectedText;
    if (!content || content.length > (wholeDocument ? CONTENT_MAX : 4_000)) return fail(400, DEMO_TEXT.invalidRequest);

    const inbox = inboxIdOf(me);
    const requestedFolder = typeof body.folderId === "number" ? fromDemoNumber("noteFolder", body.folderId) : null;
    const folder = requestedFolder && notesState.folders.find((item) => item.id === requestedFolder && item.ownerId === me);
    const folderId = folder?.id ?? inbox;
    const folders = notesState.folders.some((item) => item.id === inbox)
      ? notesState.folders
      : [...notesState.folders, { id: inbox, ownerId: me, name: DEMO_TEXT.noteInbox, parentId: null, order: 0 }];
    const now = nowIso();
    const noteId = `nt-kb-copy-${context.now().getTime()}-${notes.length}`;
    const link: NoteLink = {
      kind: "knowledge",
      id: source.sourceId,
      sourceTitle: source.title,
      sourceVersionId: source.versionId,
      sourceVersionNo: source.versionNo,
      createdAt: now,
    };
    const title = content.split(/\r?\n/, 1)[0]?.trim().slice(0, 200) || source.title;
    const note: Note = { id: noteId, ownerId: me, title, markdown: content, folderId, order: 0, tags: [], links: [link], createdAt: now, updatedAt: now };
    if (!notesStore.write({ folders, notes: [...notes, note] })) return fail(500, DEMO_TEXT.storageFailed);
    return ok({ noteId: toDemoNumber("note", noteId), folderId: toDemoNumber("noteFolder", folderId) });
  };

  const userNumber = (id: string | null) => (id === null ? null : toDemoNumber("user", id));
  const isHubAdmin = (me: string) => {
    const number = toDemoNumber("user", me);
    const user = readDemoDirectory(context).users.find((item) => item.id === number);
    return Boolean(user && user.status === "ACTIVE" && user.additionalRoles.includes(KNOWLEDGE_HUB_ADMIN));
  };

  /** 원본 노트가 남아 있는 등록만 */
  const liveRegistrations = (data: HubData, notes: Note[]) => data.registrations.filter((item) => notes.some((note) => note.id === item.noteId));
  const approvedVersion = (data: HubData, registration: StoredRegistration) => data.versions.find((version) => version.id === registration.approvedVersionId) ?? null;
  const changedAfterApproval = (data: HubData, notes: Note[], registration: StoredRegistration) => {
    if (registration.status !== "APPROVED") return false;
    const note = notes.find((item) => item.id === registration.noteId);
    const version = approvedVersion(data, registration);
    return Boolean(note && version && (note.title !== version.title || note.markdown !== version.content));
  };
  const awaitingDecision = (data: HubData, notes: Note[], registration: StoredRegistration) =>
    registration.status === "PENDING" || changedAfterApproval(data, notes, registration);

  const registrationDto = (data: HubData, notes: Note[], registration: StoredRegistration) => ({
    id: registration.id,
    noteId: toDemoNumber("note", registration.noteId),
    requesterUserId: userNumber(registration.requesterId),
    status: registration.status,
    approvedVersionId: registration.approvedVersionId,
    changedAfterApproval: changedAfterApproval(data, notes, registration),
    rejectReason: registration.rejectReason,
    reviewedByUserId: userNumber(registration.reviewerId),
    reviewedAt: registration.reviewedAt,
  });
  const versionDto = (version: StoredVersion) => ({ versionId: version.id, versionNo: version.versionNo, title: version.title, content: version.content, createdAt: version.createdAt });
  const latestCompanyVersion = (data: HubData, noteId: number) => {
    const key = companyKey(noteId);
    for (let index = data.versions.length - 1; index >= 0; index -= 1) {
      const version = data.versions[index];
      if (version.noteKey === key) return version;
    }
    return undefined;
  };
  const companyDto = (note: StoredCompanyNote, admin: boolean, version?: StoredVersion) => ({
    id: note.id, folderId: null, title: note.title, content: note.content, createdAt: note.createdAt,
    updatedAt: note.updatedAt, readOnly: !admin, versionId: version?.id ?? null, versionNo: version?.versionNo ?? null,
  });
  const nextVersionNo = (data: HubData, noteKey: string) => Math.max(0, ...data.versions.filter((version) => version.noteKey === noteKey).map((version) => version.versionNo)) + 1;

  /* ----- 내 등록 요청 ----- */
  const myRegistrations = (me: string, method: string, body: Record<string, unknown> | null): DemoResult => {
    const data = store.read();
    const notes = notesStore.read().notes;
    if (method === "GET") {
      const mine = liveRegistrations(data, notes).filter((item) => item.requesterId === me).sort((a, b) => b.id - a.id);
      return ok(mine.map((item) => registrationDto(data, notes, item)));
    }
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    const number = typeof body?.noteId === "number" && Number.isInteger(body.noteId) && body.noteId > 0 ? body.noteId : null;
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const noteId = fromDemoNumber("note", number);
    // 내 개인 노트만(폴더가 내 폴더인 노트). 프로젝트 노트·남의 노트는 404
    const folders = notesStore.read().folders;
    const note = notes.find((item) => item.id === noteId && item.ownerId === me && folders.some((folder) => folder.id === item.folderId && folder.ownerId === me));
    if (!note) return fail(404, DEMO_TEXT.noteNotFound);
    const existing = data.registrations.find((item) => item.noteId === note.id);
    if (existing) {
      if (existing.status === "PENDING" || existing.status === "APPROVED") return fail(409, DEMO_TEXT.hubRegistrationDuplicated);
      const next = { ...existing, status: "PENDING" as const, rejectReason: null };
      return save({ ...data, registrations: data.registrations.map((item) => (item.id === existing.id ? next : item)) }, ok(registrationDto(data, notes, next)));
    }
    const created: StoredRegistration = { id: data.nextId, noteId: note.id, requesterId: me, status: "PENDING", approvedVersionId: null, rejectReason: null, reviewerId: null, reviewedAt: null };
    return save({ ...data, nextId: data.nextId + 1, registrations: [...data.registrations, created] }, ok(registrationDto(data, notes, created)));
  };

  /* ----- 관리자: 승인 관리 ----- */
  const adminRoute = (me: string, method: string, query: URLSearchParams, rawId: string | undefined, action: string | undefined, body: Record<string, unknown> | null): DemoResult => {
    if (!isHubAdmin(me)) return fail(403, DEMO_TEXT.hubAdminRequired);
    const data = store.read();
    const notes = notesStore.read().notes;
    const live = liveRegistrations(data, notes);
    if (rawId === undefined) {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      const statusRaw = query.get("status");
      const status = statusRaw === null ? null : STATUSES.find((item) => item === statusRaw);
      if (status === undefined) return fail(400, DEMO_TEXT.invalidRequest);
      const list = live.filter((item) => status === null || item.status === status).sort((a, b) => b.id - a.id);
      return ok(list.map((item) => registrationDto(data, notes, item)));
    }
    const id = parsePositiveInt(rawId);
    const registration = live.find((item) => item.id === id);
    if (!registration) return fail(404, DEMO_TEXT.hubRegistrationNotFound);
    if (action === "note") {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      const note = notes.find((item) => item.id === registration.noteId);
      return note ? ok({ id: toDemoNumber("note", note.id), folderId: null, title: note.title, content: note.markdown, createdAt: note.createdAt, updatedAt: note.updatedAt, readOnly: true }) : fail(404, DEMO_TEXT.noteNotFound);
    }
    if (method !== "POST" || action === undefined) return fail(404, DEMO_TEXT.notFound);
    const reviewed = { reviewerId: me, reviewedAt: nowIso() };
    const replace = (next: StoredRegistration, extra: Partial<HubData> = {}) =>
      save({ ...data, ...extra, registrations: data.registrations.map((item) => (item.id === next.id ? next : item)) }, ok(registrationDto({ ...data, ...extra }, notes, next)));
    if (action === "approve") {
      if (registration.requesterId === me) return fail(403, DEMO_TEXT.hubSelfApprovalForbidden);
      if (!awaitingDecision(data, notes, registration)) return fail(409, DEMO_TEXT.hubRegistrationInvalidState);
      const note = notes.find((item) => item.id === registration.noteId);
      if (!note) return fail(404, DEMO_TEXT.noteNotFound);
      const version: StoredVersion = { id: data.nextId, noteKey: note.id, versionNo: nextVersionNo(data, note.id), title: note.title, content: note.markdown, createdAt: nowIso() };
      return replace({ ...registration, ...reviewed, status: "APPROVED", approvedVersionId: version.id, rejectReason: null }, { nextId: data.nextId + 1, versions: [...data.versions, version] });
    }
    if (action === "reject") {
      const reasonRaw = body?.reason;
      if (reasonRaw !== undefined && reasonRaw !== null && typeof reasonRaw !== "string") return fail(400, DEMO_TEXT.invalidRequest);
      const reason = typeof reasonRaw === "string" && reasonRaw.trim() ? reasonRaw.trim() : null;
      if (reason && reason.length > REASON_MAX) return fail(400, DEMO_TEXT.hubRejectReasonTooLong);
      if (registration.status !== "PENDING") return fail(409, DEMO_TEXT.hubRegistrationInvalidState);
      return replace({ ...registration, ...reviewed, status: "REJECTED", rejectReason: reason });
    }
    if (action === "revoke") {
      if (registration.status !== "APPROVED") return fail(409, DEMO_TEXT.hubRegistrationInvalidState);
      return replace({ ...registration, ...reviewed, status: "REVOKED" });
    }
    return fail(404, DEMO_TEXT.notFound);
  };

  /* ----- 열람 ----- */
  const published = (data: HubData, notes: Note[]) =>
    liveRegistrations(data, notes)
      .filter((item) => item.status === "APPROVED")
      .map((item) => ({ registration: item, version: approvedVersion(data, item) }))
      .filter((item): item is { registration: StoredRegistration; version: StoredVersion } => item.version !== null);
  const entryDto = ({ registration, version }: { registration: StoredRegistration; version: StoredVersion }) => ({
    id: registration.id,
    registrationId: registration.id,
    noteId: toDemoNumber("note", registration.noteId),
    versionId: version.id,
    versionNo: version.versionNo,
    title: version.title,
    content: version.content,
  });
  const entries = (method: string, query: URLSearchParams, rawId: string | undefined, versions: boolean): DemoResult => {
    if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
    const data = store.read();
    const list = published(data, notesStore.read().notes);
    if (rawId === undefined) {
      const keyword = query.get("q")?.trim().toLocaleLowerCase() ?? "";
      const matched = list.filter(({ version }) => !keyword || `${version.title}\n${version.content}`.toLocaleLowerCase().includes(keyword));
      const pageResult = descendingPage(matched.map(entryDto), query);
      return pageResult ? ok({ ...pageResult, items: pageResult.items.map(({ id: _id, ...rest }) => rest) }) : fail(400, DEMO_TEXT.invalidRequest);
    }
    const id = parsePositiveInt(rawId);
    const found = list.find(({ registration }) => registration.id === id);
    if (!found) return fail(404, DEMO_TEXT.hubRegistrationNotFound);
    if (!versions) {
      const { id: _id, ...rest } = entryDto(found);
      return ok(rest);
    }
    const history = data.versions.filter((version) => version.noteKey === found.registration.noteId).sort((a, b) => b.versionNo - a.versionNo);
    return ok(history.map(versionDto));
  };

  /* ----- 회사 노트 ----- */
  const companyNotes = (me: string, method: string, rawId: string | undefined, body: Record<string, unknown> | null): DemoResult => {
    const admin = isHubAdmin(me);
    const data = store.read();
    if (rawId === undefined && method === "GET") return ok([...data.companyNotes].sort((a, b) => b.id - a.id).map((note) => companyDto(note, admin, latestCompanyVersion(data, note.id))));
    if (rawId === undefined && method !== "POST") return fail(404, DEMO_TEXT.notFound);
    if (rawId !== undefined && method !== "PATCH" && method !== "DELETE") return fail(404, DEMO_TEXT.notFound);
    if (!admin) return fail(403, DEMO_TEXT.hubAdminRequired);
    const note = rawId === undefined ? null : (data.companyNotes.find((item) => item.id === parsePositiveInt(rawId)) ?? null);
    if (rawId !== undefined && !note) return fail(404, DEMO_TEXT.hubCompanyNoteNotFound);
    if (method === "DELETE" && note) {
      return save(
        { ...data, companyNotes: data.companyNotes.filter((item) => item.id !== note.id), versions: data.versions.filter((version) => version.noteKey !== companyKey(note.id)) },
        ok(null),
      );
    }
    const titleRaw = body?.title;
    const contentRaw = body?.content;
    // 만들 때는 제목 필수, 고칠 때는 보낸 값만 바꾼다(서버 CompanyNoteRequest)
    const title = typeof titleRaw === "string" ? titleRaw.trim() : titleRaw === undefined || titleRaw === null ? (note?.title ?? "") : null;
    if (!title || title.length > TITLE_MAX) return fail(400, DEMO_TEXT.noteTitleRequired);
    const content = typeof contentRaw === "string" ? contentRaw : contentRaw === undefined || contentRaw === null ? (note?.content ?? "") : null;
    if (content === null || content.length > CONTENT_MAX) return fail(400, DEMO_TEXT.noteContentTooLong);
    const now = nowIso();
    const saved: StoredCompanyNote = note ? { ...note, title, content, updatedAt: now } : { id: data.nextId, title, content, createdAt: now, updatedAt: now };
    const nextId = data.nextId + (note ? 1 : 2);
    const versionId = note ? data.nextId : data.nextId + 1;
    const version: StoredVersion = { id: versionId, noteKey: companyKey(saved.id), versionNo: nextVersionNo(data, companyKey(saved.id)), title, content, createdAt: now };
    const companyList = note ? data.companyNotes.map((item) => (item.id === note.id ? saved : item)) : [...data.companyNotes, saved];
    return save({ ...data, nextId, companyNotes: companyList, versions: [...data.versions, version] }, ok(companyDto(saved, true, version)));
  };

  return ({ method, url, body }) => {
    const path = url.pathname;
    if (path !== "/me/notes/selections" && !path.startsWith("/me/knowledge-hub/") && !path.startsWith("/knowledge-hub/")) return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const me = bridge.read().currentUserId;
    if (path === "/me/notes/selections" && method === "POST") return copyToNote(me, body);
    if (path === "/me/knowledge-hub/registrations") return myRegistrations(me, method, body);
    const admin = /^\/knowledge-hub\/registrations(?:\/([^/]+)(?:\/(approve|reject|revoke|note))?)?$/.exec(path);
    if (admin) return adminRoute(me, method, url.searchParams, admin[1], admin[2], body);
    const entry = /^\/knowledge-hub\/entries(?:\/([^/]+)(\/versions)?)?$/.exec(path);
    if (entry) return entries(method, url.searchParams, entry[1], Boolean(entry[2]));
    const company = /^\/knowledge-hub\/company-notes(?:\/([^/]+))?$/.exec(path);
    if (company) return companyNotes(me, method, company[1], body);
    return fail(404, DEMO_TEXT.notFound);
  };
};

/**
 * 공개 중인 지식 허브 문서를 등록 번호로 찾는다(서버 KnowledgeHubBrowseService.getPublished처럼 AI WBS 초안 첨부에 쓴다).
 * 승인된 버전이 있고 원본 노트가 남아 있는 등록만 준다. 없으면 null(서버는 KNOWLEDGE_REGISTRATION_NOT_FOUND 404)
 */
export const readPublishedDemoEntry = function (context: DemoContext, registrationId: number) {
  const { notesStore, store } = demoHubStore(context);
  const data = store.read();
  const registration = data.registrations.find((item) => item.id === registrationId && item.status === "APPROVED");
  if (!registration || !notesStore.read().notes.some((note) => note.id === registration.noteId)) return null;
  const version = data.versions.find((item) => item.id === registration.approvedVersionId);
  return version ? { noteNumber: toDemoNumber("note", registration.noteId), title: version.title } : null;
};

/** 회사 문서(전사 공용)를 id로 찾는다(서버 KnowledgeHubCompanyNoteService.get처럼 AI WBS 초안 첨부에 쓴다). 없으면 null(서버는 KNOWLEDGE_COMPANY_NOTE_NOT_FOUND 404) */
export const readDemoCompanyNote = function (context: DemoContext, companyNoteId: number) {
  const note = demoHubStore(context).store.read().companyNotes.find((item) => item.id === companyNoteId);
  return note ? { title: note.title } : null;
};
