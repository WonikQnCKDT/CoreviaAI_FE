/**
 * 템플릿 미리보기용 자리표시자 채우기. 노트를 만들 때는 서버(NoteTemplateRenderer)가 채우고,
 * 이 함수는 화면에서 미리 볼 때만 쓴다. 서버와 같은 값 형식(진척률 %, 소요 시간 분, 완료/진행 중)을 쓴다.
 * 사용자에게 {{date}} 같은 원문이 보이지 않도록, 값이 없거나 모르는 자리표시자는 빈칸으로 지운다(서버는 남긴다).
 */

export interface TemplateFillValues {
  date: string;
  title: string;
  linkedTask?: string;
  progress?: number | null;
  durationMinutes?: number | null;
  completed?: boolean;
}

const PLACEHOLDER = /\{\{(\w+)\}\}/g;

export const fillTemplate = (content: string, values: TemplateFillValues): string => {
  const known: Record<string, string> = {
    date: values.date,
    title: values.title,
    linkedTask: values.linkedTask?.trim() ?? "",
    progress: values.progress === null || values.progress === undefined ? "" : `${values.progress}%`,
    duration: values.durationMinutes === null || values.durationMinutes === undefined ? "" : `${values.durationMinutes}분`,
    completion: values.completed === undefined ? "" : values.completed ? "완료" : "진행 중",
  };
  return content.replace(PLACEHOLDER, (_whole, key: string) => (Object.hasOwn(known, key) ? known[key] : ""));
};
