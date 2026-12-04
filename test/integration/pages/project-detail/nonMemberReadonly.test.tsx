// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { ServerProjectDetail, ServerProjectMember } from "@/features/project/api/projectApi";
import BoardPage from "@/pages/project-detail/board";
import IssuesPage from "@/pages/project-detail/issues";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { useDemoStore } from "@/stores/DemoStore";
import { ISSUE_TEXT_TEXT } from "@/features/issue/i18n/literal/text";
import { ACTION_ACCESS_TEXT } from "@/features/project/i18n/actionPermission";
import DeliverablesPage from "@/pages/project-detail/deliverables";
import { permissionsDto } from "@test/support/actionPermissions";
import { jsonFail, jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

/** 공개 범위로 보기만 하는 사람(비멤버·경영진)은 게시판·이슈가 읽기 전용이다(요구사항 3.2) */

const ROUTES = [
  { path: "/projects/:projectId/board", element: <BoardPage /> },
  { path: "/projects/:projectId/issues", element: <IssuesPage /> },
  { path: "/projects/:projectId/deliverables", element: <DeliverablesPage /> },
];

const detail: ServerProjectDetail = {
  id: 77, code: "PRT-2026-001", name: "서버 프로젝트", status: "planned", template: "itProject", methodology: "waterfall",
  visibility: "company", departments: [], pms: [{ id: 1, name: "김피엠" }], startDate: null, endDate: null,
  createdAt: "2026-11-26T00:00:00Z", departmentType: "sw", createdBy: 1, actors: ["pm", "dev"], features: ["board", "issue"], progress: 0, version: 0,
};
const ME: ServerProjectMember = { userId: 5, name: "홍길동", actor: "dev", actors: ["dev"], assignedTaskCount: 0 };

interface Account {
  userId: number;
  loginId: string;
  systemRole?: "user" | "exec";
}

/** 로그인한 사람을 정하고(서버 프로젝트가 필요하면 함께 넣고) 화면을 그린다 */
const Session = ({ account, members, children }: { account: Account; members?: ServerProjectMember[]; children: ReactNode }) => {
  const { signInWithAccount, syncServerProjectDetail } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    signInWithAccount({ name: "홍길동", systemRole: "user", mustChangePassword: false, ...account });
    if (members) syncServerProjectDetail({ detail, phases: [], members });
    setReady(true);
    // 처음 한 번만 넣는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** 작성 창을 연 채로 프로젝트에서 빠진 상황을 만든다 */
  const leave = () => syncServerProjectDetail({ detail, phases: [], members: [] });
  return ready ? (
    <>
      <button type="button" onClick={leave}>멤버에서 빠짐</button>
      {children}
    </>
  ) : null;
};

const openDemo = (screenName: "board" | "issues" | "deliverables", account: Account, projectId = "p1") =>
  renderApp({ mode: "demo", route: `/projects/${projectId}/${screenName}`, routes: ROUTES, wrap: (tree) => <Session account={account}>{tree}</Session> });
const openApi = (screenName: "board" | "issues", members: ServerProjectMember[]) =>
  renderApp({
    mode: "api", route: "/projects/77/" + screenName, routes: ROUTES,
    wrap: (tree) => <Session account={{ userId: 5, loginId: "hong.gd" }} members={members}>{tree}</Session>,
  });

const PERMISSIONS = "GET /api/projects/77/action-permissions";
const buttons = (name: string) => screen.queryAllByRole("button", { name });

/** 김서연(p1 PM) · 박지훈(p1 개발, 글 b2 작성) · 서지혜(p1 비멤버) · 장민석(경영진) */
const PM = { userId: 1, loginId: "seoyeon.kim" };
const MEMBER = { userId: 2, loginId: "jihoon.park" };
const OUTSIDER = { userId: 9, loginId: "jihye.seo" };
const EXEC = { userId: 11, loginId: "minseok.jang", systemRole: "exec" as const };

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  stubFetch({});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("게시판", () => {
  it.each([["비멤버", OUTSIDER], ["경영진", EXEC]])("%s는 글을 읽기만 하고 쓰기·수정·삭제·고정 버튼이 없다", async (_, account) => {
    openDemo("board", account);
    fireEvent.click(await screen.findByText("통합검색 API 2차 리뷰 결과 공유"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    for (const name of [BUTTON_TEXT.writePost, BUTTON_TEXT.edit, BUTTON_TEXT.delete, BUTTON_TEXT.unpin, BUTTON_TEXT.pinTop]) {
      expect(buttons(name), name).toHaveLength(0);
    }
  });

  it("멤버는 글을 쓰고 자기 글만 고칠 수 있고, PM은 모든 글을 고칠 수 있다", async () => {
    openDemo("board", MEMBER);
    await screen.findByText("통합검색 API 2차 리뷰 결과 공유");
    await waitFor(() => expect(buttons(BUTTON_TEXT.writePost)).toHaveLength(1));
    expect(buttons(BUTTON_TEXT.edit)).toHaveLength(1);
    cleanup();
    openDemo("board", PM);
    await screen.findByText("통합검색 API 2차 리뷰 결과 공유");
    await waitFor(() => expect(buttons(BUTTON_TEXT.edit)).toHaveLength(3));
  });

  it("api 모드: 글이 없는 프로젝트도 비멤버에게는 글쓰기가 없고, 멤버에게는 있다", async () => {
    openApi("board", []);
    await screen.findByRole("button", { name: BUTTON_TEXT.filterAll });
    expect(buttons(BUTTON_TEXT.writePost)).toHaveLength(0);
    cleanup();
    openApi("board", [ME]);
    await screen.findByRole("button", { name: BUTTON_TEXT.filterAll });
    await waitFor(() => expect(buttons(BUTTON_TEXT.writePost)).toHaveLength(2));
  });

  it("작성 창을 연 뒤 프로젝트에서 빠지면 저장되지 않는다", async () => {
    openApi("board", [ME]);
    fireEvent.click((await screen.findAllByRole("button", { name: BUTTON_TEXT.writePost }))[0]);
    const [title, body] = screen.getAllByRole("textbox");
    fireEvent.change(title, { target: { value: "저장되면 안 되는 글" } });
    fireEvent.change(body, { target: { value: "내용" } });
    fireEvent.click(screen.getByText("멤버에서 빠짐"));
    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.save }));
    expect(screen.queryByText("저장되면 안 되는 글")).toBeNull();
  });
});

describe("이슈", () => {
  it.each([["비멤버", OUTSIDER], ["경영진", EXEC]])("%s는 이슈를 읽기만 하고 등록·상태 변경·재오픈·KB 저장 버튼이 없다", async (_, account) => {
    openDemo("issues", account);
    // 진행 중 이슈: 상세에는 닫기만 있다
    fireEvent.click(await screen.findByText("검색 결과 정렬 순서 불일치"));
    expect(buttons(BUTTON_TEXT.createIssue)).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /변경$/ })).toBeNull();
    fireEvent.click(screen.getByText(BUTTON_TEXT.close));
    // 종결된 이슈
    fireEvent.click(screen.getByText("와이어프레임과 디자인 가이드 불일치"));
    expect(buttons(BUTTON_TEXT.reopen)).toHaveLength(0);
    expect(buttons(BUTTON_TEXT.saveToKb)).toHaveLength(0);
  });

  it("개발자는 이슈를 등록하고, 담당하거나 등록한 이슈만 상태를 바꿀 수 있다", async () => {
    openDemo("issues", { userId: 5, loginId: "yujin.choi" });
    fireEvent.click(await screen.findByText("멤버 전용 프로젝트 접근 시 403 오류"));
    await waitFor(() => expect(buttons(BUTTON_TEXT.createIssue)).toHaveLength(1));
    expect(screen.getByRole("button", { name: /변경$/ })).toBeTruthy();
    fireEvent.click(screen.getByText(BUTTON_TEXT.close));
    fireEvent.click(screen.getByText("검색 결과 정렬 순서 불일치"));
    expect(screen.queryByRole("button", { name: /변경$/ })).toBeNull();
    expect(screen.getByText(ISSUE_TEXT_TEXT.noWorkflow)).toBeTruthy();
  });

  it("api 모드: 이슈가 없는 프로젝트도 비멤버에게는 등록이 없고, 멤버에게는 있다", async () => {
    openApi("issues", []);
    await screen.findByText("멤버에서 빠짐");
    expect(buttons(BUTTON_TEXT.createIssue)).toHaveLength(0);
    cleanup();
    openApi("issues", [ME]);
    await screen.findByText("멤버에서 빠짐");
    await waitFor(() => expect(buttons(BUTTON_TEXT.createIssue)).toHaveLength(2));
  });
});

describe("역할별 권한 표 (NFR-05)", () => {
  it("api 모드: 게시글 작성·이슈 등록이 없음이면 멤버에게도 버튼이 없다", async () => {
    let asked = 0;
    stubFetch({
      [PERMISSIONS]: () => {
        asked += 1;
        return jsonOk(permissionsDto({ "DEVELOPER:BOARD_POST": "NONE", "DEVELOPER:ISSUE_EDIT": "NONE" }));
      },
    });
    for (const [index, name] of (["board", "issues"] as const).entries()) {
      openApi(name, [ME]);
      await waitFor(() => expect(asked).toBe(index + 1));
      await act(async () => undefined);
      expect(buttons(BUTTON_TEXT.writePost)).toHaveLength(0);
      expect(buttons(BUTTON_TEXT.createIssue)).toHaveLength(0);
      expect(screen.queryByRole("alert")).toBeNull();
      cleanup();
    }
  });

  it("권한 표를 못 받으면 조회만 하고, 다시 시도하면 버튼이 나온다", async () => {
    let ok = false;
    stubFetch({ [PERMISSIONS]: () => (ok ? jsonOk(permissionsDto()) : jsonFail(500, "서버 오류")) });
    openApi("board", [ME]);
    expect(await screen.findByText(ACTION_ACCESS_TEXT.failed)).toBeTruthy();
    expect(buttons(BUTTON_TEXT.writePost)).toHaveLength(0);
    ok = true;
    fireEvent.click(screen.getByRole("button", { name: ACTION_ACCESS_TEXT.retry }));
    await waitFor(() => expect(buttons(BUTTON_TEXT.writePost)).toHaveLength(2));
    expect(screen.queryByText(ACTION_ACCESS_TEXT.failed)).toBeNull();
  });

  it("멤버가 아니면 권한 표를 묻지도 않는다", async () => {
    const { calls } = stubFetch({});
    openApi("board", []);
    await screen.findByRole("button", { name: BUTTON_TEXT.filterAll });
    expect(calls).toEqual([]);
  });

  it("산출물: 개발자는 제출하고, 제출 권한이 없음이면 버튼이 없다", async () => {
    openDemo("deliverables", MEMBER);
    await waitFor(() => expect(buttons(BUTTON_TEXT.submitNewVersion).length).toBeGreaterThan(0));
    cleanup();
    openDemo("deliverables", OUTSIDER);
    await screen.findAllByRole("article");
    expect(buttons(BUTTON_TEXT.submitNewVersion)).toHaveLength(0);
  });
});
