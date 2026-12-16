import { fail, isRecord, type DemoResult } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";

/**
 * 데모 파일 복사(SCRUM-209)의 원본 읽기. 프로젝트 파일과 개인 파일은 저장소가 따로라,
 * 각 데모 핸들러가 자기 공간의 원본을 읽는 함수를 여기에 등록하고 대상 공간의 핸들러가 꺼내 쓴다.
 * 원본 판정은 서버와 같다: 프로젝트는 공개 범위(404) → 멤버(403) → 파일 기능(404) → 파일(404), 개인은 본인 파일만(404).
 */
export interface DemoCopySource {
  name: string;
  contentType: string;
  content: Blob;
}
export type DemoSourceResult = { ok: true; source: DemoCopySource } | { ok: false; result: DemoResult };

export interface DemoFileCopySources {
  project?: (projectId: number, fileId: number) => Promise<DemoSourceResult>;
  personal?: (me: string, fileId: number) => Promise<DemoSourceResult>;
}

type CopySourceRef = { space: "PROJECT"; projectId: number; fileId: number } | { space: "PERSONAL"; fileId: number };
export interface DemoCopyRequest {
  source: CopySourceRef;
  /** 대상 공간의 폴더. null이면 폴더 없음 */
  folderId: number | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const positive = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

/** 본문 {requestId, source, folderId}. 형식이 틀리면 null(400) */
export const copyRequestOf = (body: unknown): DemoCopyRequest | null => {
  if (!isRecord(body) || typeof body.requestId !== "string" || !UUID.test(body.requestId)) return null;
  const { source, folderId } = body;
  if (folderId !== null && folderId !== undefined && !positive(folderId)) return null;
  const folder: number | null = typeof folderId === "number" ? folderId : null;
  if (!isRecord(source)) return null;
  const { space, projectId, fileId } = source;
  if (!positive(fileId)) return null;
  if (space === "PERSONAL") return { source: { space: "PERSONAL", fileId }, folderId: folder };
  if (space === "PROJECT" && positive(projectId)) return { source: { space: "PROJECT", projectId, fileId }, folderId: folder };
  return null;
};

export const readCopySource = (sources: DemoFileCopySources, me: string, source: CopySourceRef): Promise<DemoSourceResult> => {
  const read = source.space === "PROJECT" ? sources.project?.(source.projectId, source.fileId) : sources.personal?.(me, source.fileId);
  return read ?? Promise.resolve({ ok: false, result: fail(503, DEMO_TEXT.demoStoreUnavailable) });
};
