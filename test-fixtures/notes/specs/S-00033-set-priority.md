---
title: S-00033-set-priority
description:
zdot: z.202605160650362049
created: 2026-05-16 10:50
updated: 2026-05-17 14:02
prioritynum: 5
priority: "top â¤ï¸"
tags:
---
# S-00033-set-priority
## Technical Specification
- [X] OK: selected items should appear at the top of list
  - [X] OK: The selected item(s) at the top comes from the focused item(s) when the command was invoked
- [X] OK: Make the picker title show fancy detail about item(s) selected
  - [X] OK: title: {if single item {item type icon}{item label} else {item count} Items}
- [X] OK: Make items render the same detail as they do in normal listing
  - [X] OK: Items should have " " as label and the normal value for label put in description
- [X] OK: Items should have a separator of {Chosen {the usual separator}}
- [X] OK: Items should have a {selected icon = 🔸} prefix on the normal label of item
the normal label of item
- [X] OK: prompt: Set Item Priority to ...
- [x] FAIL: When query does not match any status item, hide all status items and put a no items match at bottom

### Priority Item Format
- [X] OK: separator: Priority {priority icon, file items count at this priority excluding 'none', and done, and todo}
- [X] OK: label: {priority icon}{priority prefix - upper case first letter of priority title}
- [X] OK: description: {priority title}
- [X] OK: detail: {each types {type prefix}{type icon}{item count of type at this priority exluding 'none', and done if not zero} }


## Infrastructure

## Performance Requirements
