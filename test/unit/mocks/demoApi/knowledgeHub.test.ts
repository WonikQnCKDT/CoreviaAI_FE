import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as hubApi from "@/features/knowledge/api/knowledgeHubApi";
import * as noteApi from "@/features/note/api/noteApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { apiRequest, installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 지식 허브 API — 서버 FR-KB-05(등록·승인 관리)와 같은 규칙인지 화면이 쓰는 API 함수로 확인한다.
 * 시드: u1(김서연) 노트 nt-ai-1 공개, nt-api-1 공개 후 원본 변경, nt-api-2 대기, nt-mentor-1 반려. 회사 문서 6건.
 * 지식 허브 관리자는 u13(백준호)뿐이다.
 */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

let state: DemoState;
let disconnect: () => void;

const failureOf = (result: { ok: boolean; failure?: unknown }) => (result.ok ? null : (result.failure as { status?: number; message?: string }));
const must = function <T>(result: { ok: true; data: T } | { ok: false }): T {
  if (!result.ok) throw new Error("요청 실패");
  return result.data;
};
const asUser = (userId: string) => {
  state = { ...state, currentUserId: userId };
};
const noteNo = (id: string) => toDemoNumber("note", id);
const registrationOf = async (noteId: string) => {
  asUser("u13");
  const found = must(await hubApi.listRegistrations()).find((item) => item.noteId === noteNo(noteId));
  if (!found) throw new Error(`${noteId} 등록 없음`);
  return found;
};

beforeEach(() => {
  resetDemoIds();
  state = createInitialState();
  disconnect = connectDemoStore({
    read: () => state,
    update: (change) => {
      state = change(state);
      return state;
    },
  });
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-12-06T01:00:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});

afterEach(() => {
  disconnect();
  installDemoTransport(null);
});

describe("등록 요청", () => {
  it("내 노트의 등록 상태를 최신순으로 주고, 공개 후 원본이 바뀐 노트는 changedAfterApproval", async () => {
    const mine = must(await hubApi.listMyRegistrations());
    const byNote = new Map(mine.map((item) => [item.noteId, item]));
    expect(byNote.get(noteNo("nt-ai-1"))).toMatchObject({ status: "APPROVED", changedAfterApproval: false });
    expect(byNote.get(noteNo("nt-api-1"))).toMatchObject({ status: "APPROVED", changedAfterApproval: true });
    expect(byNote.get(noteNo("nt-api-2"))).toMatchObject({ status: "PENDING", requesterUserId: 1 });
    expect(byNote.get(noteNo("nt-mentor-1"))?.rejectReason).toContain("다시 요청");
    expect(mine.map((item) => item.id)).toEqual([...mine.map((item) => item.id)].sort((a, b) => b - a));
  });

  it("요청한 적 없는 내 노트는 PENDING으로 만들고, 같은 노트를 다시 요청하면 409", async () => {
    const created = must(await hubApi.requestHubRegistration(noteNo("nt-project-1")));
    expect(created).toMatchObject({ status: "PENDING", noteId: noteNo("nt-project-1"), approvedVersionId: null, rejectReason: null });
    expect(failureOf(await hubApi.requestHubRegistration(noteNo("nt-project-1")))).toMatchObject({ status: 409, message: DEMO_TEXT.hubRegistrationDuplicated });
    // 공개 중인 노트도 409
    expect(failureOf(await hubApi.requestHubRegistration(noteNo("nt-ai-1")))).toMatchObject({ status: 409 });
  });

  it("반려된 노트는 다시 요청하면 같은 등록이 대기가 되고 반려 사유가 지워진다", async () => {
    const before = await registrationOf("nt-mentor-1");
    asUser("u1");
    const again = must(await hubApi.requestHubRegistration(noteNo("nt-mentor-1")));
    expect(again).toMatchObject({ id: before.id, status: "PENDING", rejectReason: null });
  });

  it("남의 노트·없는 노트는 404, noteId가 숫자가 아니면 400", async () => {
    expect(failureOf(await hubApi.requestHubRegistration(noteNo("nt-u2-1")))).toMatchObject({ status: 404, message: DEMO_TEXT.noteNotFound });
    expect(failureOf(await hubApi.requestHubRegistration(99_999_999))).toMatchObject({ status: 404 });
    expect(failureOf(await apiRequest({ method: "POST", path: "/me/knowledge-hub/registrations", body: { noteId: "1" } }))).toMatchObject({ status: 400 });
    expect(failureOf(await apiRequest({ method: "POST", path: "/me/knowledge-hub/registrations", body: { noteId: 0 } }))).toMatchObject({ status: 400 });
  });
});

describe("승인 관리(관리자)", () => {
  it("지식 허브 관리자가 아니면 목록·승인·원본 검토가 403", async () => {
    const pending = await registrationOf("nt-api-2");
    asUser("u2");
    expect(failureOf(await hubApi.listRegistrations())).toMatchObject({ status: 403, message: DEMO_TEXT.hubAdminRequired });
    expect(failureOf(await hubApi.approveRegistration(pending.id))).toMatchObject({ status: 403 });
    expect(failureOf(await hubApi.getRegistrationSourceNote(pending.id))).toMatchObject({ status: 403 });
  });

  it("상태로 거르고, 모르는 상태 값은 400", async () => {
    asUser("u13");
    expect(must(await hubApi.listRegistrations("PENDING")).every((item) => item.status === "PENDING")).toBe(true);
    expect(failureOf(await apiRequest({ path: "/knowledge-hub/registrations?status=DONE" }))).toMatchObject({ status: 400 });
  });

  it("대기를 승인하면 지금 본문이 v1로 공개되고, 원본 검토는 원본 노트 제목·본문을 준다", async () => {
    const pending = await registrationOf("nt-api-2");
    const source = must(await hubApi.getRegistrationSourceNote(pending.id));
    const approved = must(await hubApi.approveRegistration(pending.id));
    expect(approved).toMatchObject({ status: "APPROVED", reviewedByUserId: 13, reviewedAt: "2026-12-06T01:00:00.000Z" });
    const entries = must(await hubApi.searchHub(""));
    const entry = entries.find((item) => item.registrationId === pending.id);
    expect(entry).toMatchObject({ versionNo: 1, title: source.title, content: source.content });
  });

  it("본인이 요청한 노트는 승인할 수 없다(403)", async () => {
    asUser("u13");
    const note = must(await noteApi.createNote({ requestId: "test-request-id", folderId: null, title: "관리자 노트" }));
    const registration = must(await hubApi.requestHubRegistration(Number(note.id)));
    expect(failureOf(await hubApi.approveRegistration(registration.id))).toMatchObject({ status: 403, message: DEMO_TEXT.hubSelfApprovalForbidden });
  });

  it("공개 뒤 원본을 고치면 재승인할 수 있고 v2가 공개된다. 바뀌지 않은 공개 노트는 승인 409", async () => {
    const changed = await registrationOf("nt-api-1");
    const approved = must(await hubApi.approveRegistration(changed.id));
    expect(approved.changedAfterApproval).toBe(false);
    expect(failureOf(await hubApi.approveRegistration(changed.id))).toMatchObject({ status: 409, message: DEMO_TEXT.hubRegistrationInvalidState });
    const versions = must(await hubApi.listHubVersions(changed.id));
    expect(versions.map((item) => item.versionNo)).toEqual([2, 1]);

    asUser("u1");
    must(await noteApi.updateNote({ noteId: String(noteNo("nt-api-1")), patch: { content: "고친 본문" } }));
    const mine = must(await hubApi.listMyRegistrations()).find((item) => item.id === changed.id);
    expect(mine?.changedAfterApproval).toBe(true);
    // 재승인 전에는 이전 승인 버전이 공개된다
    expect(must(await hubApi.searchHub("")).find((item) => item.registrationId === changed.id)?.content).not.toBe("고친 본문");
  });

  it("반려는 대기만(사유 선택, 500자 이하), 해제는 공개 중만 된다", async () => {
    const pending = await registrationOf("nt-api-2");
    expect(failureOf(await hubApi.rejectRegistration(pending.id, "가".repeat(501)))).toMatchObject({ status: 400, message: DEMO_TEXT.hubRejectReasonTooLong });
    const rejected = must(await hubApi.rejectRegistration(pending.id, "가".repeat(500)));
    expect(rejected).toMatchObject({ status: "REJECTED", rejectReason: "가".repeat(500) });
    expect(failureOf(await hubApi.rejectRegistration(pending.id, ""))).toMatchObject({ status: 409 });
    expect(failureOf(await hubApi.revokeRegistration(pending.id))).toMatchObject({ status: 409 });

    const published = await registrationOf("nt-ai-1");
    expect(failureOf(await hubApi.rejectRegistration(published.id, ""))).toMatchObject({ status: 409 });
    const revoked = must(await hubApi.revokeRegistration(published.id));
    expect(revoked.status).toBe("REVOKED");
    expect(must(await hubApi.searchHub("")).some((item) => item.registrationId === published.id)).toBe(false);
    expect(failureOf(await hubApi.listHubVersions(published.id))).toMatchObject({ status: 404 });
  });

  it("사유 없이 반려하면 rejectReason은 null", async () => {
    const pending = await registrationOf("nt-api-2");
    expect(must(await hubApi.rejectRegistration(pending.id, "   ")).rejectReason).toBeNull();
  });

  it("원본 노트를 지우면 등록도 없어진다(404)", async () => {
    const pending = await registrationOf("nt-api-2");
    asUser("u1");
    must(await noteApi.deleteNote({ noteId: String(noteNo("nt-api-2")) }));
    asUser("u13");
    expect(failureOf(await hubApi.approveRegistration(pending.id))).toMatchObject({ status: 404, message: DEMO_TEXT.hubRegistrationNotFound });
    expect(failureOf(await hubApi.approveRegistration(999))).toMatchObject({ status: 404 });
  });
});

describe("열람", () => {
  it("공개 중인 승인 버전만 검색되고, 제목·본문으로 거른다", async () => {
    const all = must(await hubApi.searchHub(""));
    expect(all.length).toBe(2);
    const searched = must(await hubApi.searchHub("리스크"));
    expect(searched.map((item) => item.title)).toEqual(["AI 리스크 지표 아이디어"]);
    expect(must(await hubApi.searchHub("없는낱말"))).toEqual([]);
  });

  it("쪽 크기가 범위 밖이면 400, 없는 항목은 404", async () => {
    expect(failureOf(await apiRequest({ path: "/knowledge-hub/entries?size=0" }))).toMatchObject({ status: 400 });
    expect(failureOf(await apiRequest({ path: "/knowledge-hub/entries?size=101" }))).toMatchObject({ status: 400 });
    expect(failureOf(await apiRequest({ path: "/knowledge-hub/entries/9999" }))).toMatchObject({ status: 404 });
  });
});

describe("회사 문서", () => {
  it("누구나 읽고(관리자가 아니면 readOnly), 쓰기는 관리자만(403)", async () => {
    const list = must(await hubApi.listCompanyNotes());
    expect(list).toHaveLength(22);
    expect(list.every((note) => note.readOnly)).toBe(true);
    expect(failureOf(await hubApi.saveCompanyNote({ title: "새 문서", content: "" }))).toMatchObject({ status: 403 });
    expect(failureOf(await hubApi.deleteCompanyNote(list[0].id))).toMatchObject({ status: 403 });
  });

  it("관리자는 만들고 고치고 지운다. 제목은 1~200자", async () => {
    asUser("u13");
    expect(failureOf(await hubApi.saveCompanyNote({ title: "  ", content: "" }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTitleRequired });
    expect(failureOf(await hubApi.saveCompanyNote({ title: "가".repeat(201), content: "" }))).toMatchObject({ status: 400 });
    const created = must(await hubApi.saveCompanyNote({ title: "가".repeat(200), content: "본문" }));
    expect(created).toMatchObject({ title: "가".repeat(200), readOnly: false });
    const updated = must(await hubApi.saveCompanyNote({ id: created.id, title: "고친 제목", content: "고친 본문" }));
    expect(updated).toMatchObject({ id: created.id, title: "고친 제목", content: "고친 본문" });
    expect(must(await hubApi.listCompanyNotes())[0].id).toBe(created.id);
    must(await hubApi.deleteCompanyNote(created.id));
    expect(failureOf(await hubApi.deleteCompanyNote(created.id))).toMatchObject({ status: 404, message: DEMO_TEXT.hubCompanyNoteNotFound });
  });
});

describe("내 노트로 가져오기", () => {
  it("선택 문장과 전체 문서를 편집 가능한 노트로 저장하고 출처 스냅샷을 유지한다", async () => {
    asUser("u2");
    const entry = must(await hubApi.searchHub(""))[0];
    const selectedText = entry.content.split(/\r?\n/).find((line) => line.trim()) ?? entry.title;
    const selected = must(await noteApi.saveKnowledgeToNote({
      sourceId: entry.noteId,
      sourceVersionId: entry.versionId,
      selectedText,
      wholeDocument: false,
      folderId: null,
    }));
    const selectedNote = must(await noteApi.fetchNote({ noteId: String(selected.noteId) }));
    expect(selectedNote.markdown).toBe(selectedText);
    expect(selectedNote.readOnly).toBe(false);
    expect(must(await noteApi.fetchLinks({ noteId: String(selected.noteId) }))[0]).toMatchObject({
      kind: "knowledge",
      id: String(entry.noteId),
      sourceTitle: entry.title,
      sourceVersionNo: entry.versionNo,
    });

    const company = must(await hubApi.listCompanyNotes())[0];
    expect(company.versionId).toBeGreaterThan(0);
    const whole = must(await noteApi.saveKnowledgeToNote({ sourceId: company.id, sourceVersionId: company.versionId ?? undefined, wholeDocument: true, folderId: null }));
    expect(must(await noteApi.fetchNote({ noteId: String(whole.noteId) })).markdown).toBe(company.content);
    expect(must(await noteApi.fetchLinks({ noteId: String(whole.noteId) }))[0]).toMatchObject({
      kind: "knowledge", sourceTitle: company.title, sourceVersionId: String(company.versionId), sourceVersionNo: company.versionNo,
    });
    expect(failureOf(await noteApi.saveKnowledgeToNote({
      sourceId: entry.noteId,
      sourceVersionId: entry.versionId + 1,
      wholeDocument: true,
      folderId: null,
    }))).toMatchObject({ status: 404 });
    expect(failureOf(await noteApi.saveKnowledgeToNote({
      sourceId: entry.noteId,
      sourceVersionId: entry.versionId,
      selectedText: "가".repeat(4_001),
      wholeDocument: false,
      folderId: null,
    }))).toMatchObject({ status: 400 });
  });
});
