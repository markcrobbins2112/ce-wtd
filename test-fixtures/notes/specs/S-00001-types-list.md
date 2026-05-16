---
title: Types List
description:
zdot: z.202605152216275897
created: 2026-05-16 02:16
updated: 2026-05-16 02:16
completed: n/a
tags:
---
## Picker
- Initial
  - title: WTD: Types
  - placeholder: Filter and select a type
  - prompt: {type prefix, icon, and icon count for each type}
- quickPick.onDidChangeActive - change to this for 6 seconds, then rever to Initial
  - title: {focused type title}
  - placeholder: Filter a Type
  - if file type === file
    - prompt: Show {focussed.item count items of focussed} {focussed item.title} items
  - else
    - prompt: Show {focussed.item count items of focussed} {focussed item.title} {tags|priorities|statuses}

### Type Items
- ❗! Priorities [[S-00002-type-item-priorities]]
- 🕒@ Statuses   [[S-00003-type-item-statuses]]
- 🏷️# Tags       [[S-00004-type-item-tags]]
- 😎A Associates [[S-00005-type-item-associates]]
- 🐞B Bugs       [[S-00006-type-item-bugs]]
- 🏫C Classes    [[S-00007-type-item-classes]]
- 📝D Docs
- ⚜️E Epics
- 🍿F Features
- 🧊G Givens
- 🪓H Hacks
- ✨I Instructions
- 🏃‍♂️J Jobs
- ⌨️K Keys
- 📚L Libraries
- 💠M Modules
- 🚀N Next
- 🔰O Objects
- 📦P Products
- ❓Q Queries
- 🤹‍♂️R Repo
- 🔬S Specs
- 🔨T Tasks
- 🛤️U Usecases
- 📇V Versions
- 📐W Workspaces
- 🧩X Xtensions
- ⛎Y Why
- 🏈Z Zone


## Infrastructure

## Performance Requirements
