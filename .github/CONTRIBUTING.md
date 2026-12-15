# Contributing to DartAtlas

Thank you for helping improve this project. The project values small, reviewable changes, clear
problem statements, and a release process that keeps ordinary contributions separate from
publishing a version.

## Before you start

For a substantial change, please find an existing issue or open one first. Wait for the issue to
be accepted and scoped by a maintainer before investing in implementation. Ask to claim accepted
work so that two contributors do not solve the same problem. Small documentation and focused bug
fixes can go straight to a pull request when the intent is clear.

Please do not disclose a security vulnerability in a public issue. Follow [the security policy](SECURITY.md).

## Local development

Use Dart 3.11 or a compatible newer 3.x SDK and Node.js 22 or newer.
Run these commands from the repository root. The viewer has no npm dependencies.

```sh
dart pub get --enforce-lockfile
dart format --output=none --set-exit-if-changed bin lib test
dart analyze
dart test
node --test tool/*.test.mjs
node --check scripts/merge-pr.mjs
dart run bin/dartatlas.dart --demo --no-open --output .dartatlas/bookshop.html
```

Please run the relevant checks before opening a pull request and include any limitation in the PR
description.

## Branches and pull requests

Use a short-lived branch based on `main`, for example `feat/issue-42-command`,
`fix/issue-42-permission-prompt`, or `docs/contributing-guide`. There is no permanent
`development` branch — reviewed pull requests land directly on `main`.

Pull request titles must follow [Conventional Commits](https://www.conventionalcommits.org/)
(`feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`, etc.) — the title is what becomes the
changelog entry and drives the version bump on release, and a required check rejects any title
that does not match.

## Release process

Use `node scripts/merge-pr.mjs <number>` after review. Release Please creates
a version PR and a draft GitHub release after the version PR merges. To enable
it, configure RELEASE_PLEASE_APP_ID and RELEASE_PLEASE_PRIVATE_KEY for a GitHub
App with repository contents and pull request write access, then set the
repository variable RELEASE_PLEASE_ENABLED to true. The workflow never publishes
to pub.dev. Publishing requires a separate maintainer decision.
