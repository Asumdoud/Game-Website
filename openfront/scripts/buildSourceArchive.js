import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

const archivePath = "resources/public/openfront-source.tar.gz";
mkdirSync(path.dirname(archivePath), { recursive: true });

const sourcePaths = [
  ".npmrc",
  ".dockerignore",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "tsconfig.base.json",
  "vite.config.ts",
  "index.html",
  "client-api.json",
  "Dockerfile",
  "nginx.conf",
  "supervisord.conf",
  "supervisord-private.conf",
  "generate-nginx-upstream.sh",
  "LICENSE",
  "LICENSE-ASSETS",
  "LICENSING.md",
  "CREDITS.md",
  "CONTRIBUTING.md",
  "OPENFRONT-README.md",
  "src",
  "packages",
  "scripts",
  "tests",
  "map-generator",
  "resources",
];
const result = spawnSync(
  "tar",
  [
    "-czf",
    archivePath,
    "--exclude=resources/public/openfront-source.tar.gz",
    ...sourcePaths,
  ],
  { stdio: "inherit" },
);

if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error(
    `Failed to create source archive (tar exited ${result.status}).`,
  );
}
