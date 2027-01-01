#!/usr/bin/env bash
# The scheduled part of the API sync. Run by .github/workflows/api-sync.yml on a clean checkout of main, never by hand:
# it pushes a branch and opens a pull request and an issue. By hand, run `node tools/api-sync.mjs`.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true ]] || { echo "this runs in GitHub Actions; by hand: node tools/api-sync.mjs"; exit 2; }
TITLE="The kit is behind the live API"
REPO="$GITHUB_REPOSITORY"
ALERT_AFTER=$((24 * 3600))

issue() { gh issue list --state open --search "in:title \"$TITLE\"" --json number,title -q "map(select(.title == \"$TITLE\"))[0].number // empty"; }
alert() {
  local n; n=$(issue)
  if [[ -n "$n" ]]; then echo "the alert is open already: #$n"; return; fi
  gh issue create --title "$TITLE" --body "$1"
}

rc=0; node tools/api-sync.mjs || rc=$?
if [[ $rc == 2 ]]; then echo "the API could not be read: nothing compared, the next run tries again"; exit 1; fi
if [[ $rc != 0 ]]; then
  # a parameter that left the spec or became required stops the generator: a person has to decide
  alert "The scheduled API sync stopped with an error, so the kit cannot follow the live API by itself. The reason is in $GITHUB_SERVER_URL/$REPO/actions/runs/$GITHUB_RUN_ID"
  exit 1
fi
node tools/hosted-pins.mjs --follow
git add -A
if git diff --cached --quiet; then
  n=$(issue); [[ -z "$n" ]] || gh issue close "$n" --comment "main matches the live API again."
  echo "main matches the live API"; exit 0
fi
git diff --cached --stat

# the name comes from the change itself: the same change is pushed once
branch="chore/api-sync-$(git diff --cached | sha256sum | cut -c1-12)"
if [[ -z "$(git ls-remote --heads origin "$branch")" ]]; then
  git config user.name "github-actions[bot]"
  git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git checkout -q -b "$branch"
  git commit -q -m "API sync: the kit follows the live API"
  git push -q origin "$branch"
fi
mine='map(select(.isCrossRepository == false and (.headRefName | startswith("chore/api-sync-"))))'
list() { gh pr list --state open --limit 100 --json number,headRefName,createdAt,isCrossRepository -q "$1"; }
if [[ -z "$(list "$mine | map(select(.headRefName == \"$branch\"))[0].number // empty")" ]]; then
  older=$(list "$mine | map(\"#\\(.number)\") | join(\", \")")
  if gh pr create --base main --head "$branch" --title "API sync: the kit follows the live API" \
    --body "Opened by the api-sync workflow. Everything generated from the live API was made again with \`node tools/api-sync.mjs\`. CI names what still has to be written by hand: a client method for a new path, a type for a new field. A change in packages/*/src needs a new version.${older:+ It is newer than $older.}"; then
    gh workflow run ci.yml --ref "$branch" || echo "CI did not start by itself: close and reopen the pull request"
  else
    alert "The live API changed and the workflow may not open pull requests in this repo. The change is ready: $GITHUB_SERVER_URL/$REPO/compare/main...$branch?expand=1"
  fi
fi
first=$(list "$mine | map(.createdAt) | sort | .[0] // empty")
if [[ -n "$first" ]] && (($(date +%s) - $(date -d "$first" +%s) > ALERT_AFTER)); then
  alert "A pull request that brings the kit in line with the live API has been open for more than 24 hours: $(list "$mine | map(\"#\\(.number)\") | join(\", \")")."
fi
echo "main is behind the live API: red until the change is merged"
exit 1
