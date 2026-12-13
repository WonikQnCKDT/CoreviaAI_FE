/**
 * 업무별 고정 색. 업무 번호로 정해서 프로젝트 캘린더·간트 어디서나 같은 업무는 같은 색이다(보이는 달·범위와 상관없음).
 * - 빨강 계열은 지연 표시, 초록은 완료·프로젝트 일정 표시와 헷갈려 쓰지 않는다.
 * - 비슷해 보이는 색(노랑·주황, 파랑·하늘)은 함께 두지 않는다.
 * Tailwind가 클래스를 찾을 수 있게 클래스 이름은 모두 문자열 그대로 적는다.
 */
export interface TaskColor {
  /** 캘린더 칸 왼쪽 색 막대 */
  stripe: string;
  /** 이름 앞 작은 색 표시 */
  swatch: string;
  /** 간트 계획 막대(연한 바탕 + 테두리) */
  track: string;
  /** 간트 진척 막대 */
  fill: string;
}

export const TASK_COLORS: readonly TaskColor[] = [
  { stripe: "border-l-primary-500", swatch: "bg-primary-500", track: "border-primary-300 bg-primary-100", fill: "bg-primary-500" },
  { stripe: "border-l-amber-500", swatch: "bg-amber-500", track: "border-amber-300 bg-amber-100", fill: "bg-amber-500" },
  { stripe: "border-l-violet-500", swatch: "bg-violet-500", track: "border-violet-300 bg-violet-100", fill: "bg-violet-500" },
  { stripe: "border-l-accent-500", swatch: "bg-accent-500", track: "border-accent-300 bg-accent-100", fill: "bg-accent-500" },
  { stripe: "border-l-lime-600", swatch: "bg-lime-600", track: "border-lime-300 bg-lime-100", fill: "bg-lime-600" },
  { stripe: "border-l-fuchsia-500", swatch: "bg-fuchsia-500", track: "border-fuchsia-300 bg-fuchsia-100", fill: "bg-fuchsia-500" },
  { stripe: "border-l-slate-500", swatch: "bg-slate-500", track: "border-slate-300 bg-slate-100", fill: "bg-slate-500" },
];

/** 업무 번호(서버 업무 ID, 데모 업무 ID 문자열)로 색 번호를 정한다 */
export const taskColorIndex = function (taskId: number | string): number {
  if (typeof taskId === "number") return ((Math.trunc(taskId) % TASK_COLORS.length) + TASK_COLORS.length) % TASK_COLORS.length;
  let total = 0;
  for (let i = 0; i < taskId.length; i += 1) total = (total * 31 + taskId.charCodeAt(i)) % 100003;
  return total % TASK_COLORS.length;
};

export const taskColorOf = function (taskId: number | string): TaskColor {
  return TASK_COLORS[taskColorIndex(taskId)];
};
