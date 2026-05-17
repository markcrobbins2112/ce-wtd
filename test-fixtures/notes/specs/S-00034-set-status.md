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
- [X] OK: selected items should appear at the top of list
  - [X] OK: The selected item(s) at the top comes from the focused item(s) when the command was invoked
- [ ] FAIL: Make the picker title show fancy detail about item(s) selected
- [X] OK: Make items render the same detail as they do in normal listing
  - Items should have " " as label and the normal value for label put in description
- [X] OK: prompt: Set Item Status to ...
### Status Item Format
- [ ] FIX: separator: Status {status icon, file items count at this status excluding 'none', and done and todo}
- [ ] FIX: label: {status icon}{status prefix - uppercase first letter of status title}
- [X] OK: description: {status title}
- [X] OK: detail: {each types {type prefix}{type icon}{item count of type at this status exluding 'none', and done if not zero} }

## Infrastructure

## Performance Requirements
