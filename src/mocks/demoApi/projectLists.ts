import { effectiveFeatures } from "@/features/project/utils/projectFeatures";
import { ascendingPage, descendingPage, fail, ok, parsePageSize, parsePositiveInt, type DemoContext, type DemoHandler, type DemoResult } from "@/mocks/demoApi/http";
import { phaseIdOf, phaseName } from "@/mocks/demoApi/phases";
import { canSeeDemoProject } from "@/mocks/demoApi/projectAccess";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { fromDemoNumber, toDemoNumber } from "@/shared/demo/demoIds";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import { collectMissing, type MissingType } from "@/utils/business";
import { TODAY } from "@/utils/date";
import { isProjectPm } from "@/utils/permission";
import type { DemoState, Issue, IssueKind, IssueSeverity, IssueStatus, Project } from "@/types";

/**
 * 데모 프로젝트 목록 조회 API — 개요(FR-DSH-01, SCRUM-155)가 api 모드와 같은 코드로 그리도록 서버와 같은 경로·형식으로 답한다.
 * - GET /projects/{id}/issues?status&cursor&size: 이슈 목록(FR-ISS-01). 최신 순 커서 페이지. 이슈 기능이 꺼지면 404 FEATURE_DISABLED
 * - GET /projects/{id}/missing-tasks?cursor&size: 누락 의심(FR-TSK-11). PM은 프로젝트 전체, 그 밖의 멤버는 본인 항목만, 멤버가 아니면 403(권한표 TSK-11).
 *   사유 판정은 데모 누락 의심 화면과 같은 collectMissing. 개인 업무는 프로젝트 업무가 아니라 뺀다
 * - GET /projects/{id}/posts?cursor&size: 게시글(FR-DOC-04). 고정 글 먼저, 그다음 최신 순. 게시판 기능이 꺼지면 404 FEATURE_DISABLED
 * 볼 수 없는 프로젝트는 404 PROJECT_NOT_FOUND. 데이터는 데모 저장소(DemoStore)를 그대로 읽는다(쓰기는 각 데모 화면이 한다).
 */

const ISSUE_STATUS: Record<IssueStatus, string> = { registered: "REGISTERED", confirmed: "CONFIRMED", fixing: "RESOLVING", verifying: "VERIFYING", closed: "CLOSED" };
const ISSUE_TYPE: Record<IssueKind, string> = { defect: "DEFECT", issue: "GENERAL", request: "REQUEST" };
const ISSUE_SEVERITY: Record<IssueSeverity, string> = { critical: "CRITICAL", high: "MAJOR", medium: "MINOR", low: "TRIVIAL" };
const MISSING_REASON: Record<MissingType, string> = {
  meeting: "ACTION_ITEM_UNREGISTERED",
  unassigned: "MISSING_ASSIGNEE_OR_DUE",
  overdue: "OVERDUE",
  stale: "STALE_IN_PROGRESS",
};

const userNumber = (userId: string | null | undefined) => (userId ? toDemoNumber("user", userId) : null);

export const createProjectListHandler = function (context: DemoContext): DemoHandler {
  const projectOf = (state: DemoState, rawProjectId: string): Project | DemoResult => {
    const number = parsePositiveInt(rawProjectId);
    if (number === null) return fail(400, DEMO_TEXT.invalidRequest);
    const projectId = fromDemoNumber("project", number);
    const project = state.projects.find((p) => p.id === projectId);
    if (!project || !canSeeDemoProject(context, state, project, state.currentUserId)) return fail(404, DEMO_TEXT.projectNotFound, "PROJECT_NOT_FOUND");
    return project;
  };

  const issueDto = (state: DemoState, project: Project, issue: Issue) => {
    const task = issue.relatedTaskId ? state.tasks.find((t) => t.id === issue.relatedTaskId) : undefined;
    return {
      id: toDemoNumber("issue", issue.id),
      projectId: toDemoNumber("project", project.id),
      issueType: ISSUE_TYPE[issue.kind],
      severity: ISSUE_SEVERITY[issue.severity],
      title: issue.title,
      description: null,
      reproduceSteps: issue.reproSteps || null,
      environment: issue.environment || null,
      status: ISSUE_STATUS[issue.status],
      assigneeUserId: userNumber(issue.assigneeId),
      reporterUserId: userNumber(issue.reporterId),
      dueDate: issue.dueDate || null,
      relatedTaskId: task ? toDemoNumber("task", task.id) : null,
      relatedTaskName: task?.name ?? null,
      phaseId: phaseIdOf(project, issue.stage),
      phaseName: issue.stage ? phaseName(issue.stage) : null,
      reopenCount: issue.reopenCount,
      closedAt: issue.closedAt ?? null,
      version: 0,
      createdAt: issue.createdAt,
      knowledgeNoteId: null,
    };
  };

  const issues = (state: DemoState, project: Project, query: URLSearchParams): DemoResult => {
    if (!effectiveFeatures(project).includes("issue")) return fail(404, DEMO_TEXT.featureDisabled, "FEATURE_DISABLED");
    const status = query.get("status");
    if (status !== null && !Object.values(ISSUE_STATUS).includes(status)) return fail(400, DEMO_TEXT.invalidRequest);
    const items = state.issues
      .filter((issue) => issue.projectId === project.id && (status === null || ISSUE_STATUS[issue.status] === status))
      .map((issue) => issueDto(state, project, issue));
    const result = descendingPage(items, query);
    return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
  };

  const missingTasks = (state: DemoState, project: Project, query: URLSearchParams): DemoResult => {
    const viewer = state.users.find((u) => u.id === state.currentUserId);
    if (!viewer) return fail(404, DEMO_TEXT.projectNotFound, "PROJECT_NOT_FOUND");
    const member = project.pmId === viewer.id || project.members.some((m) => m.userId === viewer.id);
    if (!member) return fail(403, DEMO_TEXT.missingForbidden);
    const projectTasks = state.tasks.filter((t) => !t.personal);
    const projectNumber = toDemoNumber("project", project.id);
    // 탐지 결과에는 저장된 id가 없어 판정 순서대로 1부터 붙인다(같은 데이터면 같은 번호)
    const items = collectMissing(project, projectTasks, state.meetings, state.journals, viewer, isProjectPm(project, viewer.id)).map((item, index) => {
      const isTask = item.type !== "meeting";
      return {
        id: index + 1,
        projectId: projectNumber,
        reason: MISSING_REASON[item.type],
        targetType: isTask ? "TASK" : "ACTION_ITEM",
        targetId: isTask ? toDemoNumber("task", item.taskId as string) : toDemoNumber("actionItem", item.actionItemId as string),
        assigneeUserId: userNumber(item.assigneeId),
        detectedOn: TODAY,
        meetingId: !isTask && item.meetingId ? toDemoNumber("meeting", item.meetingId) : null,
      };
    });
    const result = ascendingPage(items, query);
    return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
  };

  const posts = (state: DemoState, project: Project, query: URLSearchParams): DemoResult => {
    if (!effectiveFeatures(project).includes("board")) return fail(404, DEMO_TEXT.featureDisabled, "FEATURE_DISABLED");
    const size = parsePageSize(query.get("size"));
    const cursorText = query.get("cursor");
    // 고정 글이 먼저라 id 커서로 자를 수 없어, 커서는 이미 준 항목 수다
    const offset = cursorText === null ? 0 : parsePositiveInt(cursorText);
    if (size === null || offset === null) return fail(400, DEMO_TEXT.invalidRequest);
    const sorted = state.boardPosts
      .filter((post) => post.projectId === project.id)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
      .map((post) => ({
        id: toDemoNumber("boardPost", post.id),
        title: post.title,
        body: post.body || null,
        pinned: post.pinned,
        authorUserId: toDemoNumber("user", post.authorId),
        fileIds: [] as number[],
        version: 0,
      }));
    const shown = sorted.slice(offset, offset + size);
    const hasNext = sorted.length > offset + size;
    return ok({ items: shown, hasNext, nextCursor: hasNext ? String(offset + size) : null });
  };

  return ({ method, url }) => {
    const match = /^\/projects\/([^/]+)\/(issues|missing-tasks|posts)$/.exec(url.pathname);
    if (!match || method !== "GET") return null;
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const state = bridge.read();
    const project = projectOf(state, match[1]);
    if (!("id" in project)) return project;
    if (match[2] === "issues") return issues(state, project, url.searchParams);
    if (match[2] === "missing-tasks") return missingTasks(state, project, url.searchParams);
    return posts(state, project, url.searchParams);
  };
};
