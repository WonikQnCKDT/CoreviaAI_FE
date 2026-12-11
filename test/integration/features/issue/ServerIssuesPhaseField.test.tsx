// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import ServerIssuesView from "@/features/issue/components/ServerIssuesView";
import { PROJECT_PROJECTDETAILISSUES_TEXT } from "@/features/project/i18n/literal/projectDetailIssues";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { jsonOk, renderApp, stubFetch } from "@test/support/appHarness";

const PROJECT = 77;
const access = { scopes: { issueEdit: "all" as const }, failed: false, retry: () => undefined };
const phaseDto = (id: number, name: string) => ({ id, name, phaseOrder: id, progress: 0, status: "NOT_STARTED", gateStatus: "PENDING", gateApproverActor: null });
const emptyPage = { items: [], nextCursor: null, hasNext: false };

const setup = (phases: unknown[]) => {
  const fetched = stubFetch({
    [`GET /api/projects/${PROJECT}/issues`]: () => jsonOk(emptyPage),
    [`GET /api/projects/${PROJECT}/members`]: () => jsonOk(emptyPage),
    [`GET /api/projects/${PROJECT}/phases`]: () => jsonOk(phases),
    [`GET /api/projects/${PROJECT}/wbs/tasks`]: () => jsonOk({ items: [] }),
    [`POST /api/projects/${PROJECT}/issues`]: ({ body }) => jsonOk({ id: 1, projectId: PROJECT, ...(body as object), status: "OPEN", version: 0 }),
  });
  renderApp({ mode: "api", route: "/", routes: [{ path: "/", element: <ServerIssuesView projectId={PROJECT} access={access} /> }] });
  return fetched;
};

const openForm = async () => {
  const [button] = await screen.findAllByRole("button", { name: BUTTON_TEXT.createIssue });
  fireEvent.click(button);
  return screen.getByRole("dialog");
};

const fillRequired = (dialog: HTMLElement) => {
  fireEvent.change(within(dialog).getByRole("combobox", { name: PROJECT_PROJECTDETAILISSUES_TEXT.yuhyeong }), { target: { value: "GENERAL" } });
  fireEvent.change(within(dialog).getByRole("textbox", { name: PROJECT_PROJECTDETAILISSUES_TEXT.jemok }), { target: { value: "로그인 오류" } });
  fireEvent.change(within(dialog).getByLabelText(PROJECT_PROJECTDETAILISSUES_TEXT.jochiGihan), { target: { value: "2026-12-20" } });
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("이슈·결함 등록의 단계 칸 (FR-ISS-01, SCRUM-129)", () => {
  it("단계가 없는 프로젝트는 단계 칸이 없고, 단계 없이 등록한다", async () => {
    const { calls } = setup([]);
    const dialog = await openForm();
    expect(within(dialog).queryByText(PROJECT_PROJECTDETAILISSUES_TEXT.dangye)).toBeNull();
    // 예전처럼 단계 번호를 적는 숫자 칸도 없다
    expect(within(dialog).queryByRole("combobox", { name: PROJECT_PROJECTDETAILISSUES_TEXT.dangye })).toBeNull();
    fillRequired(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.register }));
    await waitFor(() => expect(calls.some(({ method }) => method === "POST")).toBe(true));
    expect(calls.find(({ method }) => method === "POST")?.body).toMatchObject({ phaseId: null });
  });

  it("단계가 있는 프로젝트는 단계를 고를 수 있고, 고른 단계로 등록한다", async () => {
    const { calls } = setup([phaseDto(1, "분석"), phaseDto(2, "설계")]);
    const dialog = await openForm();
    const select = (await within(dialog).findByRole("combobox", { name: PROJECT_PROJECTDETAILISSUES_TEXT.dangye })) as HTMLSelectElement;
    expect([...select.options].map(({ textContent }) => textContent)).toEqual([PROJECT_PROJECTDETAILISSUES_TEXT.yeongyeolEopseum, "분석", "설계"]);
    fillRequired(dialog);
    fireEvent.change(select, { target: { value: "2" } });
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.register }));
    await waitFor(() => expect(calls.some(({ method }) => method === "POST")).toBe(true));
    expect(calls.find(({ method }) => method === "POST")?.body).toMatchObject({ phaseId: 2 });
  });

  it("단계가 있어도 고르지 않으면 단계 없이 등록한다", async () => {
    const { calls } = setup([phaseDto(1, "분석")]);
    const dialog = await openForm();
    await within(dialog).findByRole("combobox", { name: PROJECT_PROJECTDETAILISSUES_TEXT.dangye });
    fillRequired(dialog);
    fireEvent.click(within(dialog).getByRole("button", { name: BUTTON_TEXT.register }));
    await waitFor(() => expect(calls.some(({ method }) => method === "POST")).toBe(true));
    expect(calls.find(({ method }) => method === "POST")?.body).toMatchObject({ phaseId: null });
  });
});
