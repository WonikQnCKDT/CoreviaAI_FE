import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/mywork/components/ApprovalTab.tsx 화면 문구 (FR-ADM-06) */
export const MYWORK_APPROVALTAB_TEXT = defineLabels("screen.mywork.approvalTab", {
  geomsuDaegiSeunginYocheong: "검수 대기 승인 요청",
  geon: "건",
  seunginYocheongiOnPeurojekteu: "승인 요청이 온 프로젝트",
  gae: "개",
  geiteuSeunginYocheong: "게이트 승인 요청",
  naegaGeiteuSeunginjaroJijeongdoenSanchul: "내가 게이트 승인자로 지정된 산출물만 표시됩니다. 업무 담당자 배정과는 별개입니다.",
  naegeJijeongdoenSeunginYocheongiEopsseup: "나에게 지정된 승인 요청이 없습니다",
  peurojekteuPmiGeiteuSeunginjaroJijeongha: "프로젝트 PM이 게이트 승인자로 지정하고 산출물이 제출되면 이곳에 요청이 표시됩니다. 승인자 미지정 상태는 자동으로 승인되지 않습니다.",
  sanchulmul: "산출물",
  peurojekteu: "프로젝트",
  geiteu: "게이트",
  yocheongja: "요청자",
  yocheongil: "요청일",
  sangtae: "상태",
  cheori: "처리",
  pilsu: "필수",
  geomsuDaegi: "검수 대기",
  geomsuhagi: "검수하기",
  seunginYocheonggwaEopmuDamdangjaneunSeor: "승인 요청과 업무 담당자는 서로 다른 개념입니다. 승인자로 지정되어도 해당 업무가 내 업무 목록에 자동으로 추가되지는 않습니다. 승인자 미지정 상태는 자동 승인으로 처리되지 않으며, PM이 승인자를 지정해야 검수를 진행할 수 있습니다.",
});
