import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../../tools/check-public.mjs", import.meta.url),
);
const ignore = fileURLToPath(new URL("../../.gitignore", import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "between-public-test-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const run = (command, args, input) =>
    spawnSync(command, args, { cwd, input, encoding: "utf8" });
  const git = (...args) => {
    const result = run("git", args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  function write(file, content) {
    const target = join(cwd, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  git("init", "-q", "-b", "main");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "user.name", "Between fixture");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", ".fixture-hooks");
  copyFileSync(ignore, join(cwd, ".gitignore"));
  git("add", ".gitignore");
  git("commit", "-qm", "Initial public snapshot");
  return { git, write, run };
}

test("ignore rules protect the main private paths and keep runtime inputs public", (t) => {
  const { run } = fixture(t);
  const privateFiles = [
    "content-private/production/README.md",
    "pipeline/seed.json",
    "课程草稿/制作说明.md",
    "tools/study_guides.py",
    "assets/audio/listening/c01-23.timeline.json",
    "assets/老友记/subtitles.srt",
    "credentials/.dev.vars.production",
    "CLOUD.env",
    "ios/local/AuthKey_DUMMY.p8",
    "safe-copy/signing.P12",
    "phone.mobileprovision",
    "phone.ipa",
    "android/app-release.apk",
    "between-listening-backup (1).json",
    "device-backups/iphone-data.zip",
    "ui/源稿.fig",
  ];
  const publicFiles = [
    ".env.example",
    ".dev.vars.template",
    "data/study-guides.json",
    "data/word-timings.json",
    "assets/audio/listening/c01-23.mp3",
    "assets/audio/listening/c01-23.srt",
    "mobile/ios/App/CapApp-SPM/Package.swift",
  ];
  const result = run(
    "git",
    ["check-ignore", "--stdin", "-z"],
    [...privateFiles, ...publicFiles].join("\0") + "\0",
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.split("\0").filter(Boolean), privateFiles);
});

test("the Git index check catches forced adds, credentials and renamed learning backups", (t) => {
  const { git, write, run } = fixture(t);
  write("data/study-guides.json", '{"version":1,"chapters":{}}');
  git("add", "data/study-guides.json");
  assert.equal(run(process.execPath, [script]).status, 0);

  const token = "ghp_" + "a".repeat(36);
  write("tools/credential.txt", `token = ${token}\n`);
  write(
    "copies/private-note.json",
    '{"version":2,"active":null,"sessions":{},"clips":[]}',
  );
  write("pipeline/editors-notes.md", "Isolated test notes.\n");
  git("add", "tools/credential.txt", "copies/private-note.json");
  git("add", "-f", "pipeline/editors-notes.md");
  const result = run(process.execPath, [script]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(
    result.stderr,
    /Ignored tracked file: pipeline\/editors-notes\.md/,
  );
  assert.match(result.stderr, /Possible credential: tools\/credential\.txt/);
  assert.match(result.stderr, /Learning backup: copies\/private-note\.json/);
  assert.doesNotMatch(result.stderr, new RegExp(token));
});

test("the pre-push check catches private files added and deleted in intermediate commits", (t) => {
  const { git, write, run } = fixture(t);
  const published = git("rev-parse", "HEAD");
  write("content-private/old-draft.md", "Isolated test draft.\n");
  git("add", "-f", "content-private/old-draft.md");
  git("commit", "-qm", "Add test draft");
  git("rm", "-q", "content-private/old-draft.md");
  git("commit", "-qm", "Remove test draft");
  const current = git("rev-parse", "HEAD");
  const push = (previous) =>
    run(
      process.execPath,
      [script, "--push", "origin"],
      `refs/heads/main ${current} refs/heads/main ${previous}\n`,
    );
  const blocked = push(published);
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.match(
    blocked.stderr,
    /Ignored tracked file: content-private\/old-draft\.md/,
  );

  const alreadyPublished = git("rev-parse", "HEAD^");
  assert.equal(
    push(alreadyPublished).status,
    0,
    "already-published ancestors are not included in the update",
  );
});
