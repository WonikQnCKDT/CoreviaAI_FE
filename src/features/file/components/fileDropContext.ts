import { createContext, type MutableRefObject } from "react";
import type { FileSpaceRef } from "@/features/file/api/fileSpace";
import type { FileDrag } from "@/features/file/utils/fileDrag";

/**
 * 파일 메뉴 왼쪽 공간(내 파일·프로젝트)에 파일을 놓았을 때 부를 함수(SCRUM-209).
 * 놓인 곳은 파일 메뉴 화면이 알고 파일 정보와 복사 창은 지금 열린 FileBrowser가 가지므로, FileBrowser가 여기에 함수를 건다.
 * 프로젝트 상세 화면처럼 놓을 곳이 없는 화면에서는 null이다.
 */
export type FileCopyDrop = (drag: FileDrag, target: FileSpaceRef) => void;

export const FileDropContext = createContext<MutableRefObject<FileCopyDrop | null> | null>(null);
