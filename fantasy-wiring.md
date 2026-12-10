# Fantasy API & Client Wiring Guide

Complete reference for wiring frontend/mobile clients (e.g. React Native + TanStack Query) to the Fantasy backend implemented across Checkpoints 1–5.

All Fantasy endpoints require a valid JWT bearer token (`Authorization: Bearer <accessToken>`). Interactive schemas are also served at `/api/docs` and `/api/docs-json`.

---

## 1. Conventions & Core Rules

- **Pagination**: All paginated lists use a fixed `pageSize` of `16` (`?page=1`). You have reached the last page when `data.length < pageSize`.
- **Decimal strings**: Budgets/prices use 2-decimal strings (`"100.00"`, `"9.50"`) and points use 4-decimal strings (`"87.0000"`). Treat the server as authoritative for budget, transfer limits, deadlines, and points; round only for display.
- **Timestamps**: All deadlines and timestamps are ISO-8601 strings with explicit timezone (`Z` or `±HH:MM`). Round lock status is evaluated using PostgreSQL server time, not device time.
- **Status codes**:
  - `400`: validation error (bad payload, invalid squad structure, budget exceeded, role/team limit violated, missing `requestId` on player swap).
  - `401`: missing, expired, or revoked access token.
  - `403`: authenticated user lacks permission (e.g. scorer calling organizer write, non-member reading private group standings, email-restricted invite mismatch).
  - `404`: resource not found, fantasy not open yet, or non-staff user accessing `/api/leagues/:leagueId/...` routes.
  - `409`: state/concurrency conflict (stale `expectedVersion`, round locked, rules/prices frozen after launch, transfer limit exceeded, invite exhausted/revoked/expired, or user trying to redeem an invite before creating their tournament squad).

---

## 2. Organizer Setup & Scoring Queue APIs

Base path: `/api/leagues/:leagueId/tournaments/:tournamentId/fantasy`

- **Read access**: League owner, active admin, active scorer.
- **Write access**: League owner and active admin only (`403` for scorer, `404` for non-staff).

| Method   | Path                         | Purpose                                                                                                                                                     |
| -------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/`                          | Read fantasy config, active/draft ruleset, supported cricket metrics/roles, rounds (with `isLocked` & `fixtureCount`), and player pool summary.             |
| `PUT`    | `/rules`                     | Create or update draft ruleset and scoring weights. Blocked (`409`) once entries open (`isFrozen: true`).                                                   |
| `POST`   | `/rounds`                    | Create a round (`number`, `name`, future `deadline`). Deadlines must be strictly increasing by round number.                                                |
| `PATCH`  | `/rounds/:roundId`           | Edit unlocked round `name` or `deadline`. Blocked (`409`) after lock or if new deadline is after an assigned fixture start.                                 |
| `DELETE` | `/rounds/:roundId`           | Delete an unlocked round with 0 assigned fixtures.                                                                                                          |
| `PATCH`  | `/fixtures/:fixtureId/round` | Assign (`{ "roundId": "<uuid>" }`) or unassign (`{ "roundId": null }`) an upcoming fixture. Blocked after round lock or if `round.deadline > fixture.date`. |
| `PATCH`  | `/players`                   | Batch update player `price` (nullable decimal string) and/or `isActive`. Price edits blocked (`409`) after entries open; `isActive` remains editable.       |
| `POST`   | `/publish`                   | Validate pool viability, pricing, rounds, and fixtures; freeze rules/prices and open tournament fantasy entries (idempotent).                               |
| `GET`    | `/scoring-runs`              | List the 50 most recent scoring runs and queue status (`pending`, `running`, `completed`, `failed`, `superseded`).                                          |
| `POST`   | `/scoring-runs/drain`        | Manually process pending/lease-expired scoring runs for this tournament.                                                                                    |

### Key Organizer Payloads

**`PUT /rules`**

```json
{
  "name": "Season 2026 Cricket Rules",
  "squadSize": 11,
  "startingSize": 11,
  "budget": "100.00",
  "maxPerTeam": 7,
  "transferLimit": 25,
  "captainMultiplier": "2.00",
  "roleLimits": {
    "BAT": { "min": 1, "max": 6 },
    "BWL": { "min": 1, "max": 6 },
    "AR": { "min": 1, "max": 4 },
    "WK": { "min": 1, "max": 3 }
  },
  "scoringRules": [
    { "statKey": "runs", "pointsPerUnit": "1.0000" },
    { "statKey": "wickets", "pointsPerUnit": "25.0000" },
    { "statKey": "catches", "pointsPerUnit": "8.0000" }
  ]
}
```

> Set `"budget": null` for an unbudgeted tournament and `"maxPerTeam": null` or `"roleLimits": {}` for optional caps.

**`PATCH /players`**

```json
{
  "players": [
    {
      "registrationId": "<tournamentPlayerId>",
      "price": "9.50",
      "isActive": true
    },
    {
      "registrationId": "<tournamentPlayerId>",
      "price": null,
      "isActive": false
    }
  ]
}
```

---

## 3. Participant Entry, Squad, Transfers & Points APIs

Base path: `/api/tournaments/:tournamentId/fantasy`

| Method | Path               | Query / Body                    | Purpose                                                                                                                                                                                                                                    |
| ------ | ------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/`                | —                               | Fantasy availability, published ruleset + scoring rules, rounds (`isLocked`), `editableRound`, and user entry status (`hasEntry`, `entryId`, `entryName`).                                                                                 |
| `GET`  | `/players`         | `?page=1&teamId=&role=&search=` | Paginated active player pool (`registrationId`, `playerId`, `name`, `role`, `teamId`, `teamCode`, `price`).                                                                                                                                |
| `GET`  | `/entry`           | `?roundId=`                     | User's entry, transfer allowance, budget summary, and resolved squad for the requested/next open round (`isCarriedForward`, `isLocked`, `version`, `picks`). Returns `404` if no entry yet or if requesting a round prior to a late entry. |
| `PUT`  | `/entry/squad`     | `SaveSquadDto`                  | Creates entry + initial squad on first valid save, or saves edits/transfers for the next open round.                                                                                                                                       |
| `GET`  | `/entry/points`    | —                               | Total tournament points (`totalPoints`), `pointsPending`, and per-match/pick breakdowns with `recalculationPending`, `participated`, `basePoints`, `appliedMultiplier`, `effectivePoints`, and rule `breakdown`.                           |

### Saving a Squad & Making Transfers (`PUT /entry/squad`)

**Initial squad creation (0 transfers spent)**

```json
{
  "entryName": "Kathmandu Kings",
  "picks": [
    {
      "tournamentPlayerId": "<regId1>",
      "slot": 1,
      "isStarting": true,
      "isCaptain": true
    },
    {
      "tournamentPlayerId": "<regId2>",
      "slot": 2,
      "isStarting": true,
      "isViceCaptain": true
    },
    { "tournamentPlayerId": "<regId3>", "slot": 3, "isStarting": false }
  ]
}
```

**Subsequent edit / player transfer**

```json
{
  "expectedVersion": 1,
  "requestId": "7d7c8f1e-1c3b-4c5a-9b2a-1234567890ab",
  "picks": [
    {
      "tournamentPlayerId": "<regId1>",
      "slot": 1,
      "isStarting": true,
      "isCaptain": true
    },
    {
      "tournamentPlayerId": "<regId4>",
      "slot": 2,
      "isStarting": true,
      "isViceCaptain": true
    },
    { "tournamentPlayerId": "<regId3>", "slot": 3, "isStarting": false }
  ]
}
```

### Client Wiring Rules for Squad Saves

1. **Captain / lineup-only edits**: Changing `isCaptain`, `isViceCaptain`, `isStarting`, or `slot` without changing the set of `tournamentPlayerId`s spends **0 transfers** and does not require `requestId`.
2. **Idempotent transfers**: Whenever the player set changes, generate a fresh UUID `requestId` per user click and **reuse that same `requestId` on network retries**. If the server already committed that `requestId`, it returns the original `200` response without spending extra transfers.
3. **Optimistic concurrency**: Always pass `expectedVersion` from the latest `GET /entry` response. If the server returns `409`, invalidate `entry` queries, reload the latest squad/version, and prompt the user.
4. **Carry-forward**: When `GET /entry` returns `isCarriedForward: true`, display the carried-forward squad for the new open round; the user's next `PUT /entry/squad` materializes that round's squad automatically.

---

## 4. Private Groups, Invitations & Leaderboards APIs

Base paths:

- `/api/tournaments/:tournamentId/fantasy`
- `/api/fantasy/invitations`

| Method   | Path                                                                               | Access                                         | Purpose                                                                                                                  |
| -------- | ---------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `GET`    | `/api/tournaments/:tournamentId/fantasy/standings?page=1`                          | Any signed-in user                             | Paginated tournament-wide leaderboard (`RANK()` with shared tie ranks), `myStanding`, and `pointsPending`.               |
| `POST`   | `/api/tournaments/:tournamentId/fantasy/groups`                                    | Any signed-in user                             | Create a private group (`{ "name": "Office League" }`). Auto-links creator's entry if they have one.                     |
| `GET`    | `/api/tournaments/:tournamentId/fantasy/groups?page=1`                             | Signed-in user                                 | List user's owned and joined private groups in this tournament with `memberCount` and the user’s `myRank`.                                       |
| `GET`    | `/api/tournaments/:tournamentId/fantasy/groups/:groupId/standings?page=1`          | Group members & creator only (`403` otherwise) | Paginated private group leaderboard with `isOwner`, `myStanding`, and `pointsPending`.                                               |
| `POST`   | `/api/tournaments/:tournamentId/fantasy/groups/:groupId/invitations`               | Group creator only (`403` otherwise)           | Create invite (`maxUses`, `expiresAt`, optional `email`). Returns raw `token` **once** — construct share link on client. |
| `GET`    | `/api/tournaments/:tournamentId/fantasy/groups/:groupId/invitations`               | Group creator only                             | List invitations (`maxUses`, `usesCount`, `expiresAt`, `revokedAt`). Never returns `token` or `tokenHash`.               |
| `DELETE` | `/api/tournaments/:tournamentId/fantasy/groups/:groupId/invitations/:invitationId` | Group creator only                             | Revoke an invitation (`204`).                                                                                            |
| `POST`   | `/api/fantasy/invitations/redeem`                                                  | Any signed-in user                             | Redeem `{ "token": "<rawToken>" }` using the user's tournament entry.                                                    |

Both standings responses include `latestMatchNumber` and `scoredAt`. Each row includes `latestMatchPoints` and `previousRank`. Previous rank uses the current league roster and totals before the latest match's points. It is null until two matches have been scored.

### Invite Deep-Link Admission Flow

```mermaid
flowchart TD
  A[User opens invite link with token] --> B{Signed in?}
  B -- No --> C[Store pending token in memory/session -> Sign in]
  C --> D[POST /api/fantasy/invitations/redeem]
  B -- Yes --> D
  D --> E{HTTP status?}
  E -- 200 --> F[Navigate to Group Standings]
  E -- 409 no squad yet --> G[Route to Squad Builder with pending token]
  G --> H[User saves initial squad via PUT /entry/squad]
  H --> D
  E -- 403 / 404 / 409 expired or full --> I[Show error banner]
```

- Existing members redeeming an invite again receive `200` with `{ "alreadyMember": true }` without consuming another invite use.
- Joining a private group never grants league organizer/admin/scorer permissions.

---

## 5. Recommended TanStack Query Keys & Cache Invalidation

Scope keys by `tournamentId`, `userId` (to prevent cross-account cache leaks on logout/switch), and `groupId`:

```ts
export const fantasyKeys = {
  // Organizer
  setup: (leagueId: string, tournamentId: string) =>
    ["fantasy-setup", leagueId, tournamentId] as const,
  scoringRuns: (leagueId: string, tournamentId: string) =>
    ["fantasy-scoring-runs", leagueId, tournamentId] as const,

  // Participant (account-scoped)
  overview: (userId: string, tournamentId: string) =>
    ["fantasy", userId, tournamentId, "overview"] as const,
  pool: (
    tournamentId: string,
    filters: { page: number; teamId?: string; role?: string; search?: string },
  ) => ["fantasy", tournamentId, "pool", filters] as const,
  entry: (userId: string, tournamentId: string, roundId?: string) =>
    ["fantasy", userId, tournamentId, "entry", roundId ?? "current"] as const,
  transfers: (userId: string, tournamentId: string, page: number) =>
    ["fantasy", userId, tournamentId, "transfers", page] as const,
  points: (userId: string, tournamentId: string) =>
    ["fantasy", userId, tournamentId, "points"] as const,

  // Groups & Leaderboards
  tournamentStandings: (userId: string, tournamentId: string, page: number) =>
    ["fantasy", userId, tournamentId, "standings", page] as const,
  myGroups: (userId: string, tournamentId: string, page: number) =>
    ["fantasy", userId, tournamentId, "groups", page] as const,
  groupStandings: (
    userId: string,
    tournamentId: string,
    groupId: string,
    page: number,
  ) =>
    [
      "fantasy",
      userId,
      tournamentId,
      "group-standings",
      groupId,
      page,
    ] as const,
  groupInvitations: (userId: string, tournamentId: string, groupId: string) =>
    ["fantasy", userId, tournamentId, "group-invitations", groupId] as const,
};
```

### Invalidation Matrix

- After **`PUT /entry/squad`**: invalidate `overview`, `entry`, and the league list and standings.
- After **`POST /groups`** or **`POST /api/fantasy/invitations/redeem`**: invalidate `myGroups` and `groupStandings`.
- After **`POST /scoring-runs/drain`** (or when polling while `pointsPending === true`): invalidate `points`, `tournamentStandings`, `myGroups`, `groupStandings`, and `scoringRuns`.
- **Polling guidance**: When `pointsPending === true` or `recalculationPending === true`, poll `points` / `standings` at a relaxed interval (e.g. `15_000ms`) and stop polling once `pointsPending` flips to `false`.
