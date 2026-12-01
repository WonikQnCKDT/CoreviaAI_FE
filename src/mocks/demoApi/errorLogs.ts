import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { descendingPage, fail, ok, parsePositiveInt, type DemoHandler } from "@/mocks/demoApi/http";

/**
 * 데모 에러 로그 API (Confluence 02-5). append-only라 조회만 있고 저장하지 않는다.
 * 필터: from 포함·to 제외(UTC ISO), errorType 정확히 일치, apiPath 앞부분 일치(대소문자 구분). 메시지는 서버가 마스킹한 모양으로 둔다.
 * 검증: from·to 형식 오류와 errorType 200자·apiPath 300자 초과는 400, from ≥ to는 400 INVALID_PERIOD, id가 양의 정수가 아니면 400.
 */
interface ErrorLogSeed {
  errorType: string;
  httpMethod: string;
  apiPath: string;
  message: string;
  frame: string;
}

const KINDS: ErrorLogSeed[] = [
  {
    errorType: "java.lang.NullPointerException",
    httpMethod: "GET",
    apiPath: "/api/projects/12/wbs",
    message: 'Cannot invoke "Phase.getId()" because "task.phase" is null',
    frame: "com.corevia.wbs.service.WbsQueryService.toTree(WbsQueryService.java:142)",
  },
  {
    errorType: "org.springframework.dao.DataIntegrityViolationException",
    httpMethod: "POST",
    apiPath: "/api/projects",
    message: "could not execute statement; constraint [uk_projects_code]",
    frame: "com.corevia.project.service.ProjectCommandService.create(ProjectCommandService.java:88)",
  },
  {
    errorType: "java.net.SocketTimeoutException",
    httpMethod: "POST",
    apiPath: "/api/projects/7/wbs/ai-drafts",
    message: "Read timed out (ai-gateway, 60000ms)",
    frame: "com.corevia.ai.client.AiGatewayClient.requestDraft(AiGatewayClient.java:61)",
  },
  {
    errorType: "java.lang.IllegalStateException",
    httpMethod: "PATCH",
    apiPath: "/api/tasks/88",
    message: "Unexpected task state for user=**** (version mismatch not mapped)",
    frame: "com.corevia.task.service.TaskCommandService.changeStatus(TaskCommandService.java:203)",
  },
  {
    errorType: "org.springframework.mail.MailSendException",
    httpMethod: "POST",
    apiPath: "/api/admin/users/21/password-reset",
    message: "Mail server connection failed; recipient=****@****",
    frame: "com.corevia.notification.MailNotifier.send(MailNotifier.java:47)",
  },
];

const MAX_ERROR_TYPE = 200;
const MAX_API_PATH = 300;

const BASE_TIME = Date.parse("2026-11-29T23:30:00Z");
const COUNT = 30;

/** id가 클수록 최근. 시각은 고정값이라 실행할 때마다 같다 */
export const demoErrorLogs = Array.from({ length: COUNT }, (_, index) => {
  const id = index + 1;
  const kind = KINDS[index % KINDS.length];
  return {
    id,
    occurredAt: new Date(BASE_TIME - (COUNT - id) * 97 * 60_000).toISOString(),
    httpMethod: kind.httpMethod,
    apiPath: kind.apiPath,
    userId: index % 4 === 0 ? null : (index % 12) + 1,
    errorType: kind.errorType,
    message: kind.message,
    stackTrace: `${kind.errorType}: ${kind.message}\n\tat ${kind.frame}\n\tat org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:885)`,
  };
});

const parseInstant = (value: string | null): number | null | undefined => {
  if (value === null) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
};

export const createErrorLogHandler = (): DemoHandler => ({ method, url }) => {
  if (url.pathname === "/admin/error-logs") {
    if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
    const query = url.searchParams;
    const from = parseInstant(query.get("from"));
    const to = parseInstant(query.get("to"));
    if (from === null || to === null) return fail(400, DEMO_TEXT.invalidRequest);
    if (from !== undefined && to !== undefined && from >= to) return fail(400, DEMO_TEXT.invalidPeriod);
    const errorType = query.get("errorType");
    const apiPath = query.get("apiPath");
    if ((errorType?.length ?? 0) > MAX_ERROR_TYPE || (apiPath?.length ?? 0) > MAX_API_PATH) return fail(400, DEMO_TEXT.invalidRequest);
    const items = demoErrorLogs
      .filter((log) => (from === undefined || Date.parse(log.occurredAt) >= from) && (to === undefined || Date.parse(log.occurredAt) < to))
      .filter((log) => !errorType || log.errorType === errorType)
      .filter((log) => !apiPath || log.apiPath.startsWith(apiPath))
      .map(({ stackTrace: _stackTrace, ...log }) => log);
    const result = descendingPage(items, query);
    return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
  }
  const match = /^\/admin\/error-logs\/([^/]+)$/.exec(url.pathname);
  if (!match) return null;
  if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
  const id = parsePositiveInt(match[1]);
  if (id === null) return fail(400, DEMO_TEXT.invalidRequest);
  const log = demoErrorLogs.find((item) => item.id === id);
  return log ? ok(log) : fail(404, DEMO_TEXT.errorLogNotFound);
};
