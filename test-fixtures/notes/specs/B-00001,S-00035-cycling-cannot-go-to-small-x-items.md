---
title: Cycling cannot go to small x items
description:
zdot: z.202605170810458772
created: 2026-05-17 12:10
updated: 2026-05-17 12:10
tags:
---
## Defect Details
start
- some text
next
- [ ] some text
next
- [ ] NEW: some text
next
- [x] some text
  - [ ] FAIL: this should be:
	- [X] some text
	- then
    - [X] OK: some text
	- then
	- [X] FIXED: some text
	- then
	- [ ] FAIL: some text
	- then
    - [ ] FIX: some text
	- then
	- some text

## AI Tasks
- [ ] FIX: the next above that is [x] some text


Note the other cycles with a small x loop back into cycle 1

## Reproduction Steps

1.
2.

## Actual vs Expected

## Fix Notes
