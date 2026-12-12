# Fantasy API and client wiring

Use [api.ts](src/features/fantasy/api.ts) for the 19 client operations and [types.ts](src/features/fantasy/types.ts) for their request and response shapes. The shared authenticated Axios client already includes `/api`. Paths below include that prefix for direct HTTP callers. The backend exposes Swagger at `/api/docs` and `/api/docs-json`.

## 1. Shared rules

- All fantasy endpoints require a bearer token. Use `apiClient` so session refresh and account changes are handled centrally.
- Paginated lists start at page 1 and return 16 rows per page. Request another page when `data.length === pageSize`.
- Prices and budgets use two decimal places as strings. Points use four. Keep the original values for writes and round only for display.
- Timestamps are ISO 8601. Format the schedule in the tournament timezone. The server chooses the next upcoming, unstarted fixture by date and then match number. Its scheduled time is for display. Staff starting the match locks its lineup.
- Each entry has one current tournament squad and a tournament-wide transfer allowance. A fixture uses the last squad accepted before its actual start. A scored fixture retains its recorded lineup.

| HTTP status | Client handling |
| --- | --- |
| 400 | Show validation feedback for picks, caps, budget or missing transfer ID. |
| 401 | Let the shared client handle authentication recovery. |
| 403 | Show the permission error, including restricted group membership or invite email mismatch. |
| 404 | Interpret by endpoint. Fantasy may be unopened, a particular lineup may be absent, or a staff resource may be inaccessible. |
| 409 | Check the operation and error details. A save may be stale, a tournament closed, rules frozen or an invite unusable. Only the structured squad-required error should start invite onboarding. |

## 2. Organizer setup and scoring queue

Base path `/api/leagues/:leagueId/tournaments/:tournamentId/fantasy`. Owners and active admins can write. Active scorers have read access.

| Method | Relative path | Behavior |
| --- | --- | --- |
| GET | `/` | Setup, rule set, supported metrics and roles, pool counts, open and frozen flags |
| PUT | `/rules` | Save the draft rules and scoring weights before launch |
| PATCH | `/players` | Batch edit registration prices or eligibility. Once frozen, omit price and update only eligibility. |
| POST | `/publish` | Open entries and freeze rules and prices. Repeating publication returns the open configuration. |
| GET | `/scoring-runs` | Up to 50 recent runs with status, revision, attempts and errors |
| POST | `/scoring-runs/drain` | Process queued work and return processed, completed, superseded and failed counts |

Publish the schedule and ensure there is an upcoming unstarted fixture, a rule set with scoring weights and a viable active player pool. Budgeted tournaments need prices for active players. Resolve validation conflicts before retrying. Match Centre uses the schedule directly. A nullable `roundId` on historical run metadata does not control edits.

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

## 3. Participant squad and points

Base path `/api/tournaments/:tournamentId/fantasy`.

| Method | Relative path | Behavior |
| --- | --- | --- |
| GET | `/` | Overview with `ruleSet`, `poolTeams`, entry details and `editableFixture` (ID, match number and date). A null fixture means no editable match. |
| GET | `/players?page=1` | Active player pool with optional `teamId`, `role` and `search`. Use each row’s `registrationId` as the pick’s `tournamentPlayerId`. |
| GET | `/entry` | Current squad, version, budget, transfer usage and lock state. Without an upcoming fixture the current squad can still be read. |
| GET | `/entry?matchId=<uuid>` | Lineup for that fixture, including `matchNumber`, `lockedAt` and `isLocked`. A late entrant can have no lineup for an earlier match. |
| PUT | `/entry/squad` | Create or replace the full squad for the editable fixture. Returns the saved entry and version. |
| GET | `/entry/points` | Tournament total, pending flag and match results with per-pick participation, base and effective points, applied multiplier and rule contributions |

The backend also offers `GET /matches/navigation?matchId=<uuid>` for current, previous and next fixtures. The [mobile lineup](src/screens/fantasy/lineup/match-lineup.tsx) currently loads pages of the public schedule for navigation. It reads the selected lineup directly by match ID and joins points by tournament player ID.

### Saving a squad

These examples use a three-player squad with two starters, independent of the larger rules example above. Replace the placeholders with actual UUIDs and send the full configured number of picks. Slots run from 1 through `squadSize`. Each player and slot must be unique. Choose exactly one captain and at most one distinct vice-captain from the starters.

**Initial squad creation (0 transfers spent)**

```json
{
  "entryName": "Kathmandu Kings",
  "matchId": "<editableFixture.id>",
  "expectedVersion": 0,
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
  "matchId": "<editableFixture.id>",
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

### Versions, transfers and retries

1. Start a new entry with `entryName` and version zero. For edits, keep the original draft’s `version` as `expectedVersion`. Submit only against the overview’s editable fixture. Completed and archived tournaments are closed.
2. Changing slots, starters, substitutes or leadership within the same player set costs zero transfers. Replacing a member with an outside player costs one. Read remaining transfers from the entry response.
3. Supply a fresh UUID `requestId` for each new transfer attempt. After an ambiguous failure, retry the identical payload with the same UUID. The server can return a previously committed response for that ID.
4. On a 409, refresh the overview and entry, preserve the draft for review and let the user reload. Do not silently apply it to a different fixture or version.

## 4. Private Groups, Invitations & Leaderboards APIs

Base paths:

- `/api/tournaments/:tournamentId/fantasy`
- `/api/fantasy/invitations`

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/tournaments/:tournamentId/fantasy/standings?page=1` | Any signed-in user | Paginated tournament-wide leaderboard (`RANK()` with shared tie ranks), `myStanding`, and `pointsPending`. |
| `POST` | `/api/tournaments/:tournamentId/fantasy/groups` | Any signed-in user | Create a private group (`{ "name": "Office League" }`). Auto-links creator's entry if they have one. |
| `GET` | `/api/tournaments/:tournamentId/fantasy/groups?page=1` | Signed-in user | List user's owned and joined private groups in this tournament with `memberCount` and the user’s `myRank`. |
| `GET` | `/api/tournaments/:tournamentId/fantasy/groups/:groupId/standings?page=1` | Group members & creator only (`403` otherwise) | Paginated private group leaderboard with `isOwner`, `myStanding`, and `pointsPending`. |
| `POST` | `/api/tournaments/:tournamentId/fantasy/groups/:groupId/invitations` | Group creator only (`403` otherwise) | Create invite (`maxUses`, `expiresAt`, optional `email`). Returns raw `token` **once** — construct share link on client. |
| `GET` | `/api/tournaments/:tournamentId/fantasy/groups/:groupId/invitations` | Group creator only | List invitations (`maxUses`, `usesCount`, `expiresAt`, `revokedAt`). Never returns `token` or `tokenHash`. |
| `DELETE` | `/api/tournaments/:tournamentId/fantasy/groups/:groupId/invitations/:invitationId` | Group creator only | Revoke an invitation (`204`). |
| `POST` | `/api/fantasy/invitations/redeem` | Any signed-in user | Redeem `{ "token": "<rawToken>" }` using the user's tournament entry. |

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

The public route accepts a raw code or a link such as `dreamteam://fantasy-invite?token=<token>`. Bind the in-memory token to the redeeming account. On `FANTASY_SQUAD_REQUIRED`, use the returned `tournamentId` for `/squad` and resume after the first save. Clear the pending invite on account change.

## 5. Query keys and invalidation

Use [fantasyKeys](src/features/fantasy/keys.ts) and [the existing hooks](src/features/fantasy/hooks.ts). Every fantasy read starts with `["fantasy", userId, tournamentId]`. Organizer keys add the league ID, pool keys include filters, and group details include the group ID. Entry keys distinguish `matchId` from `"current"`. Infinite queries keep page numbers in `pageParam`.

| Event | Invalidated data |
| --- | --- |
| Save rules | Organizer setup |
| Edit players | Setup, all pool filters, staff roster and player count |
| Publish fantasy | Entire account and tournament fantasy prefix |
| Save squad | Overview, all entries, overall standings, groups and all group standings |
| Squad conflict | All entries and overview |
| Create group | Group list and the new group’s standings |
| Create or revoke invite | Group invitations |
| Redeem invite | Groups, affected standings and invitations for the returned tournament |
| Drain scoring | Points, overall and group standings, groups and scoring runs |

Enabled overview queries refresh every **75 seconds**. Match-specific entry queries use the same interval while unlocked. Scoring runs poll while pending or running. Points poll while `pointsPending` or any match’s `recalculationPending` is true. Standings use the first page’s `pointsPending`. Changes in pending status refresh older related scoring views. The [public scorecard](matches-implementation-plan.md) has its own 10-second interval.
