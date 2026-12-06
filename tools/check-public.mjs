import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const credentialPatterns = [
  "-----BEGIN ([A-Z0-9]+ )?PRIVATE KEY( BLOCK)?-----",
  "(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{50,}|AIza[A-Za-z0-9_-]{35}|(AKIA|ASIA)[A-Z0-9]{16}|sk-(proj-|ant-api03-|svcacct-)?[A-Za-z0-9_-]{36,}|npm_[A-Za-z0-9]{35,}|xox[baprs]-[A-Za-z0-9-]{20,})",
  `^[[:space:]]*(export[[:space:]]+)?["']?(CLOUDFLARE_API_TOKEN|CF_API_TOKEN|GOOGLE_API_KEY|GEMINI_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|GITHUB_TOKEN|GH_TOKEN|AWS_SECRET_ACCESS_KEY|CLIENT_SECRET)["']?[[:space:]]*[:=][[:space:]]*["']?[A-Za-z0-9_./+=-]{22,}`,
];

function git(args, env, allowNoMatch = false) {
  const result = spawnSync("git", args, {
    env,
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0 && !(allowNoMatch && result.status === 1)) {
    throw new Error(result.stderr.trim() || `git ${args[0]} failed`);
  }
  return result.stdout;
}

const fileList = (output) => output.split("\0").filter(Boolean);

function grepIndex(patterns, env, pathspec = []) {
  return fileList(
    git(
      [
        "grep",
        "--cached",
        "-I",
        "-l",
        "-z",
        "-E",
        ...patterns.flatMap((pattern) => ["-e", pattern]),
        "--",
        ...pathspec,
      ],
      env,
      true,
    ),
  );
}

function isLearningBackup(file, env) {
  try {
    const record = JSON.parse(git(["show", `:${file}`], env));
    return (
      [1, 2].includes(record?.version) &&
      record.sessions &&
      typeof record.sessions === "object" &&
      !Array.isArray(record.sessions) &&
      (Object.hasOwn(record, "active") || Array.isArray(record.clips))
    );
  } catch (error) {
    if (error instanceof SyntaxError) return false;
    throw error;
  }
}

function checkIndex(env, label) {
  const ignored = fileList(
    git(
      [
        "ls-files",
        "--cached",
        "--ignored",
        "--exclude-per-directory=.gitignore",
        "-z",
      ],
      env,
    ),
  );
  const credentials = grepIndex(credentialPatterns, env);
  const backups = grepIndex(['"sessions"[[:space:]]*:[[:space:]]*\\{'], env, [
    "*.json",
  ]).filter((file) => isLearningBackup(file, env));
  if (!(ignored.length || credentials.length || backups.length)) return true;

  console.error(`Public repository check blocked ${label}.`);
  for (const file of ignored) console.error(`  Ignored tracked file: ${file}`);
  for (const file of credentials)
    console.error(`  Possible credential: ${file}`);
  for (const file of backups) console.error(`  Learning backup: ${file}`);
  return false;
}

function checkPush(remote) {
  const updates = readFileSync(0, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split(/\s+/))
    .filter(([, local]) => !/^0+$/.test(local));
  if (!updates.length) return true;

  const knownTips = updates
    .map(([, , , previous]) => previous)
    .filter((previous) => !/^0+$/.test(previous))
    .filter(
      (previous) => spawnSync("git", ["cat-file", "-e", previous]).status === 0,
    );
  const commits = git([
    "rev-list",
    "--reverse",
    ...updates.map(([, local]) => local),
    "--not",
    ...knownTips,
    `--remotes=${remote}`,
  ])
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const directory = mkdtempSync(join(tmpdir(), "between-public-index-"));
  const env = { ...process.env, GIT_INDEX_FILE: join(directory, "index") };
  try {
    return commits.every((commit) => {
      git(["read-tree", commit], env);
      return checkIndex(env, `outgoing commit ${commit.slice(0, 12)}`);
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

try {
  const [mode, remote] = process.argv.slice(2);
  const passed =
    mode === "--push"
      ? checkPush(remote)
      : checkIndex(process.env, "the Git index");
  if (passed) console.log("Public repository check passed.");
  else process.exitCode = 1;
} catch (error) {
  console.error(`Public repository check failed: ${error.message}`);
  process.exitCode = 1;
}
