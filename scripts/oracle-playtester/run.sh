#!/usr/bin/env bash
set -euo pipefail

repo=harrisong/cog-in-a-corp
image=mcr.microsoft.com/playwright:v1.59.1-noble@sha256:b0ab6f3cb99aa7803adbc14d9027ec1785fc6e433b97e134e0f8fe61683b6b53
work=$(mktemp -d)
container=cog-playtest-$(basename "$work")
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 143' TERM INT

git clone --quiet --depth 1 --branch main "https://github.com/$repo.git" "$work/source"
revision=$(git -C "$work/source" rev-parse HEAD)
echo "Playing $repo at $revision"
docker run -d --name "$container" --init --shm-size=1g --workdir /game \
  --security-opt=no-new-privileges "$image" sleep infinity >/dev/null
git -C "$work/source" archive HEAD | docker exec -i "$container" tar -x -C /game
# Install inside the disposable container. The GitHub issue token never enters it.
docker exec "$container" npm ci --no-audit --no-fund

previous=''
for attempt in 1 2; do
  log="$work/attempt-$attempt.log"
  if docker exec "$container" npm run test:browser >"$log" 2>&1; then
    echo "Playthrough passed (attempt $attempt)."
    exit 0
  fi
  tail -30 "$log" >&2
  # Only file a game issue for a repeatable error in a specific playthrough step.
  # Setup failures, browser launch failures and runner outages stay in journald.
  step=$(sed -nE 's|.*at .*[/]scripts/browser-check\.mjs:([0-9]+):[0-9]+.*|\1|p' "$log" | head -1)
  reason=$(grep -m1 -E '^(AssertionError|page\.|locator\.|Error:)' "$log" || true)
  [[ -n "$step" && -n "$reason" ]] || exit 1
  signature="$step:${reason%%:*}"
  if [[ $attempt == 2 && "$signature" != "$previous" ]]; then exit 1; fi
  previous=$signature
done

key=$(printf '%s' "$signature" | sha256sum | cut -c1-12)
export GH_TOKEN
GH_TOKEN=$(cat "${CREDENTIALS_DIRECTORY:?}/github-token")
title="Playtester: repeated browser failure at step $step [$key]"
existing=$(gh issue list --repo "$repo" --state open --search "$key in:title" --json number --jq '.[0].number // empty')
if [[ -n "$existing" ]]; then
  echo "Already reported: $repo#$existing"
  exit 0
fi
cat >"$work/report.md" <<EOF
The Oracle playtester reproduced this failure twice on commit $revision in headless Chromium. This is an automated play observation, not player feedback.

Failing step: https://github.com/$repo/blob/$revision/scripts/browser-check.mjs#L$step

    ${reason:0:500}

Reproduce on that revision with npm ci, npx playwright install --with-deps chromium, and npm run test:browser.
EOF
gh issue create --repo "$repo" --title "$title" --body-file "$work/report.md"
