// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import NoAccess from "@/components/ui/NoAccess";
import { installDemoTransport } from "@/shared/api/client";
import { COMMON_UI_TEXT } from "@/shared/i18n/catalog/common";

afterEach(() => {
  cleanup();
  installDemoTransport(null);
});

const show = () => render(<MemoryRouter><NoAccess /></MemoryRouter>);

describe("NoAccess", () => {
  it("실제 서버를 쓰는 api 모드에는 데모 권한 안내가 없다", () => {
    show();
    expect(screen.getByText(COMMON_UI_TEXT.noAccessTitle)).toBeTruthy();
    expect(screen.queryByText(COMMON_UI_TEXT.demoPermissionNote)).toBeNull();
  });

  it("데모 모드에는 데모 권한 안내를 보인다", () => {
    installDemoTransport(async () => ({ ok: false, failure: { kind: "network" } }));
    show();
    expect(screen.getByText(COMMON_UI_TEXT.demoPermissionNote)).toBeTruthy();
  });
});
