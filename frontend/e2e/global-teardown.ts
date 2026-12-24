import { execFileSync } from "node:child_process";
import path from "node:path";

async function globalTeardown() {
  const backendUrl = process.env.LIVE_BACKEND_URL || "http://localhost:8001";
  const parsedUrl = new URL(backendUrl);

  // Never reset a remote database or the normal application backend.
  const isLocalHost =
    parsedUrl.hostname === "localhost" ||
    parsedUrl.hostname === "127.0.0.1";

  if (!isLocalHost || parsedUrl.port !== "8001") {
    console.log("Skipping E2E database cleanup: target is not the isolated local backend.");
    return;
  }

  const backendDir = path.resolve(process.cwd(), "../backend");

  const python =
    process.platform === "win32"
      ? path.join(backendDir, ".venv", "Scripts", "python.exe")
      : path.join(backendDir, ".venv", "bin", "python");

  console.log("Running isolated E2E database cleanup...");

  execFileSync(python, ["reset_e2e_database.py"], {
    cwd: backendDir,
    stdio: "inherit",
  });

  console.log("E2E database cleanup completed.");
}

export default globalTeardown;
