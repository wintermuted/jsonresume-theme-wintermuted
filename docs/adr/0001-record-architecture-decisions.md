# 0001: Record architecture decisions

- Status: Accepted
- Date: 2026-12-21
- Supersedes: None
- Superseded by: None

## Context

This repository had no Architecture Decision Records. Its design was described only in prose documents: the [README](../../README.md), [theme architecture](../theme-architecture.md), [development](../development.md) and [publishing](../publishing.md). They say what the theme does and which rules to follow, but mostly not why, or what else was considered. Other wintermuted repositories kept decision records in different locations and formats, so contributors and agents could not rely on one layout or status vocabulary. The wintermuted ADR standard now defines a shared one. Adopting it here is tracked by [wintermuted/jsonresume-theme-wintermuted#25](https://github.com/wintermuted/jsonresume-theme-wintermuted/issues/25), part of a rollout across wintermuted repositories.

## Decision

We will record significant architecture decisions in `docs/adr/` following the [wintermuted ADR standard](https://github.com/wintermuted/corpo/blob/main/adr/STANDARD.md), starting new ADRs from its [template](https://github.com/wintermuted/corpo/blob/main/adr/template.md). The standard is kept in a private repository, so the [index](README.md) summarizes it for readers who can't open it.

We will keep the index current and point coding agents at these records through the standard's instruction snippet in [`.github/copilot-instructions.md`](../../.github/copilot-instructions.md).

We will backfill ADRs for decisions the repository has already made, starting with how the package is released ([0002](0002-release-to-npm-with-trusted-publishing-and-automatic-patch-versions.md)).

## Consequences

- Decisions have one documented location, format and status vocabulary, shared with other wintermuted repositories, and agents are told to check them before architectural changes.
- Contributors add or update the index in the same pull request as an ADR, and change direction through superseding ADRs rather than rewriting accepted ones.
- The records ship in the npm package. `package.json` packs `docs/**/*.md`, so `docs/adr/` is included, and every merge to `main` starts a release ([0002](0002-release-to-npm-with-trusted-publishing-and-automatic-patch-versions.md)). Adding or changing an ADR therefore publishes a new version.
- Nothing checks the ADR format automatically. Reviewers check it.
