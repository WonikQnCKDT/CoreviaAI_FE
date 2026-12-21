import type { ApiResult, DemoTransport, RequestOptions } from "@/shared/api/client";
import { createAssistantHandler } from "@/mocks/demoApi/assistant";
import { createAuthHandler, demoAuthStore, demoSessionUser } from "@/mocks/demoApi/auth";
import { createCodeHandler } from "@/mocks/demoApi/codes";
import { createDirectoryHandler, demoDirectorySeed } from "@/mocks/demoApi/directory";
import { createErrorLogHandler } from "@/mocks/demoApi/errorLogs";
import type { DemoFileCopySources } from "@/mocks/demoApi/fileCopies";
import { createFileHandler } from "@/mocks/demoApi/files";
import { createPersonalFileHandler } from "@/mocks/demoApi/personalFiles";
import { fail, isRecord, type DemoAsyncHandler, type DemoContext, type DemoHandler, type DemoRequest, type DemoResult } from "@/mocks/demoApi/http";
import { createLabelHandler } from "@/mocks/demoApi/labels";
import { createAiGovernanceHandler, createMeetingHandler } from "@/mocks/demoApi/meetings";
import { createEffortPreviewHandler } from "@/mocks/demoApi/effortHours";
import { createMenuHandler } from "@/mocks/demoApi/menus";
import { createMyworkHandler } from "@/mocks/demoApi/mywork";
import { createKnowledgeHubHandler } from "@/mocks/demoApi/knowledgeHub";
import { createNoteHandler } from "@/mocks/demoApi/notes";
import { createNoteReportHandler } from "@/mocks/demoApi/noteReports";
import { createNoteTemplateHandler } from "@/mocks/demoApi/noteTemplates";
import { createProjectCalendarHandler } from "@/mocks/demoApi/projectCalendar";
import { createProjectListHandler } from "@/mocks/demoApi/projectLists";
import { createProjectNoteHandler } from "@/mocks/demoApi/projectNotes";
import { createProjectSettingsHandler } from "@/mocks/demoApi/projectSettings";
import { createProjectWorkHandler } from "@/mocks/demoApi/projects";
import { createRiskHandler } from "@/mocks/demoApi/risk";
import { createRiskScoreHandler } from "@/mocks/demoApi/riskScore";
import { createTemplateHandler } from "@/mocks/demoApi/templates";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { TODAY } from "@/utils/date";
import { browserDemoFileStorage, memoryDemoFileStorage, type DemoFileStorage } from "@/shared/demo/demoFileStorage";
import { resetDemoStorageIfSeedChanged } from "@/mocks/demoApi/seedReset";

/**
 * 데모 API. 데모 모드에서 apiRequest 대신 요청을 받아, 실제 API와 같은 경로·본문·응답 모양으로 답한다.
 * 그래서 시스템 관리·내 업무·알림 화면은 api 모드와 같은 화면(Server*)을 백엔드 없이 그대로 쓴다.
 * 맡지 않은 경로는 서버로 보내지 않고 404로 답한다(데모 모드에서 외부 요청이 나가지 않게).
 */
export const createDemoApi = function (base: DemoContext, fileContents: DemoFileStorage = memoryDemoFileStorage()): DemoTransport {
  // 데모 로그인 세션이 있으면 그 사용자가 요청자다(이력의 작업자 등). 세션이 없으면(테스트 등) 받은 actor를 쓴다
  const context: DemoContext = {
    ...base,
    actor: () => {
      const user = demoSessionUser(base);
      return user ? { userId: user.id, name: user.name } : base.actor();
    },
  };
  /** 관리자 API(/admin/**)는 시스템 관리자만(로그인 세션이 있을 때 판정) */
  const adminGate: DemoHandler = ({ url }) => {
    if (!url.pathname.startsWith("/admin/")) return null;
    if (demoAuthStore(base).read().sessionUserId === null) return null;
    const user = demoSessionUser(base);
    if (!user) return fail(401, DEMO_TEXT.unauthorized);
    return user.systemRole === "SYSTEM_ADMIN" ? null : fail(403, DEMO_TEXT.adminOnly);
  };
  const notes = createNoteHandler(context);
  // 파일 복사(SCRUM-209)는 프로젝트 파일과 내 파일 사이를 오가므로 두 핸들러가 원본 읽기를 서로 빌려 쓴다
  const fileCopySources: DemoFileCopySources = {};
  const handlers: DemoAsyncHandler[] = [
    createAuthHandler(context),
    adminGate,
    createLabelHandler(context),
    createMenuHandler(context),
    createCodeHandler(context),
    createTemplateHandler(context),
    createErrorLogHandler(),
    createDirectoryHandler(context),
    // 파일 메뉴(/me/files, /me/file-projects). 다른 /me 처리보다 먼저 둔다
    createPersonalFileHandler(context, fileContents, fileCopySources),
    createMyworkHandler(context),
    // 템플릿 경로(/me/note-templates)도 /me/note로 시작하므로 노트 API보다 먼저 둔다
    createNoteTemplateHandler(context, notes),
    createKnowledgeHubHandler(context),
    notes,
    createProjectNoteHandler(context),
    createProjectSettingsHandler(context),
    createProjectCalendarHandler(context),
    createProjectListHandler(context),
    createProjectWorkHandler(context),
    createMeetingHandler(context),
    createFileHandler(context, fileContents, fileCopySources),
    createRiskHandler(context),
    createRiskScoreHandler(context),
    // 보고서는 노트·리스크 데모 API를 불러 초안·PDF를 만든다(각 API의 권한 판정을 그대로 따른다)
    createNoteReportHandler(context, (request) => dispatch(request)),
    createAiGovernanceHandler(),
    createEffortPreviewHandler(),
    // AI 도우미는 다른 데모 API를 불러 자료를 찾는다(각 API의 권한 판정을 그대로 따른다). 데모 날짜 기준은 다른 데모 화면과 같은 TODAY
    createAssistantHandler((path) => dispatch({ method: "GET", url: new URL(path, "http://demo.invalid"), body: null, form: null }), () => TODAY),
  ];
  const dispatch = async (request: DemoRequest): Promise<DemoResult> => {
    for (const handler of handlers) {
      const result = handler(request);
      if (result) return await result;
    }
    return fail(404, DEMO_TEXT.unsupported);
  };
  return async function <T>({ method = "GET", path, body, signal }: RequestOptions): Promise<ApiResult<T>> {
    await Promise.resolve();
    if (signal?.aborted) return { ok: false, failure: { kind: "aborted" } };
    const form = body instanceof FormData ? body : null;
    return (await dispatch({ method, url: new URL(path, "http://demo.invalid"), body: !form && isRecord(body) ? body : null, form })) as ApiResult<T>;
  };
};

/** 브라우저용 데모 API. 저장은 localStorage(올린 파일 내용만 IndexedDB), 이력의 작업자는 데모 시스템 관리자 */
export const createBrowserDemoApi = function (): DemoTransport {
  // 데모 기준일이 바뀌었으면 예전 기준일의 저장 데이터를 먼저 지운다(화면·데모 API가 읽기 전)
  if (typeof window !== "undefined") resetDemoStorageIfSeedChanged(window.localStorage);
  const admin = demoDirectorySeed().users.find((user) => user.systemRole === "SYSTEM_ADMIN");
  const context: DemoContext = {
    // 저장소 접근이 막힌 브라우저에서도 멈추지 않게, 접근은 각 데모 서버의 예외 처리 안에서 한다.
    storage: {
      getItem: (key) => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
      removeItem: (key) => window.localStorage.removeItem(key),
    },
    now: () => new Date(),
    actor: () => ({ userId: admin?.id ?? null, name: admin?.name ?? null }),
  };
  return createDemoApi(context, browserDemoFileStorage);
};
