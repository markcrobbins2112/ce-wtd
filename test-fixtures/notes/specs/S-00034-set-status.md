---
title: Set Status
description:
zdot: z.202605160701420520
created: 2026-05-16 11:01
updated: 2026-05-16 11:01
completed:
tags:
---
# Set Status
## Technical Specification
### Picker
- [ ] FAIL: selected items should appear at the top of list
  - The selected item(s) at the top comes from the focused item(s) when the command was invoked
- [X] OK: prompt: Set Item Status to ...
### Status Item Format
- [X] OK: separator: {status icon, file items count at this status excluding 'none', and done and todo}
- [X] OK: label: {status icon}{status prefix}
- [X] OK: description: {status title}
- [X] OK: detail: {each types {type prefix}{type icon}{item count of type at this status exluding 'none', and done if not zero} }

## Infrastructure

## Performance Requirements
