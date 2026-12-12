#!/usr/bin/env bash
set -euo pipefail

# NEXORA Isolated Sandbox Runner
# Executes untrusted developer code inside an ephemeral Docker container with:
#   - Outbound network strictly disabled (--network=none)
#   - Hard 10-minute (600s) timeout
#   - Strict CPU/memory/PID limits
#   - Zero access to REFEREE_PRIVATE_KEY or REFEREE_CALLBACK_SECRET

REPO_DIR="${1:?Usage: run-tests.sh <repo_dir> <hidden_dir> <runner_type> <results_out>}"
HIDDEN_DIR="${2:?Missing hidden tests dir}"
RUNNER_TYPE="${3:?Missing runner type (PYTEST|JEST|FOUNDRY)}"
RESULTS_OUT="${4:?Missing results output path}"

TIMEOUT_SEC=600
WORK_TMP="$(mktemp -d)"
trap 'rm -rf "$WORK_TMP"' EXIT

cp -R "$REPO_DIR/." "$WORK_TMP/repo/"
mkdir -p "$WORK_TMP/nexora-hidden"
cp -R "$HIDDEN_DIR/." "$WORK_TMP/nexora-hidden/"
mkdir -p "$WORK_TMP/out"

case "$RUNNER_TYPE" in
  PYTEST)
    DOCKER_IMAGE="python:3.12-slim"
    CONTAINER_CMD="
      set -e
      cd /workspace
      if [ -f requirements.txt ]; then pip install --no-cache-dir -r requirements.txt >/dev/null 2>&1 || true; fi
      pytest -q --tb=no /workspace/tests > /out/public.log 2>&1 || true
      pytest -q --tb=no /nexora-hidden > /out/hidden.log 2>&1 || true
    "
    ;;
  JEST)
    DOCKER_IMAGE="node:22-alpine"
    CONTAINER_CMD="
      set -e
      cd /workspace
      npx --no-install jest --json --outputFile=/out/public-jest.json >/out/public.log 2>&1 || true
      npx --no-install jest --json --outputFile=/out/hidden-jest.json /nexora-hidden >/out/hidden.log 2>&1 || true
    "
    ;;
  FOUNDRY)
    DOCKER_IMAGE="ghcr.io/foundry-rs/foundry:latest"
    CONTAINER_CMD="
      set -e
      cd /workspace
      forge test --no-match-path '/nexora-hidden/*' > /out/public.log 2>&1 || true
      forge test --match-path '/nexora-hidden/*' > /out/hidden.log 2>&1 || true
    "
    ;;
  *)
    echo "Unsupported RUNNER_TYPE: $RUNNER_TYPE" >&2
    exit 1
    ;;
esac

TIMED_OUT=false
set +e
timeout "${TIMEOUT_SEC}s" docker run --rm \
  --network=none \
  --cpus=2 \
  --memory=2g \
  --pids-limit=256 \
  --security-opt=no-new-privileges \
  -v "$WORK_TMP/repo:/workspace:rw" \
  -v "$WORK_TMP/nexora-hidden:/nexora-hidden:ro" \
  -v "$WORK_TMP/out:/out:rw" \
  "$DOCKER_IMAGE" \
  sh -c "$CONTAINER_CMD"
EXIT_CODE=$?
set -e

if [ "$EXIT_CODE" -eq 124 ]; then
  TIMED_OUT=true
fi

# Parse aggregate pass/total counts without echoing hidden test filenames or assertions
python3 - <<PYEOF
import json, os, re

out_dir = "$WORK_TMP/out"
runner_type = "$RUNNER_TYPE"
timed_out = "$TIMED_OUT" == "true"

def parse_pytest(path):
    if not os.path.exists(path):
        return 0, 0
    txt = open(path, encoding="utf-8", errors="ignore").read()
    passed = sum(int(x) for x in re.findall(r"(\d+)\s+passed", txt))
    failed = sum(int(x) for x in re.findall(r"(\d+)\s+failed", txt))
    errors = sum(int(x) for x in re.findall(r"(\d+)\s+error", txt))
    return passed, passed + failed + errors

def parse_jest(path):
    if not os.path.exists(path):
        return 0, 0
    try:
        data = json.load(open(path, encoding="utf-8"))
        return int(data.get("numPassedTests", 0)), int(data.get("numTotalTests", 0))
    except Exception:
        return 0, 0

def parse_foundry(path):
    if not os.path.exists(path):
        return 0, 0
    txt = open(path, encoding="utf-8", errors="ignore").read()
    m = re.search(r"(\d+)\s+tests passed,\s+(\d+)\s+failed", txt)
    if m:
        p, f = int(m.group(1)), int(m.group(2))
        return p, p + f
    passed = len(re.findall(r"^\[PASS\]", txt, re.M))
    failed = len(re.findall(r"^\[FAIL", txt, re.M))
    return passed, passed + failed

if runner_type == "PYTEST":
    pub_p, pub_t = parse_pytest(os.path.join(out_dir, "public.log"))
    hid_p, hid_t = parse_pytest(os.path.join(out_dir, "hidden.log"))
elif runner_type == "JEST":
    pub_p, pub_t = parse_jest(os.path.join(out_dir, "public-jest.json"))
    hid_p, hid_t = parse_jest(os.path.join(out_dir, "hidden-jest.json"))
else:
    pub_p, pub_t = parse_foundry(os.path.join(out_dir, "public.log"))
    hid_p, hid_t = parse_foundry(os.path.join(out_dir, "hidden.log"))

pub_log = ""
pub_path = os.path.join(out_dir, "public.log")
if os.path.exists(pub_path):
    pub_log = open(pub_path, encoding="utf-8", errors="ignore").read()[:2000]

with open("$RESULTS_OUT", "w", encoding="utf-8") as fh:
    json.dump({
        "timedOut": timed_out,
        "suites": {
            "public": {"passed": pub_p, "total": pub_t},
            "hidden": {"passed": hid_p, "total": hid_t}
        },
        "publicSummary": pub_log
    }, fh)
PYEOF
