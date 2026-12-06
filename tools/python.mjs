import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
export const pythonExecutable =
  process.env.PYTHON ||
  (existsSync(".venv/bin/python")
    ? ".venv/bin/python"
    : existsSync(".venv/Scripts/python.exe")
      ? ".venv/Scripts/python.exe"
      : process.platform === "win32"
        ? "python"
        : "python3");
export const pythonEnv = { ...process.env, PYTHONUTF8: "1" };
if (process.argv[1]?.endsWith("python.mjs")) {
  const result = spawnSync(pythonExecutable, process.argv.slice(2), {
    stdio: "inherit",
    env: pythonEnv,
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
