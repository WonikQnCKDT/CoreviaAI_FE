/** URL 파라미터의 양의 정수 ID를 읽는다. 없거나 정수가 아니면 null */
export const parseRouteId = (value: string | null): number | null => {
  if (value === null || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};
