---
title: Checkboxer
description:
zdot: z.202605161942557398
created: 2026-05-16 23:42
updated: 2026-05-16 23:42
tags:
---
## Technical Specification
Toggles through Labels of a bulleted item in markdown file:
If the line the cursor is on is bulleted, toggle cycles through:
- some text
- [ ] some text
- [ ] NEW: some text z-202605162107009963
- [X] some text
- [X] OK: some text z-202605162103365445
- [X] FIXED: some text z-202605162106512813
- [ ] FAIL: some text z-202605162107187903
- [ ] FIX: some text
- Also:
- [x] some text
- [X] some text
- Also:
- [x] FAIL: some text
- [X] FIXED: some text
- [X] OK: some text
- Also:
- [x] FIX: some text
- [X] FIXED: some text
- [X] OK: some text

In markdown file:
- [X] OK: Bind to Alt+F10 Space
- [X] OK: Bind to Ctrl+Alt+Space


### Paint Tests for To do tree AI Ignore
- some text
- [ ] check
- [ ] FAIL: check
- [ ] FIX: check
- [ ] OK: error
- [ ] FIXED: error
- [ ] NEW: star

- [X] check
- [X] FAIL: alert
- [X] FIX: alert-solid
- [X] OK: shield-check
- [X] FIXED: checkbox
- [X] NEW: star

- [x] check
- [x] FAIL: check-circle
- [x] FIX: check-circle
- [x] OK: alert-fill
- [x] FIXED: alert
- [x] NEW: star




## Infrastructure

## Performance Requirements
