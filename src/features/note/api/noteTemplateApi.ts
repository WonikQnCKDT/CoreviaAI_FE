import { apiRequest, type ApiResult } from "@/shared/api/client";
import { toNote } from "@/features/note/api/noteApi";
import type { Note } from "@/features/note/types";

/**
 * 노트 템플릿 API(FR-PSN-08, SCRUM-194). BE: /api/me/note-templates.
 * - PERSONAL: 본인 것만 보고 고친다. PROJECT: 볼 수 있는 프로젝트면 읽고, PM만 쓴다. SYSTEM: 모두 읽고 이 경로로는 고칠 수 없다.
 * - 템플릿으로 만든 노트는 복사본이다(템플릿을 고쳐도 이미 만든 노트는 그대로다).
 * - 자리표시자({{date}}, {{title}}, 업무일지의 {{linkedTask}} 등)는 서버가 채운다. 화면은 채운 결과(미리보기)만 보여 준다.
 */

export type TemplateScope = "PERSONAL" | "PROJECT" | "SYSTEM";
export type TemplateKind = "CUSTOM" | "BLANK" | "WORKLOG" | "MEETING" | "WEEKLY_REPORT" | "PROGRESS_REPORT";
export type NoteTag = "WORKLOG" | "MEETING" | "WEEKLY_REPORT" | "PROGRESS_REPORT";

export const TEMPLATE_KINDS: readonly TemplateKind[] = ["CUSTOM", "BLANK", "WORKLOG", "MEETING", "WEEKLY_REPORT", "PROGRESS_REPORT"];
const SCOPES: readonly TemplateScope[] = ["PERSONAL", "PROJECT", "SYSTEM"];

/** 서버 검증과 같은 제한 */
export const TEMPLATE_NAME_MAX = 100;
export const TEMPLATE_CONTENT_MAX = 50_000;
export const LINKED_TASK_MAX = 200;
export const PROGRESS_MAX = 100;
export const DURATION_MAX = 1440;
const PAGE_SIZE = 100;
const MAX_PAGES = 10;

export interface NoteTemplate {
  id: string;
  scope: TemplateScope;
  projectId: number | null;
  kind: TemplateKind;
  name: string;
  content: string;
  updatedAt: string;
  tags: NoteTag[];
}

/** 업무일지 템플릿에 채울 값. 진척률·소요 시간·완료 상태는 필수, 연결 업무는 선택 */
export interface WorklogFields {
  linkedTask: string;
  progress: number;
  durationMinutes: number;
  completed: boolean;
}

interface NoteTemplateDto {
  id: number;
  scope: TemplateScope;
  projectId: number | null;
  kind: TemplateKind;
  name: string;
  content: string | null;
  updatedAt: string;
  tags?: NoteTag[];
}

interface CursorPageDto<T> {
  items: T[] | null;
  nextCursor: string | null;
  hasNext: boolean;
}

const enc = (value: string) => encodeURIComponent(value);
const templatePath = (templateId: string) => `/me/note-templates/${enc(templateId)}`;
const isPositive = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0;
const map = <T, R>(result: ApiResult<T>, convert: (data: T) => R): ApiResult<R> => (result.ok === false ? { ok: false, failure: result.failure } : { ok: true, data: convert(result.data) });

/** 모르는 범위·종류는 버린다(null) */
export const toTemplate = (dto: NoteTemplateDto): NoteTemplate | null =>
  dto && isPositive(dto.id) && SCOPES.includes(dto.scope) && TEMPLATE_KINDS.includes(dto.kind)
    ? {
        id: String(dto.id),
        scope: dto.scope,
        projectId: isPositive(dto.projectId) ? dto.projectId : null,
        kind: dto.kind,
        name: typeof dto.name === "string" ? dto.name : "",
        content: typeof dto.content === "string" ? dto.content : "",
        updatedAt: typeof dto.updatedAt === "string" ? dto.updatedAt : "",
        tags: Array.isArray(dto.tags) ? dto.tags.filter((tag): tag is NoteTag => tag === "WORKLOG" || tag === "MEETING" || tag === "WEEKLY_REPORT" || tag === "PROGRESS_REPORT") : [],
      }
    : null;

const invalidResponse = {
  kind: "http",
  status: 500,
  code: null,
  message: null,
} as const;
const one = (result: ApiResult<NoteTemplateDto>): ApiResult<NoteTemplate> => {
  if (result.ok === false) return result;
  const template = toTemplate(result.data);
  return template ? { ok: true, data: template } : { ok: false, failure: invalidResponse };
};

/** 범위별 목록(최신순)을 끝까지 받는다. PROJECT는 projectId가 필요하다 */
export const fetchTemplates = async function ({ scope, projectId, tag, signal }: { scope: TemplateScope; projectId?: number; tag?: NoteTag; signal?: AbortSignal }): Promise<ApiResult<NoteTemplate[]>> {
  const templates: NoteTemplate[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const query = new URLSearchParams({ scope, size: String(PAGE_SIZE) });
    if (scope === "PROJECT" && projectId !== undefined) query.set("projectId", String(projectId));
    if (tag) query.set("tag", tag);
    if (cursor) query.set("cursor", cursor);
    const result: ApiResult<CursorPageDto<NoteTemplateDto>> = await apiRequest<CursorPageDto<NoteTemplateDto>>({ path: `/me/note-templates?${query}`, signal });
    if (result.ok === false) return { ok: false, failure: result.failure };
    templates.push(...(result.data.items ?? []).map(toTemplate).filter((item): item is NoteTemplate => item !== null));
    if (!result.data.hasNext || !result.data.nextCursor) break;
    cursor = result.data.nextCursor;
  }
  return { ok: true, data: templates };
};

export interface TemplateCreateInput {
  scope: "PERSONAL" | "PROJECT";
  projectId?: number;
  /** 보내지 않으면 서버가 CUSTOM(사용자 지정)으로 저장한다. 화면은 종류를 고르게 하지 않는다 */
  kind?: TemplateKind;
  name: string;
  content: string;
  requestId: string;
}

export const createTemplate = async ({ scope, projectId, kind, name, content, requestId }: TemplateCreateInput) =>
  one(
    await apiRequest<NoteTemplateDto>({
      method: "POST",
      path: "/me/note-templates",
      body: {
        requestId,
        scope,
        projectId: scope === "PROJECT" ? (projectId ?? null) : null,
        ...(kind ? { kind } : {}),
        name: name.trim(),
        content,
      },
    }),
  );

export const updateTemplate = async ({ templateId, name, content }: { templateId: string; name: string; content: string }) =>
  one(
    await apiRequest<NoteTemplateDto>({
      method: "PATCH",
      path: templatePath(templateId),
      body: { name: name.trim(), content },
    }),
  );

export const deleteTemplate = async ({ templateId }: { templateId: string }) =>
  map(
    await apiRequest<null>({
      method: "DELETE",
      path: templatePath(templateId),
    }),
    () => null,
  );

const worklogQuery = (query: URLSearchParams, fields: WorklogFields) => {
  if (fields.linkedTask.trim()) query.set("linkedTask", fields.linkedTask.trim());
  query.set("progress", String(fields.progress));
  query.set("durationMinutes", String(fields.durationMinutes));
  query.set("completed", String(fields.completed));
};

/** 자리표시자를 채운 본문. 저장하지 않는다. 업무일지는 worklog 값이 필요하다(없으면 400) */
export const previewTemplate = async function ({ templateId, title, worklog, signal }: { templateId: string; title?: string; worklog?: WorklogFields; signal?: AbortSignal }) {
  const query = new URLSearchParams();
  if (title?.trim()) query.set("title", title.trim());
  if (worklog) worklogQuery(query, worklog);
  const suffix = query.toString() ? `?${query}` : "";
  return map(
    await apiRequest<{ content: string | null }>({
      path: `${templatePath(templateId)}/preview${suffix}`,
      signal,
    }),
    (data) => (typeof data?.content === "string" ? data.content : ""),
  );
};

/** 템플릿으로 새 노트(복사본)를 만든다. 폴더를 주지 않으면 수신함, 제목을 주지 않으면 템플릿 이름 */
export const createNoteFromTemplate = async function ({
  templateId,
  folderId,
  title,
  worklog,
  requestId,
}: {
  templateId: string;
  folderId: string | null;
  title: string;
  worklog?: WorklogFields;
  requestId: string;
}): Promise<ApiResult<Note>> {
  const body: Record<string, unknown> = {
    requestId,
    folderId: folderId === null ? null : Number(folderId),
  };
  if (title.trim()) body.title = title.trim();
  if (worklog)
    body.worklogFields = {
      linkedTask: worklog.linkedTask.trim() || null,
      progress: worklog.progress,
      durationMinutes: worklog.durationMinutes,
      completed: worklog.completed,
    };
  return map(
    await apiRequest<Parameters<typeof toNote>[0]>({
      method: "POST",
      path: `${templatePath(templateId)}/notes`,
      body,
    }),
    toNote,
  );
};

/* ===== 시스템 기본 템플릿 관리(시스템 관리자만. 서버 /api/admin/note-templates) ===== */

/** 서버는 기본 템플릿 종류를 필수로 받는다. 화면은 종류를 고르게 하지 않아 CUSTOM(사용자 지정)으로 보낸다 */
export const createSystemTemplate = async ({ kind = "CUSTOM", name, content, requestId }: { kind?: TemplateKind; name: string; content: string; requestId: string }) =>
  one(await apiRequest<NoteTemplateDto>({ method: "POST", path: "/admin/note-templates", body: { requestId, kind, name: name.trim(), content } }));

export const updateSystemTemplate = async ({ templateId, name, content }: { templateId: string; name: string; content: string }) =>
  one(await apiRequest<NoteTemplateDto>({ method: "PATCH", path: `/admin/note-templates/${enc(templateId)}`, body: { name: name.trim(), content } }));

export const deleteSystemTemplate = async ({ templateId }: { templateId: string }) =>
  map(await apiRequest<null>({ method: "DELETE", path: `/admin/note-templates/${enc(templateId)}` }), () => null);
