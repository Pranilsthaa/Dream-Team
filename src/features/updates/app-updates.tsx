import { requireOptionalNativeModule } from "expo";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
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

const sixHours = 6 * 60 * 60 * 1000;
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

export function AppUpdates({ children }: PropsWithChildren) {
  const [release, setRelease] = useState<Update | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(AppState.currentState === "active");
  const [permission, setPermission] = useState(false);
  const [error, setError] = useState("");
  const lastCheck = useRef(0);
  const dismissed = useRef<Update["state"]>(undefined);
  const inFlight = useRef(false);
  const downloading =
    release?.state === "downloading" || release?.state === "paused";
  const ready = release?.state === "ready";

  const check = useCallback(async (manual = true) => {
    if (!updater || inFlight.current) return;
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
        (__DEV__ || Date.now() - lastCheck.current < sixHours)
      )
        return;
      setChecking(true);
      const update = saved ?? (await updater.findUpdate());
      if (!saved) lastCheck.current = Date.now();
      if (update) {
        dismissed.current = undefined;
        setError("");
        setPermission(updater.canInstall());
        setRelease(update);
      } else if (manual) {
        toast.info(`Dream-Team v${updater.version} is up to date.`);
      }
    } catch {
      if (manual)
        toast.error("Couldn’t check for updates. Please try again later.");
    } finally {
      setChecking(false);
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      void check(false);
      if (
        !__DEV__ &&
        Platform.OS === "android" &&
        Platform.Version >= 33 &&
        updater?.shouldAskForNotifications()
      ) {
        void PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        ).catch(() => null);
      }
    });
    const notification = updater?.addListener(
      "openUpdate",
      () => void check(true),
    );
    const subscription = AppState.addEventListener("change", (state) => {
      setActive(state === "active");
      if (state !== "active" || !updater) return;
      setPermission(updater.canInstall());
      void check(false);
    });
    return () => {
      cancelAnimationFrame(frame);
      notification?.remove();
      subscription.remove();
    };
  }, [check]);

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
        if (ready) dismissed.current = "ready";
        if (downloading || release.state === "failed") await updater.cancel();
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
      {release && (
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
