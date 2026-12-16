import type { DragEvent } from "react";
import type { FileSpaceRef } from "@/features/file/api/fileSpace";

/**
 * 파일 줄을 끌 때 싣는 값(SCRUM-209). 폴더 칩에 놓으면 같은 공간 안에서 옮기고, 파일 메뉴 왼쪽 공간에 놓으면 복사 창을 연다.
 * 다른 창·앱에서 온 끌기와 섞이지 않게 전용 형식을 쓰고, 읽을 때 모양을 다시 확인한다.
 */
export const FILE_DRAG_TYPE = "application/x-corevia-file";

export interface FileDrag {
  source: FileSpaceRef;
  fileId: number;
}

export const writeFileDrag = (event: DragEvent, drag: FileDrag) => {
  event.dataTransfer.setData(FILE_DRAG_TYPE, JSON.stringify(drag));
  event.dataTransfer.effectAllowed = "copyMove";
};

/** 끄는 중에는 내용을 읽을 수 없어(브라우저 보안) 형식만 본다 */
export const hasFileDrag = (event: DragEvent) => event.dataTransfer.types.includes(FILE_DRAG_TYPE);

const positive = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

export const readFileDrag = (event: DragEvent): FileDrag | null => {
  try {
    const value: unknown = JSON.parse(event.dataTransfer.getData(FILE_DRAG_TYPE));
    if (typeof value !== "object" || value === null) return null;
    const { source, fileId } = value as Record<string, unknown>;
    if (!positive(fileId) || typeof source !== "object" || source === null) return null;
    const { kind, projectId } = source as Record<string, unknown>;
    if (kind === "personal") return { source: { kind }, fileId };
    if (kind === "project" && positive(projectId)) return { source: { kind, projectId }, fileId };
    return null;
  } catch {
    return null;
  }
};
