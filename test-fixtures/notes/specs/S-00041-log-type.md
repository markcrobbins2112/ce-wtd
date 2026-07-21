---
title: S-00041-log-type
description:
zdot: z.202605172109335068
created: 2026-05-18 01:09
updated: 2026-05-18 01:09
completed:
tags:


---

# S-00041-log-type

## Technical Specification
### Log Type Item
- [x] NEW: At the top of the Types List add a Completed Item:
	- [x] NEW: seperator: {log icon}{log count}{for each logtype, if log items {logtype icon}{logtype item count}}
- [X] OK: Log Location
	- all logs (ailog and runtime) are found in test-fixtures/notes/_logs/
- [X] OK: Log Types
	- AI Log (ailog)
		- icon 🤖
		- prefix A
		- item files are named ailog.md
		- AI automatically logs the items it processes newest at top
		- AI log log item
			- ## YYYY.MM.DD.HH.MM.SS
			- {ai log details showing links to items processed, reasoning, considerations, etc}
		- [x] NEW: AI Log Item Content Format
			- Files in root like metadata.json, extension.js, package.json should not have wikilink brackets.
			- AGENTS.md should have wikilink brackets and relative path from log location (e.g., [[../../../AGENTS.md]]).
			- Feature and Spec files should have wikilink brackets and filename only (e.g., [[F-00001-ai-feature-tasks.md]], [[S-00033-set-priority.md]]).
	- Bug Log (buglog)
		- icon 🐞
		- prefix B
		- item files are named buglog-YYYY.MM.DD.md
		- when actions happen by user, code logs internals here
	- Bug Log log item
		- ## YYYY.MM.DD.HH
		- {actions, link to code zdots, etc}
	- Daily Log (dailylog)
		- icon ☀️
		- prefix D
		- item files are named dailylog-YYYY.MM.DD.md
	- Weekly Log (weeklylog)
		- icon 📅
		- prefix W
		- item files are named weeklylog-YYYY-{week number zero padded}-MM.DD.md
	- Monthly Log (monthlylog)
    	- icon 📆
    	- prefix M
    	- item files are named monthlylog-YYYY.MM.md
	- Quarterly Log (quarterlylog)
		- icon 🗓️
		- prefix Q
		- item files are named quarterlylog-YYYY-{quarter number zero padded}.md
	- Yearly Log (yearlylog)
		- icon 📓
		- prefix Y
		- item files are named yearlylog-YYYY.md

### Log Items AI Log
- [X] OK: Format
  - separator: AI Log {icon}{log entry count}
  - label: {icon} {prefix}
  - description: AI Log

### Log Items Bug Log
- [X] OK: Format
	- separator: Bug Log {icon}{debuglog count}
	- label: {icon} {prefix}
	- description: Bug Log

### Log Items Dialy Log
- [X] OK: Format
	- separator: Daily Log {icon}{dailylog count}
	- label: {icon} {prefix}
	- description: Daily Log

### Log Items Weekly Log
- [X] OK: Format
	- separator: Weekly Log {icon}{weeklylog count}
	- label: {icon} {prefix}
	- description: Weekly Log

### Log Items Monthly Log
- [X] OK: Format
	- separator: Monthly Log {icon}{monthlylog count}
	- label: {icon} {prefix}
	- description: Monthly Log

### Log Items Quarterly Log
- [X] OK: Format
	- separator: Quarterly Log {icon}{quarterlylog count}
	- label: {icon} {prefix}
	- description: Quarterly Log

### Log Items Yearly Log
- [X] OK: Format
	- separator: Yearly Log {icon}{yearlylog count}
	- label: {icon} {prefix}
	- description: Yearly Log

## On Accept of Log Item
- [x] NEW: log item accept
  - if ailog
    - [x] OK: open list of ailog items
    - [x] OK: no new log creation for ailog
  - if buglog
    - [x] OK: open list of buglog items
    - [x] OK: no new log creation for buglog
  - if dailylog
    - [x] OK: open list of dailylog items
    - [x] OK: item at top for today (whether it exists or not)
  - if weeklylog
    - [x] OK: open list of weeklylog items
    - [x] OK: item at top for current week (whether it exists or not)
  - if monthlylog
    - [x] OK: open list of monthlylog items
    - [x] OK: item at top for current month (whether it exists or not)
  - if quarterlylog
    - [x] OK: open list of quarterlylog items
    - [x] OK: item at top for current quarter (whether it exists or not)
  - if yearlylog
    - [x] OK: open list of yearlylog items
    - [x] OK: item at top for current year (whether it exists or not)




## Infrastructure

## Performance Requirements