import { defineLabels } from "@/shared/i18n/defineLabels";

/** pages/project-detail/kanban.tsx 화면 문구 (FR-ADM-06) */
export const PROJECT_PROJECTDETAILKANBAN_TEXT = defineLabels("screen.project.projectDetailKanban", {
  wipHandoneun1IsangieoyaHapnida: "WIP 한도는 1 이상이어야 합니다.",
  gaeKadeuKadeureulDeuraegeuhamyeonWbswaSa: "개 카드 · 카드를 드래그하면 WBS와 상태가 함께 변경됩니다",
  dangyeJeonche: "단계 전체",
  damdangjaJeonche: "담당자 전체",
  wipHandoSeoljeongeunPeurojekteuPm: "WIP 한도 설정은 프로젝트 PM(",
  manByeongyeonghalSuIssseupnidaHyeonjaeGy: ")만 변경할 수 있습니다. 현재 계정은 조회만 가능합니다.",
  wipHandoChogwa: "WIP 한도 초과",
  p1P2GeonHandoP3Geon: "{p1} {p2}건 / 한도 {p3}건",
  jinhaengJunginEopmureulMeonjeoWanryoroId: ". 진행 중인 업무를 먼저 완료로 이동해 병목을 해소하세요.",
  wipHando: "WIP 한도",
  iKeolreomeuroKadeureulIdonghaseyo: "이 컬럼으로 카드를 이동하세요",
  gyeolham: "결함",
  magamilgwaOneulGijunNameunIlsu: "마감일과 오늘 기준 남은 일수",
  pilteoJogeoneHaedanghaneunEopmugaEopsseu: "필터 조건에 해당하는 업무가 없습니다",
  dangyeDamdangjaPilteoreulByeongyeonghage: "단계·담당자 필터를 변경하거나 WBS에서 업무를 추가해 주세요.",
  wanryoKeolreomeunWipHandoreulJeokyonghaj: "완료 컬럼은 WIP 한도를 적용하지 않습니다. 상태를 완료로 변경하면 진척률이 100%로 갱신되고 변경 이력에 기록됩니다.",
  wipHandoSeoljeong: "WIP 한도 설정",
  keolreombyeolDongsiJinhaengEopmuSureulJe: "컬럼별 동시 진행 업무 수를 제한합니다. 한도를 넘으면 경고가 표시됩니다.",
  wanryo: "완료",
  handoEopseum: "한도 없음 (∞)",
});
