import type { RoleKey, Visibility } from "@/types";import { PROJECT_TYPES_TEXT } from "@/features/project/i18n/literal/types";


export interface ProjectFormState {
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  pmId: string;
  dept: string;
  visibility: Visibility;
  actors: RoleKey[];
  members: { userId: string; role: RoleKey }[];
  /** 생성 시 모든 게이트에 적용할 승인자. 지정하지 않아도 생성할 수 있습니다. */
  gateApproverId: string | null;
}

export const TOTAL_STEPS = 5;

export const STEP_META: Record<number, { title: string; desc: string }> = {
  1: { get title() { return PROJECT_TYPES_TEXT.gibonJeongbo; }, get desc() { return PROJECT_TYPES_TEXT.peurojekteuIreumgwaGiganDeungGibonJeongb; } },
  2: { get title() { return PROJECT_TYPES_TEXT.unyeongBangsik; }, get desc() { return PROJECT_TYPES_TEXT.peurojekteureulEotteonBangsikeuroSuhaeng; } },
  3: { get title() { return PROJECT_TYPES_TEXT.aekteoJijeong; }, get desc() { return PROJECT_TYPES_TEXT.peurojekteueChamyeohalYeokhaleulGuseongh; } },
  4: { get title() { return PROJECT_TYPES_TEXT.membeoChodae; }, get desc() { return PROJECT_TYPES_TEXT.hamkkeHyeopeophalMembeoreulGeomsaekhaeCh; } },
  5: { get title() { return PROJECT_TYPES_TEXT.geiteuSeunginjaJijeong; }, get desc() { return PROJECT_TYPES_TEXT.dangyeJeonhwaneulSeunginhalMembeoreulJij; } },
};

export const DEPARTMENTS = ["DX기획팀", "DX개발팀", "DX품질팀", "인사팀", "품질경영팀", "설비기술팀", "재무팀"];

export const ACTOR_CARDS: { key: RoleKey; title: string; desc: string; required?: boolean }[] = [
  { key: "pm", title: "PM", get desc() { return PROJECT_TYPES_TEXT.iljeongRiseukeuJincheokeulGwanrihaneunPi; }, required: true },
  { key: "biz", get title() { return PROJECT_TYPES_TEXT.hyeoneopDamdangja; }, get desc() { return PROJECT_TYPES_TEXT.yogusahanggwaWanryoJogeoneulHwakinhaneun; } },
  { key: "dev", get title() { return PROJECT_TYPES_TEXT.gaebalja; }, get desc() { return PROJECT_TYPES_TEXT.seolgyeGaebalIhaengeulSuhaenghaneunInrye; } },
  { key: "qa", title: "QA", get desc() { return PROJECT_TYPES_TEXT.teseuteuSinariowaGyeolhameulGwanrihaneun; } },
];

export const VISIBILITY_CARDS: { key: Visibility; desc: string }[] = [
  { key: "company", get desc() { return PROJECT_TYPES_TEXT.jeonJikwoniPeurojekteuGaeyoreulBolSuIsss; } },
  { key: "department", get desc() { return PROJECT_TYPES_TEXT.jugwanBuseowaChamyeoBuseomanBolSuIssseup; } },
  { key: "members", get desc() { return PROJECT_TYPES_TEXT.chodaedoenMembeomanJeopgeunhalSuIssseupn; } },
];