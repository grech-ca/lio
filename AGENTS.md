# Lio project instructions

## Before a change

1. Read [PRODUCT.md](PRODUCT.md).
2. Use the Ponytail skill for coding tasks and reviews. Keep changes as small as possible while meeting all project requirements and verification steps.
3. For interface work, use the Impeccable skill.
4. For motion work, use Emil Kowalski’s `emil-design-eng` skill to decide when animation helps. Use `animate` for implementation, `review-animations` for reviews, and `animation-performance` for performance issues.
5. Apply the rules in [DESIGN.md](DESIGN.md).
6. Examine the existing components in Storybook.

## Implementation

1. Use TanStack Start for web routes.
2. Use tRPC for client requests to the server.
3. Keep database code in the server directory.
4. Use Drizzle for database operations.
5. If the schema changes, run `npm run db:generate`.
6. Examine the SQL migration before you apply it.
7. Keep API keys out of client code and version control.

## Verification

1. Add a Storybook story for each new component.
2. Run `npm run typecheck`.
3. Run `npm run build`.
4. For interface changes, run `npm run build-storybook`.
5. Do the checks in [DESIGN.md](DESIGN.md).
