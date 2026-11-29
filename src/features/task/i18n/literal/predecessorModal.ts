import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/task/components/PredecessorModal.tsx 화면 문구 (FR-ADM-06) */
export const TASK_PREDECESSORMODAL_TEXT = defineLabels("screen.task.predecessorModal", {
  seonhaengjakeopSeoljeong: "선행작업 설정",
  wanryoSijakUijongwangyeroYeongyeoldoepni: "완료 → 시작 의존관계로 연결됩니다. 자기 자신과 하위작업은 선택할 수 없어 순환 의존이 차단됩니다.",
  daesangEopmu: "대상 업무:",
  seontaekhalSuIssneunSeonhaengjakeopiEops: "선택할 수 있는 선행작업이 없습니다.",
});
