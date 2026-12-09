import { describe, expect, it } from "vitest";
import { BOARD_POST_FILE_MAX } from "@/features/board/api/boardPostApi";
import { acceptFiles, type BoardDraftFile } from "@/features/board/utils/boardAttachments";
import { PROJECT_FILE_TEXT } from "@/features/file/i18n/ko";
import { MAX_FILE_BYTES } from "@/features/file/utils/projectFileRules";
import { PROJECT_PROJECTDETAILBOARD_TEXT as TEXT } from "@/features/project/i18n/literal/projectDetailBoard";
import { formatLabel } from "@/shared/i18n/store";

const file = (name: string, size = 4) => new File([new Uint8Array(size)], name, { type: "text/plain" });
const saved = (id: number): BoardDraftFile => ({ key: `server-${id}`, name: `${id}.txt`, sizeBytes: 4, id, file: null });

describe("게시글 첨부 선택 (FR-DOC-04)", () => {
  it("고른 파일은 id 입력 없이 이름과 함께 붙는다", () => {
    const accepted = acceptFiles([], [file("회의록.txt")]);
    expect(accepted.error).toBeNull();
    expect(accepted.files.map((item) => item.name)).toEqual(["회의록.txt"]);
    expect(accepted.files[0]?.id).toBeNull();
    expect(accepted.files[0]?.file?.name).toBe("회의록.txt");
  });

  it("빈 파일과 한도를 넘긴 파일은 더하지 않는다", () => {
    expect(acceptFiles([], [file("빈.txt", 0)]).error).toBe(PROJECT_FILE_TEXT.emptyFile);
    expect(acceptFiles([], [file("큰.txt", MAX_FILE_BYTES + 1)]).files).toHaveLength(0);
    const current = Array.from({ length: BOARD_POST_FILE_MAX }, (_, index) => saved(index + 1));
    const over = acceptFiles(current, [file("하나더.txt")]);
    expect(over.files).toHaveLength(BOARD_POST_FILE_MAX);
    expect(over.error).toBe(formatLabel(TEXT.cheombuPaileunP1GaekkajiSeontaekhalSuIsseupnida, { p1: BOARD_POST_FILE_MAX }));
  });
});
