import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/project/components/create/StepApprover.tsx 화면 문구 (FR-ADM-06) */
export const PROJECT_CREATESTEPAPPROVER_TEXT = defineLabels("screen.project.createStepApprover", {
  seunginjareulJijeonghamyeon5gaeGeiteueDo: "승인자를 지정하면 5개 게이트에 동일하게 적용됩니다. 지정하지 않으면 자동 승인되지 않으며, 각 단계는 승인자가 없어 전환할 수 없습니다.",
  chodaehanMembeogaEopseoJijeonghalSuIssne: "초대한 멤버가 없어 지정할 수 있는 승인자가 없습니다.",
  ijeonDangyeeseoMembeoreulChodaehageonaJi: "이전 단계에서 멤버를 초대하거나, 지금은 미지정 상태로 생성해도 됩니다.",
  geiteubyeolJeokyongGyeolgwa: "게이트별 적용 결과",
  mijijeong: "미지정",
  hyeonjaePm: "현재 PM(",
  eunGeiteuSeunginjaroJijeonghalSuEopsseup: ")은 게이트 승인자로 지정할 수 없습니다. 업무 담당자와 승인자는 별개입니다.",
});
