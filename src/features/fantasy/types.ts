// Wire contracts for the Fantasy API (see docs/fantasy-wiring.md in the backend repo).
// Money (budgets/prices) is a 2-decimal string, points are a 4-decimal string and
// timestamps are ISO-8601 strings. The server is authoritative for all of them.

export type { Page } from "@/features/leagues/api";

export type DecimalString = string;
export type IsoTimestamp = string;
export type CricketRole = "BAT" | "BWL" | "AR" | "WK";
export type RoleLimits = Record<string, { min: number; max: number }>;

// ───────────── Organizer: setup, rounds, pricing, queue ─────────────

export type FantasyScoringRule = {
  statKey: string;
  statName: string;
  pointsPerUnit: DecimalString;
  minimum: DecimalString | null;
  maximum: DecimalString | null;
};

export type FantasyRuleSet = {
  id: string;
  name: string;
  version: number;
  squadSize: number;
  startingSize: number;
  budget: DecimalString | null;
  maxPerTeam: number | null;
  transferLimit: number;
  captainMultiplier: DecimalString;
  roleLimits: RoleLimits;
  publishedAt: IsoTimestamp | null;
  scoringRules: FantasyScoringRule[];
};

export type FantasySetupRound = {
  id: string;
  number: number;
  name: string;
  deadline: IsoTimestamp;
  isLocked: boolean;
  fixtureCount: number;
};

export type FantasyPoolSummary = {
  totalRegistrations: number;
  activeRegistrations: number;
  pricedActiveRegistrations: number;
};

export type FantasySetup = {
  tournamentId: string;
  isOpen: boolean;
  openedAt: IsoTimestamp | null;
  publishedRuleSetId: string | null;
  /** True once entries have opened: rules and prices can no longer change. */
  isFrozen: boolean;
  ruleSet: FantasyRuleSet | null;
  supportedMetrics: { key: string; name: string }[];
  supportedRoles: string[];
  rounds: FantasySetupRound[];
  poolSummary: FantasyPoolSummary;
};

export type ScoringRuleInput = {
  statKey: string;
  pointsPerUnit: DecimalString;
  minimum?: DecimalString | null;
  maximum?: DecimalString | null;
};

export type FantasyRulesInput = {
  name: string;
  squadSize: number;
  startingSize: number;
  budget?: DecimalString | null;
  maxPerTeam?: number | null;
  transferLimit: number;
  captainMultiplier: DecimalString;
  roleLimits?: RoleLimits;
  scoringRules: ScoringRuleInput[];
};

export type FantasyRoundInput = {
  number: number;
  name: string;
  /** ISO timestamp with an explicit timezone. */
  deadline: IsoTimestamp;
};
export type FantasyRoundEdit = Partial<Pick<FantasyRoundInput, "name" | "deadline">>;

export type FantasyPlayerPricingItem = {
  registrationId: string;
  price?: DecimalString | null;
  isActive?: boolean;
};

export type FantasyPublishResult = {
  tournamentId: string;
  publishedRuleSetId: string;
  isOpen: boolean;
  openedAt: IsoTimestamp;
};

export type ScoringRunStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "superseded";

export type ScoringRun = {
  id: string;
  matchId: string;
  matchNumber?: number;
  roundId: string;
  revisionId: string;
  ruleSetId: string;
  engineVersion: string;
  status: ScoringRunStatus;
  isCurrent: boolean;
  attempts: number;
  lastError: string | null;
  completedAt: IsoTimestamp | null;
  createdAt: IsoTimestamp;
};

export type ScoringDrainResult = {
  processed: number;
  completed: number;
  superseded: number;
  failed: number;
};

// ───────────── Participant: overview, pool, entry, squad ─────────────

export type FantasyOverviewRound = {
  id: string;
  number: number;
  name: string;
  deadline: IsoTimestamp;
  isLocked: boolean;
};

export type FantasyPoolTeam = { id: string; name: string; code: string };

export type FantasyOverview = {
  tournamentId: string;
  tournamentName: string;
  timezone?: string;
  isOpen: boolean;
  openedAt: IsoTimestamp | null;
  hasEntry: boolean;
  entryId: string | null;
  entryName: string | null;
  editableRound: FantasyOverviewRound | null;
  rounds: FantasyOverviewRound[];
  poolTeams?: FantasyPoolTeam[];
  ruleSet: Omit<FantasyRuleSet, "publishedAt">;
};

export type FantasyPoolFilters = {
  teamId?: string;
  role?: CricketRole;
  search?: string;
};

export type FantasyPoolPlayer = {
  registrationId: string;
  playerId: string;
  name: string;
  role: string;
  teamId: string;
  teamName: string;
  teamCode: string;
  price: DecimalString | null;
};

export type SquadPick = {
  tournamentPlayerId: string;
  playerId: string;
  playerName: string;
  role: string;
  teamId: string;
  teamCode: string;
  slot: number;
  purchasePrice: DecimalString | null;
  isStarting: boolean;
  isCaptain: boolean;
  isViceCaptain: boolean;
};

export type FantasyEntrySquad = {
  entryId: string;
  entryName: string;
  tournamentId: string;
  roundId: string;
  roundNumber: number;
  roundName: string;
  roundDeadline: IsoTimestamp;
  isLocked: boolean;
  squadId: string;
  /** Send back as `expectedVersion` when saving. */
  version: number;
  isCarriedForward: boolean;
  transferLimit: number;
  transfersUsed: number;
  transfersRemaining: number;
  budget: DecimalString | null;
  budgetSpent: DecimalString | null;
  budgetRemaining: DecimalString | null;
  picks: SquadPick[];
};

export type SquadPickInput = {
  tournamentPlayerId: string;
  slot: number;
  isStarting: boolean;
  isCaptain?: boolean;
  isViceCaptain?: boolean;
};

export type SaveSquadInput = {
  /** Required when creating the tournament entry. */
  entryName?: string;
  roundId?: string;
  expectedVersion?: number;
  /** Required whenever the set of players changes (a transfer). Reuse on retries. */
  requestId?: string;
  picks: SquadPickInput[];
};

export type FantasyTransfer = {
  id: string;
  roundId: string;
  roundNumber: number;
  outgoingPlayerId: string;
  outgoingPlayerName: string;
  incomingPlayerId: string;
  incomingPlayerName: string;
  salePrice: DecimalString | null;
  purchasePrice: DecimalString | null;
  requestId: string;
  createdAt: IsoTimestamp;
};

// ───────────── Participant: points ─────────────

export type FantasyPickPoints = {
  tournamentPlayerId: string;
  playerName: string;
  slot: number;
  isStarting: boolean;
  isCaptain: boolean;
  isViceCaptain: boolean;
  participated: boolean;
  basePoints: DecimalString;
  appliedMultiplier: DecimalString;
  effectivePoints: DecimalString;
  /** Stat key → points contributed by that rule. */
  breakdown: Record<string, DecimalString>;
};

export type FantasyMatchPoints = {
  runId: string;
  matchId: string;
  matchNumber: number;
  roundId: string;
  roundNumber: number;
  points: DecimalString;
  recalculationPending: boolean;
  completedAt: IsoTimestamp | null;
  picks: FantasyPickPoints[];
};

export type FantasyEntryPoints = {
  entryId: string;
  entryName: string;
  tournamentId: string;
  totalPoints: DecimalString;
  pointsPending: boolean;
  matches: FantasyMatchPoints[];
};

// ───────────── Groups, invitations, standings ─────────────

export type FantasyStandingRow = {
  rank: number;
  entryId: string;
  entryName: string;
  userId: string;
  username: string;
  totalPoints: DecimalString;
};

export type FantasyStandingsPage = {
  tournamentId: string;
  groupId: string | null;
  groupName: string | null;
  isOwner?: boolean;
  pointsPending: boolean;
  myStanding: FantasyStandingRow | null;
  data: FantasyStandingRow[];
  page: number;
  pageSize: number;
};

export type FantasyGroup = {
  id: string;
  tournamentId: string;
  name: string;
  isOwner: boolean;
  isMember: boolean;
  memberCount: number;
  createdAt: IsoTimestamp;
};

export type FantasyInvitation = {
  id: string;
  email: string | null;
  maxUses: number;
  usesCount: number;
  expiresAt: IsoTimestamp;
  revokedAt: IsoTimestamp | null;
  createdAt: IsoTimestamp;
};
/** The raw `token` is only returned once, when the invitation is created. */
export type CreatedFantasyInvitation = FantasyInvitation & { token: string };

export type FantasyInvitationInput = {
  maxUses?: number;
  expiresAt: IsoTimestamp;
  email?: string | null;
};

export type RedeemInvitationResult = {
  groupId: string;
  groupName: string;
  tournamentId: string;
  entryId: string;
  alreadyMember: boolean;
};
