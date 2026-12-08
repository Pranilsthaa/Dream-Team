# Fantasy Feature: Implementation Checkpoints

## Checkpoint 1: Fantasy API Client, Types & Query Layer

Create a dedicated `src/features/fantasy/` module mirroring `src/features/leagues/`.

**Files:** `src/features/fantasy/types.ts`, `api.ts`, `keys.ts`, `hooks.ts`, `format.ts`

**Work:**

- Implement typed Axios wrappers over `apiClient` for all 24 endpoints in `docs/fantasy-wiring.md` (Organizer Setup/Queue, Participant Pool/Entry/Squad/Transfers/Points, and Private Groups/Invites/Standings).
- Define account- and tournament-scoped `fantasyKeys` (`userId`, `tournamentId`, `groupId`, `roundId`, filters) to prevent cross-account cache leaks on logout/switch.
- Add TanStack Query hooks with the invalidation matrix and a `pointsPending` 15s polling helper, plus decimal-string display formatters and a UUID `requestId` generator for idempotent transfers.

**Done when:** `npm run typecheck` passes with full end-to-end TypeScript coverage for all request/response contracts.

---

## Checkpoint 2: Organizer Fantasy Setup & Scoring Queue (Match Centre)

Extend `src/app/manage-matches/` and `src/screens/management/` so league owners/admins can configure and launch fantasy.

**Files:** new `src/app/manage-matches/fantasy.tsx` and `src/screens/management/fantasy/fantasy-setup-screen.tsx` (plus round picker hook-in on `schedule-screen.tsx`).

**Work:**

- **Rules & Scoring Weights form** (`GET/PUT .../fantasy/rules`): squad/starter sizes, optional budget and `maxPerTeam`, transfer limit, captain multiplier, role limits, and dynamic cricket stat weights. Disable edits when `isFrozen === true`.
- **Rounds manager** (`POST/PATCH/DELETE .../fantasy/rounds`): create/edit/delete unlocked rounds with `DateTimeField`, lock badges, and fixture counts.
- **Fixture round assignment** (`PATCH .../fantasy/fixtures/:fixtureId/round`): assign/unassign upcoming fixtures from Schedule or Fantasy Setup.
- **Player pricing & eligibility** (`PATCH .../fantasy/players`): batch update `price` (locked when frozen) and `isActive`.
- **Launch & Queue controls:** `POST .../fantasy/publish` with clear 409 validation feedback, a `GET .../scoring-runs` list, and a manual `POST .../scoring-runs/drain` action.
- Respect staff roles: scorers see read-only setup; owners/admins can write.

**Done when:** An organizer can configure rules, rounds, fixture assignments, and prices, publish fantasy, and view/drain scoring runs from Match Centre.

---

## Checkpoint 3: Participant Squad Builder, Transfers & Carry-Forward

Replace the hardcoded sample squad in `squad-screen.tsx` with live server state.

**Files:** `squad-screen.tsx`, plus reusable pool picker and transfer history bottom sheets.

**Work:**

- Wire `GET .../fantasy` (rules/editable round), `GET .../fantasy/players` (paginated 16/page with `teamId`, `role`, and search filters), and `GET .../fantasy/entry` (with round switcher).
- **Initial entry & open-round editing** (`PUT .../fantasy/entry/squad`): entry name on first save, starting/bench slots, captain/vice-captain selection (0 transfers spent when the player set is unchanged), live budget bar (when budgeted), and role/team limit counters.
- **Concurrency & idempotency:** send `expectedVersion` (handle 409 stale-version by refetching and prompting reload) and persist a stable `requestId` UUID per swap attempt so network retries are safe.
- **Round states & history:** show open, carried-forward (`isCarriedForward`), locked (`isLocked`), and late-entry states, plus a paginated Transfer History sheet (`GET .../entry/transfers`).

**Done when:** Users can build an initial squad, make captain/lineup edits without spending transfers, execute idempotent player swaps, and inspect locked/carried-forward rounds.

---

## Checkpoint 4: Fantasy Home Hub, Points Breakdown & Tournament Standings

Replace the preview cards and sample standings in `home-screen.tsx` with live fantasy data.

**Files:** `home-screen.tsx`, plus points-breakdown and standings components.

**Work:**

- **Hero & status:** display real `myStanding.rank`, `totalPoints`, current round deadline, and `pointsPending` / `recalculationPending` status indicators (auto-polling every 15s while pending).
- **Points breakdown sheet** (`GET .../entry/points`): per-match totals and per-pick breakdown (`participated`, `basePoints`, `appliedMultiplier`, `effectivePoints`, and stat-rule breakdown, including VC fallback indicator).
- **Tournament-wide leaderboard** (`GET .../fantasy/standings?page=1`): paginated standings with shared tie ranks and a pinned `myStanding` row.
- Handle tournaments where fantasy is not open yet (404) gracefully without breaking spectator Matches.

**Done when:** Home shows live rank, points, pending-scoring state, full match/player point breakdowns, and paginated tournament standings.

---

## Checkpoint 5: Private Groups, Shareable Invites & Deep-Link Admission

Wire the "Create league" / "Join with code" actions in `home-screen.tsx` and `leagues-screen.tsx`.

**Files:** `leagues-screen.tsx`, new private-group detail/standings screen, invite modal/sheet, and a small Zustand store for pending invite tokens.

**Work:**

- **Group management:** create a private group (`POST .../fantasy/groups`) and list owned/joined groups (`GET .../fantasy/groups`) with member counts.
- **Private group standings:** member-only paginated leaderboard (`GET .../groups/:groupId/standings`) with pinned `myStanding` and 403 handling for non-members.
- **Invitations (creator only):** create (`POST .../invitations` with `maxUses`, `expiresAt`, optional email), share the one-time raw token via native Share/copy link, list (`GET .../invitations`), and revoke (`DELETE .../invitations/:invitationId`).
- **Redemption & admission flow** (`POST /api/fantasy/invitations/redeem`): support both manual code paste and Expo Linking deep links. If the user isn't signed in or receives a 409 ("no squad yet"), store the pending token in memory/Zustand, route through sign-in or Squad Builder, and auto-redeem once the initial squad is saved.

**Done when:** Users can create private groups, share/revoke invites, redeem links (including new-entry carry-through), and view identical tournament points ranked across multiple private groups.
