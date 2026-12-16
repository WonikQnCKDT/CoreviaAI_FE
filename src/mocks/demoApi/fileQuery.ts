import { FILE_SEARCH_MAX } from "@/features/file/api/fileSpace";
import { fileKindOf, isFileKind, type FileKind } from "@/features/file/utils/fileKinds";
import { fail, ok, page, parsePageSize, parsePositiveInt, type DemoResult } from "@/mocks/demoApi/http";
import { DEMO_TEXT } from "@/mocks/demoApi/text";

/**
 * 데모 파일 목록 조건 — 08 명세 '목록 조회' 쿼리(q·sort·type·favorite, SCRUM-207). 프로젝트 파일과 개인 파일이 같이 쓴다.
 * 검색어는 정규식이 아니라 글자 그대로 찾는다(%·_·\도 그 글자). 알 수 없는 값은 400이다.
 * 커서는 "마지막 id"에 조건 지문을 붙인 값이라, 다른 조건의 커서를 쓰면 400(INVALID_CURSOR)이다. 기본 조건이면 지문 없이 id만 쓴다.
 */
interface ListCondition {
  q: string;
  sort: "latest" | "oldest";
  type: FileKind | null;
  favorite: boolean;
}

const conditionOf = function (query: URLSearchParams): ListCondition | null {
  const q = (query.get("q") ?? "").trim();
  const sort = query.get("sort") ?? "latest";
  const type = query.get("type");
  const favorite = query.get("favorite");
  if (q.length > FILE_SEARCH_MAX) return null;
  if (sort !== "latest" && sort !== "oldest") return null;
  if (type !== null && !isFileKind(type)) return null;
  if (favorite !== null && favorite !== "true" && favorite !== "false") return null;
  return { q, sort, type: isFileKind(type) ? type : null, favorite: favorite === "true" };
};

/** 조건 지문(FNV-1a 32비트). 기본 조건이면 빈 문자열 */
const fingerprintOf = function ({ q, sort, type, favorite }: ListCondition): string {
  if (q === "" && sort === "latest" && type === null && !favorite) return "";
  let hash = 0x811c9dc5;
  for (const char of JSON.stringify([q, sort, type, favorite])) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
};

/** 커서 → 기준 id. 형식이 틀리거나 다른 조건의 커서면 null */
const cursorIdOf = function (text: string, fingerprint: string): number | null {
  const parts = text.split(".");
  const matches = fingerprint === "" ? parts.length === 1 : parts.length === 2 && parts[1] === fingerprint;
  return matches ? parsePositiveInt(parts[0]) : null;
};

/** 조건에 맞는 한 쪽. items에는 사용자 기준 favorite이 이미 들어 있어야 한다 */
export const fileListResult = function <T extends { id: number; originalName: string; favorite: boolean }>(items: T[], query: URLSearchParams): DemoResult {
  const size = parsePageSize(query.get("size"));
  const condition = conditionOf(query);
  if (size === null || condition === null) return fail(400, DEMO_TEXT.invalidRequest);
  const fingerprint = fingerprintOf(condition);
  const cursorText = query.get("cursor");
  const cursor = cursorText === null ? null : cursorIdOf(cursorText, fingerprint);
  if (cursorText !== null && cursor === null) return fail(400, DEMO_TEXT.invalidCursor);

  const needle = condition.q.toLowerCase();
  const latest = condition.sort === "latest";
  const matched = items
    .filter((item) => needle === "" || item.originalName.toLowerCase().includes(needle))
    .filter((item) => condition.type === null || fileKindOf(item.originalName) === condition.type)
    .filter((item) => !condition.favorite || item.favorite)
    .filter((item) => cursor === null || (latest ? item.id < cursor : item.id > cursor))
    .sort((left, right) => (latest ? right.id - left.id : left.id - right.id));
  const result = page(matched, size);
  const nextCursor = result.nextCursor !== null && fingerprint !== "" ? `${result.nextCursor}.${fingerprint}` : result.nextCursor;
  return ok({ ...result, nextCursor });
};
