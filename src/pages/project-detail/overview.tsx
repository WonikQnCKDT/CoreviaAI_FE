import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/features/auth/authContext";
import { useDemoStore } from "@/stores/DemoStore";
import ProgressBar from "@/components/ui/ProgressBar";
import Avatar from "@/components/ui/Avatar";
import { Badge, HealthBadge, PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import InfoTip from "@/components/ui/InfoTip";
import { addDays, ddayLabel, diffDays, formatDate, formatShort, referenceToday } from "@/utils/date";
import { projectStages, stageLabelIn } from "@/utils/stages";
import { riskLevel } from "@/utils/ui";
import { displayProjectProgress, isLateTask, isMissingTask, leafTasks, stageProgress } from "@/features/task/utils/taskTree";
import { BUTTON_TEXT } from "@/shared/i18n/catalog/button";
import { METHODOLOGY_LABEL } from "@/shared/i18n/catalog/status";
import { PROJECT_PROJECTDETAILOVERVIEW_TEXT } from "@/features/project/i18n/literal/projectDetailOverview";
import { formatLabel } from "@/shared/i18n/store";
import { projectDepts } from "@/utils/permission";


export default function ProjectOverviewPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { mode } = useAuth();
  const { projects, tasks, issues, users, openTask } = useDemoStore();
  const [codeCopied, setCodeCopied] = useState(false);
  const baseToday = referenceToday(mode);

  const project = projects.find((p) => p.id === projectId);

  const derived = useMemo(() => {
    if (!project) {
      return {
        projectTasks: [],
        progress: 0,
        late: [],
        missing: [],
        openIssues: [],
        trend: [],
        workload: [],
        topShare: 0,
      };
    }
    const projectTasks = tasks.filter((t) => t.projectId === project.id);
    const leaves = leafTasks(projectTasks);
    const late = leaves.filter((t) => isLateTask(t, baseToday));
    const missing = leaves.filter((t) => isMissingTask(t, baseToday));
    const openIssues = issues.filter((i) => i.projectId === project.id && i.status !== "closed");

    const buckets = [3, 2, 1, 0].map((offset) => {
      const start = addDays(baseToday, -7 * (offset + 1));
      const end = addDays(baseToday, -7 * offset);
      const count = issues.filter(
        (i) => i.projectId === project.id && i.createdAt >= start && i.createdAt < end,
      ).length;
      const label = offset === 0 ? PROJECT_PROJECTDETAILOVERVIEW_TEXT.ibeonJu : formatLabel(PROJECT_PROJECTDETAILOVERVIEW_TEXT.p1JuJeon, { p1: offset + 1 });
      return { label, count };
    });

    const assigneeMap = new Map<string, number>();
    leaves
      .filter((t) => t.status !== "done")
      .forEach((t) => {
        const key = t.assigneeId || "none";
        assigneeMap.set(key, (assigneeMap.get(key) || 0) + 1);
      });
    const totalOpen = Array.from(assigneeMap.values()).reduce((a, b) => a + b, 0);
    const workload = Array.from(assigneeMap.entries())
      .map(([userId, count]) => ({
        userId,
        name: users.find((u) => u.id === userId)?.name || PROJECT_PROJECTDETAILOVERVIEW_TEXT.mijijeong,
        count,
        share: totalOpen ? Math.round((count / totalOpen) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      projectTasks,
      progress: displayProjectProgress(tasks, project),
      late,
      missing,
      openIssues,
      trend: buckets,
      workload,
      topShare: workload[0]?.share || 0,
    };
  }, [project, tasks, issues, users, baseToday]);

  if (!project) return null;
  const stages = projectStages(project);

  const pm = users.find((u) => u.id === project.pmId);
  const maxTrend = Math.max(1, ...derived.trend.map((t) => t.count));
  const risk = riskLevel(project.riskScore);
  const wipExceeded = (["todo", "progress", "review"] as const).filter((key) => {
    const count = derived.projectTasks.filter((t) => t.status === key).length;
    return count > project.kanbanWip[key];
  });

  const evidence = [
    { label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.jiyeonJakeop, value: formatLabel(PROJECT_PROJECTDETAILOVERVIEW_TEXT.p1Geon, { p1: derived.late.length }), ok: derived.late.length === 0 },
    { label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.nurakUisimEopmu, value: formatLabel(PROJECT_PROJECTDETAILOVERVIEW_TEXT.p1Geon, { p1: derived.missing.length }), ok: derived.missing.length === 0 },
    { label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.mihaegyeolIsyu, value: formatLabel(PROJECT_PROJECTDETAILOVERVIEW_TEXT.p1Geon, { p1: derived.openIssues.length }), ok: derived.openIssues.length === 0 },
    { label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.wipHandoChogwaKeolreom, value: formatLabel(PROJECT_PROJECTDETAILOVERVIEW_TEXT.p1Gae, { p1: wipExceeded.length }), ok: wipExceeded.length === 0 },
    { label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.choedaeDamdangjaEopmuBijung, value: `${derived.topShare}%`, ok: derived.topShare <= 40 },
  ];

  const copyProjectCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 1600);
    } catch {
      setCodeCopied(false);
    }
  };

  const metaItems = [
    { label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.suhaengBangsik, node: <span className="font-medium text-foreground-900">{stages.length > 0 ? formatLabel(PROJECT_PROJECTDETAILOVERVIEW_TEXT.bangsikDangyesu, { method: METHODOLOGY_LABEL[project.method], count: stages.length }) : METHODOLOGY_LABEL[project.method]}</span> },
    { label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.jugwanBuseo, node: <span className="font-medium text-foreground-900">{projectDepts(project).join(", ")}</span> },
    {
      label: "PM",
      node: (
        <span className="flex items-center gap-1.5 font-medium text-foreground-900">
          <Avatar name={pm?.name || "?"} size="xs" />
          {pm?.name || PROJECT_PROJECTDETAILOVERVIEW_TEXT.mijijeong}
        </span>
      ),
    },
    {
      label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.gigan,
      node: (
        <span className="font-medium text-foreground-900">
          {formatDate(project.startDate)} ~ {formatDate(project.endDate)}
        </span>
      ),
    },
    {
      label: PROJECT_PROJECTDETAILOVERVIEW_TEXT.chamyeoInwon,
      node: (
        <span className="flex items-center gap-1.5 font-medium text-foreground-900">
          {project.members.length}{PROJECT_PROJECTDETAILOVERVIEW_TEXT.myeong}<span className="flex -space-x-1">
            {project.members.slice(0, 4).map((member) => {
              const user = users.find((u) => u.id === member.userId);
              return <Avatar key={member.userId} name={user?.name || "?"} size="xs" className="ring-2 ring-background-50" />;
            })}
          </span>
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
        <span className="mt-0.5 flex h-5 w-5 items-center justify-center rounded bg-amber-100 text-amber-700">
          <i className="ri-pushpin-2-line text-[12px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11.5px] font-semibold text-amber-900">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.gojeongGongji}</p>
          <p className="mt-0.5 text-[11.5px] leading-5 text-amber-800">{project.notice}</p>
        </div>
      </div>

      <section className="card px-4 py-3.5 md:px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 rounded border border-background-200 bg-background-100 px-1.5 py-[1px]">
            <i className="ri-price-tag-3-line text-[11px] text-foreground-400" aria-hidden="true" />
            <span className="font-mono text-[11px] text-foreground-600">{project.code}</span>
            <button
              type="button"
              onClick={() => copyProjectCode(project.code)}
              aria-label={BUTTON_TEXT.copyProjectCode}
              title={codeCopied ? BUTTON_TEXT.copiedDone : BUTTON_TEXT.copyProjectCode}
              className="flex h-4 w-4 cursor-pointer items-center justify-center rounded text-foreground-400 hover:text-primary-600"
            >
              <i className={codeCopied ? "ri-check-line text-[11px] text-emerald-600" : "ri-file-copy-line text-[11px]"} aria-hidden="true" />
            </button>
          </span>
          <HealthBadge health={project.status} />
          <Badge className="border-background-300 bg-background-100 text-foreground-600">{METHODOLOGY_LABEL[project.method]}</Badge>
          {project.visibility === "members" && (
            <Badge className="border-background-300 bg-background-100 text-foreground-600">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.membeoJeonyong}</Badge>
          )}
          <span className="ml-auto text-[10.5px] text-foreground-500">
            {PROJECT_PROJECTDETAILOVERVIEW_TEXT.gijunil}{formatDate(baseToday)}
          </span>
        </div>

        <p className="mt-2 w-full min-w-0 whitespace-normal text-[12.5px] leading-6 text-foreground-700 [overflow-wrap:anywhere] [word-break:keep-all]">
          {project.description}
        </p>

        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-background-200 pt-3 text-[12px] sm:grid-cols-3 lg:grid-cols-5">
          {metaItems.map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-[10.5px] text-foreground-500">{item.label}</dt>
              <dd className="mt-0.5 truncate">{item.node}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-3.5 border-t border-background-200 pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-[11.5px] text-foreground-600">
              {PROJECT_PROJECTDETAILOVERVIEW_TEXT.jeoncheJincheokryul}<InfoTip
                label={PROJECT_PROJECTDETAILOVERVIEW_TEXT.jeoncheJincheokryulGyesanGijun}
                text={PROJECT_PROJECTDETAILOVERVIEW_TEXT.choehawiEopmuuiJincheokryuleulYesangJake}
              />
            </span>
            <span className="text-[16px] font-semibold tabular-nums leading-none text-primary-700">{derived.progress === null ? "-" : `${derived.progress}%`}</span>
          </div>
          <ProgressBar value={derived.progress} size="md" color="bg-primary-500" className="mt-2" />
        </div>
      </section>

      {stages.length > 0 && <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground-950">
            {PROJECT_PROJECTDETAILOVERVIEW_TEXT.dangyebyeolJincheokryul}<InfoTip
              label={PROJECT_PROJECTDETAILOVERVIEW_TEXT.dangyebyeolJincheokryulGyesanGijun}
              text={PROJECT_PROJECTDETAILOVERVIEW_TEXT.dangyeAnChoehawiEopmuuiJincheokryuleulYe}
            />
          </h3>
          <Link to={`/projects/${project.id}/wbs`} className="text-[11.5px] font-medium text-primary-600 hover:text-primary-700">
            {PROJECT_PROJECTDETAILOVERVIEW_TEXT.wbseseoJasehiBogi}<i className="ri-arrow-right-s-line" />
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {stages.map((stage, index) => {
            // 서버 프로젝트는 서버가 계산한 단계 진척률을 쓴다(데모 업무가 없어 계산하면 0%가 된다)
            const value = project.serverId !== undefined ? project.serverStageProgress?.[stage.key] ?? 0 : stageProgress(tasks, project.id, stage.key);
            const milestone = project.milestones.find((m) => m.stage === stage.key);
            const isCurrent = project.stage === stage.key;
            const isDone = value >= 100;
            return (
              <Link
                key={stage.key}
                to={`/projects/${project.id}/wbs?stage=${encodeURIComponent(stage.key)}`}
                title={formatLabel(PROJECT_PROJECTDETAILOVERVIEW_TEXT.p1DangyeWbsYeolgi, { p1: stage.label })}
                className={`card px-3 py-2.5 transition hover:border-primary-300 ${
                  isCurrent ? "border-primary-300 bg-primary-50/50" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9.5px] font-semibold ${
                        isDone
                          ? "bg-emerald-500 text-background-50"
                          : isCurrent
                            ? "bg-primary-500 text-background-50"
                            : "bg-background-200 text-foreground-500"
                      }`}
                    >
                      {isDone ? <i className="ri-check-line" /> : index + 1}
                    </span>
                    <span className={`truncate text-[12px] font-medium ${isCurrent ? "text-primary-800" : "text-foreground-900"}`}>
                      {stage.label}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] font-semibold tabular-nums text-foreground-800">{value}%</span>
                </div>
                <ProgressBar
                  value={value}
                  color={isDone ? "bg-emerald-500" : "bg-primary-500"}
                  className="mt-2"
                />
                <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px] text-foreground-500">
                  <span className="truncate">
                    {milestone ? (
                      <>
                        <i className="ri-flag-2-line mr-0.5 text-amber-500" />
                        {milestone.name}
                      </>
                    ) : (
                      PROJECT_PROJECTDETAILOVERVIEW_TEXT.mailseutonMideungrok
                    )}
                  </span>
                  <span className={`shrink-0 whitespace-nowrap ${isCurrent ? "font-medium text-primary-700" : ""}`}>
                    {isCurrent ? PROJECT_PROJECTDETAILOVERVIEW_TEXT.hyeonjaeDangye : milestone ? ddayLabel(milestone.date, baseToday) : formatShort(project.startDate)}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <section className="card">
          <div className="border-b border-background-200 px-4 py-3">
            <h3 className="text-[13.5px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.riseukeuJeomsuwaGeungeo}</h3>
            <p className="mt-0.5 text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.jipyoreulNureumyeonGwanryeonHwamyeoneuro}</p>
          </div>
          <div className="px-4 py-3">
            <div
              className={`rounded-lg border px-3.5 py-3 ${
                risk === "danger"
                  ? "border-rose-200 bg-rose-50"
                  : risk === "caution"
                    ? "border-amber-200 bg-amber-50"
                    : "border-emerald-200 bg-emerald-50"
              }`}
            >
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[11px] font-medium text-foreground-600">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.jonghapRiseukeu}</p>
                  <p className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-[26px] font-semibold leading-none text-foreground-950">{project.riskScore}</span>
                    <span className="text-[12px] text-foreground-600">/ 100</span>
                  </p>
                </div>
                <HealthBadge health={project.status} />
              </div>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-background-300">
                <div
                  className={`h-1.5 rounded-full ${risk === "danger" ? "bg-rose-500" : risk === "caution" ? "bg-amber-500" : "bg-emerald-500"}`}
                  style={{ width: `${project.riskScore}%` }}
                />
              </div>
            </div>
            <ul className="mt-3 space-y-1.5">
              {evidence.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${project.id}/risk`)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-background-200 bg-background-50 px-2.5 py-2 text-left hover:border-primary-300"
                  >
                    <span className="flex items-center gap-1.5 text-[11.5px] text-foreground-700">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.ok ? "bg-emerald-500" : "bg-rose-500"}`} />
                      {item.label}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-[11.5px] font-semibold text-foreground-900">
                      {item.value}
                      <i className="ri-arrow-right-s-line text-foreground-400" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 text-[10.5px] leading-4 text-foreground-500">
              {PROJECT_PROJECTDETAILOVERVIEW_TEXT.aiBunseokGyeolgwagaAninGyuchikGibanDemoJ}</p>
          </div>
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-background-200 px-4 py-3">
            <h3 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground-950">
              {PROJECT_PROJECTDETAILOVERVIEW_TEXT.jiyeonJakeop}<span className="text-[11px] font-normal text-foreground-500">{derived.late.length}{PROJECT_PROJECTDETAILOVERVIEW_TEXT.geon}</span>
            </h3>
            <Link to={`/projects/${project.id}/wbs`} className="text-[11.5px] font-medium text-primary-600 hover:text-primary-700">
              {PROJECT_PROJECTDETAILOVERVIEW_TEXT.jeoncheBogi}</Link>
          </div>
          {derived.late.length === 0 ? (
            <p className="px-4 py-10 text-center text-[12px] text-foreground-500">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.jiyeondoenJakeopiEopsseupnida}</p>
          ) : (
            <ul className="divide-y divide-background-200">
              {derived.late.slice(0, 5).map((task) => {
                const assignee = users.find((u) => u.id === task.assigneeId);
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => openTask(task.id)}
                      className="flex w-full cursor-pointer items-start gap-2.5 px-4 py-2.5 text-left hover:bg-background-100"
                    >
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-50 text-[10px] text-rose-600">
                        <i className="ri-alarm-warning-line" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-medium text-foreground-900">{task.name}</span>
                        <span className="mt-0.5 block text-[10.5px] text-foreground-500">
                          {stageLabelIn(project, task.stage) && `${stageLabelIn(project, task.stage)} · `}
                          <span className="font-medium text-rose-600">{Math.abs(diffDays(baseToday, task.endDate))}{PROJECT_PROJECTDETAILOVERVIEW_TEXT.ilGyeonggwa}</span>
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {assignee && <Avatar name={assignee.name} size="xs" />}
                        <StatusBadge status={task.status} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-background-200 px-4 py-3">
            <h3 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground-950">
              {PROJECT_PROJECTDETAILOVERVIEW_TEXT.nurakUisimEopmu}<span className="text-[11px] font-normal text-foreground-500">{derived.missing.length}{PROJECT_PROJECTDETAILOVERVIEW_TEXT.geon}</span>
            </h3>
            <Link to={`/projects/${project.id}/missing`} className="text-[11.5px] font-medium text-primary-600 hover:text-primary-700">
              {PROJECT_PROJECTDETAILOVERVIEW_TEXT.woninbyeolBogi}</Link>
          </div>
          {derived.missing.length === 0 ? (
            <p className="px-4 py-10 text-center text-[12px] text-foreground-500">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.nurakiUisimdoeneunEopmugaEopsseupnida}</p>
          ) : (
            <ul className="divide-y divide-background-200">
              {derived.missing.slice(0, 5).map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => openTask(task.id)}
                    className="flex w-full cursor-pointer items-start gap-2.5 px-4 py-2.5 text-left hover:bg-background-100"
                  >
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-50 text-[10px] text-amber-600">
                      <i className="ri-question-mark" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-medium text-foreground-900">{task.name}</span>
                      <span className="mt-0.5 block truncate text-[10.5px] text-foreground-500">
                        {task.assigneeId ? PROJECT_PROJECTDETAILOVERVIEW_TEXT.sijakilGyeonggwaJincheok0 : PROJECT_PROJECTDETAILOVERVIEW_TEXT.damdangjaMijijeong} · {formatShort(task.endDate)} {PROJECT_PROJECTDETAILOVERVIEW_TEXT.magam}</span>
                    </span>
                    <PriorityBadge priority={task.priority} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="card px-4 py-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.isyuChui}</h3>
            <span className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.choegeun4juDeungrokGeonsu}</span>
          </div>
          <div className="mt-4 flex items-end justify-between gap-3 px-1">
            {derived.trend.map((bucket) => (
              <div key={bucket.label} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-[11.5px] font-semibold tabular-nums text-foreground-800">{bucket.count}</span>
                <div className="flex h-[104px] w-full items-end">
                  <div
                    className={`w-full rounded-t-md ${bucket.count > 0 ? "bg-primary-400" : "bg-background-200"}`}
                    style={{ height: `${Math.max((bucket.count / maxTrend) * 100, 4)}%` }}
                  />
                </div>
                <span className="text-[10.5px] text-foreground-500">{bucket.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-background-200 pt-2.5 text-[11px] text-foreground-600">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary-400" /> {PROJECT_PROJECTDETAILOVERVIEW_TEXT.deungrokIsyu}</span>
            <button
              type="button"
              className="ml-auto cursor-pointer font-medium text-primary-600 hover:text-primary-700"
              onClick={() => navigate(`/projects/${project.id}/issues`)}
            >
              {BUTTON_TEXT.openIssues} <i className="ri-arrow-right-s-line" />
            </button>
          </div>
        </section>

        <section className="card px-4 py-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold text-foreground-950">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.inryeokPyeonjung}</h3>
            <span className="text-[11px] text-foreground-500">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.miwanryoChoehawiEopmuGijun}</span>
          </div>
          <ul className="mt-3 space-y-2">
            {derived.workload.length === 0 && <li className="text-[12px] text-foreground-500">{PROJECT_PROJECTDETAILOVERVIEW_TEXT.baejeongdoenMiwanryoEopmugaEopsseupnida}</li>}
            {derived.workload.slice(0, 5).map((item) => (
              <li key={item.userId} className="flex items-center gap-2.5">
                <Avatar name={item.name} size="xs" />
                <span className="w-[52px] shrink-0 truncate text-[11.5px] text-foreground-800">{item.name}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-background-300">
                  <div
                    className={`h-1.5 rounded-full ${item.share > 40 ? "bg-amber-500" : "bg-primary-400"}`}
                    style={{ width: `${Math.min(item.share, 100)}%` }}
                  />
                </div>
                <span className="w-[68px] shrink-0 text-right text-[11px] tabular-nums text-foreground-600">
                  {item.count}{PROJECT_PROJECTDETAILOVERVIEW_TEXT.geon2}{item.share}%
                </span>
              </li>
            ))}
          </ul>
          {derived.topShare > 40 && (
            <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-4 text-amber-800">
              {PROJECT_PROJECTDETAILOVERVIEW_TEXT.teukjeongDamdangjaegeEopmugaJipjungdoeeo}</p>
          )}
        </section>
      </div>
    </div>
  );
}