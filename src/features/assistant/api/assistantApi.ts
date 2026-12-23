import { apiRequest, apiStreamRequest, isDemoTransportInstalled, type ApiResult, type ApiStreamEvent } from "@/shared/api/client";

/** SUMMARY: 현재 노트 요약, KB_ANSWER: 자료를 찾아 쓴 답, NO_EVIDENCE: 근거 없음(추측 답 없음) */
export type AssistantMode = "SUMMARY" | "KB_ANSWER" | "NO_EVIDENCE";

interface AssistantSourceDto {
  registrationId: number;
  versionNo: number;
  title: string;
}

/**
 * POST /ai/assistant 응답. steps·cards는 챗봇 공통 뼈대(SCRUM-203)에 맞춰 FE가 제안한 확장이다.
 * 서버가 아직 보내지 않으면 없고, 그때는 답 글과 근거 문서(sources)만 보인다.
 */
interface AssistantAnswerDto {
  mode: AssistantMode;
  found: boolean;
  answer: string;
  aiGenerated: boolean;
  sources: AssistantSourceDto[] | null;
  steps?: unknown;
  cards?: unknown;
}

/** 답 아래에 보이는 카드. 도구가 실제로 조회한 결과에서만 채운다(AI가 지어낸 값이 아니다) */
export type AssistantCard =
  | { type: "kb"; registrationId: number; versionNo: number | null; title: string; snippet: string | null }
  | { type: "company"; companyNoteId: number; title: string; snippet: string | null }
  | { type: "note"; noteId: number; title: string; snippet: string | null; updatedAt: string | null }
  | { type: "file"; projectId: number; fileId: number; name: string; projectName: string | null; createdAt: string | null }
  | { type: "event"; source: string; title: string; startAt: string; endAt: string; allDay: boolean; projectId: number | null };

/** 답을 찾으려고 거친 단계(예: "캘린더 조회") */
export interface AssistantStep {
  label: string;
  done: boolean;
}

/** 챗봇이 화면에 알려 주는 이동 안내(SCRUM-204). 서버가 어디로 가면 되는지만 알려 주고, 이동은 화면이 한다 */
export interface AssistantNavigation {
  target: "RISK_REPORT";
  /** 서버 프로젝트 번호 */
  projectId: number;
}

/** [추가 1] 챗봇이 제안한 개인 노트 저장(승인 대기). 사용자가 승인하기 전에는 아무것도 저장되지 않는다(SCRUM-204) */
export interface AssistantPendingAction {
  /** 승인·거절 API에 넘기는 번호(UUID) */
  actionId: string;
  type: "SAVE_NOTE";
  /** 저장하려는 노트 제목 */
  title: string;
}

export interface AssistantReply {
  mode: AssistantMode;
  found: boolean;
  answer: string;
  aiGenerated: boolean;
  steps: AssistantStep[];
  cards: AssistantCard[];
  /** 서버가 이동 안내를 줬을 때만 있다 */
  navigation?: AssistantNavigation;
  /** [추가 2] 서버가 저장 제안을 줬을 때만 있다 */
  pendingAction?: AssistantPendingAction;
}

const MODES: readonly AssistantMode[] = ["SUMMARY", "KB_ANSWER", "NO_EVIDENCE"];
const MAX_CARDS = 12;
const MAX_STEPS = 6;
const TEXT_MAX = 200;
const SNIPPET_MAX = 300;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const positiveInt = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : null);
const text = (value: unknown, max = TEXT_MAX): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const instant = (value: unknown): string | null => (typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null);

/** 카드 하나를 확인해 화면 모델로 바꾼다. 모르는 종류이거나 필수 값이 빠지면 null(그 카드만 뺀다) */
const toCard = function (raw: unknown): AssistantCard | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case "kb": {
      const registrationId = positiveInt(raw.registrationId);
      const title = text(raw.title);
      return registrationId && title ? { type: "kb", registrationId, versionNo: positiveInt(raw.versionNo), title, snippet: text(raw.snippet, SNIPPET_MAX) } : null;
    }
    case "company": {
      const companyNoteId = positiveInt(raw.companyNoteId);
      const title = text(raw.title);
      return companyNoteId && title ? { type: "company", companyNoteId, title, snippet: text(raw.snippet, SNIPPET_MAX) } : null;
    }
    case "note": {
      const noteId = positiveInt(raw.noteId);
      const title = text(raw.title);
      return noteId && title ? { type: "note", noteId, title, snippet: text(raw.snippet, SNIPPET_MAX), updatedAt: instant(raw.updatedAt) } : null;
    }
    case "file": {
      const projectId = positiveInt(raw.projectId);
      const fileId = positiveInt(raw.fileId);
      const name = text(raw.name);
      return projectId && fileId && name ? { type: "file", projectId, fileId, name, projectName: text(raw.projectName), createdAt: instant(raw.createdAt) } : null;
    }
    case "event": {
      const title = text(raw.title);
      const startAt = instant(raw.startAt);
      const endAt = instant(raw.endAt);
      if (!title || !startAt || !endAt) return null;
      return { type: "event", source: text(raw.source, 20) ?? "EVENT", title, startAt, endAt, allDay: raw.allDay === true, projectId: positiveInt(raw.projectId) };
    }
    default:
      return null;
  }
};

const toStep = (raw: unknown): AssistantStep | null => {
  if (!isRecord(raw)) return null;
  const label = text(raw.label, 80);
  return label ? { label, done: raw.status !== "running" } : null;
};

/** 이동 안내를 확인한다. 모르는 종류이거나 프로젝트 번호가 올바르지 않으면 null(이동하지 않는다) */
const toNavigation = (raw: unknown): AssistantNavigation | null => {
  if (!isRecord(raw) || raw.target !== "RISK_REPORT") return null;
  const projectId = positiveInt(raw.projectId);
  return projectId ? { target: "RISK_REPORT", projectId } : null;
};

/** [추가 3] 서버가 주는 승인 번호의 모양(UUID). 모양이 다르면 요청 주소에 넣지 않는다 */
const ACTION_ID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** [추가 3] 저장 제안을 확인한다. 개인 노트 저장(SAVE_NOTE)이 아니거나 번호·제목이 올바르지 않으면 null(승인 카드를 만들지 않는다) */
const toPendingAction = (raw: unknown): AssistantPendingAction | null => {
  if (!isRecord(raw) || raw.type !== "SAVE_NOTE") return null;
  const title = text(raw.title);
  return typeof raw.actionId === "string" && ACTION_ID.test(raw.actionId) && title ? { actionId: raw.actionId, type: "SAVE_NOTE", title } : null;
};

/** 응답 확인과 변환. 필수 값(mode·answer)이 어긋나면 null */
export const toAssistantReply = function (dto: unknown): AssistantReply | null {
  if (!isRecord(dto) || !MODES.includes(dto.mode as AssistantMode) || typeof dto.answer !== "string") return null;
  const data = dto as unknown as AssistantAnswerDto;
  const cards = (Array.isArray(data.cards) ? data.cards : []).map(toCard).filter((card): card is AssistantCard => card !== null);
  // 지금 서버는 근거 문서를 sources로만 준다. 카드에 없는 근거 문서는 지식 허브 카드로 더한다
  for (const source of Array.isArray(data.sources) ? data.sources : []) {
    const card = toCard({ ...(isRecord(source) ? source : {}), type: "kb" });
    if (card?.type === "kb" && !cards.some((item) => item.type === "kb" && item.registrationId === card.registrationId)) cards.push(card);
  }
  return {
    mode: data.mode,
    found: data.found === true,
    answer: data.answer,
    aiGenerated: data.aiGenerated === true,
    steps: (Array.isArray(data.steps) ? data.steps : []).map(toStep).filter((step): step is AssistantStep => step !== null).slice(0, MAX_STEPS),
    cards: cards.slice(0, MAX_CARDS),
  };
};

/**
 * AI 도우미 질문(FR-KB-03). 실제 서버는 도구 선택 진행과 답 조각을 SSE로 보내며, 데모 모드는 규칙 기반 응답을 사용한다.
 */
const toStreamReply = (value: unknown): AssistantReply | null => {
  if (!isRecord(value) || typeof value.answer !== "string") return null;
  const mode: AssistantMode = value.intent === "NOTE_SUMMARY" || value.intent === "WORKLOG_SUMMARY" ? "SUMMARY" : value.outcome === "NO_EVIDENCE" || value.outcome === "UNSUPPORTED" ? "NO_EVIDENCE" : "KB_ANSWER";
  const cards: AssistantCard[] = [];
  if (Array.isArray(value.sources)) for (const source of value.sources) {
    if (!isRecord(source)) continue;
    const id = positiveInt(source.sourceId);
    const title = text(source.title);
    if (!id || !title) continue;
    if (source.type === "KB") cards.push({ type: "kb", registrationId: id, versionNo: null, title, snippet: null });
    if (source.type === "NOTE") cards.push({ type: "note", noteId: id, title, snippet: null, updatedAt: null });
  }
  const navigation = toNavigation(value.navigation);
  const pendingAction = toPendingAction(value.pendingAction); // [추가 4]
  return { mode, found: mode !== "NO_EVIDENCE", answer: value.answer, aiGenerated: value.aiGenerated === true, steps: [], cards: cards.slice(0, MAX_CARDS), ...(navigation ? { navigation } : {}), ...(pendingAction ? { pendingAction } : {}) };
};

export type AssistantStreamUpdate = { type: "progress"; message: string } | { type: "delta"; text: string };

/** 실제 서버에서는 SSE를 사용하고 데모는 기존 규칙 기반 API를 유지한다. */
export const askAssistant = async function (
  question: string, currentNoteId: number | null, signal?: AbortSignal,
  onUpdate?: (update: AssistantStreamUpdate) => void,
): Promise<ApiResult<AssistantReply>> {
  if (isDemoTransportInstalled()) {
    const result = await apiRequest<unknown>({ method: "POST", path: "/ai/assistant", body: { question, currentNoteId }, signal, timeoutMs: 35_000 });
    if (result.ok === false) return result;
    const reply = toAssistantReply(result.data);
    if (!reply) return { ok: false, failure: { kind: "http", status: 502, code: null, message: null } };
    onUpdate?.({ type: "delta", text: reply.answer });
    return { ok: true, data: reply };
  }
  let finalReply: AssistantReply | null = null;
  let streamError: { code?: string; message?: string } | null = null;
  const response = await apiStreamRequest({ method: "POST", path: "/ai/assistant/stream", body: { question, currentNoteId, currentProjectId: null }, signal, timeoutMs: 120_000 }, (event: ApiStreamEvent) => {
    if (event.event === "progress" && isRecord(event.data) && typeof event.data.message === "string") onUpdate?.({ type: "progress", message: event.data.message });
    if (event.event === "delta" && isRecord(event.data) && typeof event.data.text === "string") onUpdate?.({ type: "delta", text: event.data.text });
    if (event.event === "result") finalReply = toStreamReply(event.data);
    if (event.event === "error" && isRecord(event.data)) streamError = { code: text(event.data.code) ?? undefined, message: text(event.data.message) ?? undefined };
  });
  if (!response.ok) return response;
  if (streamError) return { ok: false, failure: { kind: "http", status: 422, code: streamError.code ?? null, message: streamError.message ?? null } };
  return finalReply ? { ok: true, data: finalReply } : { ok: false, failure: { kind: "http", status: 502, code: null, message: "스트림에 최종 답변이 없습니다" } };
};

/** [추가 5] 저장 제안을 승인하거나 거절한 결과 */
export interface AssistantActionResult {
  /** 승인해서 노트를 만들었을 때의 노트 번호. 거절이면 null */
  noteId: number | null;
}

/** [추가 5] POST /ai/assistant/actions/{actionId}/confirm 또는 /reject. 본인 제안만, 한 번만 처리된다 */
const sendAssistantAction = async function (actionId: string, action: "confirm" | "reject", signal?: AbortSignal): Promise<ApiResult<AssistantActionResult>> {
  const result = await apiRequest<unknown>({ method: "POST", path: `/ai/assistant/actions/${actionId}/${action}`, signal, timeoutMs: 15_000 });
  if (result.ok === false) return result;
  return { ok: true, data: { noteId: isRecord(result.data) ? positiveInt(result.data.noteId) : null } };
};

/** [추가 5] 저장 제안 승인. 이때 비로소 개인 노트가 만들어진다 */
export const confirmAssistantAction = (actionId: string, signal?: AbortSignal) => sendAssistantAction(actionId, "confirm", signal);

/** [추가 5] 저장 제안 거절. 노트는 만들어지지 않는다 */
export const rejectAssistantAction = (actionId: string, signal?: AbortSignal) => sendAssistantAction(actionId, "reject", signal);
