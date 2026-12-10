import { describe, expect, it } from "vitest";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import {
  canDeleteFile,
  canUploadFile,
  formatFileSize,
  interpretListFailure,
  interpretUploadFailure,
  MAX_FILE_BYTES,
  uploadBlockReason,
} from "@/features/file/utils/projectFileRules";
import type { ApiFailure } from "@/shared/api/client";
import { formatLabel } from "@/shared/i18n/store";
import { viewerOf } from "@test/support/actionPermissions";

const http = (status: number, message: string | null = null): ApiFailure => ({ kind: "http", status, code: null, message });
const TOO_LARGE = formatLabel(PROJECT_FILE_TEXT.tooLarge, { size: "20MB" });

describe("formatFileSize", () => {
  it.each([
    [0, "0byte"],
    [1023, "1,023byte"],
    [1024, "1kB"],
    [1536, "1.5kB"],
    [MAX_FILE_BYTES, "20MB"],
  ])("%d바이트 → %s", (bytes, expected) => {
    expect(formatFileSize(bytes, "ko-KR")).toBe(expected);
  });
});

describe("uploadBlockReason — 보내기 전 검사", () => {
  it("빈 파일과 20MiB 초과만 막는다(경계값 0·1·최대·최대+1)", () => {
    expect(uploadBlockReason({ size: 0 })).toBe(PROJECT_FILE_TEXT.emptyFile);
    expect(uploadBlockReason({ size: 1 })).toBeNull();
    expect(uploadBlockReason({ size: MAX_FILE_BYTES })).toBeNull();
    expect(uploadBlockReason({ size: MAX_FILE_BYTES + 1 })).toBe(TOO_LARGE);
  });
});

describe("canDeleteFile", () => {
  it("올린 사람과 PM만 참이고, 로그인 사용자를 모르면 거짓", () => {
    expect(canDeleteFile(viewerOf(2, ["dev"]), { uploaderId: 2 })).toBe(true);
    expect(canDeleteFile(viewerOf(1, ["pm"]), { uploaderId: 2 })).toBe(true);
    expect(canDeleteFile(viewerOf(2, ["dev"]), { uploaderId: 1 })).toBe(false);
    expect(canDeleteFile(viewerOf(null, []), { uploaderId: 1 })).toBe(false);
  });
  it("업로드 권한이 없으면 올릴 수도, 내가 올린 파일을 지울 수도 없다. 전체여도 남의 파일은 PM만 지운다", () => {
    const blocked = viewerOf(2, ["dev"], { "dev:fileUpload": "none" });
    expect(canUploadFile(blocked)).toBe(false);
    expect(canDeleteFile(blocked, { uploaderId: 2 })).toBe(false);
    expect(canUploadFile(viewerOf(2, ["dev"], { "dev:fileUpload": "own" }))).toBe(true);
    expect(canDeleteFile(viewerOf(1, ["pm"], { "pm:fileUpload": "none" }), { uploaderId: 2 })).toBe(false);
  });
});

describe("실패 해석", () => {
  it("목록: 403은 멤버 아님, 404는 사용 불가, 그 밖은 오류", () => {
    expect(interpretListFailure(http(403))).toEqual({ phase: "memberOnly" });
    expect(interpretListFailure(http(404))).toEqual({ phase: "unavailable" });
    expect(interpretListFailure(http(500, "서버 오류"))).toEqual({ phase: "error", message: "서버 오류" });
  });

  it("올리기: 응답을 못 받으면 저장 여부를 모르는 것으로 본다", () => {
    for (const failure of [{ kind: "network" }, { kind: "timeout" }, http(502), http(504)] as ApiFailure[]) {
      expect(interpretUploadFailure(failure), JSON.stringify(failure)).toEqual({ message: PROJECT_FILE_TEXT.resultUnknown, uncertain: true, stop: false });
    }
    expect(interpretUploadFailure({ kind: "aborted" })).toEqual({ message: PROJECT_FILE_TEXT.cancelled, uncertain: true, stop: true });
  });

  it("올리기: 413은 본문이 없어도(nginx) FE 기준 숫자 없이 크기 초과를 알리고, 권한·기능이 사라지면 남은 파일을 멈춘다", () => {
    expect(interpretUploadFailure(http(413))).toEqual({ message: PROJECT_FILE_TEXT.serverTooLarge, uncertain: false, stop: false });
    expect(interpretUploadFailure(http(400, "빈 파일은 올릴 수 없습니다"))).toEqual({ message: "빈 파일은 올릴 수 없습니다", uncertain: false, stop: false });
    for (const status of [401, 403, 404]) expect(interpretUploadFailure(http(status, "막힘")).stop, String(status)).toBe(true);
  });
});
