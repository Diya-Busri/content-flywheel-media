# Engineering Standards

Canonical engineering standards for this repository. These standards govern all
engineering work in this repository unless explicitly superseded by a later
approved engineering standard.

## Repository Engineering Workflow

Every change follows these steps, in order:

1. Challenge-first analysis.
2. Approved implementation scope.
3. Minimal implementation.
4. Automated verification.
5. Runtime verification (when required).
6. Review-before-commit approval.
7. Commit Isolation Check.
8. Commit.

## Commit Isolation Check

Before every commit:

1. Verify staged files (`git diff --cached --name-only`).
2. Verify parked work remains unstaged (`git status`).
3. Review every staged hunk (`git diff --cached`).
4. Confirm all approval gates are complete.
5. Stage by explicit path only.
6. Never use `git add -A` or broad staging commands for review-driven work.

If any step fails:

- Stop immediately.
- Report the failure.
- Do not commit.
