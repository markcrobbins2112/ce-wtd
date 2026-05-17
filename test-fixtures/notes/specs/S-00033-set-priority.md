---
title: Set Priority
description:
zdot: z.202605160650362049
created: 2026-05-16 10:50
updated: 2026-05-17 14:02
prioritynum: 5
priority: top ❤️
tags:
---
## Technical Specification
- [X] OK: selected items should appear at the top of list
  - [X] OK: The selected item(s) at the top comes from the focused item(s) when the command was invoked
- [ ] FAIL: Make the picker title show fancy detail about item(s) selected
- [ ] FIX: Make items render the same detail as they do in normal listing
  - Items should have " " as label and the normal value for label put in description
- [X] OK: prompt: Set Item Priority to ...

### Priority Item Format
- [ ] FIX: separator: Priority {priority icon, file items count at this priority excluding 'none', and done, and todo}
- [ ] FIX: label: {priority icon}{priority prefix - upper case first letter of priority title}
- [X] OK: description: {priority title}
- [X] OK: detail: {each types {type prefix}{type icon}{item count of type at this priority exluding 'none', and done if not zero} }


## Infrastructure

## Performance Requirements
