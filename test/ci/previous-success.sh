#!/usr/bin/env bash
# Exercise the release gate using the same API response shape as gh api.
set -euo pipefail

export GITHUB_REPOSITORY=owner/repo GITHUB_EVENT_NAME=push RUN_HEAD=abc
GITHUB_OUTPUT=$(mktemp)
export GITHUB_OUTPUT
trap 'rm -f "$GITHUB_OUTPUT"' EXIT

minimum="Run e2e (abc, 1.13.4, app 1.13.4, installer 1.13.4)"
latest="Run e2e (abc, latest, app 1.15.1, installer 1.15.1)"
gh() {
  case "${*: -1}" in
    "repos/owner/repo/actions/runs?head_sha=abc&per_page=100")
      echo '{"workflow_runs":[{"id":42,"path":".github/workflows/release.yml","event":"push"}]}' ;;
    "repos/owner/repo/actions/runs/42/jobs?filter=all&per_page=100")
      jq -n --arg step "$recorded" --arg job "$job_result" --arg result "$step_result" \
        '{jobs:[{html_url:"job/42", conclusion:$job, steps:[{name:$step, conclusion:$result}]}]}' ;;
    *) return 1 ;;
  esac
}

check() {
  local recorded=$1 SUITE_STEP=$2 expected=$3 job_result=${4:-success} step_result=${5:-success}
  : > "$GITHUB_OUTPUT"
  (source .github/actions/run-e2e/previous-success.sh)
  if [[ $(cat "$GITHUB_OUTPUT") != "passed=$expected" ]]; then
    echo "Expected passed=$expected for requested '$SUITE_STEP' and recorded '$recorded' ($job_result/$step_result)" >&2
    exit 1
  fi
}

check "Run e2e (abc)" "$minimum" false
check "Run e2e (abc)" "$latest" false
check "$minimum" "$minimum" true
check "$minimum" "$latest" false
check "$latest" "$latest" true
check "$latest" "$minimum" false
check "$minimum" "Run e2e (abc, latest, app 1.13.4, installer 1.13.4)" false
check "$latest" "Run e2e (abc, latest, app 1.15.2, installer 1.15.1)" false
check "$latest" "Run e2e (abc, latest, app 1.15.1, installer 1.15.0)" false
check "$latest" "Run e2e (def, latest, app 1.15.1, installer 1.15.1)" false
check "$latest" "$latest" false failure
check "$latest" "$latest" false success skipped
