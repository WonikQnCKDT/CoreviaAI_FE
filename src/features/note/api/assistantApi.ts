import { apiRequest } from "@/shared/api/client";

/** SUMMARY: 현재 노트 요약, KB_ANSWER: 지식 허브 승인 문서 답, NO_EVIDENCE: 근거 없음(추측 답 없음) */
export type AssistantMode = "SUMMARY" | "KB_ANSWER" | "NO_EVIDENCE";

export interface AssistantSource {
  registrationId: number;
  versionNo: number;
  title: string;
}

export interface AssistantAnswer {
  mode: AssistantMode;
  found: boolean;
  answer: string;
  aiGenerated: boolean;
  sources: AssistantSource[];
}

/**
 * AI 도우미 질문(FR-KB-03). 범위는 고르지 않는다. 서버가 질문으로 요약(현재 노트)인지 지식 허브 질문인지 정한다.
 * 서버 응답은 최대 28초 안에 오므로 제한 시간은 35초로 둔다.
 */
export const askAssistant = (question: string, currentNoteId: number | null, signal?: AbortSignal) =>
  apiRequest<AssistantAnswer>({
    method: "POST",
    path: "/ai/assistant",
    body: { question, currentNoteId },
    signal,
    timeoutMs: 35_000,
  });
