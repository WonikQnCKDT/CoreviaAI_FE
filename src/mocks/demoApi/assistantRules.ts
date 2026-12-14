/**
 * 데모 AI 도우미(POST /ai/assistant)의 규칙 기반 계산. 데모 모드에는 AI 서버가 없어 이 규칙으로 답을 만든다.
 * - 질문: 질문의 낱말이 제목·본문에 얼마나 나오는지로 문서를 고르고, 낱말이 든 줄을 근거로 보여 준다.
 * - 요약: Markdown의 제목·목록·첫 문장에서 핵심 줄을 뽑는다.
 */

export interface AssistantDocument {
  id: string;
  title: string;
  content: string;
}

export interface AssistantAnswer {
  /** 근거 줄(문서 순서). 근거가 없으면 빈 배열 */
  lines: string[];
  /** 근거를 찾은 문서(점수 높은 순, 최대 3개) */
  sources: AssistantDocument[];
}

export interface NoteSummary {
  points: string[];
  /** 본문 글자 수(공백 제외) */
  characters: number;
}

const MAX_SOURCES = 3;
const MAX_LINES = 4;
const MAX_POINTS = 5;
const POINT_MAX_LENGTH = 120;
const TITLE_WEIGHT = 3;
/** 조사·어미처럼 뜻을 가르지 않는 끝말. 낱말 끝에서 한 번만 뗀다 */
const KOREAN_SUFFIXES = ["에서는", "에서", "으로", "에게", "까지", "부터", "은", "는", "이", "가", "을", "를", "에", "의", "도", "와", "과", "로"];
const STOP_WORDS = new Set(["무엇", "뭐야", "어떻게", "알려줘", "알려", "주세요", "있나요", "인가요", "어디", "언제", "누가", "what", "how", "the"]);

/** 질문을 비교할 낱말로 나눈다(2자 이상, 끝 조사 제거, 중복 제거) */
export const questionTerms = function (question: string): string[] {
  const words = question
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((word) => {
      const suffix = KOREAN_SUFFIXES.find((item) => word.length - item.length >= 2 && word.endsWith(item));
      return suffix ? word.slice(0, -suffix.length) : word;
    })
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word));
  return Array.from(new Set(words));
};

const countOf = (text: string, term: string) => {
  let count = 0;
  let index = text.indexOf(term);
  while (index !== -1) {
    count += 1;
    index = text.indexOf(term, index + term.length);
  }
  return count;
};

/** Markdown 줄에서 기호를 떼어 읽을 문장만 남긴다 */
const plainLine = (line: string) =>
  line
    .replace(/^\s{0,3}(#{1,6}\s+|[-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+|>\s?)/, "")
    .replace(/[*_`~]/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .trim();

export const answerQuestion = function (question: string, documents: AssistantDocument[]): AssistantAnswer {
  const terms = questionTerms(question);
  if (terms.length === 0) return { lines: [], sources: [] };
  const scored = documents
    .map((doc) => {
      const title = doc.title.toLocaleLowerCase();
      const content = doc.content.toLocaleLowerCase();
      const score = terms.reduce((sum, term) => sum + countOf(title, term) * TITLE_WEIGHT + countOf(content, term), 0);
      return { doc, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SOURCES);
  const lines: string[] = [];
  for (const { doc } of scored) {
    for (const raw of doc.content.split("\n")) {
      const line = plainLine(raw);
      if (line && terms.some((term) => line.toLocaleLowerCase().includes(term)) && !lines.includes(line)) lines.push(line);
      if (lines.length >= MAX_LINES) break;
    }
    if (lines.length >= MAX_LINES) break;
  }
  // 제목만 맞고 본문 줄이 없으면 가장 맞는 문서의 첫 내용 줄을 보여 준다
  if (lines.length === 0 && scored[0]) {
    const first = scored[0].doc.content.split("\n").map(plainLine).find(Boolean);
    if (first) lines.push(first);
  }
  return { lines, sources: scored.map((item) => item.doc) };
};

const shorten = (text: string) => (text.length > POINT_MAX_LENGTH ? `${text.slice(0, POINT_MAX_LENGTH - 1)}…` : text);

export const summarizeNote = function (markdown: string): NoteSummary {
  const lines = markdown.split("\n");
  const headings: string[] = [];
  const items: string[] = [];
  const sentences: string[] = [];
  let inCode = false;
  for (const raw of lines) {
    if (/^\s*```/.test(raw)) {
      inCode = !inCode;
      continue;
    }
    // 표 줄과 코드 블록은 요약에서 뺀다
    if (inCode || /^\s*\|/.test(raw)) continue;
    const line = plainLine(raw);
    if (!line) continue;
    if (/^\s{0,3}#{1,6}\s/.test(raw)) headings.push(line);
    else if (/^\s*([-*+]|\d+[.)])\s/.test(raw)) items.push(line);
    else sentences.push(line.split(/(?<=[.!?。])\s/)[0]);
  }
  // 소제목 아래 내용이 핵심이고, 소제목만 있으면 소제목을, 아무 구조가 없으면 문단 첫 문장을 쓴다
  const ordered = [...items, ...sentences, ...headings.slice(1)];
  const points = Array.from(new Set(ordered.map(shorten))).slice(0, MAX_POINTS);
  return { points, characters: markdown.replace(/\s/g, "").length };
};
