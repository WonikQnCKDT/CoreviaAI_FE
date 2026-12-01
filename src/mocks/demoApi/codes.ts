import { MAX_SORT_ORDER, MIN_SORT_ORDER } from "@/features/admin/api/adminCodeApi";
import { DEMO_TEXT } from "@/mocks/demoApi/text";
import {
  descendingPage,
  everyOrNull,
  fail,
  isRecord,
  nextId,
  ok,
  storedData,
  type DemoContext,
  type DemoHandler,
  type DemoResult,
} from "@/mocks/demoApi/http";

/**
 * 데모 공통 코드 API (Confluence 02-3). 코드 값·라벨 키·사용 여부는 고정이고 정렬 순서만 바꾼다.
 * 관리 목록은 페이지 없이 전체, 화면용 GET /codes/{group}은 사용 중인 코드만 준다.
 */
export const DEMO_CODES_STORAGE_KEY = "coreviaai-demo-api-codes-v1";

interface CodeGroupDto {
  id: number;
  groupCode: string;
  labelKey: string;
  createdAt: string;
  updatedAt: string;
}

interface CodeDto {
  id: number;
  groupCode: string;
  code: string;
  labelKey: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface CodeHistoryDto {
  id: number;
  action: string;
  actorUserId: number | null;
  actorName: string | null;
  details: { groupCode: string; code: string; sortOrder: { before: number; after: number } };
  ipAddress: string | null;
  occurredAt: string;
}

interface DemoCodeData {
  codes: CodeDto[];
  histories: { codeId: number; entry: CodeHistoryDto }[];
}

const SEED_AT = "2026-11-02T00:00:00Z";

const GROUP_CODES: Record<string, string[]> = {
  RISK_LEVEL: ["NORMAL", "CAUTION", "DANGER"],
  TASK_STATUS: ["TODO", "IN_PROGRESS", "REVIEW", "DONE"],
  REQUEST_RESULT: ["SUCCESS", "FAILURE"],
  PROJECT_STATUS: ["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"],
};

export const demoCodeGroups: CodeGroupDto[] = Object.keys(GROUP_CODES).map((groupCode, index) => ({
  id: index + 1,
  groupCode,
  labelKey: `codeGroup.${groupCode}`,
  createdAt: SEED_AT,
  updatedAt: SEED_AT,
}));

const seedCodes = (): CodeDto[] =>
  Object.entries(GROUP_CODES).flatMap(([groupCode, codes]) => codes.map((code, index) => ({ groupCode, code, sortOrder: index + 1 }))).map((item, index) => ({
    id: index + 1,
    ...item,
    labelKey: `code.${item.groupCode}.${item.code}`,
    active: true,
    createdAt: SEED_AT,
    updatedAt: SEED_AT,
  }));

const isCode = (value: unknown) =>
  isRecord(value) && Number.isInteger(value.id) && typeof value.groupCode === "string" && typeof value.code === "string" && Number.isInteger(value.sortOrder);

const parse = (raw: unknown): DemoCodeData | null => {
  if (!isRecord(raw)) return null;
  const codes = everyOrNull<CodeDto>(raw.codes, isCode);
  const histories = everyOrNull<DemoCodeData["histories"][number]>(raw.histories, (item) => isRecord(item) && Number.isInteger(item.codeId) && isRecord(item.entry));
  return codes && histories ? { codes, histories } : null;
};

/** 02-3 경로 형식. 위반은 400 */
const GROUP_CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,49}$/;
const CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,39}$/;

const bySortOrder = (a: CodeDto, b: CodeDto) => a.sortOrder - b.sortOrder || a.id - b.id;

export const createCodeHandler = function (context: DemoContext): DemoHandler {
  const store = storedData(context.storage, DEMO_CODES_STORAGE_KEY, parse, (): DemoCodeData => ({ codes: seedCodes(), histories: [] }));
  const groupExists = (groupCode: string) => demoCodeGroups.some((group) => group.groupCode === groupCode);

  const changeSortOrder = (groupCode: string, code: string, body: Record<string, unknown> | null): DemoResult => {
    const sortOrder = body?.sortOrder;
    if (typeof sortOrder !== "number" || !Number.isInteger(sortOrder) || sortOrder < MIN_SORT_ORDER || sortOrder > MAX_SORT_ORDER) {
      return fail(400, DEMO_TEXT.invalidRequest);
    }
    const data = store.read();
    const current = data.codes.find((item) => item.groupCode === groupCode && item.code === code);
    if (!current) return fail(404, DEMO_TEXT.codeNotFound);
    // 같은 값이면 변경·이력을 남기지 않는다(명세).
    if (current.sortOrder === sortOrder) return ok(current);
    const at = context.now().toISOString();
    const next = { ...current, sortOrder, updatedAt: at };
    data.codes = data.codes.map((item) => (item.id === current.id ? next : item));
    const { userId, name } = context.actor();
    data.histories.push({
      codeId: current.id,
      entry: {
        id: nextId(data.histories.map((item) => item.entry.id)),
        action: "CODE_CHANGED",
        actorUserId: userId,
        actorName: name,
        details: { groupCode, code, sortOrder: { before: current.sortOrder, after: sortOrder } },
        ipAddress: null,
        occurredAt: at,
      },
    });
    return store.write(data) ? ok(next) : fail(500, DEMO_TEXT.storageFailed);
  };

  return ({ method, url, body }) => {
    const path = url.pathname;
    if (path === "/admin/code-groups") return method === "GET" ? ok(demoCodeGroups) : fail(404, DEMO_TEXT.notFound);

    const screen = /^\/codes\/([^/]+)$/.exec(path);
    if (screen) {
      const groupCode = decodeURIComponent(screen[1]);
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      if (!GROUP_CODE_PATTERN.test(groupCode)) return fail(400, DEMO_TEXT.invalidRequest);
      const group = demoCodeGroups.find((item) => item.groupCode === groupCode);
      if (!group) return fail(404, DEMO_TEXT.codeGroupNotFound);
      const codes = store
        .read()
        .codes.filter((item) => item.groupCode === groupCode && item.active)
        .sort(bySortOrder)
        .map(({ code, labelKey, sortOrder }) => ({ code, labelKey, sortOrder }));
      return ok({ groupCode, labelKey: group.labelKey, codes });
    }

    const match = /^\/admin\/code-groups\/([^/]+)\/codes(?:\/([^/]+)(\/histories)?)?$/.exec(path);
    if (!match) return null;
    const groupCode = decodeURIComponent(match[1]);
    const code = match[2] === undefined ? null : decodeURIComponent(match[2]);
    if (!GROUP_CODE_PATTERN.test(groupCode) || (code !== null && !CODE_PATTERN.test(code))) return fail(400, DEMO_TEXT.invalidRequest);
    if (!groupExists(groupCode)) return fail(404, DEMO_TEXT.codeGroupNotFound);
    if (code === null) {
      if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
      return ok(store.read().codes.filter((item) => item.groupCode === groupCode).sort(bySortOrder));
    }
    if (!match[3]) return method === "PATCH" ? changeSortOrder(groupCode, code, body) : fail(404, DEMO_TEXT.notFound);
    if (method !== "GET") return fail(404, DEMO_TEXT.notFound);
    const data = store.read();
    const target = data.codes.find((item) => item.groupCode === groupCode && item.code === code);
    if (!target) return fail(404, DEMO_TEXT.codeNotFound);
    const result = descendingPage(
      data.histories.filter((item) => item.codeId === target.id).map((item) => item.entry),
      url.searchParams,
    );
    return result ? ok(result) : fail(400, DEMO_TEXT.invalidRequest);
  };
};
