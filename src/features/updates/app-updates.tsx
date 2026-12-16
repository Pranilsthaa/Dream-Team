import { requireOptionalNativeModule } from "expo";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
} from "react";
import {
  AppState,
  Modal,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { toast } from "@/lib/sonner";

type CheckMode = "manual" | "automatic" | "retry";

type Update = {
  version: string;
  digest: string;
  size: number;
  state?: "downloading" | "paused" | "ready" | "failed";
  percent?: number;
};

const updater = requireOptionalNativeModule<{
  version: string;
  findUpdate(): Promise<Update | null>;
  shouldAskForNotifications(): boolean;
  addListener(name: "openUpdate", listener: () => void): { remove(): void };
  cancel(): Promise<void>;
  start(version: string, digest: string, size: number): Promise<void>;
  status(): Promise<Update | null>;
  canInstall(): boolean;
  openSettings(): void;
  install(): Promise<void>;
}>("DreamUpdates");

const resumeCooldownMs = 10 * 60 * 1000;
const foregroundIntervalMs = 60 * 60 * 1000;
const UpdateContext = createContext({ checking: false, check: () => {} });

export function CheckForUpdates() {
  const { checking, check } = useContext(UpdateContext);
  if (!updater) return null;
  return (
    <ActionButton
      variant="secondary"
      loading={checking}
      onPress={() => check()}
    >
      {`Check for updates · v${updater.version}`}
    </ActionButton>
  );
}

function subscribeToAppState(onChange: () => void) {
  const subscription = AppState.addEventListener("change", onChange);
  return () => subscription.remove();
}

const isActive = () => AppState.currentState === "active";

export function AppUpdates({ children }: PropsWithChildren) {
  const [release, setRelease] = useState<Update | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = useSyncExternalStore(
    subscribeToAppState,
    isActive,
    () => false,
  );
  const [retryPending, setRetryPending] = useState(false);
  const [askingNotifications, setAskingNotifications] = useState(false);
  const [permission, setPermission] = useState(false);
  const [error, setError] = useState("");
  // A fresh launch starts with no cooldown or dismissed version.
  const lastCheck = useRef<number | null>(null);
  const dismissedVersion = useRef<string | null>(null);
  const dismissed = useRef<Update["state"]>(undefined);
  const inFlight = useRef(false);
  const downloading =
    release?.state === "downloading" || release?.state === "paused";
  const ready = release?.state === "ready";

  const check = useCallback(async (mode: CheckMode = "manual") => {
    if (!updater || inFlight.current) return;
    const manual = mode === "manual";
    setRetryPending(false);
    inFlight.current = true;
    try {
      const saved = await updater.status();
      if (
        !manual &&
        saved &&
        (dismissed.current === saved.state ||
          (dismissed.current === "downloading" && saved.state === "paused"))
      )
        return;
      if (
        !saved &&
        !manual &&
        (__DEV__ ||
          (lastCheck.current !== null &&
            Date.now() - lastCheck.current < resumeCooldownMs))
      )
        return;
      setChecking(true);
      const update = saved ?? (await updater.findUpdate());
      if (!saved) lastCheck.current = Date.now();
      if (update) {
        if (!manual && dismissedVersion.current === update.version) return;
        dismissed.current = undefined;
        setError("");
        setPermission(updater.canInstall());
        setRelease(update);
      } else if (manual) {
        toast.info(`Dream-Team v${updater.version} is up to date.`);
      }
    } catch (cause) {
      if (!manual) {
        console.warn("Automatic update check failed", cause);
        setRetryPending(mode === "automatic");
        return;
      }
      toast.error("Couldn’t check for updates. Please try again later.");
    } finally {
      setChecking(false);
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    const notification = updater?.addListener("openUpdate", () => void check());
    return () => notification?.remove();
  }, [check]);

  useEffect(() => {
    if (!active || !retryPending) return;
    const timer = setTimeout(() => void check("retry"), 5000);
    return () => clearTimeout(timer);
  }, [active, retryPending, check]);

  useEffect(() => {
    if (!active || !updater) return;
    const frame = requestAnimationFrame(() => {
      setPermission(updater.canInstall());
      if (
        !__DEV__ &&
        Platform.OS === "android" &&
        Platform.Version >= 33 &&
        updater.shouldAskForNotifications()
      ) {
        // Fetch in parallel, but wait for the system prompt to close before showing the modal.
        setAskingNotifications(true);
        void PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        )
          .catch(() => null)
          .finally(() => setAskingNotifications(false));
      }
      void check("automatic");
    });
    const timer = setInterval(
      () => void check("automatic"),
      foregroundIntervalMs,
    );
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  }, [active, check]);

  useEffect(() => {
    if (!active || !downloading || busy || !updater) return;
    let stopped = false;
    const timer = setInterval(async () => {
      try {
        const task = await updater.status();
        if (!stopped) setRelease(task);
      } catch {
        // DownloadManager keeps running if a status query fails.
      }
    }, 1000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [active, downloading, busy]);

  async function act(cancel = false) {
    if (!release || !updater || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      if (cancel) {
        if (downloading || release.state === "failed") await updater.cancel();
        if (!downloading) dismissedVersion.current = release.version;
        setRelease(null);
      } else if (!updater.canInstall()) {
        setPermission(false);
        updater.openSettings();
      } else if (ready) {
        await updater.install();
        dismissed.current = "ready";
        setRelease(null);
      } else {
        await updater.start(release.version, release.digest, release.size);
        dismissedVersion.current = null;
        setRelease(await updater.status());
      }
    } catch {
      if (ready && !cancel) {
        setRelease({ ...release, state: undefined });
        setError(
          "Couldn’t verify or install this update. Try downloading it again.",
        );
      } else {
        setError("Couldn’t update the download. Please try again.");
      }
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  }

  return (
    <UpdateContext.Provider value={{ checking, check }}>
      {children}
      {active && !askingNotifications && release && (
        <Modal
          transparent
          animationType="fade"
          onRequestClose={() => {
            // Only the explicit buttons should dismiss or cancel an update.
          }}
        >
          <View style={styles.overlay}>
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.title}>
                Update Dream-Team
              </Text>
              <Text style={styles.body}>
                {ready
                  ? `Version ${release.version} is ready to install.`
                  : release.state === "paused"
                    ? "Download paused. Android will retry automatically."
                    : downloading
                      ? `Downloading v${release.version} · ${release.percent}%`
                      : `Version ${release.version} is available (${release.size} MB).`}
              </Text>
              {!permission && !downloading && (
                <Text style={styles.body}>
                  In Android settings, turn on “Allow from this source” for
                  Dream-Team. Then return here to continue.
                </Text>
              )}
              {(error || release.state === "failed") && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error ||
                    "Download failed. Check your connection and free space, then try again."}
                </Text>
              )}
              {downloading ? (
                <ActionButton
                  disabled={busy}
                  onPress={() => {
                    dismissed.current = "downloading";
                    setRelease(null);
                  }}
                >
                  Continue in background
                </ActionButton>
              ) : (
                <ActionButton loading={busy} onPress={() => void act()}>
                  {!permission
                    ? "Open settings"
                    : ready
                      ? "Verify and install"
                      : "Download update"}
                </ActionButton>
              )}
              <ActionButton
                variant="secondary"
                disabled={busy}
                onPress={() => void act(true)}
              >
                {downloading ? "Cancel download" : "Later"}
              </ActionButton>
            </View>
          </View>
        </Modal>
      )}
    </UpdateContext.Provider>
  );
}

const { colors, fonts } = theme;
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#0009",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: colors.surface,
    padding: 22,
    gap: 14,
    borderRadius: 18,
  },
  title: { color: colors.accent, fontFamily: fonts.display, fontSize: 30 },
  body: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 23,
  },
  error: { color: colors.warning, fontFamily: fonts.label, fontSize: 16 },
});
