import { answerQuestion, questionTerms, summarizeNote, type AssistantDocument } from "@/mocks/demoApi/assistantRules";
import { fail, isRecord, ok, parsePositiveInt, type DemoAsyncHandler, type DemoResult } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import { demoStoreBridge } from "@/stores/demoStoreBridge";
import { toDemoNumber } from "@/shared/demo/demoIds";

/**
 * 데모 AI 도우미 — POST /ai/assistant와 같은 본문({question, currentNoteId})을 받아 같은 모양으로 답한다.
 * 데모 모드에는 AI 서버가 없어 규칙으로 답하고(aiGenerated: false), 자료는 다른 데모 API를 불러 찾는다.
 * 그래서 권한 판정(내 노트, 내가 멤버인 프로젝트의 파일, 내 캘린더)은 각 데모 API의 판정을 그대로 따른다.
 * steps·cards는 챗봇 공통 뼈대(SCRUM-203)에 FE가 제안한 응답 확장이다.
 */

/** 다른 데모 API를 부른다(GET만) */
export type DemoDispatch = (path: string) => Promise<DemoResult>;

const QUESTION_MAX = 500;
const MAX_NOTES_READ = 50;
const MAX_FILE_CARDS = 6;
const MAX_EVENT_CARDS = 8;
const SNIPPET_MAX = 140;
const DAY_MS = 24 * 60 * 60 * 1000;
/** 데모 날짜 계산의 기준 timezone(KST, +09:00) */
const KST_OFFSET = "+09:00";

const SUMMARY_PATTERN = /요약|정리해/;
const SCHEDULE_PATTERN = /일정|스케줄|캘린더|마감|회의\s*언제|이번\s*주|다음\s*주|오늘|내일/;
const FILE_PATTERN = /파일|첨부|보고서|pdf|pptx?|xlsx?|docx?|hwp/i;
const NOTE_PATTERN = /노트|메모/;
/** 낱말 전체가 확장자이면 이름에서 찾지 않고 확장자로 거른다 */
const EXTENSION_WORD = /^(pdf|pptx?|xlsx?|docx?|hwp)$/i;
/** 찾을 낱말에서 뺄 말(무엇을 찾는지를 가리킬 뿐 자료 이름이 아니다) */
const INTENT_WORDS = new Set(["파일", "첨부", "노트", "메모", "찾아줘", "찾아", "보여줘", "작성한", "이전에", "지난", "관련", "프로젝트에서", "프로젝트"]);

const TEXT = {
  summaryIntro: "「{title}」의 핵심 내용이에요.",
  summaryEmpty: "「{title}」에는 요약할 내용이 아직 없어요.",
  noteMissing: "지금 열린 노트를 읽지 못했어요. 노트를 다시 연 뒤 물어봐 주세요.",
  scheduleFound: "{range} 일정은 {count}건이에요.",
  scheduleNone: "{range}에는 등록된 일정이 없어요.",
  filesFound: "찾은 파일 {count}개예요. 카드를 누르면 그 프로젝트의 파일 화면으로 가요.",
  filesNone: "질문과 맞는 파일을 찾지 못했어요. 파일 이름에 들어간 낱말로 다시 물어봐 주세요.",
  notesFound: "관련 노트 {count}개를 찾았어요.",
  notesNone: "질문과 맞는 노트를 찾지 못했어요.",
  answerIntro: "찾은 자료에서 관련 내용을 골랐어요.",
  noEvidence: "관련 자료를 찾지 못했어요. 다른 낱말로 물어봐 주세요.",
  stepNote: "열린 노트 읽기",
  stepCalendar: "내 캘린더 조회",
  stepFiles: "프로젝트 파일 {count}개 검색",
  stepNotes: "내 노트 {count}개 검색",
  stepHub: "지식 허브 문서 {count}개 검색",
  stepCompany: "전사 문서 {count}개 검색",
  rangeThisWeek: "이번 주",
  rangeNextWeek: "다음 주",
  rangeToday: "오늘",
  rangeTomorrow: "내일",
} as const;

const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));
/** 카드에 보일 한 줄. 제목·소제목이 아닌 본문 줄 중 찾는 낱말이 든 줄(없으면 첫 본문 줄) */
const snippetOf = (content: string, terms: string[]) => {
  const lines = content
    .split("\n")
    .filter((line) => !/^\s{0,3}(#|\|)/.test(line))
    .map((line) => line.replace(/^[>*\-\s\d.)[\]xX]+/, "").trim())
    .filter(Boolean);
  const line = lines.find((item) => terms.some((term) => item.toLocaleLowerCase().includes(term))) ?? lines[0] ?? "";
  return line.length > SNIPPET_MAX ? `${line.slice(0, SNIPPET_MAX - 1)}…` : line;
};
const step = (label: string) => ({ label, status: "done" });
const reply = (mode: "SUMMARY" | "KB_ANSWER" | "NO_EVIDENCE", answer: string, steps: unknown[], cards: unknown[], sources: unknown[] = []) =>
  ok({ mode, found: mode !== "NO_EVIDENCE", answer, aiGenerated: false, sources, steps, cards });

interface PageDto<T> {
  items?: T[] | null;
  hasNext?: boolean;
  nextCursor?: string | null;
}

/** 날짜(YYYY-MM-DD)의 KST 0시 시각 */
const kstStart = (date: string) => new Date(`${date}T00:00:00${KST_OFFSET}`);
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** 질문이 가리키는 기간 [from, to). 기본은 이번 주(월~일, KST) */
export const scheduleRange = function (question: string, today: string): { from: Date; to: Date; label: string } {
  if (/내일/.test(question)) return { from: kstStart(addDays(today, 1)), to: kstStart(addDays(today, 2)), label: TEXT.rangeTomorrow };
  if (/오늘/.test(question)) return { from: kstStart(today), to: kstStart(addDays(today, 1)), label: TEXT.rangeToday };
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const monday = addDays(today, weekday === 0 ? -6 : 1 - weekday);
  const start = /다음\s*주/.test(question) ? addDays(monday, 7) : monday;
  return { from: kstStart(start), to: kstStart(addDays(start, 7)), label: /다음\s*주/.test(question) ? TEXT.rangeNextWeek : TEXT.rangeThisWeek };
};

export const createAssistantHandler = function (dispatch: DemoDispatch, today: () => string): DemoAsyncHandler {
  const read = async <T,>(path: string): Promise<T | null> => {
    const result = await dispatch(path);
    return result.ok ? (result.data as T) : null;
  };

  const summarize = async (noteId: number): Promise<DemoResult> => {
    const note = await read<{ id: number; title: string; content: string | null; updatedAt: string }>(`/me/notes/${noteId}`);
    if (!note) return reply("NO_EVIDENCE", TEXT.noteMissing, [step(TEXT.stepNote)], []);
    const summary = summarizeNote(note.content ?? "");
    const card = { type: "note", noteId: note.id, title: note.title, snippet: null, updatedAt: note.updatedAt };
    if (summary.points.length === 0) return reply("NO_EVIDENCE", fill(TEXT.summaryEmpty, { title: note.title }), [step(TEXT.stepNote)], [card]);
    const answer = [fill(TEXT.summaryIntro, { title: note.title }), ...summary.points.map((point) => `- ${point}`)].join("\n");
    return reply("SUMMARY", answer, [step(TEXT.stepNote)], [card]);
  };

  const schedule = async (question: string): Promise<DemoResult> => {
    const range = scheduleRange(question, today());
    const query = new URLSearchParams({ from: range.from.toISOString(), to: range.to.toISOString(), page: "0", size: "100" });
    const page = await read<PageDto<{ source: string; title: string; startAt: string; endAt: string; allDay: boolean; projectId: number | null }>>(`/me/calendar?${query}`);
    if (!page) return fail(500, DEMO_TEXT.storageFailed);
    const items = page.items ?? [];
    const cards = items.slice(0, MAX_EVENT_CARDS).map((item) => ({ type: "event", ...item }));
    const answer = fill(items.length > 0 ? TEXT.scheduleFound : TEXT.scheduleNone, { range: range.label, count: items.length });
    return reply(items.length > 0 ? "KB_ANSWER" : "NO_EVIDENCE", answer, [step(TEXT.stepCalendar)], cards);
  };

  const files = async (question: string): Promise<DemoResult> => {
    const bridge = demoStoreBridge();
    if (!bridge) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const state = bridge.read();
    const me = state.currentUserId;
    const terms = questionTerms(question).filter((term) => !INTENT_WORDS.has(term) && !EXTENSION_WORD.test(term));
    const extension = /pdf|pptx?|xlsx?|docx?|hwp/i.exec(question)?.[0].toLocaleLowerCase() ?? null;
    const found: { projectId: number; projectName: string; file: { id: number; originalName: string; createdAt: string }; score: number }[] = [];
    let searched = 0;
    // 내가 PM이거나 멤버인 프로젝트만 본다. 파일 기능이 꺼졌거나 볼 수 없으면 파일 API가 거절한다
    for (const project of state.projects.filter((p) => p.pmId === me || p.members.some((m) => m.userId === me))) {
      const projectId = toDemoNumber("project", project.id);
      const page = await read<PageDto<{ id: number; originalName: string; createdAt: string }>>(`/projects/${projectId}/files?size=100`);
      for (const file of page?.items ?? []) {
        searched += 1;
        const name = file.originalName.toLocaleLowerCase();
        const score = terms.filter((term) => name.includes(term) || project.name.toLocaleLowerCase().includes(term)).length + (extension && name.endsWith(`.${extension}`) ? 1 : 0);
        if (score > 0 || (terms.length === 0 && !extension)) found.push({ projectId, projectName: project.name, file, score });
      }
    }
    const picked = found.sort((a, b) => b.score - a.score || b.file.createdAt.localeCompare(a.file.createdAt)).slice(0, MAX_FILE_CARDS);
    const cards = picked.map(({ projectId, projectName, file }) => ({ type: "file", projectId, fileId: file.id, name: file.originalName, projectName, createdAt: file.createdAt }));
    const steps = [step(fill(TEXT.stepFiles, { count: searched }))];
    return cards.length > 0 ? reply("KB_ANSWER", fill(TEXT.filesFound, { count: cards.length }), steps, cards) : reply("NO_EVIDENCE", TEXT.filesNone, steps, []);
  };

  /** 내 노트 목록과 본문(최근 수정 순 최대 50개) */
  const myNotes = async (): Promise<(AssistantDocument & { noteId: number; updatedAt: string })[]> => {
    const page = await read<PageDto<{ id: number; title: string; updatedAt: string }>>("/me/notes?size=100");
    const recent = [...(page?.items ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, MAX_NOTES_READ);
    const details = await Promise.all(recent.map((item) => read<{ id: number; title: string; content: string | null; updatedAt: string }>(`/me/notes/${item.id}`)));
    return details.filter((note) => note !== null).map((note) => ({ id: `note:${note.id}`, noteId: note.id, title: note.title, content: note.content ?? "", updatedAt: note.updatedAt }));
  };

  const notes = async (question: string): Promise<DemoResult> => {
    const all = await myNotes();
    const terms = questionTerms(question).filter((term) => !INTENT_WORDS.has(term));
    const answer = answerQuestion(terms.join(" "), all);
    const steps = [step(fill(TEXT.stepNotes, { count: all.length }))];
    const cards = answer.sources.map((doc) => {
      const note = all.find((item) => item.id === doc.id);
      return { type: "note", noteId: note?.noteId, title: doc.title, snippet: snippetOf(doc.content, terms), updatedAt: note?.updatedAt ?? null };
    });
    return cards.length > 0 ? reply("KB_ANSWER", fill(TEXT.notesFound, { count: cards.length }), steps, cards) : reply("NO_EVIDENCE", TEXT.notesNone, steps, []);
  };

  /** 기본: 전사 문서, 승인된 지식 허브 문서, 내 노트에서 찾는다 */
  const knowledge = async (question: string): Promise<DemoResult> => {
    const hub = await read<PageDto<{ registrationId: number; versionNo: number; title: string; content: string }>>("/knowledge-hub/entries?size=100");
    const entries = hub?.items ?? [];
    const companies = (await read<{ id: number; title: string; content: string }[]>("/knowledge-hub/company-notes")) ?? [];
    const all = await myNotes();
    const documents: AssistantDocument[] = [
      ...companies.map((note) => ({ id: `company:${note.id}`, title: note.title, content: note.content })),
      ...entries.map((entry) => ({ id: `entry:${entry.registrationId}`, title: entry.title, content: entry.content })),
      ...all,
    ];
    const answer = answerQuestion(question, documents);
    const terms = questionTerms(question);
    const steps = [step(fill(TEXT.stepCompany, { count: companies.length })), step(fill(TEXT.stepHub, { count: entries.length })), step(fill(TEXT.stepNotes, { count: all.length }))];
    if (answer.lines.length === 0) return reply("NO_EVIDENCE", TEXT.noEvidence, steps, []);
    const sources = answer.sources.flatMap((doc) => {
      const entry = entries.find((item) => `entry:${item.registrationId}` === doc.id);
      return entry ? [{ registrationId: entry.registrationId, versionNo: entry.versionNo, title: entry.title }] : [];
    });
    const cards = answer.sources.map((doc) => {
      const entry = entries.find((item) => `entry:${item.registrationId}` === doc.id);
      if (entry) return { type: "kb", registrationId: entry.registrationId, versionNo: entry.versionNo, title: entry.title, snippet: snippetOf(entry.content, terms) };
      const company = companies.find((item) => `company:${item.id}` === doc.id);
      if (company) return { type: "company", companyNoteId: company.id, title: company.title, snippet: snippetOf(company.content, terms) };
      const note = all.find((item) => item.id === doc.id);
      return { type: "note", noteId: note?.noteId, title: doc.title, snippet: snippetOf(doc.content, terms), updatedAt: note?.updatedAt ?? null };
    });
    return reply("KB_ANSWER", [TEXT.answerIntro, ...answer.lines.map((line) => `- ${line}`)].join("\n"), steps, cards, sources);
  };

  return ({ method, url, body }) => {
    if (url.pathname !== "/ai/assistant") return null;
    if (method !== "POST") return fail(404, DEMO_TEXT.notFound);
    if (!demoStoreBridge()) return fail(503, DEMO_TEXT.demoStoreUnavailable);
    const question = isRecord(body) && typeof body.question === "string" ? body.question.trim() : "";
    if (!question || question.length > QUESTION_MAX) return fail(400, DEMO_TEXT.invalidRequest);
    const rawNoteId = body?.currentNoteId;
    const noteId = rawNoteId === null || rawNoteId === undefined ? null : parsePositiveInt(String(rawNoteId));
    if (rawNoteId !== null && rawNoteId !== undefined && noteId === null) return fail(400, DEMO_TEXT.invalidRequest);
    if (noteId !== null && SUMMARY_PATTERN.test(question)) return summarize(noteId);
    if (SCHEDULE_PATTERN.test(question)) return schedule(question);
    if (FILE_PATTERN.test(question)) return files(question);
    if (NOTE_PATTERN.test(question)) return notes(question);
    return knowledge(question);
  };
};
