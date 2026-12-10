import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/task/components/TaskFormModal.tsx 화면 문구 (FR-ADM-06) */
export const TASK_TASKFORMMODAL_TEXT = defineLabels("screen.task.taskFormModal", {
  eopmumyeongeulIpryeokhaeJuseyo: "업무명을 입력해 주세요.",
  sijakilgwaJongryoileulIpryeokhaeJuseyo: "시작일과 종료일을 입력해 주세요.",
  jongryoiliSijakilbodaPpareupnida: "종료일이 시작일보다 빠릅니다.",
  yesangJakeopryangeun0bodaKeoyaHapnida: "예상 작업량은 0보다 커야 합니다.",
  hawijakeopChuga: "하위작업 추가",
  jakeopChuga: "작업 추가",
  p1DangyeP2EEopmureulChugahapnida: "{p1} 단계{p2}에 업무를 추가합니다.",
  sangwiP1: "· 상위: {p1}",
  eopmumyeong: "업무명",
  yeTonghapgeomsaekApiSeongneungJeomgeom: "예) 통합검색 API 성능 점검",
  damdangja: "담당자",
  yeoreoMyeongSeontaekGaneung: "(여러 명 선택 가능)",
  useonsunwi: "우선순위",
  nopeum: "높음",
  botong: "보통",
  nateum: "낮음",
  sijakil: "시작일",
  jongryoil: "종료일",
  yesangJakeopryangInil: "예상 작업량 (MD)",
  yesangJakeopryangSeolmyeong: "예상 작업량 설명",
  iljeongGigangwaneunByeolgaeroGyesandoepn: "· 일정 기간과는 별개로 계산됩니다.",
  seolmyeong: "설명",
  eopmuBeomwinaChamgoSahangeulJeokeoJuseyo: "업무 범위나 참고 사항을 적어 주세요. (선택)",
});
