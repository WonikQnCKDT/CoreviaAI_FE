import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/authContext";
import { MEETING_TEXT } from "@/features/meeting/i18n/ko";
import ServerMeetingsView from "@/features/meeting/components/ServerMeetingsView";
import { PROJECT_FEATURE_LABEL } from "@/features/project/i18n/ko";
import { projectNumberOf } from "@/features/project/utils/projectRef";
import { fetchProjectWorklogs, type ProjectWorklog } from "@/features/mywork/api/scheduleApi";
import MarkdownPreview from "@/features/mywork/components/MarkdownPreview";
import { WORKLOG_TEXT } from "@/features/mywork/i18n/ko";
import { kstToday } from "@/features/mywork/utils/scheduleRules";
import { MYWORK_TAB_TEXT, PROJECT_MENU_TEXT } from "@/shared/i18n/catalog/menu";
import { formatLabel } from "@/shared/i18n/store";
import { apiRequest } from "@/shared/api/client";
import { useDemoStore } from "@/stores/DemoStore";
import { addDays } from "@/utils/date";

type Tab = "notes" | "meeting" | "worklogs";
type NoteState = { phase: "loading" } | { phase: "error" } | { phase: "ready"; items: ProjectWorklog[] };

function ProjectWorklogNotes({ projectId }: { projectId: number }) {
  const today = kstToday();
  const [from, setFrom] = useState(() => addDays(today, -29));
  const [to, setTo] = useState(today);
  const [reload, setReload] = useState(0);
  const [state, setState] = useState<NoteState>({ phase: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    setState({ phase: "loading" });
    fetchProjectWorklogs({ projectId, from, to, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok ? { phase: "ready", items: result.data } : { phase: "error" });
    });
    return () => controller.abort();
  }, [projectId, from, to, reload]);

  return (
    <section className="space-y-3" aria-label={MYWORK_TAB_TEXT.journal}>
      <div className="card flex flex-wrap items-end gap-3 p-3">
        <label className="text-[12px] font-medium text-foreground-700">{WORKLOG_TEXT.date}
          <input type="date" className="field mt-1 block text-[13px]" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="text-[12px] font-medium text-foreground-700">{WORKLOG_TEXT.date}
          <input type="date" className="field mt-1 block text-[13px]" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
        </label>
        <button type="button" className="btn-outline" onClick={() => setReload((value) => value + 1)}>{WORKLOG_TEXT.retry}</button>
      </div>
      {state.phase === "loading" && <p role="status" className="card p-8 text-center text-sm text-foreground-500">{WORKLOG_TEXT.loading}</p>}
      {state.phase === "error" && <EmptyState tone="danger" icon="ri-lock-2-line" title={WORKLOG_TEXT.loadFailed} action={<button type="button" className="btn-outline" onClick={() => setReload((value) => value + 1)}>{WORKLOG_TEXT.retry}</button>} />}
      {state.phase === "ready" && state.items.length === 0 && <EmptyState icon="ri-file-text-line" title={WORKLOG_TEXT.tasksEmpty} />}
      {state.phase === "ready" && state.items.map((item) => (
        <article key={`${item.userId}-${item.logDate}`} className="card space-y-2 p-3">
          <h3 className="text-[13px] font-semibold text-foreground-950">{formatLabel(WORKLOG_TEXT.noteTitle, { date: item.logDate })}</h3>
          <p className="text-[11px] text-foreground-500">#{item.userId} · {item.updatedAt ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.updatedAt)) : ""}</p>
          {item.content ? <MarkdownPreview source={item.content} /> : <p className="text-[12px] text-foreground-500">{WORKLOG_TEXT.previewEmpty}</p>}
        </article>
      ))}
    </section>
  );
}

/** 프로젝트 노트 안에서 회의록과 PM 권한 업무일지를 확인한다. */
export default function ProjectNotesPage() {
  const { projectId = "" } = useParams();
  const { mode } = useAuth();
  const { projects } = useDemoStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const serverId = Number(projectId);
  const project = projects.find((item) => projectNumberOf(item, mode) === serverId || item.id === projectId);
  const selected = searchParams.get("tab");
  const tab: Tab = selected === "meeting" || selected === "worklogs" ? selected : "notes";
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (mode !== "api" || !Number.isInteger(serverId)) return;
    const controller = new AbortController();
    void apiRequest<number[]>({ path: `/projects/${serverId}/notes`, signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted && result.ok === false) setFailed(true);
    });
    return () => controller.abort();
  }, [mode, serverId]);

  const choose = (value: Tab) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", value);
    setSearchParams(next, { replace: true });
  };
  const serverProjectId = project ? projectNumberOf(project, mode) : serverId;

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label={PROJECT_MENU_TEXT.projectNotes} className="flex flex-wrap gap-1 border-b border-background-300">
        {([
          ["notes", PROJECT_MENU_TEXT.projectNotes],
          ["meeting", MEETING_TEXT.title],
          ["worklogs", MYWORK_TAB_TEXT.journal],
        ] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={`border-b-2 px-3 py-2 text-[12.5px] ${tab === key ? "border-primary-500 font-medium text-primary-700" : "border-transparent text-foreground-600"}`} onClick={() => choose(key)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "notes" && <EmptyState icon="ri-sticky-note-line" title={PROJECT_FEATURE_LABEL.note} tone={failed ? "danger" : "default"} />}
      {tab === "meeting" && project && <ServerMeetingsView key={serverProjectId} project={{ ...project, serverId: serverProjectId }} />}
      {tab === "meeting" && !project && <EmptyState tone="danger" icon="ri-error-warning-line" title={MEETING_TEXT.loadFailed} />}
      {tab === "worklogs" && mode === "api" && <ProjectWorklogNotes projectId={serverProjectId} />}
      {tab === "worklogs" && mode !== "api" && <EmptyState icon="ri-file-text-line" title={MYWORK_TAB_TEXT.journal} />}
    </div>
  );
}
