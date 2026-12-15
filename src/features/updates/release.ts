import axios from "axios";

type Release = {
  tag_name: string;
  assets: { name: string; digest: string | null; size: number }[];
};

export async function findUpdate(installed: string) {
  const { data } = await axios.get<Release>(
    "https://api.github.com/repos/Pranilsthaa/Dream-Team/releases/latest",
    { timeout: 10000, headers: { Accept: "application/vnd.github+json" } },
  );
  const version = /^v(\d+\.\d+\.\d+)$/.exec(data.tag_name)?.[1];
  if (!version) throw new Error("Invalid release tag");

  const current = installed.split("-")[0].split(".").map(Number);
  const next = version.split(".").map(Number);
  const diff = next.findIndex((part, i) => part !== current[i]);
  if (diff < 0 ? !installed.includes("-") : next[diff] < current[diff]) {
    return null;
  }

  const apk = data.assets.find(
    (asset) => asset.name === `Dream-Team-v${version}.apk`,
  );
  const digest = apk?.digest?.match(/^sha256:([a-f0-9]{64})$/)?.[1];
  if (!apk || !digest) throw new Error("Missing release APK or checksum");
  return { version, digest, size: Math.ceil(apk.size / 1048576) };
}
