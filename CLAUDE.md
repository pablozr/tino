# Tino

## Commits

- Write commit messages in English, using Conventional Commits (`feat(core): ...`, `test(agent): ...`, `docs: ...`, `chore: ...`).
- One commit per small logical unit, with its tests.
- No attribution lines of any kind.

## Structure

- Inside each package, group source files in folders by subject (as in `packages/core/src`). Keep only `index.ts` and the package's composition root at the top of `src`.

## Abstraction

- No function, type or layer without a second real use or a test that needs it.
- Prefer a few explicit repeated lines over a helper.
- One error style per package.
- Reading any operation should take at most two jumps from its entry point.

## Validation

- Validate all data with zod schemas (API input, files read from disk, agent tool input, config). Reuse the schemas in `packages/core`; no hand-written type guards or ad-hoc checks.
