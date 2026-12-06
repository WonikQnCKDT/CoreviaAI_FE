import { defineLabels } from "@/shared/i18n/defineLabels";

/** pages/knowledge/page.tsx 화면 문구. 지식 허브는 노트 화면으로 옮겼고, 이 주소는 회의록·이슈에서 저장한 데모 문서 보기만 남았다 */
export const KNOWLEDGE_PAGE_TEXT = defineLabels("screen.knowledge.page", {
  demoDocNotice: "회의록·이슈에서 저장한 데모 지식 문서입니다. 지식 허브는 노트 화면에서 봅니다.",
  goNotes: "노트의 지식 허브로 가기",
});
