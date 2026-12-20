import { defineLabels } from "@/shared/i18n/defineLabels";

/** 프로젝트 상세 회의록 탭 문구(SCRUM-191, 회의록은 노트로 작성). {date}·{weekday}·{count}는 FE가 값을 넣는 자리 */
export const MEETING_TEXT = defineLabels("meeting.notes", {
  title: "회의록",
  description: "이 프로젝트에 공유된 '회의록' 태그 노트입니다.",
  newInNotes: "노트에서 새 회의록",
  loading: "회의록을 불러오는 중입니다",
  loadFailed: "회의록을 불러오지 못했습니다.",
  retry: "다시 시도",
  unavailable: "이 프로젝트는 노트 기능을 쓰지 않아 회의록을 볼 수 없습니다.",
  searchLabel: "회의록 제목 검색",
  searchPlaceholder: "제목으로 검색",
  count: "회의록 {count}개",
  empty: "회의록이 없습니다.",
  emptyHint: "노트에서 '회의록' 태그를 달고 이 프로젝트에 공유하면 여기에 보입니다.",
  emptySearch: "검색에 맞는 회의록이 없습니다.",
  select: "회의록을 고르면 여기에 보입니다.",
  updated: "{date} ({weekday}) 수정",
  untitled: "제목 없음",
  emptyBody: "본문이 없습니다.",
  detailLoading: "본문을 불러오는 중입니다",
  detailFailed: "본문을 불러오지 못했습니다.",
  openInNotes: "노트에서 열기",
  readOnlyNote: "다른 멤버가 쓴 회의록이라 읽기만 할 수 있습니다.",
});
