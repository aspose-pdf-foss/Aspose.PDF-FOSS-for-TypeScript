# Agent Instructions

**Read [CLAUDE.md](CLAUDE.md) first** — it is the full brief for any agent
working here (not just Claude), and it carries what this file does not: the
build and test commands, the architecture overview of every `src/` module, the
load-bearing invariants, and the conventions (zero runtime dependencies, ESM +
NodeNext with `.js` specifiers, TDD, the public error types). User-facing API
docs live in [README.md](README.md). Dated design specs, plans, and verification
notes live under [docs/superpowers/](docs/superpowers/).

For documentation updates, match README examples and API rows to the public
signatures in `src/`. The README export checks live in
[`test/readme-api.test.ts`](test/readme-api.test.ts). The source-module inventory
check is in [Conventions & Patterns](CLAUDE.md#conventions--patterns).
For Node.js support changes, follow [Build & Test](CLAUDE.md#build--test).
[`test/package-metadata.test.ts`](test/package-metadata.test.ts) checks the
README minimum against `engines.node` in `package.json`.

Quality gates before closing any issue — both must be green:

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest run
```

**Bug-fix completion:** Keep the issue `in_progress` until its fix branch is
merged into `main` and both quality gates pass on `main`. Only then run
`bd close`. This standing instruction authorizes merging fix branches into
`main` without asking for confirmation again. Push `main` and sync Beads before
reporting completion.

This project uses **bd** (Beads) for issue tracking. Run `bd prime` for the
workflow and see the [quick start](.beads/README.md) for local usage.

> Issues live in the embedded Dolt database (`.beads/embeddeddolt/` in this
> checkout). `bd dolt push` and `bd dolt pull` sync issue data over
> `refs/dolt/data` on the Git remote. Code travels through `refs/heads/*`.
> `.beads/issues.jsonl` is a passive export.
>
> See [SYNC_CONCEPTS.md](https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md)
> for the one-screen overview and anti-patterns (don't treat JSONL as the
> source of truth; don't `bd import` during normal operation; don't
> reach for third-party Dolt hosting before trying the default).

## Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work atomically
bd close <id>         # Complete work
bd dolt push          # Push beads data to remote
```

## Non-Interactive Shell Commands

**ALWAYS use non-interactive flags** with file operations to avoid hanging on confirmation prompts.

Shell commands like `cp`, `mv`, and `rm` may be aliased to include `-i` (interactive) mode on some systems, causing the agent to hang indefinitely waiting for y/n input.

**Use these forms instead:**
```bash
# Force overwrite without prompting
cp -f source dest           # NOT: cp source dest
mv -f source dest           # NOT: mv source dest
rm -f file                  # NOT: rm file

# For recursive operations
rm -rf directory            # NOT: rm -r directory
cp -rf source dest          # NOT: cp -r source dest
```

**Other commands that may prompt:**
- `scp` - use `-o BatchMode=yes` for non-interactive
- `ssh` - use `-o BatchMode=yes` to fail instead of prompting
- `apt-get` - use `-y` flag
- `brew` - use `HOMEBREW_NO_AUTO_UPDATE=1` env var

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:7510c1e2 -->
## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

## Session Completion

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Merge fixes, then update issue status** - Merge fix branches into `main` and verify both quality gates on `main` before closing their issues; update other in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase --prune
   git push
   bd dolt push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**
- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds
<!-- END BEADS INTEGRATION -->
