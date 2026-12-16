import type { DragEvent } from "react";
import type { FileSpaceRef } from "@/features/file/api/fileSpace";
import { fileKindOf } from "@/features/file/utils/fileKinds";
import { FILE_KIND_VIEW } from "@/features/file/utils/fileKindView";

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

/** 끌 때 커서를 따라올 모양의 id. 테스트가 이 모양을 찾을 때도 쓴다 */
export const FILE_DRAG_IMAGE_ID = "file-drag-image";

/**
 * 끌 때 줄 전체 대신 종류 아이콘과 파일 이름만 따라오게 한다(SCRUM-210).
 * 브라우저는 setDragImage를 부르는 순간의 모양을 찍어 쓰므로, 화면 밖에 잠깐 그렸다가 바로 지운다.
 * 이름은 다른 사람이 정한 값일 수 있어 textContent로만 넣는다.
 */
export const setFileDragImage = (event: DragEvent, name: string) => {
  const transfer = event.dataTransfer;
  if (typeof transfer.setDragImage !== "function") return;
  document.getElementById(FILE_DRAG_IMAGE_ID)?.remove();
  const { icon, tone } = FILE_KIND_VIEW[fileKindOf(name)];
  const chip = document.createElement("div");
  chip.id = FILE_DRAG_IMAGE_ID;
  chip.className =
    "fixed -left-[1000px] -top-[1000px] flex max-w-[18rem] items-center gap-1.5 rounded-full border border-background-300 bg-surface px-3 py-1.5 text-sm font-medium text-foreground-900 shadow-md";
  const iconElement = document.createElement("i");
  iconElement.className = `${icon} ${tone} shrink-0`;
  iconElement.setAttribute("aria-hidden", "true");
  const label = document.createElement("span");
  label.className = "min-w-0 truncate";
  label.textContent = name;
  chip.append(iconElement, label);
  document.body.append(chip);
  transfer.setDragImage(chip, 16, 16);
  window.setTimeout(() => chip.remove(), 0);
};
