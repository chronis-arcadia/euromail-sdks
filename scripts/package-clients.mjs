// Local builds and archive checks only. Publication is always manual.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const python = process.env.SDK_PYTHON ? resolve(process.env.SDK_PYTHON) : "python";

function run(command, args, cwd = ".", shell = false) {
  const child = spawnSync(command, args, { stdio: "inherit", cwd: resolve(root, cwd), shell });
  if (child.error) throw child.error;
  if (child.status !== 0) throw Error("Package qualification failed");
}

run("npm test", [], "javascript", true);
run("npm pack", [], "javascript", true);
run(python, ["-m", "unittest", "discover", "-s", "tests"], "python");
run(python, ["-m", "build"], "python");
run(python, ["scripts/check-sdk-archives.py"]);
