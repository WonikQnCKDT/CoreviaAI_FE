import { useEffect, useState } from "react";
import { fetchTemplates, type NoteTemplate, type NoteTag, type TemplateScope } from "@/features/note/api/noteTemplateApi";
import NoteTemplatePreviewHint from "@/features/note/components/NoteTemplatePreviewHint";
import { useTemplateProjects } from "@/features/note/hooks/useTemplateProjects";
import { NOTE_SECTION_TEXT as S, NOTE_TEMPLATE_TEXT as T } from "@/features/note/i18n/ko";
import { fillTemplate } from "@/features/note/utils/templateFill";
import { kstToday } from "@/features/mywork/utils/scheduleRules";

interface NoteTemplatePickerProps {
  /** 바뀌면 목록을 다시 받는다(템플릿을 고치거나 지운 뒤) */
  reloadKey: number;
  onPick: (template: NoteTemplate) => void;
  tag?: NoteTag;
}

type ListState = { status: "loading" } | { status: "failed" } | { status: "ready"; items: NoteTemplate[] };

/** 템플릿 묶음 하나(기본·내·프로젝트 하나)의 카드 목록 */
function TemplateCards({ title, showTitle = true, scope, projectId, tag, reloadKey, onPick }: { title: string; showTitle?: boolean; scope: TemplateScope; projectId?: number; tag?: NoteTag; reloadKey: number; onPick: (template: NoteTemplate) => void }) {
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const today = kstToday();

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    void fetchTemplates({ scope, projectId, tag, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setState(result.ok === true ? { status: "ready", items: result.data } : { status: "failed" });
    });
    return () => controller.abort();
  }, [scope, projectId, tag, reloadKey, attempt]);

  return (
    <section aria-label={title} className="mb-5">
      {showTitle && <h3 className="mb-2 text-[12px] font-semibold text-fg-muted">{title}</h3>}
      {state.status === "loading" ? (
        <p role="status" className="text-[12px] text-fg-subtle">
          {T.loading}
        </p>
      ) : state.status === "failed" ? (
        <p role="alert" className="flex items-center gap-2 text-[12px] text-danger">
          {T.listFailed}
          <button type="button" className="cursor-pointer underline" onClick={() => setAttempt((prev) => prev + 1)}>
            {S.retry}
          </button>
        </p>
      ) : state.items.length === 0 ? (
        <p className="text-[12px] text-fg-subtle">{T.empty}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {state.items.map((template) => (
            <li key={template.id} className="flex min-h-11 items-center gap-1 rounded-lg border border-line bg-surface pr-2 hover:border-line-strong hover:bg-surface-hover">
              <button type="button" data-testid={`note-template-${template.id}`} onClick={() => onPick(template)} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-[12.5px] font-medium text-fg">
                <i className="ri-file-list-3-line text-[15px] text-fg-subtle" aria-hidden="true" />
                <span className="truncate">{template.name}</span>
              </button>
              <NoteTemplatePreviewHint name={template.name} markdown={fillTemplate(template.content, { date: today, title: template.name })} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * 템플릿으로 새 노트를 만들 때 노트 자리에 뜨는 고르기 화면(SCRUM-194).
 * 기본·내 템플릿과, 고른 프로젝트의 템플릿을 카드로 보이고, 고르면 그 양식(NoteTemplateWriter)으로 넘어간다.
 */
export default function NoteTemplatePicker({ reloadKey, onPick, tag }: NoteTemplatePickerProps) {
  const projects = useTemplateProjects(true);
  const [projectId, setProjectId] = useState<number | null>(null);
  const projectList = projects.status === "ready" ? projects.projects : [];
  const selectedProject = projectList.find((project) => project.id === projectId) ?? projectList[0] ?? null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[880px] px-4 py-5 md:px-5">
        <h2 className="text-[15px] font-semibold text-fg-strong">{T.pickTitle}</h2>
        <p className="mb-4 mt-1 text-[12px] text-fg-subtle">{T.pickHint}</p>
        <TemplateCards title={T.tabSystem} scope="SYSTEM" tag={tag} reloadKey={reloadKey} onPick={onPick} />
        <TemplateCards title={T.tabPersonal} scope="PERSONAL" tag={tag} reloadKey={reloadKey} onPick={onPick} />
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-[12px] font-semibold text-fg-muted">{T.tabProject}</h3>
          {projects.status === "ready" && projectList.length > 0 && selectedProject ? (
            <select aria-label={T.project} className="field w-auto max-w-xs py-1 text-[12px]" value={selectedProject.id} onChange={(event) => setProjectId(Number(event.target.value))}>
              {projectList.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          ) : projects.status === "failed" ? (
            <p role="alert" className="text-[12px] text-danger">
              {T.projectsFailed}
            </p>
          ) : projects.status === "ready" ? (
            <p className="text-[12px] text-fg-subtle">{T.noProjects}</p>
          ) : (
            <p role="status" className="text-[12px] text-fg-subtle">
              {T.loading}
            </p>
          )}
        </div>
        {selectedProject && <TemplateCards key={selectedProject.id} title={`${T.tabProject} · ${selectedProject.name}`} showTitle={false} scope="PROJECT" projectId={selectedProject.id} tag={tag} reloadKey={reloadKey} onPick={onPick} />}
      </div>
    </div>
  );
}
