#!/usr/bin/env bash
# The writing half of the API sync. Run by .github/workflows/api-sync.yml on a clean checkout of main, never by hand (by
# hand: node tools/api-sync.mjs). The patch comes from a job that ran npm packages and read the API, so it is not trusted:
# it is applied to git's index only (no file of it is ever run or written to disk here) and refused as a whole when it
# touches anything but the generated files.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true ]] || { echo "this runs in GitHub Actions; by hand: node tools/api-sync.mjs"; exit 2; }
TITLE="The kit is behind the live API"
REPO="$GITHUB_REPOSITORY"
ME="github-actions[bot]"
ALERT_AFTER=$((24 * 3600))
MAX_BYTES=5000000

# written by the generators
GENERATED='^(openapi/openapi\.json|\.stack/snapshot\.json|packages/sdk/src/chains\.generated\.ts|clients/go/routerhouse\.go|clients/python/argument-order\.json|clients/python/routerhouse/__init__\.py|docs/api-reference\.md|hosted/served\.json|collections/postman/RouterHouse\.postman_collection\.json|collections/bruno/([A-Za-z0-9 ()-]+/)?[A-Za-z0-9-]+\.(bru|json|md))$'
# written by tools/hosted-pins.mjs: only a version and a hash may change in these
PINS='^(README\.md|docs/distribution/hosted-builds\.md|docs/distribution/kits/launchpads\.md|examples/html-hosted/index\.html|examples/vite-swap/scripts/get-sdk\.mjs|integrations/wordpress/routerhouse-swap/routerhouse-swap\.php|packages/create-routerhouse/templates/vite/scripts/get-sdk\.mjs|packages/widget/README\.md)$'
unpinned() { git show "$1" | sed -E 's#sdk/[0-9]+\.[0-9]+\.[0-9]+/#sdk/V/#g; s#sha384-[A-Za-z0-9+/=]{64}#HASH#g'; }

# our own alert: opened by this workflow's account, with the mark in its text. Anybody can open an issue with this title.
issue() {
  gh api "repos/$REPO/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100" \
    -q "map(select(.user.login == \"$ME\" and .user.type == \"Bot\" and .pull_request == null and ((.body // \"\") | contains(\"<!-- api-sync -->\"))))[0].number // empty"
}
# say KEY TEXT: once per key, in the open alert or in a new one
say() {
  local n text; n=$(issue)
  text="$2"$'\n\n'"<!-- api-sync:$1 -->"
  if [[ -z "$n" ]]; then gh issue create --title "$TITLE" --body "$text"$'\n'"<!-- api-sync -->"; return; fi
  if { gh api "repos/$REPO/issues/$n" -q .body
       gh api --paginate "repos/$REPO/issues/$n/comments?per_page=100" -q ".[] | select(.user.login == \"$ME\") | .body"; } | grep -F -- "<!-- api-sync:$1 -->" > /dev/null; then
    echo "#$n says this already"
  else gh issue comment "$n" --body "$text"; fi
}
refuse() {
  say "refused-$GITHUB_RUN_ID" "The scheduled API sync made a change it may not make ($1). Nothing was pushed. Look at $GITHUB_SERVER_URL/$REPO/actions/runs/$GITHUB_RUN_ID before anything else."
  echo "refused: $1"; exit 1
}

case "${STATE:-}" in
  same)
    n=$(issue); [[ -z "$n" ]] || gh issue close "$n" --comment "main matches the live API again."
    echo "main matches the live API"; exit 0 ;;
  stopped)
    say stopped "The scheduled API sync stopped with an error, so the kit cannot follow the live API by itself. The reason is in $GITHUB_SERVER_URL/$REPO/actions/runs/$GITHUB_RUN_ID"
    exit 1 ;;
  changed) ;;
  *) echo "unknown state"; exit 1 ;;
esac

[[ "$(git rev-parse HEAD)" == "${BASE:-}" ]] || { echo "main moved while the change was made: the next run makes it again"; exit 1; }
(($(wc -c < "$PATCH") <= MAX_BYTES)) || refuse "the patch is larger than $MAX_BYTES bytes"
git apply --cached --whitespace=nowarn "$PATCH" 2> /dev/null || refuse "the patch does not apply"
key=""
while IFS= read -r -d '' meta && IFS= read -r -d '' path; do
  read -r _ mode _ blob status <<< "$meta"
  shown=$(printf '%s' "$path" | tr -cd 'A-Za-z0-9 ()/._-' | cut -c1-100)
  [[ "$path" != *$'\n'* ]] || refuse "a file name with a line break"
  [[ "$mode" == 100644 || ("$mode" == 000000 && "$status" == D) ]] || refuse "$shown would not be a plain file"
  if [[ "$path" =~ $PINS ]]; then
    [[ "$status" == M ]] && cmp -s <(unpinned "HEAD:$path") <(unpinned ":$path") || refuse "more than a version and a hash changes in $shown"
  elif ! [[ "$path" =~ $GENERATED ]]; then refuse "$shown is not a generated file"; fi
  key+="$status $blob $path"$'\n'
done < <(git diff --cached --raw -z --no-abbrev --no-renames)
[[ -n "$key" ]] || refuse "the patch is empty"

# the name is the new content: the same content is offered once, whatever happened on main in between
branch="chore/api-sync-$(printf '%s' "$key" | sha256sum | cut -c1-12)"
pulls() { gh pr list --repo "$REPO" --limit 200 --json number,state,headRefName,createdAt,isCrossRepository "$@"; }
mine='map(select(.isCrossRepository == false and (.headRefName | startswith("chore/api-sync-"))))'
open=$(pulls --state open -q "$mine | sort_by(.createdAt) | .[] | \"\\(.number) \\(.headRefName) \\(.createdAt)\"")

if [[ -z "$(awk -v b="$branch" '$2 == b' <<< "$open")" ]]; then
  closed=$(pulls --state closed --head "$branch" -q "$mine | map(select(.state == \"CLOSED\"))[0].number // empty")
  if [[ -n "$closed" ]]; then
    echo "::warning::main is behind the live API. #$closed held exactly this change and a person closed it, so it is not offered again."
    exit 0
  fi
  if [[ -z "$(git ls-remote --heads origin "refs/heads/$branch")" ]]; then
    git -c user.name="$ME" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -q -m "API sync: the kit follows the live API"
    git -c credential.helper= -c credential.helper='!gh auth git-credential' push -q origin "HEAD:refs/heads/$branch"
  fi
  link="$GITHUB_SERVER_URL/$REPO/compare/main...$branch?expand=1"
  if [[ -z "$open" ]]; then
    say "$branch" "The live API changed. Everything generated from it was made again: open the pull request here: $link"$'\n\n'"CI names what still has to be written by hand: a client method for a new path, a type for a new field. A change in packages/*/src needs a new version."
  else
    say "$branch" "The live API changed again, so #${open%% *} no longer brings the kit in line. Close it first, then open the new one here: $link"
  fi
fi
if [[ -n "$open" ]]; then
  read -r n _ since <<< "$open"
  if (($(date +%s) - $(date -d "$since" +%s) > ALERT_AFTER)); then say "old-$n" "#$n, which brings the kit in line with the live API, has been open for more than 24 hours."; fi
fi
echo "main is behind the live API: red until the change is merged"
exit 1
