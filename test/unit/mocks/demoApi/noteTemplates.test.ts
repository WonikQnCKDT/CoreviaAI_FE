import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as noteApi from "@/features/note/api/noteApi";
import * as templateApi from "@/features/note/api/noteTemplateApi";
import { createDemoApi } from "@/mocks/demoApi";
import { DEMO_NOTE_TEMPLATE_STORAGE_KEY, renderTemplate } from "@/mocks/demoApi/noteTemplates";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { apiRequest, installDemoTransport } from "@/shared/api/client";
import { resetDemoIds, toDemoNumber } from "@/shared/demo/demoIds";
import { connectDemoStore } from "@/stores/demoStoreBridge";
import { createInitialState } from "@/stores/DemoStore";
import type { DemoState } from "@/types";

/**
 * 데모 노트 템플릿 API — 서버 /me/note-templates(SCRUM-194)와 같은 규칙인지 화면이 쓰는 API 함수로 확인한다.
 * 시드: u1은 p1·p3의 PM, u2는 p1·p3의 개발자(PM 아님), p3은 멤버 전용, p4는 전사 공개(u1은 멤버 아님).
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
const projectNo = (id: string) => toDemoNumber("project", id);
const systemTemplate = async (name: string) => {
  const found = must(await templateApi.fetchTemplates({ scope: "SYSTEM" })).find((template) => template.name === name);
  if (!found) throw new Error(`${name} 없음`);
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
  // 2026-11-30 15:30 UTC = 12월 1일 00:30 KST(날짜 경계)
  installDemoTransport(createDemoApi({ storage: memoryStorage(), now: () => new Date("2026-11-30T15:30:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
});

afterEach(() => {
  disconnect();
  installDemoTransport(null);
});

describe("자리표시자", () => {
  it("아는 값만 바꾸고 모르는 자리표시자는 그대로 둔다", () => {
    expect(renderTemplate("{{date}} {{title}} {{unknown}} {date}", { date: "2026-12-01", title: "T" })).toBe("2026-12-01 T {{unknown}} {date}");
    expect(renderTemplate("", { date: "x" })).toBe("");
  });
});

describe("목록", () => {
  it("기본 템플릿 5개를 최신순(id 내림차순)으로 준다", async () => {
    const items = must(await templateApi.fetchTemplates({ scope: "SYSTEM" }));
    expect(items.map((item) => item.name)).toEqual(["진행 보고서", "주간 보고서", "회의록", "업무일지", "빈 노트"]);
    expect(items.map((item) => item.kind)).toEqual(["PROGRESS_REPORT", "WEEKLY_REPORT", "MEETING", "WORKLOG", "BLANK"]);
  });

  it("범위와 projectId 조합이 맞지 않거나 범위가 없으면 400", async () => {
    expect(failureOf(await apiRequest({ path: "/me/note-templates?scope=PROJECT" }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTemplateScopeInvalid });
    expect(failureOf(await apiRequest({ path: `/me/note-templates?scope=PERSONAL&projectId=${projectNo("p1")}` }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTemplateScopeInvalid });
    expect(failureOf(await apiRequest({ path: "/me/note-templates?scope=OTHER" }))).toMatchObject({ status: 400 });
    expect(failureOf(await apiRequest({ path: "/me/note-templates?scope=PROJECT&projectId=0" }))).toMatchObject({ status: 400 });
  });

  it("볼 수 없는 프로젝트의 템플릿 목록은 404", async () => {
    asUser("u9"); // p3(멤버 전용) 멤버가 아니다
    expect(failureOf(await templateApi.fetchTemplates({ scope: "PROJECT", projectId: projectNo("p3") }))).toMatchObject({ status: 404 });
  });
});

describe("개인 템플릿", () => {
  it("만들고 고치고 지운다. 남의 개인 템플릿은 목록에 없고 읽기·수정·삭제가 404", async () => {
    const created = must(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", kind: "CUSTOM", name: "  주간 회고  ", content: "# {{title}}" }));
    expect(created).toMatchObject({ scope: "PERSONAL", projectId: null, kind: "CUSTOM", name: "주간 회고", content: "# {{title}}" });
    expect(must(await templateApi.fetchTemplates({ scope: "PERSONAL" })).map((item) => item.id)).toEqual([created.id]);

    asUser("u2");
    expect(must(await templateApi.fetchTemplates({ scope: "PERSONAL" }))).toEqual([]);
    expect(failureOf(await apiRequest({ path: `/me/note-templates/${created.id}` }))).toMatchObject({ status: 404, message: DEMO_TEXT.noteTemplateNotFound });
    expect(failureOf(await templateApi.updateTemplate({ templateId: created.id, name: "x", content: "" }))).toMatchObject({ status: 404 });
    expect(failureOf(await templateApi.deleteTemplate({ templateId: created.id }))).toMatchObject({ status: 404 });

    asUser("u1");
    const updated = must(await templateApi.updateTemplate({ templateId: created.id, name: "회고", content: "본문" }));
    expect(updated).toMatchObject({ name: "회고", content: "본문" });
    must(await templateApi.deleteTemplate({ templateId: created.id }));
    expect(must(await templateApi.fetchTemplates({ scope: "PERSONAL" }))).toEqual([]);
  });

  it("이름: 공백만·101자는 400, 100자는 된다. 본문 50,001자는 400", async () => {
    expect(failureOf(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", kind: "CUSTOM", name: "   ", content: "" }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTemplateNameRequired });
    expect(failureOf(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", kind: "CUSTOM", name: "가".repeat(101), content: "" }))).toMatchObject({ status: 400 });
    expect((await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", kind: "CUSTOM", name: "가".repeat(100), content: "" })).ok).toBe(true);
    expect(failureOf(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", kind: "CUSTOM", name: "긴 본문", content: "a".repeat(50_001) }))).toMatchObject({ status: 400 });
  });

  it("종류를 주지 않으면 CUSTOM", async () => {
    const created = await apiRequest<{ kind: string }>({ method: "POST", path: "/me/note-templates", body: { scope: "PERSONAL", name: "기본 종류" } });
    expect(must(created).kind).toBe("CUSTOM");
  });

  it("sourceNoteId: 내 노트 본문을 복사하고(원본은 그대로), 본문과 함께 주거나 남의 노트면 거부", async () => {
    const note = must(await noteApi.createNote({ requestId: "test-request-id", folderId: null, title: "원본", content: "# 원본 본문" }));
    const copied = await apiRequest<{ id: number; content: string }>({ method: "POST", path: "/me/note-templates", body: { scope: "PERSONAL", name: "복사", sourceNoteId: Number(note.id) } });
    expect(must(copied).content).toBe("# 원본 본문");
    expect(must(await noteApi.fetchNote({ noteId: note.id })).markdown).toBe("# 원본 본문");

    const both = await apiRequest({ method: "POST", path: "/me/note-templates", body: { scope: "PERSONAL", name: "둘 다", content: "x", sourceNoteId: Number(note.id) } });
    expect(failureOf(both)).toMatchObject({ status: 400, message: DEMO_TEXT.noteTemplateScopeInvalid });
    asUser("u2");
    const others = await apiRequest({ method: "POST", path: "/me/note-templates", body: { scope: "PERSONAL", name: "남의 것", sourceNoteId: Number(note.id) } });
    expect(failureOf(others)).toMatchObject({ status: 404, message: DEMO_TEXT.noteNotFound });
  });
});

describe("프로젝트·시스템 템플릿 권한", () => {
  it("PM은 만들고 고친다. 멤버는 읽기만 하고 생성·수정·삭제는 403", async () => {
    const p1 = projectNo("p1");
    const created = must(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PROJECT", projectId: p1, kind: "MEETING", name: "스프린트 회의", content: "# {{title}}" }));
    expect(created).toMatchObject({ scope: "PROJECT", projectId: p1 });

    asUser("u2");
    expect(must(await templateApi.fetchTemplates({ scope: "PROJECT", projectId: p1 })).map((item) => item.name)).toEqual(["스프린트 회의"]);
    expect(failureOf(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PROJECT", projectId: p1, kind: "CUSTOM", name: "멤버", content: "" }))).toMatchObject({ status: 403, message: DEMO_TEXT.pmOnly });
    expect(failureOf(await templateApi.updateTemplate({ templateId: created.id, name: "변경", content: "" }))).toMatchObject({ status: 403 });
    expect(failureOf(await templateApi.deleteTemplate({ templateId: created.id }))).toMatchObject({ status: 403 });
  });

  it("볼 수 없게 되면 프로젝트 템플릿은 404, 보이지만 PM이 아닌 프로젝트에 만들면 403", async () => {
    const created = must(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PROJECT", projectId: projectNo("p3"), kind: "CUSTOM", name: "비공개", content: "" }));
    asUser("u9");
    expect(failureOf(await apiRequest({ path: `/me/note-templates/${created.id}` }))).toMatchObject({ status: 404, message: DEMO_TEXT.noteTemplateNotFound });
    asUser("u1");
    expect(failureOf(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PROJECT", projectId: projectNo("p4"), kind: "CUSTOM", name: "남의 프로젝트", content: "" }))).toMatchObject({ status: 403 });
  });

  it("프로젝트 템플릿에 projectId가 없거나 sourceNoteId를 주면 400", async () => {
    expect(failureOf(await apiRequest({ method: "POST", path: "/me/note-templates", body: { scope: "PROJECT", name: "x" } }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTemplateScopeInvalid });
    expect(failureOf(await apiRequest({ method: "POST", path: "/me/note-templates", body: { scope: "PROJECT", projectId: projectNo("p1"), name: "x", sourceNoteId: 1 } }))).toMatchObject({ status: 400 });
  });

  it("시스템 템플릿은 누구나 읽고, 이 경로로 만들기·수정·삭제는 403", async () => {
    const meeting = await systemTemplate("회의록");
    expect(failureOf(await templateApi.updateTemplate({ templateId: meeting.id, name: "x", content: "" }))).toMatchObject({ status: 403, message: DEMO_TEXT.noteTemplateForbidden });
    expect(failureOf(await templateApi.deleteTemplate({ templateId: meeting.id }))).toMatchObject({ status: 403 });
    expect(failureOf(await apiRequest({ method: "POST", path: "/me/note-templates", body: { scope: "SYSTEM", name: "x" } }))).toMatchObject({ status: 403 });
  });
});

describe("기본 양식", () => {
  it("업무일지는 요약 표와 체크리스트, 회의록은 할 일 표, 주간 보고서는 실적·계획·이슈 표로 시작한다", async () => {
    const worklog = await systemTemplate("업무일지");
    expect(worklog.content).toContain("| {{linkedTask}} | {{progress}} | {{duration}} | {{completion}} |");
    expect(worklog.content).toContain("## 오늘 한 일");
    expect(worklog.content).toContain("- [ ] ");
    expect((await systemTemplate("회의록")).content).toContain("| 할 일 | 담당 | 기한 |");
    const weekly = (await systemTemplate("주간 보고서")).content;
    expect(["## 이번 주 실적", "## 다음 주 계획", "## 이슈·리스크"].every((heading) => weekly.includes(heading))).toBe(true);
  });

  it("저장소에 예전 기본 양식이 그대로 있으면 새 양식으로 바꾸고, 관리자가 고친 양식은 그대로 둔다", async () => {
    const storage = memoryStorage();
    const legacyWorklog = ["# {{date}} 업무일지", "", "- 연결 업무(선택): {{linkedTask}}", "- 진척률: {{progress}}", "- 소요 시간: {{duration}}", "- 완료 상태: {{completion}}", "", "## 오늘 한 일", "", "- ", "", "## 이슈·막힘", "", "- "].join("\n");
    const system = (id: number, kind: string, name: string, content: string) => ({ id, scope: "SYSTEM", ownerId: null, projectId: null, kind, name, content, updatedAt: "2026-11-01T00:00:00.000Z" });
    storage.setItem(DEMO_NOTE_TEMPLATE_STORAGE_KEY, JSON.stringify({ nextId: 4, templates: [system(2, "WORKLOG", "업무일지", legacyWorklog), system(3, "MEETING", "회의록", "# 우리 회의 양식")] }));
    installDemoTransport(createDemoApi({ storage, now: () => new Date("2026-11-30T15:30:00Z"), actor: () => ({ userId: 1, name: "김서연" }) }));
    expect((await systemTemplate("업무일지")).content).toContain("| 연결 업무 | 진척률 | 소요 시간 | 완료 상태 |");
    expect((await systemTemplate("회의록")).content).toBe("# 우리 회의 양식");
    expect((await systemTemplate("진행 보고서")).kind).toBe("PROGRESS_REPORT");
  });

  it("종류를 보내지 않고 만든 내 템플릿은 사용자 지정(CUSTOM)이다", async () => {
    expect(must(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", name: "종류 없음", content: "" })).kind).toBe("CUSTOM");
  });
});

describe("미리보기·노트 만들기", () => {
  it("미리보기는 한국 날짜(자정 직후)와 제목을 채운다. 제목이 없으면 템플릿 이름", async () => {
    const meeting = await systemTemplate("회의록");
    const titled = must(await templateApi.previewTemplate({ templateId: meeting.id, title: "주간 회의" }));
    expect(titled).toContain("# 주간 회의");
    expect(titled).toContain("| 2026-12-01 |");
    expect(must(await templateApi.previewTemplate({ templateId: meeting.id }))).toContain("# 회의록");
  });

  it("업무일지: 값이 없으면 400, 값을 채우면 진척률·시간·완료 상태가 들어간다(경계값 0·100·1440)", async () => {
    const worklog = await systemTemplate("업무일지");
    expect(failureOf(await templateApi.previewTemplate({ templateId: worklog.id }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTemplateWorklogRequired });
    const done = must(await templateApi.previewTemplate({ templateId: worklog.id, worklog: { linkedTask: "", progress: 100, durationMinutes: 1440, completed: true } }));
    expect(done).toContain("|  | 100% | 1440분 | 완료 |");
    const zero = must(await templateApi.previewTemplate({ templateId: worklog.id, worklog: { linkedTask: "로그인 API", progress: 0, durationMinutes: 0, completed: false } }));
    expect(zero).toContain("| 로그인 API | 0% | 0분 | 진행 중 |");
    expect(failureOf(await apiRequest({ path: `/me/note-templates/${worklog.id}/preview?progress=101&durationMinutes=0&completed=true` }))).toMatchObject({ status: 400 });
    expect(failureOf(await apiRequest({ path: `/me/note-templates/${worklog.id}/preview?progress=0&durationMinutes=1441&completed=true` }))).toMatchObject({ status: 400 });
  });

  it("노트를 만들면 채운 본문의 복사본이 되고, 템플릿을 고쳐도 노트는 그대로다", async () => {
    const template = must(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", kind: "CUSTOM", name: "일일 메모", content: "# {{title}}\n\n{{date}}" }));
    const note = must(await templateApi.createNoteFromTemplate({ requestId: "test-request-id", templateId: template.id, folderId: null, title: "" }));
    expect(note.title).toBe("일일 메모");
    expect(note.markdown).toBe("# 일일 메모\n\n2026-12-01");
    const { defaultFolderId } = must(await noteApi.fetchFolders());
    expect(note.folderId).toBe(defaultFolderId);

    must(await templateApi.updateTemplate({ templateId: template.id, name: "일일 메모", content: "바뀐 본문" }));
    expect(must(await noteApi.fetchNote({ noteId: note.id })).markdown).toBe("# 일일 메모\n\n2026-12-01");
  });

  it("업무일지 노트는 값이 필요하고, 제목 201자·없는 폴더·남의 템플릿은 거부한다", async () => {
    const worklog = await systemTemplate("업무일지");
    expect(failureOf(await templateApi.createNoteFromTemplate({ requestId: "test-request-id", templateId: worklog.id, folderId: null, title: "" }))).toMatchObject({ status: 400 });
    const fields = { linkedTask: "", progress: 50, durationMinutes: 90, completed: false };
    const note = must(await templateApi.createNoteFromTemplate({ requestId: "test-request-id", templateId: worklog.id, folderId: null, title: "오늘", worklog: fields }));
    expect(note.markdown).toContain("| 90분 |");
    expect(failureOf(await templateApi.createNoteFromTemplate({ requestId: "test-request-id", templateId: worklog.id, folderId: null, title: "가".repeat(201), worklog: fields }))).toMatchObject({ status: 400 });
    expect(failureOf(await templateApi.createNoteFromTemplate({ requestId: "test-request-id", templateId: worklog.id, folderId: "99999", title: "x", worklog: fields }))).toMatchObject({ status: 404 });

    const mine = must(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", kind: "CUSTOM", name: "내 것", content: "" }));
    asUser("u2");
    expect(failureOf(await templateApi.createNoteFromTemplate({ requestId: "test-request-id", templateId: mine.id, folderId: null, title: "" }))).toMatchObject({ status: 404 });
  });
});

describe("시스템 기본 템플릿 관리(관리자 API)", () => {
  it("시스템 관리자는 만들고 고치고 지운다. 만든 템플릿은 모두의 기본 템플릿 목록에 보인다", async () => {
    asUser("u13");
    const created = must(await templateApi.createSystemTemplate({ requestId: "test-request-id", kind: "MEETING", name: "  분기 회의  ", content: "# {{title}}" }));
    expect(created).toMatchObject({ scope: "SYSTEM", kind: "MEETING", name: "분기 회의", projectId: null });
    asUser("u1");
    expect(must(await templateApi.fetchTemplates({ scope: "SYSTEM" }))[0].name).toBe("분기 회의");
    asUser("u13");
    expect(must(await templateApi.updateSystemTemplate({ templateId: created.id, name: "분기 회의록", content: "본문" }))).toMatchObject({ name: "분기 회의록", content: "본문" });
    must(await templateApi.deleteSystemTemplate({ templateId: created.id }));
    expect(must(await templateApi.fetchTemplates({ scope: "SYSTEM" })).map((item) => item.name)).not.toContain("분기 회의록");
  });

  it("진행 보고서는 사용자가 작성하되 기본 양식은 시스템 관리자만 변경한다", async () => {
    const tpl = await systemTemplate("진행 보고서");
    expect(tpl.tags).toEqual(["PROGRESS_REPORT"]);
    expect(tpl.content.split("\n")[0]).toBe("# 진행 보고");
    const levels = (body: string) => body.match(/^#+(?= )/gm);
    expect(levels(tpl.content)).toEqual(levels((await systemTemplate("주간 보고서")).content));
    expect(tpl.content).toContain("## 누적 진행 현황");
    const note = must(await templateApi.createNoteFromTemplate({ requestId: "test-request-id", templateId: tpl.id, folderId: null, title: "진행 상황" }));
    expect(note.tags).toEqual(["PROGRESS_REPORT"]);
    const change = { templateId: tpl.id, name: tpl.name, content: "관리자 양식" };
    expect(failureOf(await templateApi.updateSystemTemplate(change))?.status).toBe(403);
    asUser("u13");
    must(await templateApi.updateSystemTemplate(change));
    expect((await systemTemplate(tpl.name)).content).toBe(change.content);
    must(await templateApi.deleteSystemTemplate({ templateId: tpl.id }));
    expect(must(await templateApi.fetchTemplates({ scope: "SYSTEM" })).some((t) => t.id === tpl.id)).toBe(false);
  });

  it("관리자가 아니면 403, 시스템 템플릿이 아닌 ID는 404, 종류가 없거나 이름이 비면 400", async () => {
    const meeting = await systemTemplate("회의록");
    expect(failureOf(await templateApi.updateSystemTemplate({ templateId: meeting.id, name: "x", content: "" }))).toMatchObject({ status: 403, message: DEMO_TEXT.adminOnly });
    expect(failureOf(await templateApi.createSystemTemplate({ requestId: "test-request-id", kind: "CUSTOM", name: "x", content: "" }))).toMatchObject({ status: 403 });
    const personal = must(await templateApi.createTemplate({ requestId: "test-request-id", scope: "PERSONAL", kind: "CUSTOM", name: "내 것", content: "" }));
    asUser("u13");
    expect(failureOf(await templateApi.deleteSystemTemplate({ templateId: personal.id }))).toMatchObject({ status: 404, message: DEMO_TEXT.noteTemplateNotFound });
    expect(failureOf(await apiRequest({ method: "POST", path: "/admin/note-templates", body: { name: "종류 없음" } }))).toMatchObject({ status: 400 });
    expect(failureOf(await templateApi.createSystemTemplate({ requestId: "test-request-id", kind: "CUSTOM", name: " ", content: "" }))).toMatchObject({ status: 400, message: DEMO_TEXT.noteTemplateNameRequired });
  });
});
