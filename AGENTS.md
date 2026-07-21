---
title: AGENTS
---

# AGENTS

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
- When processing an item, read and apply all subitem bullets even when they do not have checkboxes; when you process a bullet subitem that does not have a checkbox, then add a checkbox with a lowercase **'x'** and **NEW:** tag, keeping existing text.
- When processing an item with a wikilink, follow the wikilink target and process the bullet items found there as part of that item.
- Parent bullets must be verified and checked independently; never auto-check a parent item only because its sub-bullets were checked.

## Implementation Guidelines
- **Logging**: All AI chat detail must be included in `ailog.md` entries. Include the user's prompt and the AI's response in the log entry after tasks are complete.
- **Emoji Management**: Never use literal emoji in `extension.js`. Always add them to `emoji.jsonc` and access them via the `EMO` object.
- **extension.js**: This is the primary entry point and is very large. Favor multiple small `edit_file` calls over single large replacements to avoid "target content not found" errors.
- **Encoding Safety**: Preserve UTF-8 encoding and avoid bulk read/write rewrites of `extension.js` (or other icon-heavy files) that can corrupt emoji/icon literals (mojibake). Prefer small targeted patches, and after icon-related edits run lint and quickly verify shared icon constants still render correctly.
- **Metadata**: Application metadata (Zdots) are stored in `.zdot` directories. Paths should always be resolved using the `resolveZdotDir()` function.
- **Linter & Build**: Always run `lint_applet` after edits and `compile_applet` before finishing your turn.
