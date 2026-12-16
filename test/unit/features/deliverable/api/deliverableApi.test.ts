import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelDeliverableApproval,
  createDeliverable,
  createDeliverableVersion,
  decideDeliverableApproval,
  fetchDeliverable,
  fetchDeliverables,
  requestDeliverableApproval,
  toDeliverableDetail,
  toDeliverableSummary,
} from "@/features/deliverable/api/deliverableApi";
import { jsonFail, jsonOk, stubFetch } from "@test/support/appHarness";

const TEST_REQUEST_ID = "5c1e1f0a-0000-4000-8000-000000000001";

const summaryDto = {
  id: 4,
  projectId: 77,
  phaseId: 3,
  title: "요구사항 정의서",
  description: "초안",
  latestVersionNo: 2,
  latestRequestStatus: "PENDING",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-02T00:00:00Z",
};

const detailDto = {
  ...summaryDto,
  versions: [
    { versionNo: 1, comment: "첫 제출", fileId: 10, createdBy: 8 },
    { versionNo: 2, comment: null, fileId: { id: 11 }, createdBy: { id: 9, name: "김검수" } },
    { comment: "   " },
  ],
  approval: { id: 15, status: "PENDING", comment: "확인해 주세요", requesterId: 8 },
};

const jsonCreated = (response: unknown) => new Response(JSON.stringify({ success: true, response, error: null }), { status: 201 });

beforeEach(() => vi.stubGlobal("window", globalThis));
afterEach(() => vi.unstubAllGlobals());

describe("산출물 응답 매퍼", () => {
  it("목록 필드를 읽고 모르는 상태·id 없는 줄은 버린다", () => {
    expect(toDeliverableSummary(summaryDto)).toMatchObject({
      id: 4,
      title: "요구사항 정의서",
      description: "초안",
      latestVersionNo: 2,
      latestRequestStatus: "PENDING",
    });
    expect(toDeliverableSummary({ ...summaryDto, latestRequestStatus: "HOLD", description: null })).toMatchObject({
      latestRequestStatus: null,
      description: "",
    });
    expect(toDeliverableSummary({ title: "id 없음" })).toBeNull();
    expect(toDeliverableSummary({ ...summaryDto, latestVersionNo: -1 }).latestVersionNo).toBeNull();
  });

  it("상세는 버전과 승인 요청 id·의견만 남긴다", () => {
    const detail = toDeliverableDetail(detailDto);
    expect(detail?.versions).toEqual([
      { versionNo: 1, comment: "첫 제출", fileId: 10, createdBy: 8, createdByName: "" },
      { versionNo: 2, comment: "", fileId: 11, createdBy: 9, createdByName: "김검수" },
    ]);
    expect(detail?.approval).toEqual({ requestId: 15, status: "PENDING", comment: "확인해 주세요", requestedBy: 8 });
    expect(toDeliverableDetail({ ...summaryDto, approval: { requestId: 21, status: "APPROVED", decisionComment: "통과" } })?.approval).toMatchObject({
      requestId: 21,
      status: "APPROVED",
      comment: "통과",
    });
    expect(toDeliverableDetail({ ...summaryDto, latestApprovalRequestId: 33 })?.approval?.requestId).toBe(33);
    expect(toDeliverableDetail({ ...summaryDto, latestRequest: { id: 44, status: "REJECTED", comment: "다시" } })?.approval).toMatchObject({
      requestId: 44,
      status: "REJECTED",
      comment: "다시",
    });
    expect(toDeliverableDetail({ ...summaryDto, versions: null, approval: null })?.versions).toEqual([]);
  });
});

describe("산출물 API", () => {
  it("목록은 커서만 붙이고 다음 커서가 있을 때만 더 보기를 연다", async () => {
    const { calls } = stubFetch({
      "GET /api/projects/77/deliverables": () => jsonOk({
        items: [summaryDto, { title: "버림" }, { ...summaryDto, id: 5, latestRequestStatus: "CANCELLED" }],
        nextCursor: "c2",
        hasNext: true,
      }),
    });
    const result = await fetchDeliverables({ projectId: 77, cursor: "c1" });
    expect(calls[0].path).toBe("/api/projects/77/deliverables?cursor=c1");
    expect(result).toMatchObject({
      ok: true,
      data: { items: [{ id: 4, latestRequestStatus: "PENDING" }, { id: 5, latestRequestStatus: "CANCELLED" }], nextCursor: "c2", hasNext: true },
    });

    stubFetch({ "GET /api/projects/77/deliverables": () => jsonOk({ items: [], nextCursor: "c2", hasNext: false }) });
    expect(await fetchDeliverables({ projectId: 77 })).toMatchObject({ ok: true, data: { items: [], nextCursor: null, hasNext: false } });
  });

  it("상세를 같은 매퍼로 읽는다", async () => {
    stubFetch({ "GET /api/projects/77/deliverables/4": () => jsonOk(detailDto) });
    const result = await fetchDeliverable({ projectId: 77, deliverableId: 4 });
    expect(result.ok === true && result.data?.approval?.requestId).toBe(15);
    expect(result.ok === true && result.data?.versions).toHaveLength(2);
  });

  it("등록·버전은 201 본문을 그대로 보내고 빈 설명은 null", async () => {
    const { calls } = stubFetch({
      "POST /api/projects/77/deliverables": () => jsonCreated(detailDto),
      "POST /api/projects/77/deliverables/4/versions": () => jsonCreated(detailDto),
    });
    const created = await createDeliverable({
      projectId: 77,
      input: { title: " 요구사항 정의서 ", description: "  ", phaseId: 3, fileId: 10, requestApproval: true },
    });
    const version = await createDeliverableVersion({ requestId: TEST_REQUEST_ID, projectId: 77,
      deliverableId: 4,
      input: { comment: "수정", fileId: 11, requestApproval: false },
    });
    expect(created.ok === true && created.data?.id).toBe(4);
    expect(calls[0].body).toEqual({ title: "요구사항 정의서", description: null, phaseId: 3, fileId: 10, requestApproval: true });
    expect(version.ok).toBe(true);
    expect(calls[1].body).toEqual({ requestId: TEST_REQUEST_ID, comment: "수정", fileId: 11, requestApproval: false });
  });

  it("승인 요청·결정·취소 경로", async () => {
    const { calls } = stubFetch({
      "POST /api/projects/77/deliverables/4/approval-requests": () => jsonOk(detailDto),
      "POST /api/projects/77/deliverables/approval-requests/15/decision": () => jsonOk({ ...detailDto, latestRequestStatus: "APPROVED", approval: { id: 15, status: "APPROVED", comment: "승인" } }),
      "POST /api/projects/77/deliverables/approval-requests/15/cancel": () => jsonOk({ ...detailDto, latestRequestStatus: "CANCELLED" }),
    });
    await requestDeliverableApproval({ projectId: 77, deliverableId: 4 });
    const decided = await decideDeliverableApproval({ projectId: 77, requestId: 15, decision: "APPROVE", comment: " 승인 " });
    await cancelDeliverableApproval({ projectId: 77, requestId: 15 });
    expect(calls.map((call) => call.path)).toEqual([
      "/api/projects/77/deliverables/4/approval-requests",
      "/api/projects/77/deliverables/approval-requests/15/decision",
      "/api/projects/77/deliverables/approval-requests/15/cancel",
    ]);
    expect(calls[0].body).toBeUndefined();
    expect(calls[1].body).toEqual({ decision: "APPROVE", comment: "승인" });
    expect(calls[2].body).toBeUndefined();
    expect(decided.ok === true && decided.data?.latestRequestStatus).toBe("APPROVED");
  });

  it("거절 결정은 REJECT로 보내고 실패는 그대로 둔다", async () => {
    const { calls } = stubFetch({
      "POST /api/projects/77/deliverables/approval-requests/15/decision": () => jsonFail(409, "이미 처리된 승인 요청입니다"),
    });
    const result = await decideDeliverableApproval({ projectId: 77, requestId: 15, decision: "REJECT", comment: "보완" });
    expect(calls[0].body).toEqual({ decision: "REJECT", comment: "보완" });
    expect(result).toMatchObject({ ok: false, failure: { status: 409, message: "이미 처리된 승인 요청입니다" } });
  });
});
