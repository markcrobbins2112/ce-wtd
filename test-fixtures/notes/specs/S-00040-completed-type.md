---
title: Completed Type
description:
zdot: z.202605171224264273
created: 2026-05-17 16:24
updated: 2026-05-17 16:24
completed:
tags:
---
## Technical Specification


### Completed Type Item
- [X] OK: At the top of the Types List add a Completed Item:
  - [X] OK: seperator: {done icon}{done count}{todo icon}{todo count}{not a task icon}{not a task count}
  - [ ] FAIL: label: "✔️-"
  - [X] OK: description: Completed
  - [x] FAIL: detail: Completed {completed percentage = completed/ done+todo}

### Completed Items
- [x] FAIL: Back Action does not work
  - gets into a activation loop that cannot be existed
- [x] FAIL: Escape Action does not work
- [x] FAIL: Completed Item Format
  - [x] FAIL: separator: Completed ✔️ {completed percentage = completed/ done+todo}
  - [X] OK: label: {done or todo or not a task icon}{D|T|N}
  - [X] OK: description: {Done|Todo|Not a Task}
  - [X] OK: detail: {done or todo or not a task icon}{count of done or todo or not a task}

### Completed Items Listing
- [x] FAIL: Back Action does not work
  - Back returns to Types List, should return to Completed Items



## Infrastructure

## Performance Requirements
