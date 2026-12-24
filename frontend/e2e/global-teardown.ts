import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

async function globalTeardown() {
  const backendUrl = process.env.LIVE_BACKEND_URL || "http://localhost:8001";
  const parsedUrl = new URL(backendUrl);

  // Never reset a remote database or the normal application backend.
  const isLocalHost =
    parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1";

  if (!isLocalHost || !["8001", "8010"].includes(parsedUrl.port)) {
    console.log(
      "Skipping E2E database cleanup: target is not the isolated local backend.",
    );
    return;
  }

  const backendDir = path.resolve(process.cwd(), "../backend");

  const windowsPython = path.join(backendDir, ".venv", "Scripts", "python.exe");

  const unixPython = path.join(backendDir, ".venv", "bin", "python");

  const python =
    process.platform === "win32"
      ? existsSync(windowsPython)
        ? windowsPython
        : "python"
      : existsSync(unixPython)
        ? unixPython
        : "python3";

  console.log("Running isolated E2E database cleanup...");

  execFileSync(python, ["reset_e2e_database.py"], {
    cwd: backendDir,
    stdio: "inherit",
  });

  console.log("E2E database cleanup completed.");
}

export default globalTeardown;
