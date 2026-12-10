import { ADMIN_LABEL_GROUP_TEXT } from "@/features/admin/i18n/ko";

/**
 * 다국어 라벨을 화면별로 묶는 규칙(SCRUM-169). 서버에 화면 정보가 없어 라벨 키 앞부분으로 FE가 정한다.
 * 가장 길게 맞는 앞부분의 묶음을 쓰고, 어디에도 맞지 않는 키(관리자가 새로 등록한 키 등)는 '기타'에 둔다.
 */

export type LabelGroupId = keyof typeof ADMIN_LABEL_GROUP_TEXT;

/** 화면에 보이는 순서. 앞부분은 점(.)으로 끝나는 단위로 맞춘다(menu는 menu.nav.x와 맞고 menus.x와는 맞지 않는다) */
const GROUPS: { id: LabelGroupId; prefixes: string[] }[] = [
  { id: "menuBar", prefixes: ["menu", "layout"] },
  { id: "auth", prefixes: ["auth", "account"] },
  { id: "portfolio", prefixes: ["portfolio"] },
  { id: "mywork", prefixes: ["mywork", "screen.mywork"] },
  { id: "note", prefixes: ["note"] },
  { id: "knowledge", prefixes: ["knowledgeHub", "screen.knowledge"] },
  { id: "project", prefixes: ["project", "screen.project", "screen.gate", "screen.issue"] },
  { id: "work", prefixes: ["wbs", "task", "screen.task"] },
  { id: "meeting", prefixes: ["meeting"] },
  { id: "board", prefixes: ["board"] },
  { id: "risk", prefixes: ["risk", "screen.risk"] },
  { id: "notification", prefixes: ["notification"] },
  { id: "admin", prefixes: ["admin", "screen.admin"] },
  { id: "common", prefixes: ["button", "common", "status", "code", "codeGroup", "i18n", "screen.shared", "screen.demo"] },
];

export const OTHER_GROUP: LabelGroupId = "other";

export const LABEL_PAGE_SIZE = 20;

const PREFIXES = GROUPS.flatMap(({ id, prefixes }) => prefixes.map((prefix) => ({ id, prefix })))
  // 긴 앞부분부터 본다(screen.project가 screen보다 먼저)
  .sort((a, b) => b.prefix.length - a.prefix.length);

export const labelGroupOf = (labelKey: string): LabelGroupId =>
  PREFIXES.find(({ prefix }) => labelKey === prefix || labelKey.startsWith(`${prefix}.`))?.id ?? OTHER_GROUP;

export const labelGroupName = (id: LabelGroupId) => ADMIN_LABEL_GROUP_TEXT[id];

/** 라벨이 있는 묶음만 정해진 순서로(기타는 마지막). 묶음 안은 라벨 키 순서 */
export const groupLabels = function <T extends { labelKey: string }>(labels: readonly T[]): { id: LabelGroupId; labels: T[] }[] {
  const byGroup = new Map<LabelGroupId, T[]>();
  labels.forEach((label) => {
    const id = labelGroupOf(label.labelKey);
    byGroup.set(id, [...(byGroup.get(id) ?? []), label]);
  });
  return [...GROUPS.map(({ id }) => id), OTHER_GROUP]
    .filter((id) => byGroup.has(id))
    .map((id) => ({ id, labels: [...(byGroup.get(id) ?? [])].sort((a, b) => (a.labelKey < b.labelKey ? -1 : a.labelKey > b.labelKey ? 1 : 0)) }));
};

/** 쪽 수(항목이 없어도 1쪽) */
export const pageCountOf = (total: number, size = LABEL_PAGE_SIZE) => Math.max(1, Math.ceil(total / size));

/** 1부터 세는 쪽. 범위를 벗어나면 가장 가까운 쪽으로 맞춘다 */
export const clampPage = (page: number, total: number, size = LABEL_PAGE_SIZE) => Math.min(Math.max(1, Math.floor(page) || 1), pageCountOf(total, size));

export const pageItems = <T,>(items: readonly T[], page: number, size = LABEL_PAGE_SIZE): T[] => {
  const current = clampPage(page, items.length, size);
  return items.slice((current - 1) * size, current * size);
};

/** 쪽 번호 버튼 목록. 쪽이 많으면 처음·끝과 지금 쪽 앞뒤만 두고 사이는 "gap"으로 줄인다 */
export const pageButtons = function (current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const near = [current - 1, current, current + 1].filter((page) => page > 1 && page < total);
  const pages = [1, ...near, total];
  return pages.flatMap((page, index) => (index > 0 && page - pages[index - 1] > 1 ? ["gap" as const, page] : [page]));
};
