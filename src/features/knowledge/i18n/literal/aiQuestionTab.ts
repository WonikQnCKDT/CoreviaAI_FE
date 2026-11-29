import { defineLabels } from "@/shared/i18n/defineLabels";

/** features/knowledge/components/AiQuestionTab.tsx 화면 문구 (FR-ADM-06) */
export const KNOWLEDGE_AIQUESTIONTAB_TEXT = defineLabels("screen.knowledge.aiQuestionTab", {
  aiChoanipnidaP1: "AI 초안입니다. {p1}",
  jilmuneul2jaIsangIpryeokhaeJuseyo: "질문을 2자 이상 입력해 주세요.",
  daehwaGirokPokJojeol: "대화 기록 폭 조절",
  deuraegeuhaeseoPokJojeol: "드래그해서 폭 조절",
  johoeGaneunghanMunseo: "조회 가능한 문서",
  geonGijunGwonhanBakMunseoneunGeungeoeseo: "건 기준 · 권한 밖 문서는 근거에서 제외",
  aiJilmunDoummal: "AI 질문 도움말",
  geomsaekBeomwi: "검색 범위",
  hyeonjaeSayongjagaJohoehalSuIssneunJisik: "현재 사용자가 조회할 수 있는 지식 문서만 근거로 사용합니다. 멤버 전용·부서 공개 문서는 권한이 있을 때만 포함되며, 이미지·첨부 파일 내부 텍스트는 검색하지 않습니다.",
  dapbyeongwaChulcheo: "답변과 출처",
  dapbyeonAraeuiChulcheoBeoteuneulNureumye: "답변 아래의 출처 버튼을 누르면 근거 문서 미리보기가 열립니다. 근거를 찾지 못하면 출처를 만들지 않고 ‘근거 문서를 찾지 못했습니다’로 안내합니다.",
  daehwaGirokPaeneol: "대화 기록 패널",
  oenjjokDaehwaGirokPaeneoleunSangdanui: "왼쪽 대화 기록 패널은 상단의",
  beoteuneuroJeopeulSuIssgoJeophinSangtaee: "버튼으로 접을 수 있고, 접힌 상태에서는",
  beoteuneuroDasiPyeolchipnidaPaeneolOreun: "버튼으로 다시 펼칩니다. 패널 오른쪽 경계를 마우스로 끌면 폭을 원하는 만큼 넓히거나 좁힐 수 있습니다. 접으면 아이콘만 남아 대화 영역이 넓어집니다. 작은 화면에서는 헤더의 기록 아이콘을 눌러 패널을 열고 닫습니다.",
  jilmunIpryeok: "질문 입력",
  enterneunJeonsongShiftEnterneunJulbakkum: "Enter는 전송, Shift+Enter는 줄바꿈입니다. 기록 패널을 열거나 닫거나 창 크기가 바뀌어도 입력 중인 내용과 현재 대화는 그대로 유지됩니다.",
  hyeonjaeneunMunseoKiwodeuMaechingGibanui: "현재는 문서 키워드 매칭 기반의",
  demoEungdap: "데모 응답",
  ipnidaSiljeAiModelgwaMunseoGeomsaekEnjin: "입니다. 실제 AI 모델과 문서 검색 엔진은 아직 연결되어 있지 않으며, 서버 연동 시 이 영역의 답변 생성 로직만 교체하면 됩니다.",
});
