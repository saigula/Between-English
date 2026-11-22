import { chmodSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const local = path.join(root, ".cache/mobile-toolchain");
const java =
  process.env.JAVA_HOME || path.join(local, "jdk-21.0.13+9/Contents/Home");
const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  path.join(local, "sdk");
if (
  !existsSync(path.join(java, "bin/java")) ||
  !existsSync(path.join(sdk, "platforms/android-36/android.jar"))
) {
  console.error(
    "Android build needs Java 21 and SDK platform 36. Set JAVA_HOME and ANDROID_HOME; see mobile/README.md.",
  );
  process.exit(1);
}
mkdirSync(local, { recursive: true });
const keystore = path.join(local, "debug.keystore");
if (!existsSync(keystore)) {
  const key = spawnSync(
    path.join(java, "bin/keytool"),
    [
      "-genkeypair",
      "-noprompt",
      "-keystore",
      keystore,
      "-storepass",
      "android",
      "-keypass",
      "android",
      "-alias",
      "androiddebugkey",
      "-dname",
      "CN=Between Test",
      "-keyalg",
      "RSA",
      "-keysize",
      "2048",
      "-validity",
      "10000",
    ],
    { stdio: "inherit" },
  );
  if (key.error) throw key.error;
  if (key.status !== 0) process.exit(key.status ?? 1);
  chmodSync(keystore, 0o600);
}
const result = spawnSync(
  "./gradlew",
  ["--no-daemon", "--console=plain", "--max-workers=2", ":app:assembleDebug"],
  {
    cwd: path.join(root, "mobile/android"),
    stdio: "inherit",
    env: {
      ...process.env,
      JAVA_HOME: java,
      ANDROID_HOME: sdk,
      GRADLE_USER_HOME:
        process.env.GRADLE_USER_HOME || path.join(local, "gradle"),
    },
  },
);
if (result.error) throw result.error;
process.exit(result.status ?? 1);
