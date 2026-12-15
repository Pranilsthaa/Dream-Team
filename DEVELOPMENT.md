# Dream-Team development guide

Dream-Team is a fantasy sports app built with Expo SDK 58, React Native 0.88, TypeScript and Bun. The current implementation supports cricket. Organizers manage competitions and record official results. Participants build one squad per tournament, choose a lineup for the next fixture and compete in overall and private standings.

## Where to start

- Read [AGENTS.md](AGENTS.md) for repository rules and [project memory](memory.md) for decisions and history.
- See [fantasy screens and checkpoints](fantasy-frontend-setup.md) and the [fantasy API guide](fantasy-wiring.md) for squad saves, points, groups and organizer setup.
- See [Matches and scoring](matches-implementation-plan.md) for public schedules, live scorecards, offline drafts and synchronization.

## Development

Run these commands from the project root with Bun installed. Start the backend separately and configure the API URL below.

```sh
bun install --frozen-lockfile
bun start
```

Use `bun run web` for web or `bun run android` to build and run the existing Android project. Rebuild Android after installing native dependencies such as SecureStore, True Sheet, Expo Clipboard, MMKV and Nitro Modules. A JavaScript reload alone cannot add them to an existing build.

This repository tracks the prebuilt `android/` project. There is no `ios/` project in this checkout. Leave `app.json` unchanged and do not run prebuild or generate native directories without an explicit request.

## Navigation

After login or registration, [Workspace](src/screens/workspace/workspace-screen.tsx) resumes a pending invite first. Otherwise it opens Match Centre for accounts with managed leagues and Fantasy for everyone else. The avatar opens `/account` for profile and logout. Password reset remains unavailable.

| Area | Routes and responsibilities |
| --- | --- |
| Participant tabs | `/home` (Fantasy) and `/matches` share an explicit tournament choice saved per account on this device. Staff tournament selection is independent. |
| Squad | `/squad` builds a squad, `/pick-team` manages starters and captaincy, and `/transfers` edits membership. |
| Points and leagues | `/match-points`, `/fantasy-general-standings` and `/fantasy-group` show results. The public `/fantasy-invite` route accepts links before sign-in. |
| Spectators | `/match-scorecard` reads a public scorecard. The app route still requires sign-in. |
| Organizers | `/leagues` manages organizer leagues. `/manage-matches` opens Match Centre with Overview, Teams, Schedule, Standings and Results. Fantasy setup is under `/manage-matches/fantasy`. Staff score through `/score-match`. |

Fantasy and Matches use [native tabs](src/screens/main/dashboard-tabs.tsx) on Android and iOS. [Web](src/screens/main/dashboard-tabs.web.tsx) and the six-tab Match Centre use JavaScript tabs. JavaScript tabs mount on first visit. Matches shows its heading and filters while the schedule loads. Android stack screens use a short fade. Reduced motion disables stack animations.

Expo Router entries live in `src/app/`, screen bodies in `src/screens/`, and domain logic in `src/features/`. Shared visual tokens live in [theme.ts](src/constants/theme.ts). The app uses bundled Barlow fonts, Lucide icons, Reanimated and a shared [True Sheet wrapper](src/components/bottom-sheet.tsx) for bottom sheets.

## Checks

```sh
bun run lint
bun run typecheck
bunx expo export --platform all
```

If TypeScript rejects an existing route, check the generated `.expo/types/router.d.ts` against `src/app/`. Start Expo to refresh generated routes. If imports are missing, compare installed modules with `package.json` and `bun.lock`.

## Hash loader

```tsx
import { HashLoader } from '@/components/hash-loader';

<HashLoader loading={isPending} color="#C4F27D" size={32} speedMultiplier={1} />
```

`size` is a number in native layout points. Pass native layout overrides through `style`. Reduced motion displays a stationary hash.

## API client

Axios handles requests. TanStack Query is provided at the root layout. The typed auth service in `src/features/auth/api.ts` follows the local Swagger contract for register, login, refresh, logout, and profile. TanStack mutations connect the forms to a serialized session controller. The profile query calls the authenticated profile endpoint and retries an unauthorized request once after rotating credentials.

Copy `.env.example` to `.env.local` to configure `EXPO_PUBLIC_API_URL`, including the `/api` suffix. Development defaults to `http://127.0.0.1:3001/api` on web and `http://10.0.2.2:3001/api` on native platforms. Production requires an explicit URL. Reload the app after changing environment variables.

- Web/iOS simulator: `http://localhost:3001/api`.
- Android emulator: `http://10.0.2.2:3001/api`, or forward localhost using `adb -s <serial> reverse tcp:3001 tcp:3001`.
- Physical device: use the computer's LAN address with the API listening on that interface, or USB forwarding on Android.

Requests time out after 15 seconds. Errors retain HTTP status, validation messages, and Retry-After seconds without retaining Axios request configuration or credentials. Queries retry transient failures once. Mutations do not retry automatically. The session controller serializes refresh and logout calls and saves each replacement refresh credential before publishing the session. Completed auth mutation state is reset to release credential variables.

The API supports email login and username registration (3–30 lowercase letters, numbers, or underscores), with registration passwords of 8–128 characters. The API does not document phone login, password reset, or a team-name field.

## Google sign-in

The Android app uses `@stha_pranil/native-google-auth`. To enable it, create a Web application client and Android clients in the same Google Cloud project. Use Android package `com.DreamTeamNep` and the SHA-1 of each signing certificate you use. Run `cd android && ./gradlew :app:signingReport` to find the fingerprints.

Set the same public **Web application client ID** in all three places.

- App environment file — `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- GitHub Actions repository variable — `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
- Backend environment — `GOOGLE_WEB_CLIENT_ID`

Keep client secrets out of the app. The placeholder leaves Google sign-in unavailable. Apply backend migration 0014, restart the backend, and rebuild the native app for release. For development, restart Metro after editing the environment. Expo Go and web cannot use the native Google account picker.

New users can choose **Continue with Google**. Existing users sign in with their password once and select **My account → Link Google account** with the matching email.

## Authentication and native setup

Native refresh credentials are encrypted with Expo SecureStore and scoped to the configured API URL. Access tokens and public profiles stay in memory. Native startup restores a saved session by rotating its refresh credential. Network failure preserves it and offers retry. A revoked or expired session returns to sign-in. Browser credentials remain in memory and are lost on a full page reload. No tokens are written to localStorage or sessionStorage.

Metro selects [session-storage.native.ts](src/features/auth/session-storage.native.ts) on Android and iOS and [session-storage.ts](src/features/auth/session-storage.ts) on web. The native adapter checks the stored API URL and refresh expiry format before restoration. The checked-in Android manifest does not explicitly configure SecureStore backup exclusions. Check the merged manifest before relying on backup exclusions.

If remote logout fails, the screen reports the error and allows another attempt. During restoration, “Clear saved sign-in” removes the local credential. It does not claim to revoke an unreachable server session.

## Forms

Use React Hook Form for all forms. The login/sign-up screen uses typed `useForm` state, an API-aligned resolver in `src/features/auth/form.ts`, and `useController` bindings in `AuthField`. Native inputs forward changes, blur, and refs through React Hook Form. Validation errors and API submission errors are managed by the form. Keyboard next actions and invalid-submit focus use `setFocus`.

Mode changes preserve entered values while resetting validation/submission state. Failed API submissions retain the draft. Successful sign-in resets the password. Pending submissions block repeat requests and retain the hash loading indicator. Keep presentation state such as password visibility and rate-limit timing separate from field state.

## API logging

The shared Axios client calls `logApiRequest` in all builds. Response, error and cancellation logging is gated by `__DEV__` in [client.ts](src/lib/api/client.ts). Console entries use `[API #id] REQUEST`, `RESPONSE`, and `ERROR` (or `CANCELED`) to correlate calls. Requests include method, URL, query parameters, and body when supplied. Completion entries include HTTP status and duration. Errors include the backend response body before ApiError normalization, status/code, Retry-After, and duration. Network errors are also logged.

Passwords, passphrases, tokens, API keys, cookies, authorization values, URL credentials, and known request secrets echoed in error messages are redacted. Successful response bodies and raw Axios error/config objects are not logged. Logging does not mutate request data or change response/error handling. Logs go to the JavaScript console. No external logging service or file storage is configured.

## Auth state

Zustand owns the public session state (`status`, `user`, and `message`) through a vanilla store on each SessionController instance. AuthProvider creates one instance for its subtree and restores the saved session on mount. `useAuth()` reads the session with Zustand's `useStore` and retains the existing `{ controller, session }` interface. A store subscription cancels and removes old queries when the signed-in user changes.

Refresh credentials still use native SecureStore. Access tokens remain private to the controller. Zustand does not persist credentials or replace the serialized refresh/logout logic.

## Protected API calls

Use the shared authenticated client for protected endpoints.

```tsx
import { apiClient } from '@/lib/api/client';

const { data } = await apiClient.get('/leagues', { params: { page: 1 }, signal });
```

AuthProvider binds the session on mount. The client prepares a valid bearer token, shares concurrent refreshes, retries an HTTP 401 once, and expires the matching session if that retry is unauthorized. It preserves the original body, parameters, and cancellation signal. No endpoint-specific refresh code is needed. Profile uses the same path.

Use `publicApiClient` for deliberately anonymous endpoints. Login, registration, refresh, and logout use this public transport. These routes never enter the refresh loop even if called through apiClient. Protected calls without a session fail before dispatch. Authenticated calls outside the configured API origin/path are blocked to prevent credential leakage.

Only HTTP 401 triggers reactive refresh. Network errors, timeouts, 403, 429, and server errors do not replay the original request. Invalid/expired refresh credentials clear the session. Transient refresh failures preserve it for a later explicit attempt. A canceled waiter stops immediately without canceling refresh needed by other callers. Logout/account changes invalidate old requests and prevent replay under the new account, including stale successful responses. Stream bodies are not automatically replayed. Automatic POST retries assume the backend rejects unauthorized requests before applying side effects.

The backend rotates refresh credentials without a documented recovery/grace endpoint. If the server consumes a credential but its refresh response is lost in transit, a later refresh can be rejected and require sign-in again. The client cannot recover that lost credential on its own.
