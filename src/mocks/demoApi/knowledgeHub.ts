import type { Note, NotesState } from "@/features/note/types";
import { parseNotesState } from "@/features/note/utils/noteRules";
import { NOTES_STORAGE_KEY } from "@/features/note/utils/noteStorage";
import { readDemoDirectory } from "@/mocks/demoApi/directory";
import { descendingPage, everyOrNull, fail, isRecord, ok, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { noteSeed } from "@/mocks/notes";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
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

export const DEMO_KNOWLEDGE_HUB_STORAGE_KEY = "coreviaai-demo-api-knowledge-hub-v1";
export const KNOWLEDGE_HUB_ADMIN = "KNOWLEDGE_HUB_ADMIN";

type Status = "PENDING" | "APPROVED" | "REJECTED" | "REVOKED";
const STATUSES: readonly Status[] = ["PENDING", "APPROVED", "REJECTED", "REVOKED"];
const TITLE_MAX = 200;
const CONTENT_MAX = 50_000;
const REASON_MAX = 500;
const SEED_AT = "2026-11-20T01:00:00.000Z";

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

const COMPANY_SEED: [string, string][] = [
  ["신규 입사자 업무 안내", "# 신규 입사자 업무 안내\n\n## 첫 주에 할 일\n\n- 계정 발급과 보안 서약서 제출\n- 소속 부서 PM과 온보딩 면담\n- 사내 메신저·메일 설정\n\n## 문의\n\n- 인사팀 내선 1200"],
  ["공통 업무 매뉴얼", "# 공통 업무 매뉴얼\n\n## 결재\n\n- 100만 원 이상 구매는 팀장 결재 후 구매팀 요청\n\n## 문서 보관\n\n- 산출물은 프로젝트 파일함에 올리고 최종본에 버전을 붙인다"],
  ["정보보안·문서 관리 지침", "# 정보보안·문서 관리 지침\n\n- 외부 반출 문서는 보안 등급을 확인한다\n- 비밀번호·API 키를 문서와 메신저에 남기지 않는다\n- 퇴근 시 화면 잠금과 책상 정리"],
  ["출장·경비 정산 기준", "# 출장·경비 정산 기준\n\n- 출장 신청은 출발 3일 전까지\n- 영수증은 귀임 후 5영업일 안에 올린다\n- 숙박비 상한: 1박 12만 원"],
  ["근태·휴가 안내", "# 근태·휴가 안내\n\n- 연차는 사용 2일 전까지 신청\n- 반차는 오전(09~13시)·오후(14~18시)\n- 병가는 진단서를 첨부한다"],
  ["사내 규정집", "# 사내 규정집\n\n## 목차\n\n1. 인사 규정\n2. 복무 규정\n3. 보안 규정\n4. 경비 규정"],
];

export const createKnowledgeHubHandler = function (context: DemoContext): DemoHandler {
  const notesStore = storedData<NotesState>(context.storage, NOTES_STORAGE_KEY, parseNotesState, () => structuredClone(noteSeed));
  const nowIso = () => context.now().toISOString();

  /** 시드: 회사 문서 6건, 김서연(u1)의 공개 2건(1건은 원본 변경)·대기 1건·반려 1건 */
  const seed = (): HubData => {
    const notes = notesStore.read().notes;
    const noteOf = (id: string) => notes.find((note) => note.id === id);
    let nextId = 1;
    const versions: StoredVersion[] = [];
    const registrations: StoredRegistration[] = [];
    const companyNotes = COMPANY_SEED.map(([title, content]) => {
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
  const save = (data: HubData, success: DemoResult) => (store.write(data) ? success : fail(500, DEMO_TEXT.storageFailed));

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
  const companyDto = (note: StoredCompanyNote, admin: boolean) => ({ id: note.id, folderId: null, title: note.title, content: note.content, createdAt: note.createdAt, updatedAt: note.updatedAt, readOnly: !admin });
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
    if (rawId === undefined && method === "GET") return ok([...data.companyNotes].sort((a, b) => b.id - a.id).map((note) => companyDto(note, admin)));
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
    return save({ ...data, nextId, companyNotes: companyList, versions: [...data.versions, version] }, ok(companyDto(saved, true)));
  };

  return ({ method, url, body }) => {
    const path = url.pathname;
    if (!path.startsWith("/me/knowledge-hub/") && !path.startsWith("/knowledge-hub/")) return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const me = bridge.read().currentUserId;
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
