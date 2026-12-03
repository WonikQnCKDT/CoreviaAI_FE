import type { ApiResult } from "@/shared/api/client";

/**
 * 데모 API 공통 도구. 데모 서버들은 실제 API(Confluence 02·03 명세)와 같은 경로·본문을 받아 같은 모양으로 답한다.
 * 오류 본문은 서버처럼 code 없이 status·message만 준다(공통 규약 6절).
 */

export type DemoResult = ApiResult<unknown>;

export interface DemoRequest {
  method: string;
  url: URL;
  /** JSON 객체 본문. 없거나 객체가 아니면 null */
  body: Record<string, unknown> | null;
  /** multipart 본문(파일 올리기). 아니면 null */
  form: FormData | null;
}

/** 요청을 처리하면 결과, 자기 경로가 아니면 null */
export type DemoHandler = (request: DemoRequest) => DemoResult | null;
/** 저장소가 비동기인 데모 API(파일 내용은 IndexedDB) */
export type DemoAsyncHandler = (request: DemoRequest) => DemoResult | Promise<DemoResult> | null;

export interface DemoContext {
  /** removeItem은 지난 버전 저장값을 정리할 때만 쓴다(없으면 남겨 둔다) */
  storage: Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "removeItem">>;
  /** 현재 시각. 테스트에서 고정한다 */
  now: () => Date;
  /** 변경 이력에 남길 사람 */
  actor: () => { userId: number | null; name: string | null };
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
/** 이력에 남기는 데모 접속 IP(실제 값이 아님) */
export const DEMO_IP = "127.0.0.1";

export const ok = (data: unknown): DemoResult => ({ ok: true, data });
/** 오류 결과. code는 화면이 code로 분기하는 API(계정 신청 등)에서만 넣는다 */
export const fail = (status: number, message: string, code: string | null = null): DemoResult => ({
  ok: false,
  failure: { kind: "http", status, code, message },
});

export const isTextOrNull = (value: unknown) => value === null || typeof value === "string";

/** 양의 정수 문자열만 받는다(커서·경로의 id) */
export const parsePositiveInt = (value: string | null | undefined): number | null => {
  if (value === null || value === undefined || !/^[1-9]\d{0,9}$/.test(value)) return null;
  return Number(value);
};

/** size 쿼리. 없으면 기본값, 1~100이 아니면 null(400) */
export const parsePageSize = (value: string | null, fallback = DEFAULT_PAGE_SIZE): number | null => {
  if (value === null) return fallback;
  const size = parsePositiveInt(value);
  return size !== null && size <= MAX_PAGE_SIZE ? size : null;
};

/** 정렬된 목록에서 한 쪽을 자른다. 다음 쪽 커서는 마지막 항목의 id */
export const page = function <T extends { id: number }>(items: T[], size: number) {
  const hasNext = items.length > size;
  const shown = items.slice(0, size);
  return { items: shown, hasNext, nextCursor: hasNext ? String(shown[shown.length - 1].id) : null };
};

/** id 오름차순 커서 목록(cursor보다 큰 id부터) */
export const ascendingPage = function <T extends { id: number }>(items: T[], query: URLSearchParams, fallbackSize = DEFAULT_PAGE_SIZE) {
  const size = parsePageSize(query.get("size"), fallbackSize);
  const cursorText = query.get("cursor");
  const cursor = cursorText === null ? 0 : parsePositiveInt(cursorText);
  if (size === null || cursor === null) return null;
  return page([...items].filter((item) => item.id > cursor).sort((a, b) => a.id - b.id), size);
};

/** id 내림차순 커서 목록(cursor보다 작은 id부터) */
export const descendingPage = function <T extends { id: number }>(items: T[], query: URLSearchParams, fallbackSize = DEFAULT_PAGE_SIZE) {
  const size = parsePageSize(query.get("size"), fallbackSize);
  const cursorText = query.get("cursor");
  const cursor = cursorText === null ? Number.MAX_SAFE_INTEGER : parsePositiveInt(cursorText);
  if (size === null || cursor === null) return null;
  return page([...items].filter((item) => item.id < cursor).sort((a, b) => b.id - a.id), size);
};

export const nextId = (ids: number[]) => ids.reduce((max, id) => Math.max(max, id), 0) + 1;

/**
 * 저장소 한 칸을 읽고 쓴다. 저장값이 없거나 깨졌으면(parse가 null) 시드로 시작한다.
 * 쓰기에 실패하면 false(호출한 쪽이 500으로 알린다).
 */
export const storedData = function <T>(storage: DemoContext["storage"], key: string, parse: (raw: unknown) => T | null, seed: () => T) {
  const read = (): T => {
    try {
      const raw = storage.getItem(key);
      if (raw) return parse(JSON.parse(raw)) ?? seed();
    } catch {
      // 읽지 못하면(JSON이 깨졌거나 저장소를 쓸 수 없으면) 시드로 시작한다.
    }
    return seed();
  };
  const write = (data: T): boolean => {
    try {
      storage.setItem(key, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  };
  return { read, write };
};

/** 배열의 모든 항목이 검사를 통과하면 그 배열, 아니면 null */
export const everyOrNull = function <T>(value: unknown, check: (item: unknown) => boolean): T[] | null {
  return Array.isArray(value) && value.every(check) ? (value as T[]) : null;
};

export const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
