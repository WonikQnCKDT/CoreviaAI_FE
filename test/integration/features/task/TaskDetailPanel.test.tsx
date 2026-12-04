// @vitest-environment jsdom
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import TaskDetailPanel from "@/features/task/components/TaskDetailPanel";
import { TASK_TASKDETAILPANEL_TEXT } from "@/features/task/i18n/literal/taskDetailPanel";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { useDemoStore } from "@/stores/DemoStore";
import { assigneeIdsOf } from "@/utils/assignee";
import { renderApp } from "@test/support/appHarness";

/** 간트·현황·이슈에서 여는 업무 상세도 역할별 권한을 따른다(NFR-05) */

const Session = ({ userId, loginId, mine, children }: { userId: number; loginId: string; mine: boolean; children: ReactNode }) => {
  const { tasks, signInWithAccount, openTask } = useDemoStore();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    signInWithAccount({ userId, loginId, name: loginId, systemRole: "user", mustChangePassword: false });
    const target = tasks.find((t) => t.projectId === "p1" && t.status === "progress" && assigneeIdsOf(t).includes("u2") === mine);
    openTask(target?.id ?? "");
    setReady(true);
    // 처음 한 번만 연다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
};

const open = (userId: number, loginId: string, mine = true) =>
  renderApp({ mode: "demo", route: "/", routes: [{ path: "/", element: <TaskDetailPanel /> }], wrap: (tree) => <Session userId={userId} loginId={loginId} mine={mine}>{tree}</Session> });

const button = (name: string) => screen.queryByRole("button", { name });
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const slider = () => screen.getByRole("slider", { name: TASK_TASKDETAILPANEL_TEXT.jincheokryulJojeol });
const commentBox = () => screen.queryByPlaceholderText(TASK_TASKDETAILPANEL_TEXT.komenteureulIpryeokhaseyoIreumeuroMensye);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(cleanup);

describe("업무 상세 패널 권한", () => {
  it("PM은 수정·삭제·완료를 할 수 있다", async () => {
    open(1, "seoyeon.kim");
    await waitFor(() => expect(button(BUTTON_TEXT.deleteTask)).toBeTruthy());
    expect(button(BUTTON_TEXT.markDone)).toBeTruthy();
    expect(field(TASK_TASKDETAILPANEL_TEXT.sijakil).disabled).toBe(false);
  });

  it("개발자는 담당 업무만 고치고, 담당자 변경과 삭제는 못 한다", async () => {
    open(2, "jihoon.park");
    await waitFor(() => expect(button(BUTTON_TEXT.markDone)).toBeTruthy());
    expect(button(BUTTON_TEXT.deleteTask)).toBeNull();
    expect(document.querySelector('[aria-haspopup="listbox"]')?.hasAttribute("disabled")).toBe(true);
    expect(field(TASK_TASKDETAILPANEL_TEXT.useonsunwi).disabled).toBe(false);
    cleanup();
    open(2, "jihoon.park", false);
    await waitFor(() => expect(commentBox()).toBeTruthy());
    expect(button(BUTTON_TEXT.markDone)).toBeNull();
    expect(field(TASK_TASKDETAILPANEL_TEXT.sangtae).disabled).toBe(true);
  });

  it("비멤버는 조회만 하고, 진척률 막대를 키보드로 움직여도 값이 바뀌지 않는다", async () => {
    open(9, "jihye.seo");
    const before = (await screen.findByRole("slider")).getAttribute("aria-valuenow");
    for (const name of [BUTTON_TEXT.deleteTask, BUTTON_TEXT.markDone, BUTTON_TEXT.addComment]) expect(button(name), name).toBeNull();
    expect(commentBox()).toBeNull();
    fireEvent.keyDown(slider(), { key: "ArrowRight" });
    fireEvent.keyUp(slider(), { key: "ArrowRight" });
    expect(slider().getAttribute("aria-valuenow")).toBe(before);
    expect(slider().getAttribute("aria-disabled")).toBe("true");
  });
});
