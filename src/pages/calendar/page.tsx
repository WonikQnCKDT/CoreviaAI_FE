import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import PersonalCalendar from "@/features/mywork/components/PersonalCalendar";
import { useServerTodos } from "@/features/mywork/hooks/useServerTodos";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import { findProjectByNumber } from "@/features/project/utils/projectRef";
import { toDemoNumber } from "@/shared/demo/demoIds";
import { useDemoStore } from "@/stores/DemoStore";
import { TODAY } from "@/utils/date";

/** 주소의 날짜(YYYY-MM-DD, 실제 있는 날짜만) */
const validDate = (value: string | null): string | undefined => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : undefined;
};

/**
 * 사이드바 캘린더(FR-PSN-02, 2026-12-09 내 업무 캘린더 탭을 옮김). 데모·api 모드가 같은 화면이다(데모 모드는 데모 API가 답한다).
 * 주소: ?date=YYYY-MM-DD(그 달), ?schedule=ID(노트의 일정 연결: 그 일정 수정 창), ?focus=week(이번 주 마감 강조).
 * 오늘은 api 모드는 한국 날짜, 데모 모드는 데모 기준일이다.
 */
export default function CalendarPage() {
  const { mode } = useAuth();
  const { projects } = useDemoStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { state, reload } = useServerTodos();
  const today = mode === "api" ? kstToday() : TODAY;
  const schedule = searchParams.get("schedule");
  // 데모 일정 ID(s9)는 데모 API 번호로, api 모드는 숫자 ID만
  const initialEventId = !schedule ? undefined : /^\d+$/.test(schedule) ? Number(schedule) : mode !== "api" && /^s\d+$/.test(schedule) ? toDemoNumber("schedule", schedule) : undefined;
  const projectName = (projectId: number) => findProjectByNumber(projects, projectId, mode)?.name ?? `#${projectId}`;

  return (
    <PersonalCalendar
      today={today}
      initialDate={validDate(searchParams.get("date"))}
      initialEventId={initialEventId}
      focusWeek={searchParams.get("focus") === "week"}
      todos={state.phase === "ready" ? state.active.filter((item) => item.source === "personal") : null}
      todosFailed={state.phase === "error"}
      reloadTodos={reload}
      projectName={projectName}
      onOpenWorklog={(date) => navigate(`/?tab=journal&date=${date}`)}
    />
  );
}
