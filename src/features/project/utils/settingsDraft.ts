import type { MethodKey, Visibility } from "@/types";
import type { ProjectActor, ProjectFeature, ProjectSettingsInput, ServerProjectDetail } from "@/features/project/api/projectApi";
import { sameSet } from "@/features/project/utils/settingRules";

/** 설정 화면의 편집 중 값. 서버 상세에서 만들고, 저장할 때 바뀐 구역만 요청으로 바꾼다. */
export interface SettingsDraft {
  startDate: string;
  endDate: string;
  visibility: Visibility;
  methodology: MethodKey;
  actors: ProjectActor[];
  features: ProjectFeature[];
}

type Notice = { tone: "ok" | "error"; text: string } | null;

const VISIBILITY_OPTIONS: Visibility[] = ["company", "department", "members"];

export const draftFrom = function (detail: ServerProjectDetail): SettingsDraft {
  return {
    startDate: detail.startDate ?? "",
    endDate: detail.endDate ?? "",
    visibility: detail.visibility,
    methodology: detail.methodology,
    actors: [...detail.actors],
    features: [...detail.features],
  };
};

/** 바뀐 구역만 담은 요청을 만든다. 바뀐 것이 없으면 null. */
export const buildSettingsInput = function ({
  detail,
  draft,
}: {
  detail: ServerProjectDetail;
  draft: SettingsDraft;
}): ProjectSettingsInput | null {
  const base = draftFrom(detail);
  const input: ProjectSettingsInput = { version: detail.version };
  const basicChanged = draft.startDate !== base.startDate || draft.endDate !== base.endDate || draft.visibility !== base.visibility;
  if (basicChanged) {
    input.basicInfo = {
      startDate: draft.startDate || null,
      endDate: draft.endDate || null,
      // 주관 부서는 이 화면에서 바꾸지 않으므로 현재 목록을 그대로 보낸다(빼면 해제된다)
      departmentIds: detail.departments.map(({ id }) => id),
      visibility: draft.visibility,
    };
  }
  if (draft.methodology !== base.methodology) input.methodology = draft.methodology;
  if (!sameSet(draft.actors, base.actors)) input.actors = draft.actors;
  if (!sameSet(draft.features, base.features)) input.features = draft.features;
  const changed = basicChanged || input.methodology !== undefined || input.actors !== undefined || input.features !== undefined;
  return changed ? input : null;
};

