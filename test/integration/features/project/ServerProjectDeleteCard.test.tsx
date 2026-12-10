// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ServerProjectDeleteCard from "@/features/project/components/settings/ServerProjectDeleteCard";
import { PROJECT_SETTINGS_TEXT } from "@/features/project/i18n/ko";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";

const deleteProjectMock = vi.fn();
vi.mock("@/features/project/api/projectApi", () => ({
  deleteProject: (...args: unknown[]) => deleteProjectMock(...args),
}));

const renderCard = (canDelete = true) =>
  render(
    <MemoryRouter initialEntries={["/projects/1/settings"]}>
      <ServerProjectDeleteCard projectId={1} canDelete={canDelete} />
    </MemoryRouter>,
  );

const confirmDelete = async () => {
  fireEvent.click(screen.getByRole("button", { name: PROJECT_SETTINGS_TEXT.deleteButton }));
  fireEvent.click(await screen.findByRole("button", { name: PROJECT_SETTINGS_TEXT.deleteConfirm }));
};

describe("ServerProjectDeleteCard (FR-PRJ-18)", () => {
  afterEach(() => {
    cleanup();
    deleteProjectMock.mockReset();
  });

  it("does not render for a user who cannot delete the project", () => {
    renderCard(false);
    expect(screen.queryByRole("button", { name: PROJECT_SETTINGS_TEXT.deleteButton })).toBeNull();
  });

  it("does not call the API until the user confirms in the dialog", async () => {
    deleteProjectMock.mockResolvedValue({ ok: true, data: null });
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: PROJECT_SETTINGS_TEXT.deleteButton }));
    await screen.findByRole("button", { name: BUTTON_TEXT.cancel });
    fireEvent.click(screen.getByRole("button", { name: BUTTON_TEXT.cancel }));
    expect(deleteProjectMock).not.toHaveBeenCalled();
  });

  it("shows the blocked reason when open tasks prevent deletion (409)", async () => {
    deleteProjectMock.mockResolvedValue({
      ok: false,
      failure: { kind: "http", status: 409, code: "PROJECT_HAS_ACTIVE_TASKS", message: null },
    });
    renderCard();
    await confirmDelete();
    expect((await screen.findByRole("alert")).textContent).toContain(PROJECT_SETTINGS_TEXT.deleteBlocked);
    expect(deleteProjectMock).toHaveBeenCalledWith({ projectId: 1 });
  });

  it("shows a generic failure message for other errors", async () => {
    deleteProjectMock.mockResolvedValue({ ok: false, failure: { kind: "network" } });
    renderCard();
    await confirmDelete();
    expect((await screen.findByRole("alert")).textContent).toContain(PROJECT_SETTINGS_TEXT.deleteFailed);
  });

  it("leaves the settings page without an error after a successful delete", async () => {
    deleteProjectMock.mockResolvedValue({ ok: true, data: null });
    renderCard();
    await confirmDelete();
    await waitFor(() => expect(deleteProjectMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
