import type { AssistantCard, AssistantReply } from "@/features/assistant/api/assistantApi";
import { ASSISTANT_TEXT as T } from "@/features/assistant/i18n/ko";
import { NOTE_TITLE_MAX } from "@/features/note/utils/noteRules";
import { formatLabel } from "@/shared/i18n/store";

const cardLabel = (card: AssistantCard) => {
  if (card.type === "file") return `${card.name} (${T.cardFile})`;
  if (card.type === "kb") return `${card.title} (${T.cardKb})`;
  if (card.type === "company") return `${card.title} (${T.cardCompany})`;
  if (card.type === "note") return `${card.title} (${T.cardNote})`;
  return card.title;
};

/** AI 답을 내 노트로 저장할 제목과 본문(Markdown). 질문·답·근거 자료 제목을 함께 남긴다(멘토링 12/8: AI 대화를 노트로 저장) */
export const savedNoteOf = function (question: string, reply: AssistantReply) {
  const title = formatLabel(T.savedTitle, { question: question.replace(/\s+/g, " ") }).slice(0, NOTE_TITLE_MAX);
  const sources = reply.cards.map((card) => `- ${cardLabel(card)}`);
  const content = [`## ${T.savedQuestion}`, question, "", `## ${T.savedAnswer}`, reply.answer, ...(sources.length > 0 ? ["", `## ${T.savedSources}`, ...sources] : [])].join("\n");
  return { title, content };
};
