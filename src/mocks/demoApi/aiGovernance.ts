import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fail, ok, type DemoHandler } from "@/mocks/demoApi/http";

/** GET /ai/governance — 기능별 전송 범위(04 명세). 데모는 사내 모델만 쓴다 */
export const createAiGovernanceHandler = (): DemoHandler => ({ method, url }) => {
  if (url.pathname !== "/ai/governance") return null;
  if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
  return ok([
    { feature: "WBS_DRAFT", scope: "INTERNAL", externalSourceAllowed: false },
    { feature: "MEETING_SUMMARY", scope: "INTERNAL", externalSourceAllowed: false },
  ]);
};
