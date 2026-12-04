#!/usr/bin/env bash
set -euo pipefail

# Reusable workflows report jobs under the caller's run. For pull requests
# GitHub indexes that run by the head SHA, while checkout tests the merge SHA.
api="repos/$GITHUB_REPOSITORY/actions/runs"
runs=$(gh api --paginate "$api?head_sha=$RUN_HEAD&per_page=100" |
  jq -r --arg event "$GITHUB_EVENT_NAME" '.workflow_runs[] |
    select(.path == ".github/workflows/e2e.yml" or
           .path == ".github/workflows/main.yml" or
           .path == ".github/workflows/release.yml") |
    select(.event == "push" or .event == "workflow_dispatch" or
           (.event == "pull_request" and $event == "pull_request")) | .id')

for run in $runs; do
  # A release can be retried after e2e succeeded and a later publish step failed.
  # Inspect the actual suite step, including earlier attempts of the current run.
  job=$(gh api --paginate "$api/$run/jobs?filter=all&per_page=100" |
    jq -r --arg step "Run e2e ($GITHUB_SHA)" '.jobs[] |
      select(.conclusion == "success" and any(.steps[]?; .name == $step and .conclusion == "success")) |
      .html_url')
  if [[ -n "$job" ]]; then
    echo "Reusing successful e2e for $GITHUB_SHA: $job"
    echo "passed=true" >> "$GITHUB_OUTPUT"
    exit 0
  fi
done
echo "passed=false" >> "$GITHUB_OUTPUT"
