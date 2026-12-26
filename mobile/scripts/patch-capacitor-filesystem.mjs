import { readFileSync, writeFileSync } from "node:fs";

const plugin = new URL(
  "../node_modules/@capacitor/filesystem/",
  import.meta.url,
);
const { version } = JSON.parse(
  readFileSync(new URL("package.json", plugin), "utf8"),
);

if (version === "8.1.5") {
  const implementation = new URL(
    "ios/Sources/FilesystemPlugin/LegacyFilesystemImplementation.swift",
    plugin,
  );
  const source = readFileSync(implementation, "utf8");
  // The legacy download writes the response to disk without using this option.
  const patched = source.replace(
    '        let responseType = call.getString("responseType", "text")\n',
    "",
  );
  if (patched !== source) writeFileSync(implementation, patched);
}
