# Project Instructions

## Coding Style
- **Indentation**: Use tabs for indentation.
- **Braces**: Always use braces for control structures (if, for, while, etc.).

## Project Context
- **Test Fixtures**: The `test-fixtures` directory is not part of the application code; it is used exclusively for testing purposes and AI interaction.

## Tasks
- Current tasks are maintained in `/test-fixtures/notes/features/F-00001-ai-feature-tasks.md`.
- **Only process tasks labeled as: FIX:, NEW:, MORE:, FAIL:.**
- Tasks labeled as **OK:** or **FIXED:** are already completed; do not touch or re-process them.
- When checking checkboxes, always use a small **'x'** (e.g., [x]).
- **Never change the label part** of the task (e.g., do not change FIX: to FIXED: or OK: when checking the box). Leave the original label as is.
- **NEW:** and **MORE:** are basically the same and must be processed as tasks.
- A task marked with `[x]` is considered complete, even if its status label is something like `FAIL:` or `FIX:`.

## Implementation Guidelines
- **extension.js**: This is the primary entry point and is very large. Favor multiple small `edit_file` calls over single large replacements to avoid "target content not found" errors.
- **Metadata**: Application metadata (Zdots) are stored in `.zdot` directories. Paths should always be resolved using the `resolveZdotDir()` function.
- **Linter & Build**: Always run `lint_applet` after edits and `compile_applet` before finishing your turn.
