// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ServerProjectCompleteCard from "@/features/project/components/settings/ServerProjectCompleteCard";
import { PROJECT_COMPLETION_TEXT as T } from "@/features/project/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";

const fetchDetailMock = vi.fn();
const completeMock = vi.fn();
const reopenMock = vi.fn();
vi.mock("@/features/project/api/projectApi", () => ({
  fetchProjectDetail: (...args: unknown[]) => fetchDetailMock(...args),
  completeProject: (...args: unknown[]) => completeMock(...args),
  reopenProject: (...args: unknown[]) => reopenMock(...args),
}));

const renderCard = ({ canManage = true, completed = false, onChanged = vi.fn() } = {}) => {
  render(
    <MemoryRouter initialEntries={["/projects/p1/settings"]}>
      <ServerProjectCompleteCard projectId={7} routeProjectId="p1" canManage={canManage} completed={completed} onChanged={onChanged} />
    </MemoryRouter>,
  );
  return onChanged;
};

const confirm = async (button: string, confirmLabel: string) => {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(button) }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: confirmLabel }));
};

describe("프로젝트 완료 카드 (SCRUM-133)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("PM이 아니면(또는 경영진이면) 그리지 않는다", () => {
    renderCard({ canManage: false });
    expect(screen.queryByRole("region", { name: T.sectionTitle })).toBeNull();
  });

  it("확인 전에는 요청하지 않는다", async () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(T.completeButton) }));
    fireEvent.click(await screen.findByRole("button", { name: BUTTON_TEXT.cancel }));
    expect(fetchDetailMock).not.toHaveBeenCalled();
    expect(completeMock).not.toHaveBeenCalled();
  });

  it("상세의 최신 version으로 완료를 요청하고, 성공하면 안내 후 화면 프로젝트를 다시 받는다", async () => {
    fetchDetailMock.mockResolvedValue({ ok: true, data: { version: 4 } });
    completeMock.mockResolvedValue({ ok: true, data: { version: 5, status: "completed" } });
    const onChanged = renderCard();
    await confirm(T.completeButton, T.completeConfirm);
    expect(await screen.findByText(T.completed)).toBeTruthy();
    expect(completeMock).toHaveBeenCalledWith(expect.objectContaining({ projectId: 7, version: 4 }));
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(reopenMock).not.toHaveBeenCalled();
  });

  it("남은 업무가 있으면(409 PROJECT_HAS_ACTIVE_TASKS) 이유와 WBS 링크를 보이고 다시 받지 않는다", async () => {
    fetchDetailMock.mockResolvedValue({ ok: true, data: { version: 4 } });
    completeMock.mockResolvedValue({ ok: false, failure: { kind: "http", status: 409, code: "PROJECT_HAS_ACTIVE_TASKS", message: null } });
    const onChanged = renderCard();
    await confirm(T.completeButton, T.completeConfirm);
    expect((await screen.findByRole("alert")).textContent).toContain(T.activeTasks);
    expect(screen.getByRole("link", { name: T.openWbs }).getAttribute("href")).toBe("/projects/p1/wbs");
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("버전 충돌(409)이면 충돌 안내와 함께 화면 프로젝트를 다시 받는다", async () => {
    fetchDetailMock.mockResolvedValue({ ok: true, data: { version: 4 } });
    completeMock.mockResolvedValue({ ok: false, failure: { kind: "http", status: 409, code: "CONCURRENT_MODIFICATION", message: null } });
    const onChanged = renderCard();
    await confirm(T.completeButton, T.completeConfirm);
    expect((await screen.findByRole("alert")).textContent).toContain(T.conflict);
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("상세를 받지 못하면 완료를 요청하지 않고 실패를 알린다", async () => {
    fetchDetailMock.mockResolvedValue({ ok: false, failure: { kind: "network" } });
    renderCard();
    await confirm(T.completeButton, T.completeConfirm);
    expect((await screen.findByRole("alert")).textContent).toContain(T.failed);
    expect(completeMock).not.toHaveBeenCalled();
  });

  it("완료된 프로젝트는 다시 진행 버튼을 보이고, 403이면 PM 전용 안내", async () => {
    fetchDetailMock.mockResolvedValue({ ok: true, data: { version: 9 } });
    reopenMock.mockResolvedValue({ ok: false, failure: { kind: "http", status: 403, code: null, message: null } });
    renderCard({ completed: true });
    expect(screen.getByText(T.doneGuide)).toBeTruthy();
    expect(screen.queryByRole("button", { name: new RegExp(T.completeButton) })).toBeNull();
    await confirm(T.reopenButton, T.reopenConfirm);
    expect((await screen.findByRole("alert")).textContent).toContain(T.forbidden);
    await waitFor(() => expect(reopenMock).toHaveBeenCalledWith(expect.objectContaining({ projectId: 7, version: 9 })));
  });
});
