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
  - [ ] FAIL: title: {if single item {item type icon}{done|todo|notatask icon}{open icon}{item title} else {item count} Items}
- [X] OK: Make items render the same detail as they do in normal listing
  - Items should have " " as label and the normal value for label put in description
- [ ] FAIL: Items should have a separator of {Chosen {the usual separator}}
- [ ] FAIL: Items should have a {selected icon = 🔸} prefix on the normal label of item
- [X] OK: prompt: Set Item Status to ...
- [ ] NEW: When query does not match any status item, hide all status items and put a no items match at bottom
### Status Item Format
- [X] OK: separator: Status {status icon, file items count at this status excluding 'none', and done and todo}
- [X] OK: label: {status icon}{status prefix - uppercase first letter of status title}
- [X] OK: description: {status title}
- [X] OK: detail: {each types {type prefix}{type icon}{item count of type at this status exluding 'none', and done if not zero} }

## Infrastructure

## Performance Requirements
