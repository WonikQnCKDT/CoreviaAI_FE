import type { ReactNode } from "react";
import type { AssistantCard } from "@/features/assistant/api/assistantApi";
import { ASSISTANT_TEXT as T } from "@/features/assistant/i18n/ko";
import { formatLabel } from "@/shared/i18n/store";

/** 카드를 누르면 갈 곳. 갈 곳이 없으면(볼 수 없는 프로젝트 등) null이고 카드는 누를 수 없다 */
export type CardTarget = (card: AssistantCard) => string | null;

interface AssistantCardsProps {
  cards: AssistantCard[];
  targetOf: CardTarget;
  onOpen: (path: string) => void;
}

/** 일정은 KST 달력 기준으로 보여 준다(서버 시각은 UTC) */
const KST = "Asia/Seoul";
const DAY_FORMAT = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", weekday: "short", timeZone: KST });
const TIME_FORMAT = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: KST });
const MONTH_DAY = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", timeZone: KST });
const DATE_FORMAT = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "numeric", day: "numeric", timeZone: KST });

const EVENT_KIND: Record<string, () => string> = {
  PERSONAL: () => T.eventPersonal,
  TASK: () => T.eventTask,
  MILESTONE: () => T.eventMilestone,
  MEETING: () => T.eventMeeting,
};
const EVENT_ICON: Record<string, string> = { PERSONAL: "ri-user-line", TASK: "ri-task-line", MILESTONE: "ri-flag-2-line", MEETING: "ri-team-line" };

/** 파일 확장자별 아이콘과 색(색만으로 뜻을 전하지 않게 확장자 글자를 함께 쓴다) */
const fileBadge = (name: string) => {
  const ext = /\.([a-z0-9]{1,5})$/i.exec(name)?.[1].toLowerCase() ?? "";
  if (ext === "pdf") return { ext, className: "bg-rose-50 text-rose-700" };
  if (["doc", "docx", "hwp", "txt", "md"].includes(ext)) return { ext, className: "bg-primary-50 text-primary-700" };
  if (["xls", "xlsx", "csv"].includes(ext)) return { ext, className: "bg-emerald-50 text-emerald-700" };
  if (["ppt", "pptx"].includes(ext)) return { ext, className: "bg-amber-50 text-amber-800" };
  return { ext: ext || "file", className: "bg-background-100 text-foreground-600" };
};

const dateText = (value: string | null) => (value ? DATE_FORMAT.format(new Date(value)) : "");
const DAY_MS = 24 * 60 * 60 * 1000;

/** 시간 칸: 하루 넘게 이어지는 종일 일정은 끝나는 날(~11. 13.), 하루 종일이면 "종일", 아니면 시작 시각 */
const whenText = (card: Extract<AssistantCard, { type: "event" }>) => {
  const start = Date.parse(card.startAt);
  const end = Date.parse(card.endAt);
  if (card.allDay && end - start > DAY_MS) return formatLabel(T.eventUntil, { date: MONTH_DAY.format(new Date(end - 1)) });
  return card.allDay ? T.eventAllDay : TIME_FORMAT.format(new Date(start));
};

function CardShell({ path, onOpen, label, children }: { path: string | null; onOpen: (path: string) => void; label: string; children: ReactNode }) {
  const className = "flex w-full min-w-0 items-start gap-2.5 rounded-lg border border-background-200 bg-background-50 px-3 py-2.5 text-left";
  if (!path) return <div className={className}>{children}</div>;
  return (
    <button type="button" title={label} aria-label={label} onClick={() => onOpen(path)} className={`${className} cursor-pointer transition-colors hover:border-primary-300 hover:bg-primary-50/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500`}>
      {children}
    </button>
  );
}

/** 일정 카드는 하루 단위로 묶어 작은 주간 목록으로 보여 준다 */
function EventList({ cards, targetOf, onOpen }: { cards: Extract<AssistantCard, { type: "event" }>[]; targetOf: CardTarget; onOpen: (path: string) => void }) {
  const days = new Map<string, typeof cards>();
  for (const card of [...cards].sort((a, b) => a.startAt.localeCompare(b.startAt))) {
    const key = DAY_FORMAT.format(new Date(card.startAt));
    days.set(key, [...(days.get(key) ?? []), card]);
  }
  return (
    <div className="overflow-hidden rounded-lg border border-background-200 bg-background-50">
      {[...days.entries()].map(([day, items]) => (
        <div key={day} className="flex gap-3 border-b border-background-200 px-3 py-2 last:border-b-0">
          <p className="w-[68px] shrink-0 pt-1 text-[11.5px] font-semibold tabular-nums text-foreground-700">{day}</p>
          <ul className="min-w-0 flex-1 space-y-1">
            {items.map((card, index) => {
              const path = targetOf(card);
              const kind = EVENT_KIND[card.source]?.() ?? T.eventOther;
              const body = (
                <>
                  <span className="w-[52px] shrink-0 text-[11px] tabular-nums text-foreground-500">{whenText(card)}</span>
                  <i className={`${EVENT_ICON[card.source] ?? "ri-calendar-line"} text-[13px] text-foreground-400`} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-foreground-900">{card.title}</span>
                  <span className="shrink-0 rounded bg-background-100 px-1.5 py-[1px] text-[10px] text-foreground-600">{kind}</span>
                </>
              );
              return (
                <li key={`${card.source}-${card.startAt}-${index}`}>
                  {path ? (
                    <button type="button" title={T.openEvent} onClick={() => onOpen(path)} className="flex min-h-7 w-full cursor-pointer items-center gap-2 rounded px-1 text-left hover:bg-background-100">
                      {body}
                    </button>
                  ) : (
                    <div className="flex min-h-7 items-center gap-2 px-1">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** 답 아래 카드 목록. 종류별로 그리고, 일정은 날짜별 목록으로 묶는다 */
export default function AssistantCards({ cards, targetOf, onOpen }: AssistantCardsProps) {
  const events = cards.filter((card): card is Extract<AssistantCard, { type: "event" }> => card.type === "event");
  const others = cards.filter((card) => card.type !== "event");
  if (cards.length === 0) return null;
  return (
    <div className="mt-2.5 space-y-1.5">
      {events.length > 0 && <EventList cards={events} targetOf={targetOf} onOpen={onOpen} />}
      {others.map((card) => {
        const path = targetOf(card);
        if (card.type === "file") {
          const badge = fileBadge(card.name);
          return (
            <CardShell key={`file-${card.projectId}-${card.fileId}`} path={path} onOpen={onOpen} label={`${card.name} · ${T.openFile}`}>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[10px] font-bold uppercase ${badge.className}`}>{badge.ext}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-medium text-foreground-950">{card.name}</span>
                <span className="mt-0.5 block truncate text-[11px] text-foreground-500">{[card.projectName, dateText(card.createdAt)].filter(Boolean).join(" · ")}</span>
              </span>
              {path && <i className="ri-arrow-right-up-line mt-0.5 text-[14px] text-foreground-400" aria-hidden="true" />}
            </CardShell>
          );
        }
        const isKb = card.type !== "note";
        const key = card.type === "kb" ? `kb-${card.registrationId}` : card.type === "company" ? `company-${card.companyNoteId}` : `note-${card.noteId}`;
        const kind = card.type === "kb" ? T.cardKb : card.type === "company" ? T.cardCompany : T.cardNote;
        const meta = card.type === "kb" ? (card.versionNo ? formatLabel(T.cardVersion, { version: card.versionNo }) : "") : card.type === "note" ? dateText(card.updatedAt) : "";
        return (
          <CardShell key={key} path={path} onOpen={onOpen} label={`${card.title} · ${isKb ? kind : T.openNote}`}>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${isKb ? "bg-primary-50 text-primary-700" : "bg-background-100 text-foreground-600"}`}>
              <i className={`${isKb ? "ri-book-open-line" : "ri-sticky-note-line"} text-[16px]`} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="min-w-0 truncate text-[12.5px] font-medium text-foreground-950">{card.title}</span>
                <span className="shrink-0 rounded border border-background-200 px-1 text-[10px] text-foreground-500">{kind}</span>
              </span>
              {card.snippet && <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-[17px] text-foreground-600">{card.snippet}</span>}
              {meta && <span className="mt-0.5 block text-[10.5px] text-foreground-400">{meta}</span>}
            </span>
            {path && <i className="ri-arrow-right-up-line mt-0.5 text-[14px] text-foreground-400" aria-hidden="true" />}
          </CardShell>
        );
      })}
    </div>
  );
}
