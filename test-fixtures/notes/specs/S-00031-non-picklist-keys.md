---
title: Non Picklist Keys
description:
zdot: z.202605160433372720
created: 2026-05-16 08:33
updated: 2026-05-16 08:33
tags:
---
## Current Keys
These keys do not require a when:
These keys are not written to keybindings.js:
- [X] OK: Alt+F10 Alt+F10 wtd.types
- [X] OK: Alt+F10 F10 wtd.focus

These keys do not require a when of active document being markdown:
These keys are not written to keybindings.js:
- [X] OK: Alt+F10 = - if is a markdown type file (X-00000) then open the picker at the type listing for the file type and select the item matching current document
- [X] OK: Alt+F10 ctrl+insert - if is a markdown type file (X-00000) copy wikilink, popup notify
- [X] OK: Alt+F10 a - if is a markdown type file (X-00000) append wikilink to Feature File with name of AI Feature Tasks, popup notify, link is appended or put in section AI Tasks if exists

## More
These keys do require a when of active document being markdown text:
These keys are not written to keybindings.js:
- [ ] FAIL: alt+f10 ctrl+f8 - complete item
  - No items match the criteria
- [ ] FAIL: alt+f10 ctrl+f7 - uncomplete item
  - No items match the criteria
- [ ] FAIL: alt+f10 f5 - pick priority
   - Priority picker does not contain the current item - the file we were editing
- [ ] FAIL: alt+f10 f11 - pick status
   - Status picker does not contain the current item - the file we were editing
- alt+f10 f12 - pick tags
   - Picker probably does not contain the current item - the file we were editing
- alt+f10 shift+f2 - preview file
   - Picker probably does not contain the current item - the file we were editing
- alt+f10 shift+f4 - close preview file
   - Picker probably does not contain the current item - the file we were editing
- alt+f10 alt+shift+f2 - wtd.openMarkdownEditor
   - Picker probably does not contain the current item - the file we were editing
- alt+f10 alt+shift+f4 - wtd.closeMarkdownEditor
   - Picker probably does not contain the current item - the file we were editing
- alt+f10 f3 - Action menu for markdown document
   - Picker probably does not contain the current item - the file we were editing

These keys do not require a when of active document being markdown text:
These keys are not written to keybindings.js:
- alt+f10 backspace - close all markdown files in vscode editor group
- alt+f10 ctrl+backspace - close all markdown files in all vscode editor groups
- alt+f10 ` - picklist of recent 100 file items


## Infrastructure

## Performance Requirements
