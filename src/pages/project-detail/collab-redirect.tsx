import { Navigate, useLocation, useParams } from "react-router-dom";

/** 협업 문서 묶음을 없애기 전 주소(/projects/:id/collab/board 등)를 같은 화면의 새 주소로 보낸다. 쿼리는 그대로 둔다 */
const LEGACY_PAGES: Record<string, string> = { board: "board", meetings: "meetings", meeting: "meetings", deliverables: "deliverables" };

export default function LegacyCollabRedirect() {
  const { projectId = "", page = "" } = useParams();
  const { search } = useLocation();
  const target = Object.hasOwn(LEGACY_PAGES, page) ? LEGACY_PAGES[page] : "";
  return <Navigate replace to={`/projects/${projectId}${target ? `/${target}` : ""}${target ? search : ""}`} />;
}
