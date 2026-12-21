export type TaskStatus = "todo" | "progress" | "review" | "done";

export type Priority = "high" | "normal" | "low";

export type BuiltInStageKey = "analysis" | "design" | "dev" | "test" | "deploy";
/** 기본 폭포수 단계 또는 사용자가 정한 단계(utils/stages) */
export type StageKey = BuiltInStageKey | `custom:${string}`;

export type Health = "normal" | "caution" | "danger" | "done";

export type RoleKey = "pm" | "biz" | "dev" | "qa";

export type Visibility = "company" | "department" | "members";

/** 프로젝트 기능 모듈(FR-PRJ-06). 서버 ProjectFeature와 같은 값 */
export type ProjectFeatureKey = "wbs" | "kanban" | "board" | "meeting" | "deliverable" | "issue" | "file" | "note" | "calendar" | "git";

/** 운영 방식. none = 단계 없음(업무 목록으로 운영), waterfall = 폭포수, agile = 애자일(MVP 선택 비활성) */
export type MethodKey = "none" | "waterfall" | "agile";

/** 시스템 역할과 프로젝트 역할은 분리해서 관리합니다. */
export type SystemRole = "user" | "exec" | "admin";

export interface User {
  id: string;
  name: string;
  dept: string;
  job: string;
  /** 대표 프로젝트 역할 (프로젝트별 역할과 별개로, 기본값 표시용) */
  role: RoleKey;
  roleLabel: string;
  email: string;
  systemRole: SystemRole;
  active: boolean;
  scopeDepts?: string[];
  isSystemAdmin?: boolean;
  /** 인증 서버의 사용자 ID. 실제 서버로 로그인한 적이 있는 사용자에만 있습니다. */
  serverUserId?: number;
}

export interface Milestone {
  id: string;
  name: string;
  date: string;
  stage: StageKey;
}

export interface ProjectMember {
  userId: string;
  /** 맡은 역할 중 첫 번째(PM이 있으면 항상 PM) */
  role: RoleKey;
  /** 맡은 역할 전체(role 포함). 없으면 role 하나만 맡는다. 허용 권한은 이 역할들의 합집합이다 */
  roles?: RoleKey[];
}

export interface KanbanWip {
  todo: number;
  progress: number;
  review: number;
  done: number;
}

export interface Project {
  id: string;
  name: string;
  code: string;
  /** 대표 주관 부서(주관 부서 목록의 첫 번째). 표시·정렬용 */
  dept: string;
  /** 주관 부서 전체(0..N, 03 project_departments). 공개 범위·경영진 범위 판정은 이 목록을 모두 쓴다. 없으면 [dept] */
  depts?: string[];
  pmId: string;
  method: MethodKey;
  stage: StageKey;
  /** 정해 둔 단계 순서(생성 화면에서 골랐거나 서버에서 받은 값). 없으면 기본 5단계. method가 none이면 쓰지 않는다 */
  stages?: StageKey[];
  startDate: string;
  endDate: string;
  status: Health;
  visibility: Visibility;
  actors: RoleKey[];
  members: ProjectMember[];
  milestones: Milestone[];
  notice: string;
  kanbanWip: KanbanWip;
  colorKey: string;
  description: string;
  /** API lifecycle metadata; null means this project is active. */
  archivedAt?: string | null;
  lastActivityAt?: string;
  inactiveProjectDays?: number;
  /** 게이트 승인 역할. 모든 단계에 같이 적용하고, 이 역할을 맡은 멤버가 산출물을 승인한다. 없으면 지정 전 */
  gateApproverRole?: RoleKey | null;
  /** 생성 화면에서 기본값과 다르게 고른 역할별 권한("DEVELOPER:TASK_EDIT" → "ALL"). 데모 프로젝트에만 있고 데모 권한 API가 읽는다 */
  initialActionScopes?: Record<string, string>;
  /** 인증 서버(프로젝트 API)에서 온 프로젝트의 서버 ID. 프론트 데모 프로젝트에는 없습니다. */
  serverId?: number;
  /** 서버 프로젝트의 현재 단계를 폭포수 단계 API로 확인했는지. false면 stage는 기본값이라 화면에 표시하지 않습니다. */
  serverStageKnown?: boolean;
  /**
   * 서버가 계산한 프로젝트 진척률(0~100 정수, 업무 예상 공수 가중 평균). 상세 API에만 있어 상세를 받은 뒤에 채워진다.
   * 서버 프로젝트인데 값이 없으면 아직 모르는 것이며, 데모 업무로 계산한 값으로 대신하지 않는다.
   */
  serverProgress?: number;
  /** 서버가 계산한 단계별 진척률(단계 API, 리프 작업 예상 공수 가중 평균). 단계를 받은 뒤에 채워진다 */
  serverStageProgress?: Partial<Record<StageKey, number>>;
  /**
   * 서버 프로젝트에서 켜 둔 기능 모듈(FR-PRJ-06). 상세 API에만 있어 상세를 받은 뒤에 채워진다.
   * 값이 없으면(데모 프로젝트·상세 전) 모든 메뉴를 보인다. 꺼진 모듈의 데이터는 서버가 보존한다.
   */
  features?: ProjectFeatureKey[];
}

export interface Task {
  id: string;
  projectId: string | null;
  parentId: string | null;
  level: 2 | 3;
  stage: StageKey | null;
  name: string;
  type: "task" | "defect";
  /** 대표 담당자(복수 담당자 중 첫 번째). 기존 화면·권한 계산과의 호환용입니다. */
  assigneeId: string | null;
  /** 공동 담당자 전체 목록. 하나의 업무를 여러 명이 함께 담당합니다. */
  assigneeIds?: string[];
  startDate: string;
  endDate: string;
  estimate: number;
  /** 예상 소요 시간(h). 시간 없이 MD만 있는 예전 업무는 비어 있다(SCRUM-89) */
  estimatedHours?: number | null;
  progress: number;
  status: TaskStatus;
  priority: Priority;
  description: string;
  doneCondition: string;
  predecessors: string[];
  order: number;
  personal?: boolean;
  lastUpdated?: string;
}

export interface Journal {
  id: string;
  date: string;
  userId: string;
  content: string;
  taskId: string | null;
  progress: number;
  hours: number;
  createdAt: string;
}

export interface Schedule {
  id: string;
  userId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  type: "personal" | "meeting";
  projectId: string | null;
  /** 여러 날에 걸친 일정의 종료일(없으면 date와 같은 날) */
  endDate?: string;
  /** 종일 일정(시작일 00:00 ~ 종료일 다음 날 00:00, 한국 시각) */
  allDay?: boolean;
  memo?: string;
}

/* ===== 이슈 · 결함 ===== */
export type IssueKind = "defect" | "issue" | "request";
export type IssueSeverity = "critical" | "high" | "medium" | "low";
export type IssueStatus = "registered" | "confirmed" | "fixing" | "verifying" | "closed";

export interface Issue {
  id: string;
  projectId: string;
  title: string;
  kind: IssueKind;
  severity: IssueSeverity;
  status: IssueStatus;
  assigneeId: string | null;
  reporterId: string;
  createdAt: string;
  dueDate: string;
  relatedTaskId: string | null;
  stage: StageKey;
  reproSteps: string;
  environment: string;
  reopenCount: number;
  closedAt?: string;
  closedBy?: string;
  kbDocId?: string;
}

/* ===== 회의록 ===== */
export interface MeetingActionItem {
  id: string;
  text: string;
  assigneeId: string | null;
  dueDate: string;
  estimate: number;
  stage: StageKey;
  approved: boolean;
  taskId: string | null;
}

export interface Meeting {
  id: string;
  projectId: string;
  title: string;
  date: string;
  attendees: string[];
  content: string;
  decisions: string[];
  actionItems: MeetingActionItem[];
  status: "draft" | "approved";
  createdAt: string;
  updatedAt: string;
  kbDocId?: string;
  aiDrafted?: boolean;
}

/* ===== 게시판 ===== */
export interface BoardAttachment {
  id: string;
  name: string;
  size: string;
  local: boolean;
}

export interface BoardPost {
  id: string;
  projectId: string;
  type: "notice" | "share";
  title: string;
  body: string;
  authorId: string;
  pinned: boolean;
  attachments: BoardAttachment[];
  createdAt: string;
  updatedAt: string;
}

/* ===== 산출물 · 검수 · 게이트 ===== */
export type DeliverableStatus = "pending" | "submitted" | "approved" | "rejected";

export interface DeliverableVersion {
  id: string;
  version: string;
  submitterId: string;
  submittedAt: string;
  note: string;
  fileName: string;
}

export interface Deliverable {
  id: string;
  projectId: string;
  stage: StageKey;
  name: string;
  required: boolean;
  plannedDate: string;
  actualDate: string | null;
  status: DeliverableStatus;
  currentVersion: string;
  versions: DeliverableVersion[];
  reviewComment: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface GateRecord {
  id: string;
  projectId: string;
  stage: StageKey;
  decision: "approved" | "blocked";
  /** 승인자를 사람으로 지정하던 때의 기록 */
  approverId?: string;
  /** 판정 당시 게이트 승인 역할 */
  approverRole?: RoleKey;
  decidedAt: string;
  comment: string;
}

/* ===== AI 리스크 ===== */
export type RiskSuggestionStatus = "pending" | "approved" | "rejected";

export interface RiskChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface RiskSuggestion {
  id: string;
  projectId: string;
  taskId: string;
  title: string;
  reason: string;
  changes: RiskChange[];
  proposed: { assigneeId?: string | null; endDate?: string; startDate?: string; priority?: Priority };
  status: RiskSuggestionStatus;
  createdAt: string;
  decidedBy?: string;
  decidedAt?: string;
}

export interface RiskSettings {
  weights: { schedule: number; bottleneck: number; workload: number; impact: number };
  thresholds: { caution: number; danger: number };
  /** 병목·편중 임계값 (데모 설정) */
  bottleneckWip?: number;
  workloadShare?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface RiskSettingHistoryEntry {
  id: string;
  changedBy: string;
  changedAt: string;
  note: string;
  before: string;
  after: string;
}

/* ===== 지식사전 ===== */
export interface KnowledgeVersion {
  id: string;
  version: number;
  title: string;
  body: string;
  editedBy: string;
  editedAt: string;
  note: string;
}

export interface KnowledgeDoc {
  id: string;
  title: string;
  body: string;
  tags: string[];
  dept: string;
  projectId: string | null;
  visibility: Visibility;
  authorId: string;
  createdAt: string;
  updatedAt: string;
  versions: KnowledgeVersion[];
  currentVersion: number;
  sourceType: "meeting" | "issue" | null;
  sourceId: string | null;
}

export interface GlossaryHistory {
  id: string;
  before: string;
  after: string;
  editedBy: string;
  editedAt: string;
}

export interface GlossaryEntry {
  id: string;
  term: string;
  definition: string;
  synonyms: string[];
  relatedDocIds: string[];
  updatedBy: string;
  updatedAt: string;
  history: GlossaryHistory[];
}

export interface KnowledgeQuestion {
  id: string;
  question: string;
  answer: string;
  sourceDocIds: string[];
  askedBy: string;
  createdAt: string;
}

/* ===== 공통 ===== */
export interface Comment {
  id: string;
  taskId: string;
  userId: string;
  content: string;
  createdAt: string;
  /** 수정 시각(데모 API). 없으면 등록 이후 수정 없음 */
  updatedAt?: string;
  /** 멘션한 사용자(데모 API, FR-TSK-06). 없으면 멘션 없음 */
  mentionUserIds?: string[];
}

export interface HistoryEntry {
  id: string;
  taskId: string;
  userId: string;
  field: string;
  before: string;
  after: string;
  createdAt: string;
}

export type NotificationType = "assign" | "mention" | "status" | "due" | "deliverable" | "missing" | "risk";

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  projectId: string | null;
  type: NotificationType;
  targetPath: string | null;
  evidence?: string;
  /** 업무 알림의 대상 업무(데모 API가 명세 알림 형식의 업무 이름·대상으로 쓴다) */
  taskId?: string;
  taskName?: string;
  /** 받는 사람(데모). 없으면 데모 사용자 모두에게 보인다. 멘션 알림처럼 특정 사람에게만 가는 알림에 넣는다 */
  userId?: string;
}

export interface DemoState {
  users: User[];
  projects: Project[];
  tasks: Task[];
  journals: Journal[];
  schedules: Schedule[];
  issues: Issue[];
  comments: Comment[];
  history: HistoryEntry[];
  notifications: NotificationItem[];
  meetings: Meeting[];
  boardPosts: BoardPost[];
  deliverables: Deliverable[];
  gateRecords: GateRecord[];
  riskSuggestions: RiskSuggestion[];
  riskSettings: RiskSettings;
  riskSettingHistory: RiskSettingHistoryEntry[];
  knowledgeDocs: KnowledgeDoc[];
  glossary: GlossaryEntry[];
  knowledgeQuestions: KnowledgeQuestion[];
  auditLogs: AuditLog[];
  currentUserId: string;
  /** 로그인 세션. 비밀번호는 저장하지 않습니다. */
  authUserId: string | null;
}

/* ===== 감사 · 접속 로그 ===== */
export type AuditType = "login_success" | "login_fail" | "permission" | "download" | "ai" | "approval";

export interface AuditLog {
  id: string;
  type: AuditType;
  userId: string;
  userName: string;
  ip: string;
  at: string;
  detail: string;
}
