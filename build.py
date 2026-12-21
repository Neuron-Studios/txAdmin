#!/usr/bin/env python3
"""Build the complete txAdmin distribution into dist/ without prompts."""

import os
import shutil
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parent


def main() -> int:
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if npm is None:
        print("Build failed: npm is required (install Node.js 22 or newer).", file=sys.stderr)
        return 1

    env = os.environ.copy()
    env["CI"] = "true"
    env["npm_config_yes"] = "true"

    commands = []
    if not (ROOT / "node_modules" / ".bin" / ("tsx.cmd" if os.name == "nt" else "tsx")).exists():
        commands.append([npm, "ci", "--ignore-scripts", "--no-audit", "--no-fund"])
    commands.append([npm, "run", "build"])

    for command in commands:
        print("Running:", " ".join(command), flush=True)
        try:
            subprocess.run(command, cwd=ROOT, env=env, check=True)
        except subprocess.CalledProcessError as error:
            print(f"Build failed (exit code {error.returncode}).", file=sys.stderr)
            return error.returncode or 1
    print(f"Build complete: {ROOT / 'dist'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
