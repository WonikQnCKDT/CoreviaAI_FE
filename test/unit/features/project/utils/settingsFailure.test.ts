import { describe, expect, it } from "vitest";
import { interpretSettingsFailure } from "@/features/project/utils/settingsFailure";
import { PROJECT_SETTINGS_EDIT_TEXT } from "@/features/project/i18n/settings";
import { AUTH_TEXT } from "@/features/auth/i18n/ko";
import type { ApiFailure } from "@/shared/api/client";

const http = (status: number, code: string | null, message: string | null = null): ApiFailure => ({ kind: "http", status, code, message });

describe("interpretSettingsFailure (FR-PRJ-14 설정 변경 오류)", () => {
  it("네트워크·시간 초과는 공통 문구이고 화면을 다시 받지 않는다", () => {
    expect(interpretSettingsFailure({ kind: "network" })).toEqual({ message: AUTH_TEXT.network, stale: false });
    expect(interpretSettingsFailure({ kind: "timeout" })).toEqual({ message: AUTH_TEXT.timeout, stale: false });
  });

  it("사용자가 취소한 요청은 문구를 남기지 않는다", () => {
    expect(interpretSettingsFailure({ kind: "aborted" })).toEqual({ message: "", stale: false });
  });

  it("버전 충돌(CONCURRENT_MODIFICATION)은 낡은 화면이라 다시 받도록 표시한다", () => {
    const view = interpretSettingsFailure(http(409, "CONCURRENT_MODIFICATION", "다른 사용자가 먼저 수정했습니다"));
    expect(view.stale).toBe(true);
    expect(view.message).toContain("새로고침");
  });

  it("코드 없는 409도 버전 충돌로 보고 다시 받는다(경계: 코드 null)", () => {
    expect(interpretSettingsFailure(http(409, null)).stale).toBe(true);
  });

  it("그사이 꺼진 기능(404 FEATURE_DISABLED)은 프로젝트가 없다고 하지 않고 서버 안내를 보이며 다시 받는다", () => {
    expect(interpretSettingsFailure(http(404, "FEATURE_DISABLED", "이 프로젝트에서 사용하지 않는 기능입니다"))).toEqual({
      message: "이 프로젝트에서 사용하지 않는 기능입니다",
      stale: true,
    });
    expect(interpretSettingsFailure(http(404, "PROJECT_NOT_FOUND", "서버 메시지")).message).toContain("프로젝트를 찾을 수 없거나");
  });

  it("운영 방식 변경 불가는 안내 문구로 보여 주고 화면은 그대로 둔다", () => {
    expect(interpretSettingsFailure(http(409, "METHODOLOGY_CHANGE_NOT_ALLOWED", "서버 메시지"))).toEqual({
      message: PROJECT_SETTINGS_EDIT_TEXT.methodologyLocked,
      stale: false,
    });
  });

  it("액터에 멤버가 남아 있으면 해제 방법을 안내한다", () => {
    const view = interpretSettingsFailure(http(409, "ACTOR_HAS_MEMBERS", "서버 메시지"));
    expect(view.message).toContain("게이트 승인 역할");
    expect(view.stale).toBe(false);
  });

  it("승인 역할의 산출물 승인 권한을 낮출 수 없다는 것을 알려 준다", () => {
    expect(interpretSettingsFailure(http(400, "GATE_APPROVER_REQUIRED", "서버 메시지")).message).toContain("'전체'");
  });

  it("화면이 정해 둔 문구가 없는 400은 서버 안내 메시지를 그대로 보여 준다", () => {
    expect(interpretSettingsFailure(http(400, "METHODOLOGY_NOT_AVAILABLE", "MVP에서는 단계 없음·폭포수 운영 방식만 선택할 수 있습니다"))).toEqual({
      message: "MVP에서는 단계 없음·폭포수 운영 방식만 선택할 수 있습니다",
      stale: false,
    });
  });

  it("메시지도 없는 500은 공통 문구를 쓴다", () => {
    expect(interpretSettingsFailure(http(500, null, null))).toEqual({ message: AUTH_TEXT.unknown, stale: false });
  });

  it("403(PM 아님)과 404(프로젝트 없음·접근 불가)는 낡은 화면으로 보고 다시 받는다", () => {
    expect(interpretSettingsFailure(http(403, "PROJECT_PM_ONLY"))).toMatchObject({ stale: true });
    expect(interpretSettingsFailure(http(404, "PROJECT_NOT_FOUND"))).toMatchObject({ stale: true });
  });

  it("서버가 보낸 code 이름이 화면 표에 없어도 객체 속성으로 잘못 읽지 않는다(prototype 경계)", () => {
    expect(interpretSettingsFailure(http(400, "constructor", "서버 메시지")).message).toBe("서버 메시지");
    expect(interpretSettingsFailure(http(400, "__proto__", "서버 메시지")).message).toBe("서버 메시지");
  });
});
