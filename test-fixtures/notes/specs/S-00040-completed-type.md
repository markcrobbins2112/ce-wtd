---
title: S-00040-completed-type
description:
zdot: z.202605171224264273
created: 2026-05-17 16:24
updated: 2026-05-17 16:24
completed:
tags:


---

# S-00040-completed-type

## Technical Specification

### Completed Type Item
- [X] OK: At the top of the Types List add a Completed Item:
  - [X] OK: seperator: Completed{completed icon}{completed percentage = completed/ done+todo} {done icon}{done count}{todo icon}{todo count}{not a task icon}{not a task count}
  - [X] OK: label: {completed icon}-
  - [X] OK: description: Completed
  - [x] NEW: detail: {for each type with any to complete or 100% complete: type icon, complete percent or if 100% then completed icon}

### Completed Items
- [x] FAIL: Back Action does not work
  - [x] NEW: gets into a activation loop that cannot be existed
- [x] FAIL: Escape Action does not work
  - [x] NEW: gets into a activation loop that cannot be existed
- [x] FAIL: Completed Item Format
  - if done
    - [x] NEW: separator: Completed {completed icon}{done icon}{done percentage = done/ done+todo}
    - [x] NEW: label: {done icon}D
    - [x] NEW: description: Done
    - [x] NEW: detail: {for each type with any done: type icon, done count}
  - if todo
    - [x] NEW: separator: Uncompleted {completed icon}{todo icon}{todo percentage = todo/ done+todo}
    - [x] NEW: label: {todo icon}T
    - [x] NEW: description: Todo
    - [x] NEW: detail: {for each type with any todo: type icon, todo count}
  - if not a task
    - [x] NEW: separator: Non-Tasks {completed icon}{not a task icon}{not a task percentage = not a task/ done+todo}
    - [x] NEW: label: {not a task icon}N
    - [x] NEW: description: Non-Task
    - [x] NEW: detail: {for each type with any non-task: type icon, non-task count}

### Completed Listing Items
- [x] FAIL: Back Action does not work
  - [x] NEW: Back returns to Types List, should return to Completed Items



## Infrastructure

## Performance Requirements