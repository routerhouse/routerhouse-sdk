# Publishing the npm packages

The workflow `.github/workflows/publish.yml` publishes every package with npm provenance (`npm publish --provenance`):
npm shows a "Built and signed on GitHub Actions" badge that links each version to the exact commit and workflow run.

## When it runs

- Only when started by hand: Actions > publish > Run workflow. `dry_run` is on by default (pack and check only).
- Only when the repository variable `PUBLISH_ENABLED` is `true`.
- Only from the `routerhouse` GitHub organization (`github.repository_owner == 'routerhouse'`). Provenance needs a public
  repository and GitHub's OIDC token, so a copy elsewhere cannot publish.
- In the GitHub environment `npm` (add required reviewers there, so a person approves each run).

Before uploading it runs the build, every test, the metadata, package, live-spec, size and import checks. A version that
is already on npm is skipped. Order: `@routerhouse/sdk`, `@routerhouse/mcp`, `@routerhouse/react`,
`@routerhouse/widget`, `@routerhouse/react-native`, `routerhouse`, `create-routerhouse`, then `@routerhouse/stealth` on
the `experimental` dist-tag only.

## Authentication (the owner sets one of these)

1. **npm trusted publishing (no token, preferred).** On npmjs.com, for each package: Settings > Trusted publishing >
   GitHub Actions, repository `routerhouse/routerhouse-sdk`, workflow `publish.yml`, environment `npm`. A package must
   exist on npm before a trusted publisher can be added, so the first version of each is uploaded by hand with 2FA.
2. **`NPM_TOKEN`.** An npm granular access token with publish rights on the `@routerhouse` scope and the unscoped
   `routerhouse` and `create-routerhouse` packages, saved as the environment secret `NPM_TOKEN` of the `npm` environment
   (Settings > Environments > npm > Add secret). Never in a file, an issue or a chat.

Nobody publishes from a laptop by default; the workflow is the path. Python (PyPI) and Go (module tag
`clients/go/v<version>`) are released separately.
