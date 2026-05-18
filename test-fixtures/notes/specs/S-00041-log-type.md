---
title: Log Type
description:
zdot: z.202605172109335068
created: 2026-05-18 01:09
updated: 2026-05-18 01:09
completed:
tags:
---
## Technical Specification
### Log Type Item
- [x] NEW: At the top of the Types List add a Completed Item:
	- seperator: {log icon}{log count}{for each logtype, if log items {logtype icon}{logtype item count}}
- [x] NEW: Log Location
	- for ailog the location of log folder is in test-fixtures/_logs
	- other logs are runtime and found in {notes dir}/_logs
- [x] NEW: Log Types
	- AI Log (ailog)
		- icon ðŸ¤–
		- prefix A
		- item files are named ailog.md
		- AI automatically logs the items it processes newest at top
		- AI log log item
			- ## YYYY.MM.DD.HH.MM.SS
			- {ai log details showing links to items processed, reasoning, considerations, etc}
	- Bug Log (buglog)
		- icon ðŸž
		- prefix B
		- item files are named buglog-YYYY.MM.DD.md
		- when actions happen by user, code logs internals here
	- Bug Log log item
		- ## YYYY.MM.DD.HH
		- {actions, link to code zdots, etc}
	- Daily Log (dailylog)
		- icon â˜€ï¸
		- prefix D
		- item files are named dailylog-YYYY.MM.DD.md
	- Weekly Log (weeklylog)
		- icon ðŸ“…
		- prefix W
		- item files are named weeklylog-YYYY-{week number zero padded}-MM.DD.md
	- Monthly Log (monthlylog)
    	- icon ðŸ“†
    	- prefix M
    	- item files are named monthlylog-YYYY.MM.md
	- Quarterly Log (quarterlylog)
		- icon ðŸ—“ï¸
		- prefix Q
		- item files are named quarterlylog-YYYY-{quarter number zero padded}.md
	- Yearly Log (yearlylog)
		- icon ðŸ““
		- prefix Y
		- item files are named yearlylog-YYYY.md

### Log Items AI Log
- [x] Format
  - separator: AI Log {icon}{log entry count}
  - label: {icon} {prefix}
  - description: AI Log

### Log Items Bug Log
- [x] Format
	- separator: Bug Log {icon}{debuglog count}
	- label: {icon} {prefix}
	- description: Bug Log

### Log Items Dialy Log
- [x] Format
	- separator: Daily Log {icon}{dailylog count}
	- label: {icon} {prefix}
	- description: Daily Log

### Log Items Weekly Log
- [x] Format
	- separator: Weekly Log {icon}{weeklylog count}
	- label: {icon} {prefix}
	- description: Weekly Log

### Log Items Monthly Log
- [x] Format
	- separator: Monthly Log {icon}{monthlylog count}
	- label: {icon} {prefix}
	- description: Monthly Log

### Log Items Quarterly Log
- [x] Format
	- separator: Quarterly Log {icon}{quarterlylog count}
	- label: {icon} {prefix}
	- description: Quarterly Log

### Log Items Yearly Log
- [x] Format
	- separator: Yearly Log {icon}{yearlylog count}
	- label: {icon} {prefix}
	- description: Yearly Log
