# Contributing to SabiKick

Thanks for your interest in contributing! SabiKick is an open-source, skill-based
football game on [Stellar](https://stellar.org). Contributions of all kinds are
welcome — code, docs, bug reports, and ideas.

## Ground rules

- **Read [`claude.md`](./claude.md) first.** It's the project's operating agreement:
  locked scope, the "skill-not-betting" pillars, the money-on-chain / points-off-chain
  split, and the fairness guardrails. Any change that touches scope, the scoring model,
  or the money rules must follow the **Scope-change protocol** in §9 of that file.
- **Be respectful.** Assume good intent; keep discussion constructive.

## How to contribute

1. **Open an issue first** for anything non-trivial, so we can agree on the approach
   before you build.
2. **Fork** the repo and create a feature branch: `git checkout -b feat/short-name`.
3. **Make focused commits** with clear messages.
4. **Add/adjust tests** — money-handling contracts and scoring logic must stay covered.
5. **Run the checks** (see below) — lint, typecheck, and tests must pass.
6. **Open a pull request** describing what changed and why. Link the issue.

## Local checks before opening a PR

```bash
# Contracts (Soroban / Rust)
cd contract && stellar contract build && cargo test

# Backend (NestJS)
cd backend && pnpm lint && pnpm test

# Frontend (Next.js)
cd frontend && pnpm lint && pnpm build
```

## What we especially welcome

- Football-data provider integrations (`backend/src/football`).
- Soroban contract review and test coverage.
- Accessibility and mobile-UX improvements (the app is mobile-first — verify at ~360px).
- Documentation fixes.

## What's out of scope

Please **don't** open PRs that add: an app token, prediction/betting/odds mechanics,
any pay-to-win advantage that isn't also free and capped, or on-chain storage of quiz
answers. These are deliberate product boundaries — see `claude.md` §2 and §11.

## License

By contributing, you agree that your contributions will be licensed under the
[MIT License](./LICENSE).
