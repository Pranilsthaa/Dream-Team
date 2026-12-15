import { Platform } from "react-native";

export const supportsGoogle =
  Platform.OS === "android" || Platform.OS === "ios";

export async function chooseGoogleAccount() {
  const clientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  if (!clientId || clientId.startsWith("YOUR_")) {
    throw new Error(
      "Google sign-in hasn't been configured yet. Please use email and password.",
    );
  }
  try {
    const { default: google } = await import("@stha_pranil/native-google-auth");
    const { idToken } = await google.signIn(clientId);
    return idToken;
  } catch (error) {
    const code =
      error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "E_CANCELLED") return null;
    if (code === "E_NO_CREDENTIAL") {
      throw new Error(
        "Google sign-in is unavailable. Try again later or sign in with email and password.",
      );
    }
    throw new Error("Couldn’t open Google sign-in. Please try again.");
  }
}
