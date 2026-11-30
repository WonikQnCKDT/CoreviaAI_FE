import type { ApiResult, DemoTransport, RequestOptions } from "@/shared/api/client";
import { createCodeHandler } from "@/mocks/demoApi/codes";
import { createDirectoryHandler, demoDirectorySeed } from "@/mocks/demoApi/directory";
import { createErrorLogHandler } from "@/mocks/demoApi/errorLogs";
import { fail, isRecord, type DemoContext, type DemoHandler } from "@/mocks/demoApi/http";
import { createLabelHandler } from "@/mocks/demoApi/labels";
import { createAiGovernanceHandler, createMeetingHandler } from "@/mocks/demoApi/meetings";
import { createMenuHandler } from "@/mocks/demoApi/menus";
import { createMyworkHandler } from "@/mocks/demoApi/mywork";
import { createProjectSettingsHandler } from "@/mocks/demoApi/projectSettings";
import { createProjectWorkHandler } from "@/mocks/demoApi/projects";
import { createRiskHandler } from "@/mocks/demoApi/risk";
import { createTemplateHandler } from "@/mocks/demoApi/templates";
import { DEMO_TEXT } from "@/mocks/demoApi/text";

/**
 * 데모 API. 데모 모드에서 apiRequest 대신 요청을 받아, 실제 API와 같은 경로·본문·응답 모양으로 답한다.
 * 그래서 시스템 관리·내 업무·알림 화면은 api 모드와 같은 화면(Server*)을 백엔드 없이 그대로 쓴다.
 * 맡지 않은 경로는 서버로 보내지 않고 404로 답한다(데모 모드에서 외부 요청이 나가지 않게).
 */
export const createDemoApi = function (context: DemoContext): DemoTransport {
  const handlers: DemoHandler[] = [
    createLabelHandler(context),
    createMenuHandler(context),
    createCodeHandler(context),
    createTemplateHandler(context),
    createErrorLogHandler(),
    createDirectoryHandler(context),
    createMyworkHandler(context),
    createProjectSettingsHandler(context),
    createProjectWorkHandler(context),
    createMeetingHandler(context),
    createRiskHandler(context),
    createAiGovernanceHandler(),
  ];
  return async function <T>({ method = "GET", path, body, signal }: RequestOptions): Promise<ApiResult<T>> {
    await Promise.resolve();
    if (signal?.aborted) return { ok: false, failure: { kind: "aborted" } };
    const request = { method, url: new URL(path, "http://demo.invalid"), body: isRecord(body) ? body : null };
    for (const handler of handlers) {
      const result = handler(request);
      if (result) return result as ApiResult<T>;
    }
    return fail(404, DEMO_TEXT.unsupported) as ApiResult<T>;
  };
};

/** 브라우저용 데모 API. 저장은 localStorage, 이력의 작업자는 데모 시스템 관리자 */
export const createBrowserDemoApi = function (): DemoTransport {
  const admin = demoDirectorySeed().users.find((user) => user.systemRole === "SYSTEM_ADMIN");
  return createDemoApi({
    // 저장소 접근이 막힌 브라우저에서도 멈추지 않게, 접근은 각 데모 서버의 예외 처리 안에서 한다.
    storage: { getItem: (key) => window.localStorage.getItem(key), setItem: (key, value) => window.localStorage.setItem(key, value) },
    now: () => new Date(),
    actor: () => ({ userId: admin?.id ?? null, name: admin?.name ?? null }),
  });
};
