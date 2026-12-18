import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import EmptyState from "@/components/ui/EmptyState";
import { fetchFileMenuProjects, type FileMenuProject } from "@/features/file/api/fileMenuApi";
import type { FileSpaceRef } from "@/features/file/api/fileSpace";
import { FileDropContext, type FileCopyDrop } from "@/features/file/components/fileDropContext";
import PersonalFilesView from "@/features/file/components/PersonalFilesView";
import ServerProjectFilesView from "@/features/file/components/ServerProjectFilesView";
import { FILE_MENU_TEXT } from "@/features/file/i18n/ko";
import { fileFailureMessage } from "@/features/file/utils/projectFileRules";
import { hasFileDrag, readFileDrag } from "@/features/file/utils/fileDrag";
import { useAuth } from "@/features/auth/authContext";
import { useDemoStore } from "@/stores/DemoStore";
import { isSystemAdmin } from "@/utils/permission";

type ProjectList = { phase: "loading" } | { phase: "error"; message: string } | { phase: "ready"; items: FileMenuProject[] };

/** 주소의 ?project=번호. 양의 정수가 아니면 내 파일로 본다 */
const projectParam = (value: string | null): number | null => (value && /^[1-9]\d{0,15}$/.test(value) ? Number(value) : null);

const itemClass = (active: boolean, dropping = false) =>
  `flex min-h-[32px] items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] ${
    active ? "bg-primary-50 font-semibold text-primary-700" : "text-foreground-700 hover:bg-background-100"
  } ${dropping ? "ring-2 ring-primary-400" : ""}`;

/**
 * 왼쪽 파일 메뉴(SCRUM-206, 06-4). 내 파일과 내가 멤버인 프로젝트의 파일을 한곳에서 본다.
 * 프로젝트 파일은 프로젝트 상세의 파일 화면을 그대로 써서 권한·동작이 같다.
 * 시스템 관리자는 프로젝트 데이터를 볼 수 없어(요구사항 3.1) 내 파일만 보이고 프로젝트 목록을 요청하지 않는다.
 * 데모·api 모드가 같은 화면이다(데모 모드는 데모 API가 답한다).
 * 오른쪽 목록의 파일을 왼쪽의 다른 공간에 끌어 놓으면 그 공간을 고른 복사 창이 열린다(SCRUM-209).
 * 놓을 수 있는 곳은 지금 보는 곳이 아닌 내 파일과 올릴 권한이 있는 프로젝트뿐이고, 최종 판정은 서버가 한다.
 */
export default function FilesPage() {
  const { mode, account } = useAuth();
  const { currentUser } = useDemoStore();
  // api 모드는 서버 계정의 역할, 데모 모드는 데모 사용자의 역할(노트 화면과 같은 판정)
  const admin = mode === "api" ? account?.systemRole === "admin" : isSystemAdmin(currentUser);
  const viewer = mode === "api" ? `api-${account?.userId ?? ""}` : currentUser.id;
  const [searchParams] = useSearchParams();
  const selected = admin ? null : projectParam(searchParams.get("project"));
  const [projects, setProjects] = useState<ProjectList>({ phase: "loading" });
  const copyDropRef = useRef<FileCopyDrop | null>(null);
  /** 파일을 끌어 올려 둔 왼쪽 항목 */
  const [dropKey, setDropKey] = useState<string | null>(null);

  useEffect(() => {
    if (admin) return;
    const controller = new AbortController();
    setProjects({ phase: "loading" });
    void fetchFileMenuProjects({ signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setProjects(result.ok === true ? { phase: "ready", items: result.data } : { phase: "error", message: fileFailureMessage(result.failure) });
    });
    return () => controller.abort();
    // 계정이 바뀌면 멤버인 프로젝트가 달라지므로 다시 받는다
  }, [admin, viewer]);

  // 목록에 없는 번호는 멤버가 아니거나 파일을 끈 프로젝트다. 목록을 못 받았으면 서버 판정에 맡긴다
  const missing = selected !== null && projects.phase === "ready" && !projects.items.some((project) => project.projectId === selected);

  /** 놓을 수 없는 곳(지금 보는 곳·올릴 권한 없는 프로젝트)은 끌기를 받지 않아 브라우저가 놓을 수 없다고 보인다 */
  const dropProps = (key: string, target: FileSpaceRef, allowed: boolean) =>
    allowed
      ? {
          onDragOver: (event: DragEvent) => {
            if (!hasFileDrag(event)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
            setDropKey(key);
          },
          onDragLeave: () => setDropKey((prev) => (prev === key ? null : prev)),
          onDrop: (event: DragEvent) => {
            event.preventDefault();
            setDropKey(null);
            const drag = readFileDrag(event);
            if (drag) copyDropRef.current?.(drag, target);
          },
        }
      : {};

  return (
    <FileDropContext.Provider value={copyDropRef}>
      <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label={FILE_MENU_TEXT.nav} className="card h-fit space-y-3 p-2.5" onDragEnd={() => setDropKey(null)}>
          <Link
            to="/files"
            className={itemClass(selected === null, dropKey === "personal")}
            aria-current={selected === null ? "page" : undefined}
            {...dropProps("personal", { kind: "personal" }, selected !== null)}
          >
            <i className="ri-user-3-line" aria-hidden="true" />
            {FILE_MENU_TEXT.myFiles}
          </Link>
          {!admin && (
            <section aria-labelledby="file-menu-projects">
              <h2 id="file-menu-projects" className="px-2.5 pb-1 text-[11.5px] font-semibold text-foreground-500">
                {FILE_MENU_TEXT.projectFiles}
              </h2>
              {projects.phase === "loading" && (
                <p role="status" className="px-2.5 py-1 text-xs text-foreground-500">
                  {FILE_MENU_TEXT.projectsLoading}
                </p>
              )}
              {projects.phase === "error" && (
                <p role="alert" className="px-2.5 py-1 text-xs text-rose-700">
                  {FILE_MENU_TEXT.projectsFailed}
                  <span className="block break-all text-foreground-500">{projects.message}</span>
                </p>
              )}
              {projects.phase === "ready" && projects.items.length === 0 && <p className="px-2.5 py-1 text-xs text-foreground-500">{FILE_MENU_TEXT.projectsEmpty}</p>}
              {projects.phase === "ready" && projects.items.length > 0 && (
                <ul className="space-y-0.5">
                  {projects.items.map((project) => {
                    const active = project.projectId === selected;
                    const key = `project-${project.projectId}`;
                    return (
                      <li key={project.projectId}>
                        <Link
                          to={`/files?project=${project.projectId}`}
                          className={itemClass(active, dropKey === key)}
                          aria-current={active ? "page" : undefined}
                          title={project.code}
                          {...dropProps(key, { kind: "project", projectId: project.projectId }, !active && project.canUpload)}
                        >
                          <i className="ri-folder-3-line shrink-0" aria-hidden="true" />
                          <span className="min-w-0 truncate">{project.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </nav>

        <section className="card min-w-0 p-4">
          {selected === null ? (
            <PersonalFilesView key={viewer} />
          ) : missing ? (
            <EmptyState icon="ri-folder-forbid-line" title={FILE_MENU_TEXT.projectMissing} description={FILE_MENU_TEXT.projectMissingHint} />
          ) : projects.phase === "loading" ? (
            <p role="status" className="py-10 text-center text-[13px] text-foreground-500">
              {FILE_MENU_TEXT.projectsLoading}
            </p>
          ) : (
            <ServerProjectFilesView key={`${selected}-${viewer}`} projectId={selected} />
          )}
        </section>
      </div>
    </FileDropContext.Provider>
  );
}
