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
  - [X] OK: seperator: Completed{completed icon}{completed percentage = completed/ done+todo} {done icon}{done count}{todo icon}{todo count}{not a task icon}{not a task count}
  - [X] OK: label: {completed icon}-
  - [X] OK: description: Completed
  - [ ] NEW: detail: {for each type with any to complete or 100% complete: type icon, complete percent or if 100% then completed icon}

### Completed Items
- [ ] FAIL: Back Action does not work
  - gets into a activation loop that cannot be existed
- [ ] FAIL: Escape Action does not work
  - gets into a activation loop that cannot be existed
- [ ] FAIL: Completed Item Format
  - if done
    - [ ] NEW: separator: Completed {completed icon}{done icon}{done percentage = done/ done+todo}
    - [ ] NEW: label: {done icon}D
    - [ ] NEW: description: Done
    - [ ] NEW: detail: {for each type with any done: type icon, done count}
  - if todo
    - [ ] NEW: separator: Uncompleted {completed icon}{todo icon}{todo percentage = todo/ done+todo}
    - [ ] NEW: label: {todo icon}T
    - [ ] NEW: description: Todo
    - [ ] NEW: detail: {for each type with any todo: type icon, todo count}
  - if not a task
    - [ ] NEW: separator: Non-Tasks {completed icon}{not a task icon}{not a task percentage = not a task/ done+todo}
    - [ ] NEW: label: {not a task icon}N
    - [ ] NEW: description: Non-Task
    - [ ] NEW: detail: {for each type with any non-task: type icon, non-task count}

### Completed Listing Items
- [ ] FAIL: Back Action does not work
  - Back returns to Types List, should return to Completed Items



## Infrastructure

## Performance Requirements
