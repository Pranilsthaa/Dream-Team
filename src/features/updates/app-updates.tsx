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
import { Alert, AppState, Modal, StyleSheet, Text, View } from "react-native";

import { ActionButton } from "@/components/action-button";
import { theme } from "@/constants/theme";
import { findUpdate } from "./release";

const updater = requireOptionalNativeModule<{
  version: string;
  cancel(): void;
  addListener(
    name: "progress",
    listener: (event: { percent: number }) => void,
  ): { remove(): void };
  canInstall(): boolean;
  openSettings(): void;
  install(version: string, digest: string): Promise<void>;
}>("DreamUpdates");

const UpdateContext = createContext({ checking: false, check: () => {} });

export function CheckForUpdates() {
  const { checking, check } = useContext(UpdateContext);
  if (!updater) return null;
  return (
    <ActionButton variant="secondary" loading={checking} onPress={check}>
      {`Check for updates · v${updater.version}`}
    </ActionButton>
  );
}

export function AppUpdates({ children }: PropsWithChildren) {
  const [release, setRelease] =
    useState<Awaited<ReturnType<typeof findUpdate>>>(null);
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [permission, setPermission] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  const check = useCallback(
    async (manual = true) => {
      if (!updater || checking || downloading) return;
      setChecking(true);
      try {
        const update = await findUpdate(updater.version);
        if (update) {
          setError("");
          setPermission(updater.canInstall());
          setRelease(update);
        } else if (manual) {
          Alert.alert("You’re up to date", `Dream-Team v${updater.version}`);
        }
      } catch {
        if (manual)
          Alert.alert("Couldn’t check for updates", "Please try again later.");
      } finally {
        setChecking(false);
      }
    },
    [checking, downloading],
  );

  useEffect(() => {
    if (started.current || __DEV__) return;
    started.current = true;
    void check(false);
  }, [check]);

  useEffect(() => {
    if (!release || !updater) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setPermission(updater.canInstall());
    });
    return () => subscription.remove();
  }, [release]);

  function dismiss() {
    if (downloading) updater?.cancel();
    setRelease(null);
  }

  async function install() {
    if (!release || !updater || downloading) return;
    setError("");
    try {
      if (!updater.canInstall()) {
        setPermission(false);
        updater.openSettings();
        return;
      }
      setProgress(0);
      setDownloading(true);
      const listener = updater.addListener("progress", ({ percent }) =>
        setProgress(percent),
      );
      try {
        await updater.install(release.version, release.digest);
      } finally {
        listener.remove();
      }
      setRelease(null);
    } catch {
      setError(
        "Couldn’t start the update. Check your connection and free space, then try again.",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <UpdateContext.Provider
      value={{ checking: checking || downloading, check }}
    >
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
                {downloading
                  ? `Downloading v${release.version} · ${progress}%`
                  : `Version ${release.version} is available (${release.size} MB).`}
              </Text>
              {!permission && (
                <Text style={styles.body}>
                  In Android settings, turn on “Allow from this source” for
                  Dream-Team. Then return here to download the update.
                </Text>
              )}
              {error && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              )}
              <ActionButton loading={downloading} onPress={install}>
                {permission ? "Download and install" : "Open settings"}
              </ActionButton>
              <ActionButton variant="secondary" onPress={dismiss}>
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
