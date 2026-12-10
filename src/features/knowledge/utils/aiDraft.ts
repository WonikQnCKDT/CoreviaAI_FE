import type { Issue, Journal, KnowledgeDoc, Meeting, Project, StageKey, Task } from "@/types";
import { addDays, diffDays, formatDate, TODAY } from "@/utils/date";
import { isLateTask, leafTasks, projectProgress, stageProgress } from "@/features/task/utils/taskTree";
import { projectStages } from "@/utils/stages";
import { KNOWLEDGE_AIDRAFT_TEXT } from "@/features/knowledge/i18n/literal/aiDraft";
import { formatLabel } from "@/shared/i18n/store";


/* ===== 회의록 AI 정리 (규칙 기반 데모) ===== */
export interface DraftActionItem {
  id: string;
  text: string;
  stage: "analysis" | "design" | "dev" | "test" | "deploy";
  estimate: number;
}

export interface MeetingAiDraft {
  summary: string;
  decisions: string[];
  actionItems: DraftActionItem[];
}

const STAGE_KEYWORDS: { stage: DraftActionItem["stage"]; words: string[] }[] = [
  { stage: "analysis", words: ["요구사항", "분석", "인터뷰", "정의서", "현황"] },
  { stage: "design", words: ["설계", "화면", "ERD", "권한", "모델"] },
  { stage: "dev", words: ["개발", "구현", "API", "연동", "배포"] },
  { stage: "test", words: ["테스트", "검증", "결함", "QA", "시나리오"] },
  { stage: "deploy", words: ["이행", "오픈", "이관", "안정화", "공지"] },
];

export function inferStage(text: string): DraftActionItem["stage"] {
  const found = STAGE_KEYWORDS.find((item) => item.words.some((word) => text.includes(word)));
  return found?.stage || "analysis";
}

export function analyzeMeetingContent(content: string, _meetings?: Meeting[]): MeetingAiDraft {
  const lines = content
    .split(/\n|·|\.\s/)
    .map((line) => line.replace(/^[-*\d.\s]+/, "").trim())
    .filter((line) => line.length > 3);

  const decisions = lines.filter((line) => /결정|합의|확정|승인/.test(line)).slice(0, 4);
  const actionSources = lines.filter((line) => /하기로|필요|예정|진행|요청|조치|준비/.test(line)).slice(0, 5);

  const actionItems: DraftActionItem[] = (actionSources.length > 0 ? actionSources : lines.slice(0, 3)).map(
    (text, index) => ({
      id: `ai-${index + 1}`,
      text: text.length > 70 ? `${text.slice(0, 70)}…` : text,
      stage: inferStage(text),
      estimate: 2,
    }),
  );

  const summary =
    lines.length > 0
      ? `${lines.slice(0, 2).join(" ")}${lines.length > 2 ? KNOWLEDGE_AIDRAFT_TEXT.deungNonuiSahangeulJeongrihaessseupnida : ""}`
      : KNOWLEDGE_AIDRAFT_TEXT.ipryeokdoenMemogaEopsseupnidaHoeuiNaeyon;

  return {
    summary,
    decisions: decisions.length > 0 ? decisions : [KNOWLEDGE_AIDRAFT_TEXT.gyeoljeongSahangeulMemoeseoChatjiMoshaes],
    actionItems,
  };
}

/* ===== AI WBS 초안 (규칙 기반 데모) ===== */
export interface DraftWbsTask {
  id: string;
  stage: StageKey;
  name: string;
  estimate: number;
  description: string;
  selected: boolean;
}

export interface DraftWbsMilestone {
  id: string;
  stage: StageKey;
  name: string;
  date: string;
  selected: boolean;
}

const WBS_TEMPLATE: { stage: DraftActionItem["stage"]; items: { name: string; estimate: number; description: string }[] }[] = [
  {
    stage: "analysis",
    items: [
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.hyeonhwangBunseokMitYogusahangSujip; }, estimate: 5, get description() { return KNOWLEDGE_AIDRAFT_TEXT.ihaegwangyejaInteobyuwaHyeonhaengPeurose; } },
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.yogusahangJeonguiseoJakseong; }, estimate: 4, get description() { return KNOWLEDGE_AIDRAFT_TEXT.gineungBigineungYogusahangJeongriMitHapu; } },
    ],
  },
  {
    stage: "design",
    items: [
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.hwamyeonUxSeolgye; }, estimate: 6, get description() { return KNOWLEDGE_AIDRAFT_TEXT.juyoSayongjaSinarioGijunHwamyeonSeolgye; } },
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.deiteoGwonhanModelSeolgye; }, estimate: 5, get description() { return KNOWLEDGE_AIDRAFT_TEXT.deiteoGujowaJeopgeunGwonhanJeongchaekJeo; } },
    ],
  },
  {
    stage: "dev",
    items: [
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.haeksimGineungGaebal; }, estimate: 12, get description() { return KNOWLEDGE_AIDRAFT_TEXT.yogusahangUseonsunwiGijunGineungGuhyeon; } },
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.yeongyeBaechiGaebal; }, estimate: 6, get description() { return KNOWLEDGE_AIDRAFT_TEXT.oebuSiseutemYeongyeMitDeiteoIgwanPeuroge; } },
    ],
  },
  {
    stage: "test",
    items: [
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.tonghapTeseuteuSuhaeng; }, estimate: 7, get description() { return KNOWLEDGE_AIDRAFT_TEXT.sinarioGibanTonghapTeseuteuwaGyeolhamJoc; } },
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.sayongjaGeomsuJiwon; }, estimate: 3, get description() { return KNOWLEDGE_AIDRAFT_TEXT.hyeoneopGeomsuwaSeunginJiwon; } },
    ],
  },
  {
    stage: "deploy",
    items: [
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.ihaengGyehoekSurip; }, estimate: 3, get description() { return KNOWLEDGE_AIDRAFT_TEXT.igwanOpeunRolbaekGyehoekJeongri; } },
      { get name() { return KNOWLEDGE_AIDRAFT_TEXT.unyeongIgwanMitAnjeonghwa; }, estimate: 5, get description() { return KNOWLEDGE_AIDRAFT_TEXT.unyeongIgwangwaOpeunHuMoniteoring; } },
    ],
  },
];

export function buildWbsDraft(project: Project, _purpose: string): { tasks: DraftWbsTask[]; milestones: DraftWbsMilestone[] } {
  const start = project.startDate > TODAY ? project.startDate : addDays(TODAY, 1);
  const end = project.endDate > start ? project.endDate : addDays(start, 90);
  const total = Math.max(diffDays(start, end), 20);
  const stages = projectStages(project);
  const segment = Math.floor(total / Math.max(stages.length, 1));

  const tasks: DraftWbsTask[] = [];
  const milestones: DraftWbsMilestone[] = [];
  stages.forEach(({ key: stage, label }, index) => {
    // 직접 정한 단계는 작업 틀이 없어 단계 이름으로 한 건만 제안한다
    const items = WBS_TEMPLATE.find((group) => group.stage === stage)?.items ?? [
      { name: formatLabel(KNOWLEDGE_AIDRAFT_TEXT.p1Suhaeng, { p1: label }), estimate: 5, description: KNOWLEDGE_AIDRAFT_TEXT.dangyeSuhaengSeolmyeong },
    ];
    items.forEach((item, itemIndex) => {
      tasks.push({
        id: `${stage}-${itemIndex}`,
        stage,
        name: item.name,
        estimate: item.estimate,
        description: item.description,
        selected: true,
      });
    });
    milestones.push({
      id: `m-${stage}`,
      stage,
      name: formatLabel(KNOWLEDGE_AIDRAFT_TEXT.p1Wanryo, { p1: label }),
      date: addDays(start, Math.min(segment * (index + 1) - 1, total)),
      selected: true,
    });
  });

  return { tasks, milestones };
}

/* ===== 주간 리포트 초안 (규칙 기반 데모) ===== */
export interface WeeklyReportDraft {
  period: { start: string; end: string };
  summary: string;
  progress: number;
  doneThisWeek: Task[];
  progressThisWeek: Task[];
  nextWeek: Task[];
  milestones: { name: string; date: string; stage: StageKey }[];
  issues: Issue[];
  riskScore: number;
  riskEvidence: { label: string; value: string }[];
  requests: string[];
  journalCount: number;
}

export function buildWeeklyReport(
  project: Project,
  allTasks: Task[],
  issues: Issue[],
  journals: Journal[],
  start: string,
  end: string,
): WeeklyReportDraft {
  const tasks = allTasks.filter((t) => t.projectId === project.id);
  const leaves = leafTasks(tasks);
  const doneThisWeek = leaves.filter((t) => t.status === "done" && t.endDate >= start && t.endDate <= end);
  const progressThisWeek = leaves.filter((t) => t.status !== "done" && t.endDate >= start && t.endDate <= end);
  const nextWeek = leaves.filter((t) => t.status !== "done" && t.endDate > end && t.endDate <= addDays(end, 7));
  const projectIssues = issues.filter((i) => i.projectId === project.id && i.status !== "closed");
  const late = leaves.filter((t) => isLateTask(t, TODAY));
  const journalCount = journals.filter((j) => j.date >= start && j.date <= end).length;

  const summary = formatLabel(KNOWLEDGE_AIDRAFT_TEXT.p1P2GiganDonganP3GeonuiEopmureulWanryoha, { p1: formatDate(start), p2: formatDate(end), p3: doneThisWeek.length, p4: projectProgress(allTasks, project.id), p5: projectIssues.length, p6: late.length });

  const requests: string[] = [];
  if (late.length > 0) requests.push(formatLabel(KNOWLEDGE_AIDRAFT_TEXT.jiyeonEopmuP1GeonuiIljeongJaejojeongYeob, { p1: late.length }));
  if (projectIssues.some((i) => i.severity === "critical" || i.severity === "high")) {
    requests.push(KNOWLEDGE_AIDRAFT_TEXT.simgakdoNopeunIsyuuiJochiDamdangjawaGiha);
  }
  if (nextWeek.length === 0) requests.push(KNOWLEDGE_AIDRAFT_TEXT.chajuGyehoekEopmugaBieoIssseupnidaWbsIlj);
  if (requests.length === 0) requests.push(KNOWLEDGE_AIDRAFT_TEXT.teukiYocheongSahangiEopsseupnida);

  return {
    period: { start, end },
    summary,
    progress: projectProgress(allTasks, project.id),
    doneThisWeek,
    progressThisWeek,
    nextWeek,
    milestones: project.milestones
      .filter((m) => m.date >= start && m.date <= addDays(end, 7))
      .map((m) => ({ name: m.name, date: m.date, stage: m.stage })),
    issues: projectIssues,
    riskScore: project.riskScore,
    riskEvidence: [
      { label: KNOWLEDGE_AIDRAFT_TEXT.jiyeonEopmu, value: formatLabel(KNOWLEDGE_AIDRAFT_TEXT.p1Geon, { p1: late.length }) },
      { label: KNOWLEDGE_AIDRAFT_TEXT.mihaegyeolIsyu, value: formatLabel(KNOWLEDGE_AIDRAFT_TEXT.p1Geon, { p1: projectIssues.length }) },
      ...(projectStages(project).some(({ key }) => key === "test")
        ? [{ label: KNOWLEDGE_AIDRAFT_TEXT.teseuteuDangyeJincheok, value: `${stageProgress(allTasks, project.id, "test")}%` }]
        : []),
    ],
    requests,
    journalCount,
  };
}

/* ===== 지식사전 AI 질문 (가상 문서 기반 데모) ===== */
export interface KnowledgeAnswer {
  answer: string;
  sources: KnowledgeDoc[];
  noEvidence: boolean;
}

function scoreDoc(doc: KnowledgeDoc, tokens: string[]): number {
  let score = 0;
  tokens.forEach((token) => {
    if (doc.title.includes(token)) score += 4;
    if (doc.tags.some((tag) => tag.includes(token))) score += 3;
    if (doc.body.includes(token)) score += 1;
  });
  return score;
}

export function answerKnowledgeQuestion(question: string, docs: KnowledgeDoc[]): KnowledgeAnswer {
  const tokens = question
    .replace(/[?.,!]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2)
    .filter((token) => !["무엇", "어떻게", "알려", "관련", "대해", "있나요", "인가요", "해주세요"].includes(token));

  const ranked = docs
    .map((doc) => ({ doc, score: scoreDoc(doc, tokens) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (ranked.length === 0) {
    return {
      answer: `${KNOWLEDGE_AIDRAFT_TEXT.gwanryeonMunseoEopseum} · ${KNOWLEDGE_AIDRAFT_TEXT.gwanryeonMunseoEopseumBonmun}`,
      sources: [],
      noEvidence: true,
    };
  }

  const answer = ranked
    .map((entry) => {
      const firstSentence = entry.doc.body.split(/[.\n]/).map((s) => s.trim()).filter(Boolean)[0] || entry.doc.body;
      return `${entry.doc.title}: ${firstSentence}`;
    })
    .join("\n\n");

  return {
    answer: formatLabel(KNOWLEDGE_AIDRAFT_TEXT.johoeGaneunghanMunseoP1GeoneulGeungeoroJ, { p1: ranked.length, p2: answer }),
    sources: ranked.map((entry) => entry.doc),
    noEvidence: false,
  };
}

export function defaultReportRange(): { start: string; end: string } {
  return { start: addDays(TODAY, -6), end: TODAY };
}

export function meetingSummaryText(meeting: Meeting): string {
  return meeting.content.split("\n").filter(Boolean).slice(0, 2).join(" ");
}