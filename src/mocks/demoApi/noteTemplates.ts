import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { descendingPage, fail, isRecord, ok, parsePositiveInt, storedData, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import type { DemoState, Project } from "@/types";
import { hasProjectRole } from "@/utils/permission";

/**
 * 데모 노트 템플릿 API — 서버 /api/me/note-templates(SCRUM-194, FR-PSN-08)와 같은 경로·본문·오류로 답한다.
 * - PERSONAL: 본인 것만(남의 것은 404). PROJECT: 볼 수 있는 프로젝트면 읽고(아니면 404), PM만 쓴다(403). SYSTEM: 모두 읽고 쓰기는 403.
 * - 범위와 projectId·sourceNoteId 조합이 맞지 않으면 400(NOTE_TEMPLATE_SCOPE_INVALID).
 * - 템플릿으로 노트 만들기는 데모 노트 API(POST /me/notes)에 채운 본문을 넘긴다(복사본이라 템플릿을 고쳐도 노트는 그대로).
 * - 시스템 기본 템플릿 관리(/admin/note-templates)는 시스템 관리자만 한다(아니면 403). 시스템 템플릿이 아닌 ID는 404.
 * - 자리표시자 {{이름}}을 값으로 바꾸고, 모르는 자리표시자는 그대로 둔다(서버 NoteTemplateRenderer와 같다).
 */

export const DEMO_NOTE_TEMPLATE_STORAGE_KEY = "coreviaai-demo-api-note-templates-v1";

type Scope = "PERSONAL" | "PROJECT" | "SYSTEM";
type Kind = "CUSTOM" | "BLANK" | "WORKLOG" | "MEETING" | "WEEKLY_REPORT" | "PROGRESS_REPORT";
const SCOPES: readonly Scope[] = ["PERSONAL", "PROJECT", "SYSTEM"];
const KINDS: readonly Kind[] = ["CUSTOM", "BLANK", "WORKLOG", "MEETING", "WEEKLY_REPORT", "PROGRESS_REPORT"];
const NAME_MAX = 100;
const CONTENT_MAX = 50_000;
const TITLE_MAX = 200;
const LINKED_TASK_MAX = 200;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

interface StoredTemplate {
  id: number;
  scope: Scope;
  /** PERSONAL만: 데모 사용자 ID */
  ownerId: string | null;
  /** PROJECT만: 데모 프로젝트 ID */
  projectId: string | null;
  kind: Kind;
  name: string;
  content: string;
  updatedAt: string;
}

interface TemplateData {
  progressSeeded: boolean;
  nextId: number;
  templates: StoredTemplate[];
}

interface Worklog {
  linkedTask: string | null;
  progress: number;
  durationMinutes: number;
  completed: boolean;
}

const SEED_AT = "2026-12-10T00:00:00.000Z";
const NEWLINE = String.fromCharCode(10);
/*
 * 기본 양식(SCRUM-194 후속). 바로 채워 쓰도록 요약 표 → 할 일 체크리스트 → 이슈 순으로 둔다.
 * 업무일지 자리표시자(연결 업무·진척률·소요 시간·완료 상태)는 서버 규칙(NoteTemplateService)과 같다.
 * 서버 기본 템플릿 본문은 DB(마이그레이션)에 있어 서버 쪽은 별도로 반영한다.
 */
const WORKLOG_CONTENT = [
  "# {{date}} 업무일지",
  "",
  "| 연결 업무 | 진척률 | 소요 시간 | 완료 상태 |",
  "| --- | --- | --- | --- |",
  "| {{linkedTask}} | {{progress}} | {{duration}} | {{completion}} |",
  "",
  "## 오늘 한 일",
  "",
  "- [ ] ",
  "",
  "## 내일 할 일",
  "",
  "- [ ] ",
  "",
  "## 이슈·도움 필요",
  "",
  "- ",
].join(NEWLINE);
const MEETING_CONTENT = [
  "# {{title}}",
  "",
  "| 일시 | 장소 | 진행 | 기록 |",
  "| --- | --- | --- | --- |",
  "| {{date}} |  |  |  |",
  "",
  "**참석자**: ",
  "",
  "## 안건",
  "",
  "1. ",
  "",
  "## 논의 내용",
  "",
  "- ",
  "",
  "## 결정 사항",
  "",
  "- ",
  "",
  "## 할 일",
  "",
  "| 할 일 | 담당 | 기한 |",
  "| --- | --- | --- |",
  "|  |  |  |",
  "",
  "## 다음 회의",
  "",
  "- 일시: ",
  "- 안건: ",
].join(NEWLINE);
const WEEKLY_CONTENT = [
  "# 주간 보고 ({{date}})",
  "",
  "## 이번 주 요약",
  "",
  "- ",
  "",
  "## 이번 주 실적",
  "",
  "| 업무 | 진척률 | 상태 | 비고 |",
  "| --- | --- | --- | --- |",
  "|  |  |  |  |",
  "",
  "## 다음 주 계획",
  "",
  "| 업무 | 목표 | 기한 |",
  "| --- | --- | --- |",
  "|  |  |  |",
  "",
  "## 이슈·리스크",
  "",
  "| 내용 | 영향 | 대응 |",
  "| --- | --- | --- |",
  "|  |  |  |",
  "",
  "## 도움 필요",
  "",
  "- ",
].join(NEWLINE);

/** 예전 기본 양식(서버 V52·V59와 같은 본문). 데모 저장소에 이 본문이 그대로 남아 있으면 새 양식으로 바꾼다(고친 양식은 그대로 둔다) */
const LEGACY_CONTENT: Record<string, string> = {
  [["# {{date}} 업무일지", "", "- 연결 업무(선택): {{linkedTask}}", "- 진척률: {{progress}}", "- 소요 시간: {{duration}}", "- 완료 상태: {{completion}}", "", "## 오늘 한 일", "", "- ", "", "## 이슈·막힘", "", "- "].join(NEWLINE)]:
    WORKLOG_CONTENT,
  [["# {{title}}", "", "- 일시: {{date}}", "- 참석자:", "", "## 안건", "", "## 결정 사항", "", "## 액션 아이템", "", "- "].join(NEWLINE)]: MEETING_CONTENT,
  [["# 주간 보고 ({{date}})", "", "## 금주 실적", "", "## 차주 계획", "", "## 이슈·리스크", "", ""].join(NEWLINE)]: WEEKLY_CONTENT,
};

const PROGRESS_CONTENT = [
  "# 진행 보고",
  "",
  "| 프로젝트명 | 보고 기간 | 작성자 |",
  "| --- | --- | --- |",
  "|  |  |  |",
  "",
  "## 누적 진행 현황",
  "",
  "-",
  "",
  "## 누적 실적",
  "",
  "| 업무 | 진척률 | 상태 | 비고 |",
  "| --- | --- | --- | --- |",
  "|  |  |  |  |",
  "",
  "## 향후 계획",
  "",
  "| 업무 | 목표 | 기한 |",
  "| --- | --- | --- |",
  "|  |  |  |",
  "",
  "## 이슈·리스크",
  "",
  "| 내용 | 영향 | 대응 |",
  "| --- | --- | --- |",
  "|  |  |  |",
  "",
  "## 도움 필요",
  "",
  "-",
].join(NEWLINE);

const LEGACY_PROGRESS_CONTENT = PROGRESS_CONTENT.replace(/^#/gm, "##");

const progressTemplate = (id: number): StoredTemplate => ({
  id,
  scope: "SYSTEM",
  ownerId: null,
  projectId: null,
  kind: "PROGRESS_REPORT",
  name: "진행 보고서",
  content: PROGRESS_CONTENT,
  updatedAt: SEED_AT,
});

/** 시스템 기본 템플릿(V104 포함) */
const seed = (): TemplateData => ({
  progressSeeded: true,
  nextId: 6,
  templates: [
    {
      id: 1,
      scope: "SYSTEM",
      ownerId: null,
      projectId: null,
      kind: "BLANK",
      name: "빈 노트",
      content: "",
      updatedAt: SEED_AT,
    },
    {
      id: 2,
      scope: "SYSTEM",
      ownerId: null,
      projectId: null,
      kind: "WORKLOG",
      name: "업무일지",
      content: WORKLOG_CONTENT,
      updatedAt: SEED_AT,
    },
    {
      id: 3,
      scope: "SYSTEM",
      ownerId: null,
      projectId: null,
      kind: "MEETING",
      name: "회의록",
      content: MEETING_CONTENT,
      updatedAt: SEED_AT,
    },
    {
      id: 4,
      scope: "SYSTEM",
      ownerId: null,
      projectId: null,
      kind: "WEEKLY_REPORT",
      name: "주간 보고서",
      content: WEEKLY_CONTENT,
      updatedAt: SEED_AT,
    },
    progressTemplate(5),
  ],
});

const isStored = (value: unknown): value is StoredTemplate =>
  isRecord(value) &&
  typeof value.id === "number" &&
  SCOPES.includes(value.scope as Scope) &&
  KINDS.includes(value.kind as Kind) &&
  typeof value.name === "string" &&
  typeof value.content === "string" &&
  typeof value.updatedAt === "string" &&
  (value.ownerId === null || typeof value.ownerId === "string") &&
  (value.projectId === null || typeof value.projectId === "string");

const upgradeLegacy = (template: StoredTemplate): StoredTemplate => {
  if (template.scope !== "SYSTEM") return template;
  if (template.kind === "PROGRESS_REPORT" && template.updatedAt === SEED_AT && template.content === LEGACY_PROGRESS_CONTENT) {
    return { ...template, content: PROGRESS_CONTENT };
  }
  return Object.hasOwn(LEGACY_CONTENT, template.content) ? { ...template, content: LEGACY_CONTENT[template.content] } : template;
};

const parseData = (raw: unknown): TemplateData | null => {
  if (!isRecord(raw) || typeof raw.nextId !== "number" || !Array.isArray(raw.templates) || !raw.templates.every(isStored)) return null;
  const templates = raw.templates.map(upgradeLegacy);
  let nextId = templates.reduce((next, t) => Math.max(next, t.id + 1), raw.nextId);
  // 관리자 변경 및 삭제 내역과 기존 사용자 ID를 보존한다.
  if (raw.progressSeeded !== true && !templates.some((t) => t.scope === "SYSTEM" && t.kind === "PROGRESS_REPORT")) {
    templates.push(progressTemplate(nextId++));
  }
  return { nextId, templates, progressSeeded: true };
};

/** {{이름}}을 값으로 바꾼다. 값이 없는 자리표시자는 그대로 둔다 */
export const renderTemplate = (content: string, values: Record<string, string>) => content.replace(/\{\{(\w+)\}\}/g, (whole, key: string) => (Object.hasOwn(values, key) ? values[key] : whole));

const intInRange = (value: unknown, max: number) => (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max ? value : null);

export const createNoteTemplateHandler = function (context: DemoContext, notes: DemoHandler): DemoHandler {
  const store = storedData<TemplateData>(context.storage, DEMO_NOTE_TEMPLATE_STORAGE_KEY, parseData, seed);
  const save = (data: TemplateData, success: DemoResult) => (store.write(data) ? success : fail(500, DEMO_TEXT.storageFailed));
  const kstDate = () => new Date(context.now().getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);

  const dto = (template: StoredTemplate) => ({
    id: template.id,
    scope: template.scope,
    projectId: template.projectId === null ? null : toDemoNumber("project", template.projectId),
    kind: template.kind,
    tags: template.kind === "PROGRESS_REPORT" ? ["PROGRESS_REPORT"] : [],
    name: template.name,
    content: template.content,
    updatedAt: template.updatedAt,
  });

  const projectOf = (demo: DemoState, raw: number) => {
    const id = fromDemoNumber("project", raw);
    return demo.projects.find((project) => project.id === id) ?? null;
  };
  const visible = (demo: DemoState, project: Project | null, me: string): project is Project => Boolean(project && canSeeDemoProject(context, demo, project, me));
  const isPm = (project: Project, me: string) => project.pmId === me || hasProjectRole(project, me, ["pm"]);

  /** 볼 수 없는 템플릿은 존재를 드러내지 않는다(404) */
  const canRead = (demo: DemoState, template: StoredTemplate, me: string) => {
    if (template.scope === "PERSONAL") return template.ownerId === me;
    if (template.scope === "PROJECT") return visible(demo, demo.projects.find((project) => project.id === template.projectId) ?? null, me);
    return true;
  };
  /** 쓰기: 개인은 소유자, 프로젝트는 PM, 시스템은 항상 403 */
  const writeCheck = (demo: DemoState, template: StoredTemplate, me: string): DemoResult | null => {
    if (template.scope === "SYSTEM") return fail(403, DEMO_TEXT.noteTemplateForbidden);
    if (template.scope === "PROJECT") {
      const project = demo.projects.find((item) => item.id === template.projectId);
      if (!project || !isPm(project, me)) return fail(403, DEMO_TEXT.pmOnly);
    }
    return null;
  };

  const nameOf = (raw: unknown) => {
    const name = typeof raw === "string" ? raw.trim() : "";
    return name && name.length <= NAME_MAX ? name : null;
  };

  /** 업무일지 값. 진척률·소요 시간·완료 상태가 모두 있어야 한다 */
  const worklogValues = (worklog: Worklog | null): Record<string, string> | null =>
    worklog === null
      ? null
      : {
          linkedTask: worklog.linkedTask ?? "",
          progress: `${worklog.progress}%`,
          duration: `${worklog.durationMinutes}분`,
          completion: worklog.completed ? "완료" : "진행 중",
        };

  const render = (template: StoredTemplate, title: string, worklog: Worklog | null): DemoResult | string => {
    const values: Record<string, string> = { date: kstDate(), title };
    if (template.kind === "WORKLOG") {
      const extra = worklogValues(worklog);
      if (!extra) return fail(400, DEMO_TEXT.noteTemplateWorklogRequired);
      Object.assign(values, extra);
    }
    return renderTemplate(template.content, values);
  };

  /* ----- 목록·생성 ----- */
  const list = (demo: DemoState, me: string, query: URLSearchParams): DemoResult => {
    const scope = SCOPES.find((item) => item === query.get("scope"));
    if (!scope) return fail(400, DEMO_TEXT.invalidRequest);
    const projectRaw = query.get("projectId");
    const projectNumber = projectRaw === null ? null : parsePositiveInt(projectRaw);
    if (projectRaw !== null && projectNumber === null) return fail(400, DEMO_TEXT.invalidRequest);
    if ((scope === "PROJECT") !== (projectNumber !== null)) return fail(400, DEMO_TEXT.noteTemplateScopeInvalid);
    let project: Project | null = null;
    if (projectNumber !== null) {
      project = projectOf(demo, projectNumber);
      if (!visible(demo, project, me)) return fail(404, DEMO_TEXT.projectNotFound);
    }
    const items = store
      .read()
      .templates.filter((template) => template.scope === scope && (scope !== "PERSONAL" || template.ownerId === me) && (scope !== "PROJECT" || template.projectId === project?.id))
      .map(dto);
    const pageResult = descendingPage(items, query);
    return pageResult ? ok(pageResult) : fail(400, DEMO_TEXT.invalidRequest);
  };

  const create = (demo: DemoState, me: string, body: Record<string, unknown> | null): DemoResult => {
    const scope = SCOPES.find((item) => item === body?.scope);
    if (!scope) return fail(400, DEMO_TEXT.invalidRequest);
    const kindRaw = body?.kind ?? null;
    const kind = kindRaw === null ? "CUSTOM" : KINDS.find((item) => item === kindRaw);
    if (!kind) return fail(400, DEMO_TEXT.invalidRequest);
    const contentRaw = body?.content ?? null;
    if (contentRaw !== null && (typeof contentRaw !== "string" || contentRaw.length > CONTENT_MAX)) return fail(400, DEMO_TEXT.invalidRequest);
    const name = nameOf(body?.name);
    if (!name) return fail(400, DEMO_TEXT.noteTemplateNameRequired);
    const projectRaw = body?.projectId ?? null;
    const sourceRaw = body?.sourceNoteId ?? null;
    if (scope === "SYSTEM") return fail(403, DEMO_TEXT.noteTemplateForbidden);
    let content = typeof contentRaw === "string" ? contentRaw : "";
    let projectId: string | null = null;
    if (scope === "PERSONAL") {
      if (projectRaw !== null) return fail(400, DEMO_TEXT.noteTemplateScopeInvalid);
      if (sourceRaw !== null) {
        if (contentRaw !== null) return fail(400, DEMO_TEXT.noteTemplateScopeInvalid);
        if (typeof sourceRaw !== "number" || !Number.isInteger(sourceRaw) || sourceRaw < 1) return fail(400, DEMO_TEXT.invalidRequest);
        // 원본 노트는 데모 노트 API로 읽는다(본인 노트가 아니면 404). 원본은 바뀌지 않는다
        const source = notes({
          method: "GET",
          url: new URL(`/me/notes/${sourceRaw}`, "http://demo.invalid"),
          body: null,
          form: null,
        });
        if (!source || source.ok === false) return source ?? fail(404, DEMO_TEXT.noteNotFound);
        const copied = isRecord(source.data) && typeof source.data.content === "string" ? source.data.content : "";
        content = copied;
      }
    } else {
      if (typeof projectRaw !== "number" || sourceRaw !== null) return fail(400, DEMO_TEXT.noteTemplateScopeInvalid);
      const project = projectOf(demo, projectRaw);
      if (!visible(demo, project, me)) return fail(404, DEMO_TEXT.projectNotFound);
      if (!isPm(project, me)) return fail(403, DEMO_TEXT.pmOnly);
      projectId = project.id;
    }
    const data = store.read();
    const created: StoredTemplate = {
      id: data.nextId,
      scope,
      ownerId: scope === "PERSONAL" ? me : null,
      projectId,
      kind,
      name,
      content,
      updatedAt: context.now().toISOString(),
    };
    return save({ ...data, nextId: data.nextId + 1, templates: [...data.templates, created] }, ok(dto(created)));
  };

  /* ----- 템플릿 하나 ----- */
  const one = (demo: DemoState, me: string, method: string, rawId: string, action: string | undefined, query: URLSearchParams, body: Record<string, unknown> | null): DemoResult => {
    const id = parsePositiveInt(rawId);
    const data = store.read();
    const template = data.templates.find((item) => item.id === id);
    if (!template || !canRead(demo, template, me)) return fail(404, DEMO_TEXT.noteTemplateNotFound);

    if (action === "preview") {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      const numberParam = (key: string, max: number): number | null | undefined => {
        const raw = query.get(key);
        if (raw === null) return undefined;
        return /^\d{1,5}$/.test(raw) && Number(raw) <= max ? Number(raw) : null;
      };
      const progress = numberParam("progress", 100);
      const durationMinutes = numberParam("durationMinutes", 1440);
      const completedRaw = query.get("completed");
      if (progress === null || durationMinutes === null || (completedRaw !== null && completedRaw !== "true" && completedRaw !== "false")) return fail(400, DEMO_TEXT.invalidRequest);
      const worklog =
        progress !== undefined && durationMinutes !== undefined && completedRaw !== null
          ? {
              linkedTask: query.get("linkedTask"),
              progress,
              durationMinutes,
              completed: completedRaw === "true",
            }
          : null;
      const rendered = render(template, query.get("title") ?? template.name, worklog);
      return typeof rendered === "string" ? ok({ content: rendered }) : rendered;
    }

    if (action === "notes") {
      if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
      const titleRaw = body?.title ?? null;
      if (titleRaw !== null && (typeof titleRaw !== "string" || titleRaw.length > TITLE_MAX)) return fail(400, DEMO_TEXT.invalidRequest);
      let worklog: Worklog | null = null;
      const fields = body?.worklogFields ?? null;
      if (fields !== null) {
        if (!isRecord(fields)) return fail(400, DEMO_TEXT.invalidRequest);
        const linkedTask = fields.linkedTask ?? null;
        if (linkedTask !== null && (typeof linkedTask !== "string" || linkedTask.length > LINKED_TASK_MAX)) return fail(400, DEMO_TEXT.invalidRequest);
        const progress = fields.progress ?? null;
        const durationMinutes = fields.durationMinutes ?? null;
        const completed = fields.completed ?? null;
        if (
          (progress !== null && intInRange(progress, 100) === null) ||
          (durationMinutes !== null && intInRange(durationMinutes, 1440) === null) ||
          (completed !== null && typeof completed !== "boolean")
        )
          return fail(400, DEMO_TEXT.invalidRequest);
        if (progress !== null && durationMinutes !== null && completed !== null)
          worklog = {
            linkedTask: linkedTask as string | null,
            progress: progress as number,
            durationMinutes: durationMinutes as number,
            completed: completed as boolean,
          };
      }
      const title = (titleRaw as string | null) ?? template.name;
      const rendered = render(template, title, worklog);
      if (typeof rendered !== "string") return rendered;
      // 노트 생성 규칙(제목·본문 길이·폴더·수신함)은 데모 노트 API가 서버와 같게 검사한다
      return (
        notes({
          method: "POST",
          url: new URL("/me/notes", "http://demo.invalid"),
          body: { folderId: body?.folderId ?? null, title, content: rendered, tags: dto(template).tags },
          form: null,
        }) ?? fail(500, DEMO_TEXT.storageFailed)
      );
    }

    if (action !== undefined) return fail(404, DEMO_TEXT.notFound);
    if (method === "GET") return ok(dto(template));
    if (method !== "PATCH" && method !== "DELETE") return fail(404, DEMO_TEXT.notFound);
    const denied = writeCheck(demo, template, me);
    if (denied) return denied;
    if (method === "DELETE")
      return save(
        {
          ...data,
          templates: data.templates.filter((item) => item.id !== template.id),
        },
        ok(null),
      );
    const nameRaw = body?.name ?? null;
    const name = nameRaw === null ? template.name : nameOf(nameRaw);
    if (!name) return fail(400, DEMO_TEXT.noteTemplateNameRequired);
    const contentRaw = body?.content ?? null;
    if (contentRaw !== null && (typeof contentRaw !== "string" || contentRaw.length > CONTENT_MAX)) return fail(400, DEMO_TEXT.invalidRequest);
    const updated: StoredTemplate = {
      ...template,
      name,
      content: (contentRaw as string | null) ?? template.content,
      updatedAt: context.now().toISOString(),
    };
    return save(
      {
        ...data,
        templates: data.templates.map((item) => (item.id === template.id ? updated : item)),
      },
      ok(dto(updated)),
    );
  };

  /* ----- 시스템 기본 템플릿 관리(관리자 API) ----- */
  const admin = (demo: DemoState, me: string, method: string, rawId: string | undefined, body: Record<string, unknown> | null): DemoResult => {
    if (demo.users.find((user) => user.id === me)?.systemRole !== "admin") return fail(403, DEMO_TEXT.adminOnly);
    const data = store.read();
    const contentRaw = body?.content ?? null;
    if (contentRaw !== null && (typeof contentRaw !== "string" || contentRaw.length > CONTENT_MAX)) return fail(400, DEMO_TEXT.invalidRequest);
    if (rawId === undefined) {
      if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
      const kind = KINDS.find((item) => item === body?.kind);
      if (!kind) return fail(400, DEMO_TEXT.invalidRequest);
      const name = nameOf(body?.name);
      if (!name) return fail(400, DEMO_TEXT.noteTemplateNameRequired);
      const created: StoredTemplate = { id: data.nextId, scope: "SYSTEM", ownerId: null, projectId: null, kind, name, content: (contentRaw as string | null) ?? "", updatedAt: context.now().toISOString() };
      return save({ ...data, nextId: data.nextId + 1, templates: [...data.templates, created] }, ok(dto(created)));
    }
    const id = parsePositiveInt(rawId);
    const template = data.templates.find((item) => item.id === id && item.scope === "SYSTEM");
    if (!template) return fail(404, DEMO_TEXT.noteTemplateNotFound);
    if (method === "DELETE") return save({ ...data, templates: data.templates.filter((item) => item.id !== template.id) }, ok(null));
    if (method !== "PATCH") return fail(404, DEMO_TEXT.notFound);
    const nameRaw = body?.name ?? null;
    const name = nameRaw === null ? template.name : nameOf(nameRaw);
    if (!name) return fail(400, DEMO_TEXT.noteTemplateNameRequired);
    const updated: StoredTemplate = { ...template, name, content: (contentRaw as string | null) ?? template.content, updatedAt: context.now().toISOString() };
    return save({ ...data, templates: data.templates.map((item) => (item.id === template.id ? updated : item)) }, ok(dto(updated)));
  };

  return ({ method, url, body }) => {
    const path = url.pathname;
    const adminMatch = /^\/admin\/note-templates(?:\/([^/]+))?$/.exec(path);
    if (!adminMatch && path !== "/me/note-templates" && !path.startsWith("/me/note-templates/")) return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const demo = bridge.read();
    const me = demo.currentUserId;
    if (adminMatch) return admin(demo, me, method, adminMatch[1], body);
    if (path === "/me/note-templates") {
      if (method === "GET") return list(demo, me, url.searchParams);
      if (method === "POST") return create(demo, me, body);
      return fail(404, DEMO_TEXT.notFound);
    }
    const match = /^\/me\/note-templates\/([^/]+)(?:\/(preview|notes))?$/.exec(path);
    return match ? one(demo, me, method, match[1], match[2], url.searchParams, body) : fail(404, DEMO_TEXT.notFound);
  };
};
