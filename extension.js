// Version: 0.0.56
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const os = require('os');
const cp = require('child_process');

// ==========================
// CONFIGURATION & DATA STORAGE
// ==========================
let SPECS = [];
let STATUSES = [];
let PRIORITIES = [];
let EMOJI_DATA = [];
let EMO = {};
let INTERNAL_TEMPLATES = {};

function loadJsonc(context, fileName) {
	const filePath = path.join(context.extensionPath, fileName);
	if (!fs.existsSync(filePath)) return null;
	try {
		const content = fs.readFileSync(filePath, 'utf8');
		// Strip comments for JSONC
		const json = content.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
		return JSON.parse(json);
	} catch (e) {
		console.error(`WTD: Failed to load ${fileName}`, e);
		return null;
	}
}

let CLEAR_SPACER = " ";
let DEAD_CURSOR = "  ";
let DETAIL_SPACER = "    ";

function applyEmojiIcons(icons) {
	EMO = icons || {};
	if (EMO.spacer) CLEAR_SPACER = EMO.spacer;
	if (EMO.dead_cursor) DEAD_CURSOR = EMO.dead_cursor;
	DETAIL_SPACER = CLEAR_SPACER.repeat(4);
}

let activePicker = null;
let lastUsedPicker = null;
let recentFilePaths = [];

// ==========================
// PROGRAMMATIC BINDING SETUP
// ==========================
function itemTagsString(mdFile, availableTags = []) {
	return mdFile.renderTags(availableTags);
}
function itemsChildGauge(mdFile, allFiles, appState){
	return mdFile.renderGauge(allFiles, appState);
}
async function setupUserKeybindings(context) {
	const platform = process.platform;
	let configPath = '';
	if (platform === 'win32') { configPath = path.join(process.env.APPDATA, 'Code', 'User', 'keybindings.json'); }
	else if (platform === 'darwin') { configPath = path.join(os.homedir(), 'Library', 'Application Support', 'Code', 'User', 'keybindings.json'); }
	else { configPath = path.join(os.homedir(), '.config', 'Code', 'User', 'keybindings.json'); }

	if (!fs.existsSync(configPath)) { return; }

	const legacyCommands = [
		"wtd.cycleNext", "wtd.cyclePrev", "wtd.cycleHome", "wtd.cycleEnd",
		"wtd.modeNew", "wtd.modeOpen", "wtd.modeCopy", "wtd.modeInject",
		"wtd.modeDone", "wtd.modeUndone", "wtd.modeRetitle", "wtd.modeSubitem",
		"wtd.selToggle"
	];

	const desiredBindings = [
		{ command: "wtd.help", key: "f1", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.open", key: "f2", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.preview", key: "shift+f2", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.openMarkdownEditor", key: "alt+shift+f2", when: "inQuickOpen && wtdPickerVisible" },
		//
		{ command: "wtd.actions", key: "f3", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.actionsAlt", key: "alt+f3", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.close", key: "f4", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.closePreview", key: "shift+f4", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.closeMarkdownEditor", key: "alt+shift+f4", when: "inQuickOpen && wtdPickerVisible" },
		//
		{ command: "wtd.setPriority", key: "f5", when: "inQuickOpen && wtdPickerVisible" },
		//
		{ command: "wtd.listUndone", key: "f7", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.markTodo", key: "ctrl+f7", when: "inQuickOpen && wtdPickerVisible" },
		//
		{ command: "wtd.listDone", key: "f8", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.markDone", key: "ctrl+f8", when: "inQuickOpen && wtdPickerVisible" },
		//
		{ command: "wtd.toggleMultiSelect", key: "f9", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.retitleSelected", key: "ctrl+f9", when: "inQuickOpen && wtdPickerVisible" },
		//
		{ command: "wtd.setStatus", key: "f11", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.manageTags", key: "f12", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.focus", key: "alt+f10 f10", when: "inQuickOpen && wtdPickerVisible" },
		//
		{ command: "wtd.newSubitemQuery", key: "insert", when: "inQuickOpen && wtdPickerVisible" },
		//
		{ command: "wtd.copyAll", key: "ctrl+insert", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.injectAll", key: "shift+insert", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.removeTag", key: "ctrl+u", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.back", key: "ctrl+backspace", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.back", key: "backspace", when: "inQuickOpen && wtdPickerVisible && wtdInputIsEmpty" },
		{ command: "wtd.cancelBack", key: "space", when: "inQuickOpen && wtdPickerVisible && wtdReadyToGoBack && wtdInputIsEmpty" },
		//
		{ command: "wtd.copyAsZdash", key: "alt+z", when: "inQuickOpen && wtdPickerVisible" },
		{ command: "wtd.findReferences", key: "alt+shift+z", when: "inQuickOpen && wtdPickerVisible" }
	];

	try {
		const raw = fs.readFileSync(configPath, 'utf8');
		let currentBindings = [];
		try {
			currentBindings = JSON.parse(raw.replace(/\/\/.*/g, ''));
		} catch (e) {
			console.error("WTD: Failed to parse keybindings.json", e);
			return;
		}

		let updated = currentBindings.filter(cb => {
			if (cb.command && cb.command.startsWith('wtd.')) {
				// Keep bindings that include alt+f10
				if (cb.key && cb.key.includes('alt+f10')) return true;
				return false;
			}
			return true;
		});

		let addedCount = 0;
		desiredBindings.forEach(db => {
			const exists = updated.find(cb => cb.command === db.command && cb.key === db.key);
			if (!exists) {
				updated.push(db);
				addedCount++;
			}
		});

		if (addedCount > 0 || updated.length !== currentBindings.length) {
			fs.writeFileSync(configPath, JSON.stringify(updated, null, 4), 'utf8');
			console.log(`WTD: Updated keybindings (Added ${addedCount}, Adjusted legacy).`);
		}
	} catch (e) { console.error(e); }
}

// ==========================
// UTILITIES
// ==========================

function setWtdContext(visible) {
	vscode.commands.executeCommand('setContext', 'wtdPickerVisible', visible);
}

// ==========================
// ZDOT UTILITIES
// ==========================
async function showEmojiPicker(context, initialEmoji = EMO.tag) {
	const quickPick = vscode.window.createQuickPick();
	quickPick.items = EMOJI_DATA;
	quickPick.placeholder = `Select Tag Icon (Current: ${initialEmoji})`;
	quickPick.ignoreFocusOut = true;
	quickPick.matchOnDescription = true;
	quickPick.matchOnDetail = true;

	// Set initial focus if found
	const found = EMOJI_DATA.find(e => e.label === initialEmoji);
	if (found) quickPick.activeItems = [found];

	return new Promise((resolve) => {
		let resolved = false;
		quickPick.onDidAccept(() => {
			const selected = quickPick.selectedItems[0] || quickPick.activeItems[0];
			if (selected && selected.kind !== vscode.QuickPickItemKind.Separator) {
				resolve(selected.label);
			} else if (quickPick.value.trim()) {
				resolve(quickPick.value.trim());
			} else {
				resolve(initialEmoji);
			}
			resolved = true;
			quickPick.hide();
		});

		quickPick.onDidHide(() => {
			quickPick.wtdClosed = true;
			if (!resolved) resolve(initialEmoji);
			quickPick.dispose();
		});

		quickPick.show();
	});
}
function pad2(n) {
	return n.toString().padStart(2, '0');
}

function getLogDirs() {
	const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '';
	const logsDir = path.join(root, 'test-fixtures', 'notes', '_logs');
	return {
		fixtureLogsDir: logsDir,
		runtimeLogsDir: logsDir
	};
}

function ensureDir(dir) {
	if (dir && !fs.existsSync(dir)) { fs.mkdirSync(dir, { recursive: true }); }
}

function nowStampSeconds() {
	const d = new Date();
	return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}.${pad2(d.getHours())}.${pad2(d.getMinutes())}.${pad2(d.getSeconds())}`;
}

function nowDateParts() {
	const d = new Date();
	return { y: d.getFullYear(), m: pad2(d.getMonth() + 1), day: pad2(d.getDate()), h: pad2(d.getHours()), d };
}

function isoWeekNumber(date) {
	const dt = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
	const dayNum = dt.getUTCDay() || 7;
	dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
	const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
	return Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
}

function getRuntimeLogFile(type) {
	const { runtimeLogsDir } = getLogDirs();
	ensureDir(runtimeLogsDir);
	const { y, m, day, d } = nowDateParts();
	if (type === 'buglog') return path.join(runtimeLogsDir, `buglog-${y}.${m}.${day}.md`);
	if (type === 'dailylog') return path.join(runtimeLogsDir, `dailylog-${y}.${m}.${day}.md`);
	if (type === 'weeklylog') return path.join(runtimeLogsDir, `weeklylog-${y}-${pad2(isoWeekNumber(d))}-${m}.${day}.md`);
	if (type === 'monthlylog') return path.join(runtimeLogsDir, `monthlylog-${y}.${m}.md`);
	if (type === 'quarterlylog') return path.join(runtimeLogsDir, `quarterlylog-${y}-${pad2(Math.floor(d.getMonth() / 3) + 1)}.md`);
	if (type === 'yearlylog') return path.join(runtimeLogsDir, `yearlylog-${y}.md`);
	return null;
}

function prependLogEntry(filePath, heading, lines) {
	const prior = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
	const block = [`## ${heading}`, ...lines, ''].join('\n');
	fs.writeFileSync(filePath, block + (prior ? '\n' + prior : ''), 'utf8');
}

function writeAiLogEntry(lines) {
	const { fixtureLogsDir } = getLogDirs();
	ensureDir(fixtureLogsDir);
	const fp = path.join(fixtureLogsDir, 'ailog.md');
	prependLogEntry(fp, nowStampSeconds(), lines);
}

function writeRuntimeLogEntry(type, lines) {
	const fp = getRuntimeLogFile(type);
	if (!fp) return;
	const { y, m, day, h } = nowDateParts();
	prependLogEntry(fp, `${y}.${m}.${day}.${h}`, lines);
}

function getLogInfo() {
	const { fixtureLogsDir, runtimeLogsDir } = getLogDirs();
	const defs = [
		{ name: 'AI Log', key: 'ailog', icon: EMO.ailog, prefix: 'A', files: ['ailog.md'] },
		{ name: 'Bug Log', key: 'buglog', icon: EMO.buglog, prefix: 'B', pattern: /^buglog-\d{4}\.\d{2}\.\d{2}\.md$/i },
		{ name: 'Daily Log', key: 'dailylog', icon: EMO.daily, prefix: 'D', pattern: /^dailylog-\d{4}\.\d{2}\.\d{2}\.md$/i },
		{ name: 'Weekly Log', key: 'weeklylog', icon: EMO.weekly, prefix: 'W', pattern: /^weeklylog-\d{4}-\d{2}-\d{2}\.\d{2}\.md$/i },
		{ name: 'Monthly Log', key: 'monthlylog', icon: EMO.monthly, prefix: 'M', pattern: /^monthlylog-\d{4}\.\d{2}\.md$/i },
		{ name: 'Quarterly Log', key: 'quarterlylog', icon: EMO.quarterly, prefix: 'Q', pattern: /^quarterlylog-\d{4}-\d{2}\.md$/i },
		{ name: 'Yearly Log', key: 'yearlylog', icon: EMO.yearly, prefix: 'Y', pattern: /^yearlylog-\d{4}\.md$/i }
	];
	const dirs = [fixtureLogsDir, runtimeLogsDir].filter(d => d && fs.existsSync(d));
	const files = [];
	for (const d of dirs) {
		for (const f of fs.readdirSync(d)) {
			if (f.endsWith('.md')) files.push(path.join(d, f));
		}
	}
	const types = defs.map(def => {
		const matched = files.filter(fp => {
			const bn = path.basename(fp).toLowerCase();
			if (def.files) return def.files.includes(bn);
			return def.pattern ? def.pattern.test(bn) : false;
		});
		return { ...def, count: matched.length, files: matched };
	});
	return { total: files.length, types };
}

async function showLogTypePicker(context, parentPicker) {
	const info = getLogInfo();
	const items = [];
	info.types.forEach(t => {
		const bits = t.files.filter(f => fs.existsSync(f)).length;
		items.push({ label: `${t.icon}${t.name} ${bits}`, kind: vscode.QuickPickItemKind.Separator });
		items.push({ label: `${t.icon} ${t.prefix}`, description: t.name, files: t.files, logType: t });
	});

	const quickPick = vscode.window.createQuickPick();
	const baseItems = [...items];
	quickPick.items = baseItems;
	quickPick.title = "Log Types";
	updateActivePicker(quickPick);

	initBackHandler(quickPick, () => {
		quickPick.hide();
		if (parentPicker) reFocus(parentPicker, parentPicker.refresh);
	});

	quickPick.onDidChangeValue(() => {
		const val = quickPick.value.toLowerCase().trim();
		if (!val) {
			quickPick.items = baseItems;
			return;
		}
		const matches = baseItems.filter(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			return (i.label + ' ' + (i.description || '')).toLowerCase().includes(val);
		});
		if (matches.length === 0) {
			quickPick.items = [
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			quickPick.items = baseItems;
		}
	});

	quickPick.onDidAccept(async () => {
		const pick = quickPick.activeItems[0];
		if (!pick || !pick.logType) return;
		
		let customFiles = [...pick.files];
		// For date-based logs, ensure 'today' (or 'this period') file is at the top
		const now = new Date();
		const dateStr = `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`;
		const weeklyDateStr = `${now.getFullYear()}-${pad2(Math.floor((now.getDate() - 1) / 7) + 1)}-${pad2(now.getDate())}`; // Rough approximation or just use a helper
		
		let targetBn = null;
		if (pick.logType.key === 'dailylog') targetBn = `dailylog-${dateStr}.md`;
		else if (pick.logType.key === 'buglog') targetBn = `buglog-${dateStr}.md`;
		
		if (targetBn) {
			const { runtimeLogsDir } = getLogDirs();
			if (runtimeLogsDir) {
				const todayPath = path.join(runtimeLogsDir, targetBn);
				if (!customFiles.includes(todayPath)) {
					customFiles.unshift(todayPath);
				} else {
					// Move to top
					customFiles = [todayPath, ...customFiles.filter(f => f !== todayPath)];
				}
			}
		}

		quickPick.hide();
		showTypePicker(
			{ name: pick.logType.name, prefix: pick.logType.prefix, icon: pick.logType.icon },
			context,
			getOpenPaths(),
			true,
			null,
			customFiles,
			null,
			null,
			null,
			() => showLogTypePicker(context, parentPicker)
		);
	});

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) updateActivePicker(null);
		quickPick.dispose();
	});
	quickPick.show();
}

/**
 * Utility class for simple YAML operations in markdown frontmatter.
 */
class Yaml {
	/** @param {string} text @returns {any} */
	static parse(text) {
		const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
		if (!match) { return {}; }
		const yaml = {};
		match[1].split(/\r?\n/).forEach(line => {
			const parts = line.split(':');
			if (parts.length >= 2) { yaml[parts[0].trim()] = parts.slice(1).join(':').trim(); }
		});
		return yaml;
	}

	/** @param {string} text @param {string} field @param {string} value @returns {string} */
	static updateField(text, field, value) {
		const regex = new RegExp(`^${field}\\s*:.*(\\r?\\n)?`, 'm');
		const hasField = text.match(regex);
		if (hasField) {
			if (value !== null && value !== undefined && value !== '') {
				return text.replace(regex, `${field}: ${value}${hasField[1] || '\n'}`);
			} else {
				return text.replace(regex, '');
			}
		} else {
			if (value !== null && value !== undefined && value !== '') {
				// Ensure we don't add it again if it somehow exists but escaped the regex (e.g. at EOF)
				if (text.includes(`\n${field}:`)) return text;

				const line = `${field}: ${value}`;
				if (text.match(/^updated: .*/m)) {
					return text.replace(/(updated: .*)/, `$1\n${line}`);
				} else {
					return text.replace(/^---\r?\n/, `---\n${line}\n`);
				}
			}
		}
		return text;
	}

	/** @param {string} text @param {Object} updates @returns {string} */
	static batchUpdate(text, updates) {
		let newText = text;
		for (const [field, value] of Object.entries(updates)) {
			newText = this.updateField(newText, field, value);
		}
		return newText;
	}
}

/**
 * Utility class for formatting QuickPick items and separators.
 */
class Formatter {
	/** @param {any[]} data @param {any} appState */
	static getOpenStr(data, appState) {
		const st = { t: 0, tp: 0, p: 0, pm: 0, m: 0, mt: 0, tpm: 0 };
		data.forEach(d => {
			const fp = d.f || d.fullPath;
			if (!fp) return;
			const icon = getFileOpenIcon(fp, appState);
			if (icon === EMO.t) st.t++;
			else if (icon === EMO.tp) st.tp++;
			else if (icon === EMO.p) st.p++;
			else if (icon === EMO.pm) st.pm++;
			else if (icon === EMO.m) st.m++;
			else if (icon === EMO.mt) st.mt++;
			else if (icon === EMO.tpm) st.tpm++;
		});
		let s = "";
		if (st.t > 0) s += `${EMO.t}${st.t}`;
		if (st.tp > 0) s += `${EMO.tp}${st.tp}`;
		if (st.p > 0) s += `${EMO.p}${st.p}`;
		if (st.pm > 0) s += `${EMO.pm}${st.pm}`;
		if (st.m > 0) s += `${EMO.m}${st.m}`;
		if (st.mt > 0) s += `${EMO.mt}${st.mt}`;
		if (st.tpm > 0) s += `${EMO.tpm}${st.tpm}`;
		return s;
	}

	/** @param {any[]} data @param {string} fieldPrefix */
	static getTypeDetail(data, fieldPrefix = '') {
		return SPECS.map(s => {
			const count = data.reduce((acc, d) => {
				if (d.info?.prefix === s.prefix) {
					if (fieldPrefix === 'prio') return acc + (d.stats.priority && !['none', 'undetermined'].includes(d.stats.priority.toLowerCase()) ? 1 : 0);
					if (fieldPrefix === 'stat') return acc + (d.stats.status && !['none', 'undetermined'].includes(d.stats.status.toLowerCase()) ? 1 : 0);
					if (fieldPrefix === 'tag') return acc + (d.stats.tags?.length || 0);
					return acc + 1;
				}
				return acc;
			}, 0);
			return count > 0 ? `${s.prefix}${s.icon}${count}` : (fieldPrefix === 'prio' ? `${s.prefix}${s.icon}0` : "");
		}).filter(Boolean).join(' ');
	}

	/** @param {any} t @param {any} appState */
	static createTagQuickPickItem(t, appState) {
		const tagPath = path.join(getNoteDir(), '_tags', `${t.id}.md`);
		const typeStats = SPECS.map(s => {
			const count = t.usage.byType[s.prefix] || 0;
			return count > 0 ? `${s.icon}${count}` : '';
		}).filter(Boolean).join('');

		return {
			label: `${t.yaml.icon || '#'}${t.yaml.title || t.id}`,
			description: "",
			detail: `${EMO.all}${t.usage.total}${typeStats}`,
			tagId: t.id,
			tag: t,
			fullPath: tagPath,
			isFile: true
		};
	}

	static getPrioSep(fileData, prioStats) {
		const prioSepCount = prioStats.filter(p => !['none', 'undetermined'].includes(p.name.toLowerCase())).reduce((acc, p) => acc + p.count, 0);
		const prioSepItems = prioStats.filter(p => p.count > 0 && !['none', 'undetermined'].includes(p.name.toLowerCase())).map(p => `${p.icon}${p.count}`).join('');
		return `${EMO.priority}${fileData.length}${prioSepCount}${prioSepItems}`;
	}

	static getStatSep(fileData, statStats, appState, doneStatIcon) {
		const statTodo = fileData.filter(d => !d.stats.completed && !d.stats.isNA).length;
		const statDone = fileData.filter(d => d.stats.completed).length;
		const statNA = fileData.filter(d => d.stats.isNA).length;
		const statOpenStr = this.getOpenStr(fileData, appState);
		return `${EMO.status}${fileData.length}${EMO.todo}${statTodo}${doneStatIcon}${statDone}${EMO.na}${statNA}${statOpenStr}`;
	}

	static getTagSep(taggedFileData, appState, doneStatIcon) {
		const tagsTodo = taggedFileData.filter(d => !d.stats.completed && !d.stats.isNA).length;
		const tagsDone = taggedFileData.filter(d => d.stats.completed).length;
		const tagsNA = taggedFileData.filter(d => d.stats.isNA).length;
		const tagsOpenStr = this.getOpenStr(taggedFileData, appState);
		return `${EMO.tag}${taggedFileData.length}${EMO.todo}${tagsTodo}${doneStatIcon}${tagsDone}${EMO.na}${tagsNA}${tagsOpenStr}`;
	}

	static getAllSep(fileData, allTagsCount, appState, doneStatIcon) {
		const allTodo = fileData.filter(d => !d.stats.completed && !d.stats.isNA).length;
		const allDone = fileData.filter(d => d.stats.completed).length;
		const allNA = fileData.filter(d => d.stats.isNA).length;
		const allOpenStr = this.getOpenStr(fileData, appState);
		return `${EMO.all}${fileData.length} ${EMO.tag}${allTagsCount}${EMO.todo}${allTodo}${doneStatIcon}${allDone}${EMO.na}${allNA}${allOpenStr}`;
	}

	static getTypeSep(spec, tData, appState, doneStatIcon) {
		const tTodo = tData.filter(d => !d.stats.completed && !d.stats.isNA).length;
		const tDone = tData.filter(d => d.stats.completed).length;
		const tNA = tData.filter(d => d.stats.isNA).length;
		const tOpenStr = this.getOpenStr(tData, appState);
		return `${spec.icon}${tData.length}${EMO.todo}${tTodo}${doneStatIcon}${tDone}${EMO.na}${tNA}${tOpenStr}`;
	}
}

function generateZdotValue() {
	const now = new Date();
	const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
	return `z.${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}${random}`;
}

function resolveZdotDir() {
	const wtdCfg = vscode.workspace.getConfiguration('wtd');
	const userPath = wtdCfg.get('zdotdir');
	if (userPath && userPath.trim()) return path.resolve(userPath.trim());

	const zdotterCfg = vscode.workspace.getConfiguration('zdotter');
	const zdotterPath = zdotterCfg.get('zdotdir');
	if (zdotterPath && zdotterPath.trim()) return path.resolve(zdotterPath.trim());

	const workspace = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (workspace) return path.join(workspace, '.zdot');
	return path.join(os.homedir(), '.zdot');
}

function getZdotiPath(zdotValue, zdotDir) {
	const val = zdotValue.replace(/^z\./, '');
	const year = val.slice(0, 4);
	const month = val.slice(4, 6);
	const day = val.slice(6, 8);
	const hhmmssrrrr = val.slice(8);
	return path.join(zdotDir, year, month, day, `${hhmmssrrrr}.zdoti`);
}

function ensureParent(filePath) {
	const parent = path.dirname(filePath);
	if (!fs.existsSync(parent)) fs.mkdirSync(parent, { recursive: true });
}

function writeZdoti(zdotValue, targetFile) {
	try {
		const zdotDir = resolveZdotDir();
		const zdotiPath = getZdotiPath(zdotValue, zdotDir);
		ensureParent(zdotiPath);

		let content = `${targetFile}\n`;
		if (fs.existsSync(zdotiPath)) {
			const existing = fs.readFileSync(zdotiPath, 'utf8');
			const lines = existing.split(/\r?\n/);
			lines[0] = targetFile;
			content = lines.join('\n');
		}
		fs.writeFileSync(zdotiPath, content, 'utf8');
	} catch (e) {
		console.error("WTD: Failed to write zdoti", e);
	}
}

function updateActivePicker(picker) {
	activePicker = picker;
	if (picker) {
		lastUsedPicker = picker;
		setWtdContext(true);
		vscode.commands.executeCommand('setContext', 'wtdInputIsEmpty', picker.value === '');
		vscode.commands.executeCommand('setContext', 'wtdReadyToGoBack', !!picker.readyToGoBack);
	} else {
		setWtdContext(false);
		vscode.commands.executeCommand('setContext', 'wtdInputIsEmpty', false);
		vscode.commands.executeCommand('setContext', 'wtdReadyToGoBack', false);
	}
}

function initBackHandler(quickPick, actualGoBack) {
	quickPick.readyToGoBack = false;
	quickPick.formerSelectedItems = [];
	quickPick.formerPlaceholder = quickPick.placeholder || quickPick.title;

	const updateContextFlags = () => {
		if (activePicker === quickPick) {
			vscode.commands.executeCommand('setContext', 'wtdInputIsEmpty', quickPick.value === '');
			vscode.commands.executeCommand('setContext', 'wtdReadyToGoBack', quickPick.readyToGoBack);
		}
	};

	quickPick.onDidChangeValue(v => {
		if (v !== '') {
			if (quickPick.readyToGoBack) {
				quickPick.readyToGoBack = false;
				quickPick.placeholder = quickPick.formerPlaceholder;
			}
		}
		updateContextFlags();
	});

	quickPick.goBack = () => {
		actualGoBack();
		quickPick.readyToGoBack = false;
		updateContextFlags();
	};

	quickPick.cancelBack = () => {
		if (quickPick.readyToGoBack) {
			quickPick.readyToGoBack = false;
			quickPick.placeholder = quickPick.formerPlaceholder;
			if (quickPick.onCancelBack) quickPick.onCancelBack();
			updateContextFlags();
		}
	};
	updateContextFlags();
}

function reFocus(picker, refreshCb = null, forceKeys = false) {
	if (!picker) picker = lastUsedPicker;
	if (!picker) return;

	// Only update activePicker if it's currently null or already matches this picker
	// This prevents reFocus logic from stealing focus from a newly opened sub-picker
	if (!activePicker || activePicker === picker) {
		updateActivePicker(picker);
	}

	if (forceKeys && process.platform === 'win32') {
		vscode.commands.executeCommand('workbench.action.focusStatusBar');
		const userDir = path.join(process.env.APPDATA, 'Code', 'User');
		const scriptPath = path.join(userDir, 'picker.au3');
		if (fs.existsSync(scriptPath)) {
			const localAutoIt = path.join(userDir, 'autoit3.exe');
			const bundledAutoIt = path.join(__dirname, 'autoit3.exe');
			let autoitCmd = 'autoit3.exe';
			if (fs.existsSync(localAutoIt)) autoitCmd = `"${localAutoIt}"`;
			else if (fs.existsSync(bundledAutoIt)) autoitCmd = `"${bundledAutoIt}"`;

			cp.exec(`${autoitCmd} "${scriptPath}"`, { windowsHide: true }, (err) => {
				if (err) console.error("WTD: Failed to run picker.au3", err);
			});
		}
	}

	const poke = () => {
		// Only show if we're still supposed to be the active one
		if (activePicker !== picker && (activePicker || picker !== lastUsedPicker)) return;

		setWtdContext(true);
		picker.show();
		// Force focus acknowledgement in some VS Code versions
		if (picker.activeItems.length) {
			const current = picker.activeItems;
			picker.activeItems = [];
			picker.activeItems = current;
		}
	};
	poke();
	if (refreshCb) refreshCb();
	// Frequent polls early on to fight tab-switch focus theft or delayed tab updates
	[10, 30, 50, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000, 4000].forEach(ms => {
		setTimeout(() => {
			if (picker.wtdClosed) return;
			if (!activePicker || activePicker === picker || (picker === lastUsedPicker && !activePicker)) {
				if (!activePicker) updateActivePicker(picker);
				poke();
				if (refreshCb && (ms === 10 || ms === 100 || ms === 300 || ms === 600 || ms === 2000)) refreshCb();
			}
		}, ms);
	});
}

function isMdPreview(tab) {
	if (isMdEditor(tab)) return false;
	const label = tab.label || '';
	if (label.startsWith('Preview ')) return true;

	const input = tab.input;
	if (!input) return false;

	const viewType = input.viewType || '';
	const scheme = (input.uri && input.uri.scheme) ? input.uri.scheme : '';
	const fsPath = (input.uri && input.uri.fsPath) ? input.uri.fsPath : '';

	return (
		scheme === 'markdown' ||
		viewType.toLowerCase().includes('markdown') ||
		viewType.toLowerCase().includes('preview') ||
		(fsPath.endsWith('.md') && viewType !== '' && viewType !== 'default' && viewType !== 'main' && viewType !== 'text')
	);
}

function isMdEditor(tab) {
	const input = tab.input;
	if (!input) return false;
	const viewType = input.viewType || '';
	return viewType === 'mainThreadWebview-markdown-editor';
}

function getTabPath(tab, allFiles) {
	const input = tab.input;
	const label = tab.label || '';

	if (input && input.uri) return input.uri.fsPath;

	// Markdown Editor check: label may be filename.md or [edit]{filename.md}
	if (isMdEditor(tab)) {
		let fileName = label;
		const m = label.match(/^\[edit\]\{(.*)\}$/);
		if (m) fileName = m[1];

		const matched = allFiles.find(f => path.basename(f) === fileName);
		if (matched) return matched;
	}

	if (label.startsWith('Preview ')) {
		const fileName = label.substring(8);
		const matched = allFiles.find(f => path.basename(f) === fileName);
		return matched || null;
	}
	return null;
}

function getAppState() {
	const openPaths = new Set();
	const previewPaths = new Set();
	const editorPaths = new Set();
	const noteDir = getNoteDir();
	const allFiles = (noteDir && fs.existsSync(noteDir)) ? getAllMdFiles(noteDir) : [];

	vscode.window.tabGroups.all.forEach(g => {
		g.tabs.forEach(t => {
			const fsPath = getTabPath(t, allFiles);
			if (fsPath) {
				if (isMdEditor(t)) {
					editorPaths.add(fsPath);
				} else if (isMdPreview(t)) {
					previewPaths.add(fsPath);
				} else {
					openPaths.add(fsPath);
				}
			}
		});
	});
	return { openPaths, previewPaths, editorPaths };
}

function getOpenPaths() {
	const state = getAppState();
	return new Set([...state.openPaths, ...state.previewPaths, ...state.editorPaths]);
}

function getNoteDir() {
	const config = vscode.workspace.getConfiguration('wtd');
	const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
	return root ? path.join(root, config.get('noteFolder') || "") : null;
}

function getAllMdFiles(dir, fileList = []) {
	if (!dir || !fs.existsSync(dir)) { return fileList; }
	const files = fs.readdirSync(dir);
	files.forEach(file => {
		const fp = path.join(dir, file);
		if (fs.statSync(fp).isDirectory()) { getAllMdFiles(fp, fileList); }
		else if (file.endsWith('.md')) { fileList.push(fp); }
	});
	return fileList;
}

function getSpecFiles(noteDir) {
	if (!noteDir || !fs.existsSync(noteDir)) return [];
	let allFiles = [];
	SPECS.forEach(s => {
		const dir = path.join(noteDir, s.folder);
		if (fs.existsSync(dir)) {
			getAllMdFiles(dir, allFiles);
		}
	});
	return allFiles;
}

function slugify(text) {
	return text.toString().toLowerCase().replace(/\s+/g, '-').replace(/[^\w\-]+/g, '').replace(/\-\-+/g, '-').replace(/^-+/, '').replace(/-+$/, '');
}

function parseFile(fileName) {
	const clean = fileName.replace(".md", "");
	const parts = clean.split(",").map(p => p.trim());
	const first = parts[0];
	const last = parts[parts.length - 1];
	const match = first.match(/^([A-Z])-([\d.]+)/);
	if (!match) { return null; }

	let slug = "";
	if (parts.length === 1) {
		const m = first.match(/^([A-Z])-([\d.]+)\s*-\s*(.*)$/);
		if (m) slug = m[3];
		else {
			// fallback for old format
			const mOld = first.match(/^([A-Z])-([\d.]+)-(.*)$/);
			if (mOld) slug = mOld[3];
		}
	} else {
		// Example: A-00001, A-00002 - test-slug
		// Slug is everything after the lead ID in the last part.
		const dMatch = last.match(/^([A-Z]-[\d.]+)\s*-\s*(.*)$/);
		if (dMatch) slug = dMatch[2];
		else {
			// fallback for old format
			const dMatchOld = last.match(/^([A-Z]-[\d.]+)-(.*)$/);
			if (dMatchOld) slug = dMatchOld[2];
		}
	}

	return {
		prefix: match[1],
		idPath: match[2],
		slug: slug,
		fullName: fileName,
		hierarchy: parts,
		spec: SPECS.find(s => { return s.prefix === match[1]; })
	};
}

function getParentInfo(info, allFiles) {
	if (!info || info.hierarchy.length <= 1) return null;
	const parentId = info.hierarchy[1];
	const pf = allFiles.find(f => {
		const c = parseFile(path.basename(f));
		return c && c.hierarchy.length === info.hierarchy.length - 1 && `${c.prefix}-${c.idPath}` === parentId;
	});
	return pf ? parseFile(path.basename(pf)) : null;
}

const statsCache = new Map();

function getFileStats(filePath) {
	try {
		const sysStats = fs.statSync(filePath);
		const cacheKey = `${filePath}:${sysStats.mtimeMs}`;
		if (statsCache.has(cacheKey)) {
			return statsCache.get(cacheKey);
		}

		const content = fs.readFileSync(filePath, 'utf8');
		const yaml = Yaml.parse(content);
		const rawTags = (yaml.tags || '').split(',').map(t => t.trim()).filter(t => t);
		const uniqueTags = [...new Set(rawTags)];

		// Internal checkables
		const checkedMatches = content.match(/- \[x\]/gi) || [];
		const uncheckedMatches = content.match(/- \[ \]/gi) || [];
		const totalCheck = checkedMatches.length + uncheckedMatches.length;
		const internalPct = totalCheck === 0 ? 100 : Math.round((checkedMatches.length / totalCheck) * 100);

		const rawCompleted = yaml.completed;
		let completedState = 'todo';
		if (rawCompleted === 'n/a') completedState = 'na';
		else if (rawCompleted) completedState = 'done';

		const result = {
			yaml,
			mtime: sysStats.mtime,
			updated: yaml.updated || 'N/A',
			created: yaml.created || 'N/A',
			completed: completedState === 'done',
			isNA: completedState === 'na',
			status: yaml.status || `undetermined ${EMO.status_undetermined}`,
			priority: yaml.priority || `undetermined ${EMO.priority_undetermined}`,
			prioritynum: parseInt(yaml.prioritynum) || -1,
			tags: uniqueTags,
			zdot: yaml.zdot || null,
			internalPct,
			detail: yaml.detail || ""
		};
		statsCache.set(cacheKey, result);
		return result;
	} catch (e) {
		return { yaml: {}, tags: [], mtime: new Date(), completed: false, status: 'N/A', priority: 'N/A', prioritynum: -1, internalPct: 100 };
	}
}

function getFileOpenIcon(fp, appState) {
	const text = appState.openPaths.has(fp);
	const prev = appState.previewPaths.has(fp);
	const edit = appState.editorPaths.has(fp);

	if (text && prev && edit) return EMO.tpm;
	if (text && prev) return EMO.tp;
	if (text && edit) return EMO.mt;
	if (prev && edit) return EMO.pm;
	if (text) return EMO.t;
	if (prev) return EMO.p;
	if (edit) return EMO.m;
	return EMO.closed;
}

function getFileItemDetail(info, stats, allFiles, appState = null) {
	const parentId = `${info.prefix}-${info.idPath}`;
	const children = allFiles.filter(cf => {
		const cInfo = parseFile(path.basename(cf));
		if (!cInfo || cInfo.hierarchy.length !== info.hierarchy.length + 1) return false;
		// A child lists its immediate parent at hierarchy index 1
		return cInfo.hierarchy[1].startsWith(parentId);
	});
	const childData = children.map(cf => {
		const cInfo = parseFile(path.basename(cf));
		return {
			stats: getFileStats(cf),
			prefix: cInfo.prefix,
			isOpen: (appState && appState.openPaths) ? appState.openPaths.has(cf) : (appState && typeof appState.has === 'function' ? appState.has(cf) : false),
			isPreview: (appState && appState.previewPaths) ? appState.previewPaths.has(cf) : false,
			isEditor: (appState && appState.editorPaths) ? appState.editorPaths.has(cf) : false
		};
	});
	const cTotal = childData.length;
	const cDone = childData.filter(cd => cd.stats.completed).length;
	const typeStats = {};
	childData.forEach(cd => {
		if (!typeStats[cd.prefix]) {
			typeStats[cd.prefix] = { total: 0, done: 0, todo: 0, na: 0, open: 0, preview: 0, editor: 0, tp: 0, pm: 0, mt: 0, tpm: 0 };
		}
		typeStats[cd.prefix].total++;
		if (cd.stats.isNA) typeStats[cd.prefix].na++;
		else if (cd.stats.completed) typeStats[cd.prefix].done++;
		else typeStats[cd.prefix].todo++;

		if (cd.isOpen && cd.isPreview && cd.isEditor) typeStats[cd.prefix].tpm++;
		else if (cd.isOpen && cd.isPreview) typeStats[cd.prefix].tp++;
		else if (cd.isOpen && cd.isEditor) typeStats[cd.prefix].mt++;
		else if (cd.isPreview && cd.isEditor) typeStats[cd.prefix].pm++;
		else if (cd.isOpen) typeStats[cd.prefix].open++;
		else if (cd.isPreview) typeStats[cd.prefix].preview++;
		else if (cd.isEditor) typeStats[cd.prefix].editor++;
	});

	const typeIcons = Object.entries(typeStats).map(([p, s]) => {
		const spec = SPECS.find(sp => sp.prefix === p);
		const icon = spec ? spec.icon : p;
		let text = `${icon}${s.total}${EMO.done}${s.done}${EMO.todo}${s.todo}`;
		if (s.na > 0) text += `${EMO.na}${s.na}`;
		if (s.open > 0) text += `${EMO.t}${s.open}`;
		if (s.preview > 0) text += `${EMO.p}${s.preview}`;
		if (s.editor > 0) text += `${EMO.m}${s.editor}`;
		if (s.tp > 0) text += `${EMO.tp}${s.tp}`;
		if (s.pm > 0) text += `${EMO.pm}${s.pm}`;
		if (s.mt > 0) text += `${EMO.mt}${s.mt}`;
		if (s.tpm > 0) text += `${EMO.tpm}${s.tpm}`;
		return text;
	}).join(" ");

	let gaugeText = "";
	if (children.length > 0) {
		const pct = Math.round((cDone / children.length) * 100);
		const filled = Math.floor(pct / 20); // 100 / 5 = 20
		// Phase 1d: Completed = EMO.completed_gauge_full, Todo = EMO.completed_gauge_empty (Reduced to 5 units)
		const gauge = EMO.completed_gauge_full.repeat(filled) + EMO.completed_gauge_empty.repeat(5 - filled);
		gaugeText = ` ${EMO.children}${children.length} ${typeIcons} ${gauge} ${pct}%`;
	}

	return {
		children,
		detail: gaugeText ? gaugeText.trim() : ""
	};
}

class MdFile {
	constructor(filePath) {
		this.fullPath = filePath;
		this.info = parseFile(path.basename(filePath));
		this.refresh();
	}

	refresh() {
		this.stats = getFileStats(this.fullPath);
		this.content = fs.readFileSync(this.fullPath, 'utf8');
	}

	get yaml() { return this.stats.yaml; }
	get completed() { return this.stats.completed; }
	get tags() { return this.stats.tags; }
	get title() { return this.yaml.title || this.info.slug || this.info.idPath; }
	get description() { return this.yaml.description || this.yaml.desc || ""; }
	get detail() { return this.stats.detail || ""; }

	async save(content) {
		this.content = content;
		fs.writeFileSync(this.fullPath, content, 'utf8');
		this.refresh();
	}

	getChildren(allFiles) {
		const parentId = `${this.info.prefix}-${this.info.idPath}`;
		return allFiles.filter(cf => {
			const cInfo = parseFile(path.basename(cf));
			if (!cInfo || cInfo.hierarchy.length !== this.info.hierarchy.length + 1) return false;
			return cInfo.hierarchy[1].startsWith(parentId);
		});
	}

	renderGauge(allFiles, appState) {
		const res = getFileItemDetail(this.info, this.stats, allFiles, appState);
		return res.detail;
	}

	renderInternalGauge() {
		const pct = this.stats.internalPct;
		const filled = Math.floor(pct / 20);
		const gauge = EMO.completed_gauge_full.repeat(filled) + EMO.completed_gauge_empty.repeat(5 - filled);
		return `${gauge} ${pct}%`;
	}

	renderDetail(allFiles, appState, availableTags = []) {
		const children = this.getChildren(allFiles);
		const internal = this.renderInternalGauge();
		let extra = "";
		if (children.length > 0) {
			extra = " " + this.renderGauge(allFiles, appState);
		}
		const tags = this.renderTags(availableTags);
		if (tags) extra += " " + tags;
		return DETAIL_SPACER + internal + extra;
	}

	renderTags(availableTags = []) {
		const tagsStr = this.stats.tags.map(tagId => {
			const tag = availableTags.find(t => t.id === tagId);
			return tag ? (tag.yaml.icon || tag.id) : tagId;
		}).join(' ');
		return tagsStr;
	}
}

// ==========================
// PICKER UI
// ==========================

class Inline {
	constructor(items) {
		this.helpItems = items.map(i => ({ ...i, alwaysShow: true, isHelp: true }));
		this.visible = false;
	}

	toggle(picker) {
		this.visible = !this.visible;
		if (picker.refresh) picker.refresh();
	}

	apply(items) {
		if (!this.visible) return items;
		return [...this.helpItems, { label: 'Help Quick Reference', kind: vscode.QuickPickItemKind.Separator, isHelp: true, alwaysShow: true }, ...items];
	}
}


class ActionsMenu {
	constructor(menuType, picker, context, options = {}) {
		this.menuType = menuType; // 'Types', 'Items', 'SubItems', 'Tags', 'TagItems'
		this.picker = picker;
		this.context = context;
		this.options = options; // spec, isAllMode, taggedFiles, tagId, parentInfo
		this.useVisible = false;
	}

	async show(useVisible = false) {
		this.useVisible = useVisible;
		const items = this.getMenuItems();
		const p = activePicker;
		updateActivePicker(null);
		const pick = await vscode.window.showQuickPick(items, { placeHolder: `WTD: ${this.menuType} Actions${useVisible ? ' (Visible Items)' : ''}` });
		updateActivePicker(p);

		if (pick && pick.action) {
			if (pick.isMultiLevel) {
				await this.handleMultiLevelAction(pick.action, pick.targetType);
			} else if (pick.isByTag) {
				await this.handleByTagAction(pick.action, pick.targetType);
			} else {
				const transition = await this.executeAction(pick.action, { targetType: pick.targetType });
				if (transition) return; // Action opened a new picker, don't refocus this one
			}
		}
		reFocus(this.picker, this.picker.refresh);
	}

	getMenuItems() {
		let rawTargets = [];
		if (this.useVisible) {
			rawTargets = this.picker.items;
		} else {
			const hasChecked = this.picker.canSelectMany && this.picker.selectedItems && this.picker.selectedItems.length > 0;
			rawTargets = hasChecked ? (this.picker.selectedItems || []) : (this.picker.activeItems || []);
		}
		const filteredTargets = rawTargets.filter(i => i.kind !== vscode.QuickPickItemKind.Separator && !i.isHelp);
		this.targets = filteredTargets; // Capture targets
		const fileItems = filteredTargets.filter(i => i.isFile);
		const items = [];

		if (filteredTargets.length > 0) {
			const label = filteredTargets.length === 1 ? filteredTargets[0].label : `${filteredTargets.length} items`;
			items.push({ label: `Actions for: ${label}${this.useVisible ? ' (Visible Items)' : ''}`, kind: vscode.QuickPickItemKind.Separator });
			filteredTargets.forEach(i => items.push({ label: " ", description: i.label, detail: i.detail, alwaysShow: true }));
		}
		const actionMenuFor = (menuType) => {
 			// Types Items SubItems Tags TagItems
			items.push({ label: `Actions ${EMO.markdown} Files`, kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: `${EMO.open}${EMO.t} Open in Text Editor...`, action: 'open', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.open}${EMO.m} Open in Markdown Editor...`, action: 'openMarkdownEditor', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.open}${EMO.p} Open in Preview...`, action: 'preview', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.open}${EMO.tpm} Open All Editors...`, action: 'openAll', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.close}${EMO.t} Close in Text Editor...`, action: 'close', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.close}${EMO.m} Close in Markdown Editor...`, action: 'closeMarkdownEditor', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.close}${EMO.p} Close in Preview...`, action: 'closePreview', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.close}${EMO.closed} Close All Editors...`, action: 'closeAll', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.clipboard}${EMO.wikilinks} Copy Wikilinks...`, action: 'copyLink', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.inject}${EMO.wikilinks} Inject Wikilinks by Level...`, action: 'injectLink', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.action}${EMO.done} Complete...`, action: 'complete', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.action}${EMO.todo} Uncomplete...`, action: 'uncomplete', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.list}${EMO.open} List Opened...`, action: 'listOpen', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.list}${EMO.done} List Done...`, action: 'listDone', targetType: 'files', isMultiLevel: false });
			items.push({ label: `${EMO.list}${EMO.todo} List Todo...`, action: 'listTodo', targetType: 'files', isMultiLevel: false });


			items.push({ label: `Actions ${EMO.tag} Tags`, kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: `${EMO.open}${EMO.t} Open in Text Editor...`, action: 'open', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.open}${EMO.m} Open in Markdown Editor...`, action: 'openMarkdownEditor', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.open}${EMO.p} Open in Preview...`, action: 'preview', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.open}${EMO.tpm} Open All Editors...`, action: 'openAll', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.close}${EMO.t} Close in Text Editor...`, action: 'close', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.close}${EMO.m} Close in Markdown Editor...`, action: 'closeMarkdownEditor', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.close}${EMO.p} Close in Preview...`, action: 'closePreview', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.close}${EMO.closed} Close All Editors...`, action: 'closeAll', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.clipboard}${EMO.wikilinks} Copy Wikilinks...`, action: 'copyLink', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.inject}${EMO.wikilinks} Inject Wikilinks...`, action: 'injectLink', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.action}${EMO.done} Complete...`, action: 'complete', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.action}${EMO.todo} Uncomplete...`, action: 'uncomplete', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.list}${EMO.open} List Opened...`, action: 'listOpen', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.list}${EMO.done} List Done...`, action: 'listDone', targetType: 'tags', isMultiLevel: false });
			items.push({ label: `${EMO.list}${EMO.todo} List Todo...`, action: 'listTodo', targetType: 'tags', isMultiLevel: false });


			items.push({ label: `Actions ${EMO.markdown} Files by Level ${EMO.levels}`, kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: `${EMO.open}${EMO.t} Open in Text Editor...`, action: 'open', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.open}${EMO.m} Open in Markdown Editor...`, action: 'openMarkdownEditor', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.open}${EMO.p} Open in Preview...`, action: 'preview', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.open}${EMO.tpm} Open All Editors...`, action: 'openAll', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.close}${EMO.t} Close in Text Editor...`, action: 'close', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.close}${EMO.m} Close in Markdown Editor...`, action: 'closeMarkdownEditor', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.close}${EMO.p} Close in Preview...`, action: 'closePreview', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.close}${EMO.closed} Close All Editors...`, action: 'closeAll', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.clipboard}${EMO.wikilinks} Copy Wikilinks...`, action: 'copyLink', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.inject}${EMO.wikilinks} Inject Wikilinks by Level...`, action: 'injectLink', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.action}${EMO.done} Complete...`, action: 'complete', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.action}${EMO.todo} Uncomplete...`, action: 'uncomplete', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.list}${EMO.open} List Opened...`, action: 'listOpen', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.list}${EMO.done} List Done...`, action: 'listDone', targetType: 'files', isMultiLevel: true });
			items.push({ label: `${EMO.list}${EMO.todo} List Todo...`, action: 'listTodo', targetType: 'files', isMultiLevel: true });

			items.push({ label: `Actions ${EMO.tag} Tags by Level ${EMO.levels}`, kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: `${EMO.open}${EMO.t} Open in Text Editor...`, action: 'open', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.open}${EMO.m} Open in Markdown Editor...`, action: 'openMarkdownEditor', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.open}${EMO.p} Open in Preview...`, action: 'preview', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.open}${EMO.tpm} Open All Editors...`, action: 'openAll', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.close}${EMO.t} Close in Text Editor...`, action: 'close', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.close}${EMO.m} Close in Markdown Editor...`, action: 'closeMarkdownEditor', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.close}${EMO.p} Close in Preview...`, action: 'closePreview', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.close}${EMO.closed} Close All Editors...`, action: 'closeAll', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.clipboard}${EMO.wikilinks} Copy Wikilinks...`, action: 'copyLink', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.inject}${EMO.wikilinks} Inject Wikilinks...`, action: 'injectLink', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.action}${EMO.done} Complete...`, action: 'complete', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.action}${EMO.todo} Uncomplete...`, action: 'uncomplete', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.list}${EMO.open} List Opened...`, action: 'listOpen', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.list}${EMO.done} List Done...`, action: 'listDone', targetType: 'tags', isMultiLevel: true });
			items.push({ label: `${EMO.list}${EMO.todo} List Todo...`, action: 'listTodo', targetType: 'tags', isMultiLevel: true });
			if (menuType === 'Items' && fileItems.length === 1) items.push({ label: `${EMO.children} New Subitem`, action: 'newSubitemQuery' });
			if (menuType === 'SubItems') items.push({ label: `${EMO.children} New Subitem under this`, action: 'newSubitemQuery' });
		};
		actionMenuFor(this.menuType);

		return items;
	}

	async handleMultiLevelAction(action, targetType) {
		const potentialFiles = this.getPotentialFiles(targetType);

		const levelMap = new Map(); // level -> { counts: Map(prefix -> count) }
		for (const f of potentialFiles) {
			const info = parseFile(path.basename(f));
			if (!info) continue;
			const level = info.hierarchy.length;
			if (!levelMap.has(level)) {
				levelMap.set(level, { counts: new Map() });
			}
			const prefix = info.prefix;
			const counts = levelMap.get(level).counts;
			counts.set(prefix, (counts.get(prefix) || 0) + 1);
		}

		const levels = Array.from(levelMap.keys()).sort((a, b) => a - b).map(lv => {
			const data = levelMap.get(lv);
			const detailArr = [];
			const sortedPrefixes = Array.from(data.counts.keys()).sort();
			for (const prefix of sortedPrefixes) {
				const count = data.counts.get(prefix);
				const spec = SPECS.find(s => s.prefix === prefix);
				const icon = spec ? spec.icon : '';
				detailArr.push(`${icon}${count}`);
			}
			return { label: `${EMO.levels}${lv}`, description: "Level", value: lv, detail: detailArr.length > 0 ? DETAIL_SPACER + detailArr.join(' ') : "" };
		});

		if (levels.length === 0) {
			vscode.window.showInformationMessage("WTD: No items found for multi-level action.");
			return;
		}

		levels.push({ label: `${EMO.levels}*`, description: "ALL Levels", value: -1, detail: DETAIL_SPACER + "Perform action on all matching items" });

		const picks = await vscode.window.showQuickPick(levels, { canPickMany: true, placeHolder: "Select Levels" });
		if (picks && picks.length > 0) {
			const selectedLevels = picks.map(p => p.value);
			await this.executeAction(action, { levels: selectedLevels, targetType });
		}
	}

	async handleByTagAction(action, targetType) {
		const potentialFiles = this.getPotentialFiles(targetType);
		const tagCounts = new Map(); // tagId -> { count, yaml }
		const availableTags = getTags();

		for (const f of potentialFiles) {
			const stats = getFileStats(f);
			stats.tags.forEach(tagId => {
				if (!tagCounts.has(tagId)) {
					const t = availableTags.find(tag => tag.id === tagId);
					tagCounts.set(tagId, { count: 0, yaml: t ? t.yaml : {} });
				}
				tagCounts.get(tagId).count++;
			});
		}

		const tagPicks = Array.from(tagCounts.entries()).sort((a, b) => b[1].count - a[1].count).map(([id, data]) => {
			return {
				label: `${data.yaml.icon || EMO.tag}${id}`,
				description: data.yaml.title || "",
				detail: DETAIL_SPACER + `Found in ${data.count} items`,
				value: id
			};
		});

		if (tagPicks.length === 0) {
			tagPicks.push({ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator });
			tagPicks.push({ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true });
		}

		const picks = await vscode.window.showQuickPick(tagPicks, { canPickMany: true, placeHolder: "Select Tags" });
		if (picks && picks.length > 0) {
			const selectedTags = picks.map(p => p.value);
			await this.executeAction(action, { tags: selectedTags, targetType });
		}
	}

	getPotentialFiles(targetType) {
		const noteDir = getNoteDir();
		const source = this.targets || [];

		if (this.menuType === 'Types') {
			const targetPrefixes = source.filter(i => i.spec || i.isAll).map(i => i.isAll ? '*' : i.spec.prefix);
			if (targetPrefixes.length === 0) return [];

			if (targetType === 'tags') {
				const allTags = getTags();
				return allTags.filter(t => {
					const info = parseFile(t.id + ".md");
					return !info || targetPrefixes.includes('*') || targetPrefixes.includes(info.prefix);
				}).map(t => path.join(noteDir, '_tags', t.id + '.md'));
			} else {
				const allFiles = getSpecFiles(noteDir);
				return allFiles.filter(f => {
					const info = parseFile(path.basename(f));
					return info && (targetPrefixes.includes('*') || targetPrefixes.includes(info.prefix));
				});
			}
		} else if (this.menuType === 'Tags') {
			if (targetType === 'tags') {
				return source.filter(i => i.isFile).map(i => i.fullPath);
			}
			// This menu contains Tags themselves. For tag-based actions here, we might want to target files containing these tags.
			const selectedTags = source.filter(i => i.tagId).map(i => i.tagId);
			const allFiles = getSpecFiles(noteDir);
			return allFiles.filter(f => {
				const stats = getFileStats(f);
				return stats.tags.some(t => selectedTags.includes(t));
			});
		} else if (this.menuType === 'Priorities' || this.menuType === 'Statuses') {
			const files = [];
			source.forEach(i => {
				if (i.files) files.push(...i.files);
			});
			return [...new Set(files)];
		} else {
			return source.filter(i => i.isFile).map(i => i.fullPath);
		}
	}

	async executeAction(action, options = {}) {
		if (!this.targets) this.getMenuItems();
		const noteDir = getNoteDir();
		const levels = options.levels || [];
		const filterTags = options.tags || [];
		const targetType = options.targetType || (this.menuType === 'Tags' ? 'tags' : 'files');

		const source = this.targets || [];
		const fileItems = source.filter(i => i.isFile);

		let targets = [];

		if (this.menuType === 'Types') {
			let targetPrefixes = [];
			if (this.useVisible) {
				targetPrefixes = this.picker.items.filter(i => i.spec || i.isAll).map(i => i.isAll ? '*' : i.spec.prefix);
			} else {
				targetPrefixes = source.filter(i => i.spec || i.isAll).map(i => i.isAll ? '*' : i.spec.prefix);
			}
			if (targetPrefixes.length === 0) return;

			for (const targetPrefix of targetPrefixes) {
				if (targetType === 'files') {
					const allFiles = getSpecFiles(noteDir);
					const matched = allFiles.filter(f => {
						const info = parseFile(path.basename(f));
						if (!info) return false;
						const matchesPrefix = (targetPrefix === '*' || info.prefix === targetPrefix);
						if (!matchesPrefix) return false;
						if (levels.length > 0 && !levels.includes(-1)) {
							if (!levels.includes(info.hierarchy.length)) return false;
						}
						if (filterTags.length > 0) {
							const stats = getFileStats(f);
							if (!stats.tags.some(t => filterTags.includes(t))) return false;
						}
						return true;
					});
					targets.push(...matched);
				} else if (targetType === 'tags') {
					const allTags = getTags();
					const matchedTags = allTags.filter(t => {
						const info = parseFile(t.id + ".md");
						if (!info) return true;
						if (levels.length > 0 && !levels.includes(-1)) {
							if (!levels.includes(info.hierarchy.length)) return false;
						}
						return true;
					}).map(t => path.join(noteDir, '_tags', t.id + '.md'));
					targets.push(...matchedTags);
				}
			}
			targets = [...new Set(targets)]; // Unique
		} else {
			// Selection / Item based
			if (targetType === 'tags' && this.menuType === 'Tags') {
				targets = fileItems.map(i => i.fullPath);
			} else {
				targets = fileItems.filter(i => {
					if (this.menuType === 'Tags') return true;
					const info = parseFile(path.basename(i.fullPath));
					// Allow tag files if menuType is Tags or if it's in the _tags folder
					if (!info) {
						if (i.fullPath.includes(path.sep + '_tags' + path.sep)) return true;
						return false;
					}
					if (levels.length > 0 && !levels.includes(-1)) {
						if (!levels.includes(info.hierarchy.length)) return false;
					}
					if (filterTags.length > 0) {
						const stats = getFileStats(i.fullPath);
						if (!stats.tags.some(t => filterTags.includes(t))) return false;
					}
					return true;
				}).map(i => i.fullPath);
			}

			if (this.menuType === 'Tags' && targets.length === 0 && targetType !== 'tags') {
				const selectedTags = source.filter(i => i.tagId).map(i => i.tagId);
				const allFiles = getSpecFiles(noteDir);
				targets = allFiles.filter(f => {
					const stats = getFileStats(f);
					if (!stats.tags.some(t => selectedTags.includes(t))) return false;
					if (filterTags.length > 0 && !stats.tags.some(t => filterTags.includes(t))) return false;
					return true;
				});
			}

			if ((this.menuType === 'Priorities' || this.menuType === 'Statuses') && targets.length === 0) {
				const baseFiles = [];
				source.forEach(i => { if (i.files) baseFiles.push(...i.files); });
				targets = baseFiles.filter(f => {
					const info = parseFile(path.basename(f));
					if (!info) return false;
					if (levels.length > 0 && !levels.includes(-1)) {
						if (!levels.includes(info.hierarchy.length)) return false;
					}
					if (filterTags.length > 0) {
						const stats = getFileStats(f);
						if (!stats.tags.some(t => filterTags.includes(t))) return false;
					}
					return true;
				});
				targets = [...new Set(targets)];
			}
		}

		if (targets.length === 0 && !['listDone', 'listTodo', 'listUndone', 'listOpen', 'manageTags', 'newSubitemQuery', 'setPriority', 'setStatus'].includes(action)) {
			vscode.window.showInformationMessage("WTD: No items match the criteria.");
			return;
		}

		let needsRefreshDelay = false;
		switch (action) {
			case 'open':
			case 'listOpenAll':
				for (const f of targets) {
					vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(f)), { preview: false, preserveFocus: true });
				}
				vscode.window.setStatusBarMessage(`WTD: Opened ${targets.length} items.`, 4000);
				needsRefreshDelay = true;
				break;
			case 'openAlt':
				for (const f of targets) {
					vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(f)), { preview: false, preserveFocus: false });
				}
				vscode.window.setStatusBarMessage(`WTD: Opened ${targets.length} items.`, 4000);
				needsRefreshDelay = true;
				break;
			case 'preview':
				try {
					for (const f of targets) {
						await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(f));
					}
				} catch (e) {
					console.error("WTD: Preview failed", e);
				}
				needsRefreshDelay = true;
				break;
			case 'openMarkdownEditor':
				try {
					for (const f of targets) {
						await vscode.commands.executeCommand('markdown-editor.openEditor', vscode.Uri.file(f));
					}
				} catch (e) {
					console.error("WTD: Markdown Editor failed", e);
				}
				needsRefreshDelay = true;
				break;
			case 'closeMarkdownEditor':
				const mPathsToClose = new Set(targets);
				const cmPromises = [];
				const cmNoteDir = getNoteDir();
				const cmAllFiles = (cmNoteDir && fs.existsSync(cmNoteDir)) ? getAllMdFiles(cmNoteDir) : [];

				vscode.window.tabGroups.all.forEach(g => {
					g.tabs.forEach(t => {
						const fsPath = getTabPath(t, cmAllFiles);
						if (fsPath && isMdEditor(t) && mPathsToClose.has(fsPath)) {
							cmPromises.push(vscode.window.tabGroups.close(t));
						}
					});
				});
				await Promise.all(cmPromises);
				needsRefreshDelay = true;
				break;
			case 'closePreview':
				const pPathsToClose = new Set(targets);
				const cpPromises = [];
				const cpNoteDir = getNoteDir();
				const cpAllFiles = (cpNoteDir && fs.existsSync(cpNoteDir)) ? getAllMdFiles(cpNoteDir) : [];

				vscode.window.tabGroups.all.forEach(g => {
					g.tabs.forEach(t => {
						const fsPath = getTabPath(t, cpAllFiles);
						if (fsPath && isMdPreview(t) && pPathsToClose.has(fsPath)) {
							cpPromises.push(vscode.window.tabGroups.close(t));
						}
					});
				});
				await Promise.all(cpPromises);
				needsRefreshDelay = true;
				break;
			case 'close':
			case 'listClosedTop':
			case 'listClosedAll':
				const targetPaths = new Set(targets);
				const promises = [];
				vscode.window.tabGroups.all.forEach(g => {
					g.tabs.forEach(t => {
						if (t.input && t.input.uri && targetPaths.has(t.input.uri.fsPath)) {
							promises.push(vscode.window.tabGroups.close(t));
						}
					});
				});
				await Promise.all(promises);
				vscode.window.setStatusBarMessage(`WTD: Closed ${targets.length} items.`, 4000);
				needsRefreshDelay = true;
				break;
			case 'copyAll':
			case 'copyLink':
				const links = targets.map(f => `[[${path.basename(f, '.md')}]]`).join('\n');
				vscode.env.clipboard.writeText(links);
				vscode.window.showInformationMessage(`WTD: Copied ${targets.length} links.`);
				vscode.window.setStatusBarMessage(`WTD: Copied ${targets.length} links.`, 4000);
				break;
			case 'injectAll':
			case 'injectLink':
				const iLinks = targets.map(f => `[[${path.basename(f, '.md')}]]`).join('\n');
				const ed = vscode.window.activeTextEditor;
				if (ed) { await ed.edit(e => e.insert(ed.selection.active, iLinks + '\n')); }
				vscode.window.setStatusBarMessage(`WTD: Injected ${targets.length} links`, 4000);
				break;
			case 'complete':
			case 'markDone':
				for (const f of targets) await toggleStatus(f, true);
				vscode.window.showInformationMessage(`WTD: Completed ${targets.length} items`);
				break;
			case 'uncomplete':
			case 'markTodo':
				for (const f of targets) await toggleStatus(f, false);
				vscode.window.showInformationMessage(`WTD: Uncompleted ${targets.length} items`);
				break;
			case 'deleteTags':
				const tagNames = targets.map(f => path.basename(f, '.md'));
				const confirm = await vscode.window.showWarningMessage(`WTD: Are you sure you want to delete ${targets.length} tags: ${tagNames.join(', ')}?`, { modal: true }, "Delete");
				if (confirm === "Delete") {
					const allFiles = getAllMdFiles(noteDir);
					for (const f of targets) {
						const tagName = path.basename(f, '.md');
						const stats = getFileStats(f);
						if (fs.existsSync(f)) fs.unlinkSync(f);
						if (stats.zdot) {
							const zdotDir = resolveZdotDir();
							const zdotiPath = getZdotiPath(stats.zdot, zdotDir);
							if (fs.existsSync(zdotiPath)) fs.unlinkSync(zdotiPath);
						}
						// Remove tag from all files
						for (const targetFile of allFiles) {
							try {
								let content = fs.readFileSync(targetFile, 'utf8');
								if (content.includes(`tags: `)) {
									const tagLineRegex = /^tags: (.*)/m;
									const match = content.match(tagLineRegex);
									if (match) {
										let tags = match[1].split(',').map(t => t.trim()).filter(t => t && t !== tagName);
										content = content.replace(tagLineRegex, `tags: ${tags.join(', ')}`);
										fs.writeFileSync(targetFile, content, 'utf8');
									}
								}
							} catch (e) {}
						}
					}
					vscode.window.showInformationMessage(`WTD: Deleted ${targets.length} tags and removed them from all files.`);
					needsRefreshDelay = true;
				}
				break;
			case 'listOpen':
				const openPaths = getOpenPaths();
				const opened = targets.filter(f => openPaths.has(f));
				this.showListResults(opened, "Opened Items");
				return true;
			case 'listDone':
				if (this.menuType === 'Types' || levels.length > 0 || filterTags.length > 0) {
					const done = targets.filter(f => getFileStats(f).completed);
					this.showListResults(done, "Done Items");
				} else {
					const allFiles = getSpecFiles(noteDir);
					const done = allFiles.filter(f => {
						const info = parseFile(path.basename(f));
						return info && (this.options.isAllMode || info.prefix === this.options.spec.prefix) && getFileStats(f).completed;
					});
					this.picker.hide();
					showTypePicker(this.options.spec, this.context, getOpenPaths(), this.options.isAllMode, null, done, null, null, null, () => reFocus(this.picker, this.picker.refresh));
				}
				return true;
			case 'listTodo':
			case 'listUndone':
				if (this.menuType === 'Types' || levels.length > 0 || filterTags.length > 0) {
					const todo = targets.filter(f => !getFileStats(f).completed);
					this.showListResults(todo, "Todo Items");
				} else {
					const allFiles = getSpecFiles(noteDir);
					const todo = allFiles.filter(f => {
						const info = parseFile(path.basename(f));
						return info && (this.options.isAllMode || info.prefix === this.options.spec.prefix) && !getFileStats(f).completed;
					});
					this.picker.hide();
					showTypePicker(this.options.spec, this.context, getOpenPaths(), this.options.isAllMode, null, todo, null, null, null, () => reFocus(this.picker, this.picker.refresh));
				}
				return true;
			case 'manageTags':
				if (this.menuType === 'Types') {
					showTagManager(this.picker.refresh, this.picker, this.context);
				} else {
					showItemTagPicker(fileItems, this.picker.refresh, this.picker, this.context);
				}
				return true;
			case 'retitleSelected':
				if (fileItems.length === 1) {
					const userInput = this.picker.value.trim();
					if (userInput) await retitleFile(fileItems[0].fullPath, fileItems[0].info, userInput);
				} else if (fileItems.length > 1) {
					const items = fileItems.map(i => ({ label: i.label, fullPath: i.fullPath, info: i.info }));
					const pick = await vscode.window.showQuickPick(items, { placeHolder: "Select item to retitle (using current query)" });
					if (pick && this.picker.value.trim()) {
						await retitleFile(pick.fullPath, pick.info, this.picker.value.trim());
					}
				}
				break;
			case 'newSubitemQuery':
				let name = this.picker.value.trim();
				if (this.menuType === 'Items' || this.menuType === 'TagItems') {
					const active = this.picker.activeItems[0];
					if (active && active.isFile) {
						this.picker.hide();
						showSubitemNamePicker(null, active.info, this.context, getOpenPaths(), name);
						return;
					}
				}
				if (!name) name = await vscode.window.showInputBox({ prompt: "WTD: Enter New Item Name" });
				if (name) {
					if (this.menuType === 'Items' || this.menuType === 'TagItems') {
						const res = await showCreationWizard(this.options.spec, name, null, this.context);
						if (!res) return true;
						this.picker.value = '';
						this.picker.refresh(false, { isFile: true, fullPath: res.fullPath });
					} else if (this.menuType === 'SubItems') {
						if (!this.options.spec) {
							this.picker.hide();
							showSubitemTypePicker(this.options.parentInfo, this.context, getOpenPaths(), name);
							return true;
						} else {
							const res = await showCreationWizard(this.options.spec, name, this.options.parentInfo, this.context);
							if (!res) return true;
							this.picker.value = '';
							this.picker.refresh(false, { isFile: true, fullPath: res.fullPath });
						}
					}
					reFocus(this.picker, this.picker.refresh);
				}
				return true;
			case 'setPriority':
				const prioItems = targets.length > 0 ? targets.map(f => ({ fullPath: f, label: path.basename(f) })) : fileItems;
				showPriorityMenu(prioItems, this.picker.refresh, this.picker);
				return true;
			case 'setStatus':
				const statItems = targets.length > 0 ? targets.map(f => ({ fullPath: f, label: path.basename(f) })) : fileItems;
				showStatusMenu(statItems, this.picker.refresh, this.picker);
				return true;
		}

		if (needsRefreshDelay) {
			await new Promise(r => setTimeout(r, 600));
		}

		if (this.picker.refresh) this.picker.refresh();
		reFocus(this.picker, this.picker.refresh, action.includes('open') || action.includes('close') || action.includes('Preview') || action.includes('MarkdownEditor') || action === 'preview');
		return false;
	}

	showListResults(files, title) {
		if (files.length === 0) {
			vscode.window.showInformationMessage(`WTD: No items found for ${title}`);
			return;
		}
		this.picker.hide();
		showTypePicker({ name: title, prefix: "LIST", icon: EMO.search }, this.context, getOpenPaths(), true, null, files, null, null, null, () => reFocus(this.picker, this.picker.refresh));
	}
}

async function showTagsListMode(context, selectedTagId = null) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	setWtdContext(true);

	const inline = new Inline([
		{ label: "Tags List Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "F3", description: "Actions Menu" },
		{ label: "Enter", description: "View Tag Results" },
		{ label: "F2 / Sh+F2 / AS+F2", description: "Open / Preview / MdEditor" },
		{ label: "F4 / Sh+F4 / AS+F4", description: "Close / ClosePrv / CloseEditor" },
		{ label: "F5 / F11", description: "Set Priority / Status" },
		{ label: "C+F8 / C+F7", description: "Mark Done / Todo" },
		{ label: "F9 / F12", description: "Toggle Multi-select / Manage Tags" },
		{ label: "Backspace", description: "Return to Main Menu" }
	]);

	let multiSelect = false;
	const quickPick = vscode.window.createQuickPick();
	updateActivePicker(quickPick);
	const initialTitle = "WTD: Tags";
	const initialPlaceholder = "Filter and select a tag";
	let initialPrompt = "";
	let promptTimer = null;

	quickPick.title = initialTitle;
	quickPick.placeholder = initialPlaceholder;
	quickPick.ignoreFocusOut = true;

	quickPick.onDidChangeActive(items => {
		if (items.length > 0) {
			const focused = items[0];
			if (promptTimer) clearTimeout(promptTimer);

			const title = focused.tagId || initialTitle;
			quickPick.title = title;
			quickPick.placeholder = "Filter a Type";

			const count = focused.tag ? focused.tag.usage.total : 0;
			quickPick.prompt = `Show ${EMO.tag} ${count} items of ${title}`;

			promptTimer = setTimeout(() => {
				quickPick.title = initialTitle;
				quickPick.placeholder = initialPlaceholder;
				quickPick.prompt = initialPrompt;
			}, 6000);
		}
	});

	if (selectedTagId) quickPick.value = "";

	let formerSelectedPaths = new Set();
	const refresh = () => {
		const tags = getTags();
		const appState = getAppState();
		let items = [];

		const query = quickPick.value.trim();
		let actionItems = [];
		if (query !== '') {
			actionItems.push({ label: 'Actions', kind: vscode.QuickPickItemKind.Separator });
			actionItems.push({
				label: `$(plus) "${query}"`,
				description: "as New Tag",
				isCreateAction: true,
				alwaysShow: true,
				val: query
			});
		}

		if (!quickPick.readyToGoBack && quickPick.selectedItems.length > 0) {
			formerSelectedPaths = new Set(quickPick.selectedItems.map(i => i.fullPath));
		}

		const groupedTags = {};
		const sortedSourceTags = [...tags].sort((a, b) => b.usage.total - a.usage.total);

		sortedSourceTags.forEach(t => {
			const typePrefixesStr = (t.yaml.types || "").toUpperCase().split('').filter(p => p.trim()).sort().join('');
			const groupKey = typePrefixesStr || "All";
			if (!groupedTags[groupKey]) groupedTags[groupKey] = [];
			groupedTags[groupKey].push(t);
		});

		const sortedGroupKeys = Object.keys(groupedTags).sort((a, b) => {
			if (a === "All") return 1;
			if (b === "All") return -1;
			return a.localeCompare(b);
		});

		sortedGroupKeys.forEach(groupKey => {
			const groupTags = groupedTags[groupKey];

			let sepLabel = "";
			if (groupKey === "All") {
				const useCount = groupTags.reduce((acc, t) => acc + t.usage.total, 0);
				sepLabel = `${EMO.tag}${groupTags.length} ${EMO.all}${useCount}`;
			} else {
				sepLabel = groupKey.split('').map(p => {
					const spec = SPECS.find(s => s.prefix === p);
					const count = groupTags.reduce((acc, t) => acc + (t.usage.byType[p] || 0), 0);
					return spec ? `${spec.icon}${count}` : '';
				}).join('');
			}

			items.push({ label: sepLabel, kind: vscode.QuickPickItemKind.Separator });
			groupTags.forEach(t => {
				items.push(Formatter.createTagQuickPickItem(t, appState));
			});
		});

		const tagStats = { total: tags.length, withTags: tags.filter(t => t.usage.total > 0).length };
		const openStr = Formatter.getOpenStr(tags.filter(t => t.usage.total > 0), appState);

		initialPrompt = `${EMO.tag}${tagStats.total}${tagStats.withTags}${openStr}`;
		quickPick.prompt = initialPrompt;

		quickPick.canSelectMany = multiSelect;
		const finalItems = [...actionItems, ...inline.apply(items)];
		const anyMatch = finalItems.some(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			if (i.isHelp) return false;
			if (i.alwaysShow) return false;
			const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
			if (!q) return true;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let lastIdx = -1;
			for (const c of q) {
				lastIdx = s.indexOf(c, lastIdx + 1);
				if (lastIdx === -1) return false;
			}
			return true;
		});

		if (!anyMatch) {
			quickPick.items = [
				...finalItems.filter(i => i.alwaysShow),
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again or Enter a New Item", alwaysShow: true }
			];
		} else {
			quickPick.items = finalItems;
		}

		if (!quickPick.readyToGoBack && formerSelectedPaths.size > 0) {
			quickPick.selectedItems = quickPick.items.filter(i => i.fullPath && formerSelectedPaths.has(i.fullPath));
		}

		if (selectedTagId) {
			const found = quickPick.items.find(i => i.tagId === selectedTagId);
			if (found) quickPick.activeItems = [found];
			selectedTagId = null;
		} else {
			let formerActive = (quickPick.activeItems && quickPick.activeItems.length > 0) ? quickPick.activeItems[0] : null;

			if (formerActive) {
				const stillThere = quickPick.items.find(i => i.isFile && i.fullPath === formerActive.fullPath);
				if (stillThere) {
					quickPick.activeItems = [stillThere];
				}
			} else if (items.length > 0) {
				const firstItem = quickPick.items.find(i => i.kind !== vscode.QuickPickItemKind.Separator && !i.isHelp);
				if (firstItem) quickPick.activeItems = [firstItem];
			}
		}
	};

	quickPick.showHelp = () => inline.toggle(quickPick);

	quickPick.updateState = (activeItems, toggle) => {
		if (toggle) {
			const wasOn = multiSelect;
			multiSelect = !multiSelect;
			if (!wasOn && multiSelect && activeItems && activeItems.length > 0) {
				activeItems.forEach(i => {
					if (i.fullPath) formerSelectedPaths.add(i.fullPath);
				});
			}
		}
		refresh();
	};

	quickPick.showActions = (useVisible = false) => {
		refresh();
		new ActionsMenu('Tags', quickPick, context).show(useVisible);
	};

	quickPick.onAction = async (action) => {
		const am = new ActionsMenu('Tags', quickPick, context);
		await am.executeAction(action);
	};

	quickPick.onDidAccept(async () => {
		const pick = quickPick.activeItems[0];
		if (!pick) return;

		if (pick.isCreateAction) {
			quickPick.hide();
			const newName = await createNewTagFlow(pick.val, context);
			if (newName) {
				showTagsListMode(context, newName);
			} else {
				showTagsListMode(context);
			}
			return;
		}

		if (pick.tag) {
			quickPick.hide();
			showTagItemsPicker(pick.tag, context);
		}
	});

	quickPick.onPauseBack = () => {
		if (quickPick.selectedItems.length > 0) {
			formerSelectedPaths = new Set(quickPick.selectedItems.map(i => i.fullPath));
		}
		quickPick.selectedItems = [];
	};
	quickPick.onCancelBack = () => refresh();

	initBackHandler(quickPick, () => {
		quickPick.hide();
		showMainMenu(context, { isTags: true });
	});

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});

	quickPick.refresh = refresh;
	refresh();
	quickPick.onDidChangeValue(() => refresh());
	quickPick.show();
}

async function showTagItemsPicker(tag, context) {
	const noteDir = getNoteDir();
	const allFiles = getSpecFiles(noteDir);
	const taggedFiles = allFiles.filter(f => getFileStats(f).tags.includes(tag.id));

	const title = `${tag.yaml.icon || EMO.tag} ${tag.yaml.title || tag.id}${tag.yaml.description ? ' ' + tag.yaml.description : ''}`;

	const inline = new Inline([
		{ label: "Tag Items Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "F3", description: "Actions Menu" },
		{ label: "Enter", description: "Open / View Subitems" },
		{ label: "F2/F4", description: "Open/Close selected" },
		{ label: "F5/F11", description: "Set Priority/Status" },
		{ label: "F9", description: "Toggle Multi-select" },
		{ label: "F12", description: "Item Tag Picker" },
		{ label: "ctrl+backspace", description: "Go back to tags list" }
	]);

	showTypePicker({ name: "Tag Results", prefix: "TAG", icon: tag.yaml.icon || EMO.tag }, context, getOpenPaths(), true, null, taggedFiles, title, tag.id, inline, () => showTagsListMode(context));
}

async function showMainMenu(context, initialFocus = null) {
	const noteDir = getNoteDir();
	const files = getSpecFiles(noteDir);
	const openPaths = getOpenPaths();
	setWtdContext(true);

	const inline = new Inline([
		{ label: "Types List Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "F3", description: "Actions Menu" },
		{ label: "F2", description: "Open category roots" },
		{ label: "alt+F2", description: "List open categories" },
		{ label: "F4", description: "Close category roots" },
		{ label: "F8", description: "List Done items" },
		{ label: "F7", description: "List Todo items" },
		{ label: "F9", description: "Toggle Multi-select" },
		{ label: "F12", description: "Global Tag Manager" }
	]);

	let lastAction = null;
	let lastItemLabel = null;

	let multiSelect = false;
	const quickPick = vscode.window.createQuickPick();
	updateActivePicker(quickPick);
	const initialTitle = "WTD: Types";
	const initialPlaceholder = "Filter and select a type";
	let initialPrompt = "";
	let promptTimer = null;

	quickPick.title = initialTitle;
	quickPick.placeholder = initialPlaceholder;
	quickPick.ignoreFocusOut = true;

	// Actions for Main Menu (F3)
	quickPick.showActions = (useVisible = false) => {
		refresh();
		new ActionsMenu('Types', quickPick, context).show(useVisible);
	};

	let fileData = [];
	let prioStats = [];
	let statStats = [];
	let taggedFileData = [];
	let typeCounts = {};

	quickPick.onDidChangeActive(items => {
		if (items.length > 0) {
			const focused = items[0];
			if (promptTimer) clearTimeout(promptTimer);

			const icon = (focused.spec ? focused.spec.icon : (focused.label.match(/^[\p{Emoji}\u2000-\u2bff]/u)?.[0] || ""));
			const title = focused.spec ? focused.spec.name : (focused.description || initialTitle);
			quickPick.title = title;
			quickPick.placeholder = "Filter a Type";

			let count = 0;
			if (focused.spec) {
				count = fileData.filter(d => d.info?.prefix === focused.spec.prefix).length;
			} else if (focused.isPriority) {
				count = prioStats.filter(p => !['none', 'undetermined'].includes(p.name.toLowerCase())).reduce((acc, p) => acc + p.count, 0);
			} else if (focused.isStatus) {
				count = statStats.filter(s => !['none', 'undetermined'].includes(s.name.toLowerCase())).reduce((acc, s) => acc + s.count, 0);
			} else if (focused.isTags) {
				count = taggedFileData.length;
			} else if (focused.isAll) {
				count = fileData.length;
			}
			quickPick.prompt = `Show ${icon} ${count} items of ${title}`;

			promptTimer = setTimeout(() => {
				quickPick.title = initialTitle;
				quickPick.placeholder = initialPlaceholder;
				quickPick.prompt = initialPrompt;
			}, 6000);
		}
	});

	// Help for Main Menu (F1)
	quickPick.showHelp = () => inline.toggle(quickPick);

	quickPick.updateState = (activeItems, toggle) => {
		if (toggle) {
			const wasOn = multiSelect;
			multiSelect = !multiSelect;
			if (!wasOn && multiSelect && activeItems && activeItems.length > 0) {
				activeItems.forEach(i => {
					if (i.isTags) formerSelectedKeys.add('TAGS');
					else if (i.isAll) formerSelectedKeys.add('ALL');
					else if (i.isPriority) formerSelectedKeys.add('PRIORITY');
					else if (i.isStatus) formerSelectedKeys.add('STATUS');
					else if (i.spec) formerSelectedKeys.add(`SPEC:${i.spec.prefix}`);
					else formerSelectedKeys.add(i.label);
				});
			}
		}
		refresh();
	};

	let formerSelectedKeys = new Set();
	const refresh = () => {
		const allFiles = getSpecFiles(noteDir);
		const appState = getAppState();
		const currentOpen = appState.openPaths;
		const currentPreview = appState.previewPaths;
		const combinedOpen = new Set([...currentOpen, ...currentPreview]);

		let formerActive = quickPick.activeItems[0];
		if (!quickPick.readyToGoBack && quickPick.selectedItems.length > 0) {
			formerSelectedKeys = new Set(quickPick.selectedItems.map(i => {
				if (i.isTags) return 'TAGS';
				if (i.isAll) return 'ALL';
				if (i.isPriority) return 'PRIORITY';
				if (i.isStatus) return 'STATUS';
				if (i.spec) return `SPEC:${i.spec.prefix}`;
				return i.label;
			}));
		}

		const tags = getTags();

		const globalStats = getGlobalStats(allFiles);

		// One pass for stats
		fileData = allFiles.map(f => {
			const info = parseFile(path.basename(f));
			const stats = getFileStats(f);
			return {
				f,
				info,
				stats,
				isOpen: currentOpen.has(f),
				isPreview: currentPreview.has(f)
			};
		});

		// Summary for All Items details
		typeCounts = {};
		// NEW STATS FOR PRIORITY & STATUS
		prioStats = PRIORITIES.map(p => ({ ...p, count: 0, byType: {} }));
		statStats = STATUSES.map(s => ({ ...s, count: 0, byType: {} }));

		fileData.forEach(d => {
			if (d.info) {
				typeCounts[d.info.prefix] = (typeCounts[d.info.prefix] || 0) + 1;
				// Prio
				const prio = PRIORITIES.find(p => d.stats.priority.includes(p.icon));
				if (prio) {
					const ps = prioStats.find(p => p.num === prio.num);
					if (ps) {
						ps.count++;
						ps.byType[d.info.prefix] = (ps.byType[d.info.prefix] || 0) + 1;
					}
				}
				// Stat
				const stat = STATUSES.find(s => d.stats.status.includes(s.icon));
				if (stat) {
					const ss = statStats.find(s => s.name === stat.name);
					if (ss) {
						ss.count++;
						ss.byType[d.info.prefix] = (ss.byType[d.info.prefix] || 0) + 1;
					}
				}
			}
		});

		const doneStat = STATUSES.find(s => s.name.toLowerCase() === 'done');
		const doneStatIcon = doneStat ? doneStat.icon : EMO.done;

		const prioSep = Formatter.getPrioSep(fileData, prioStats);
		const prioDetail = Formatter.getTypeDetail(fileData, 'prio');

		const statSep = Formatter.getStatSep(fileData, statStats, appState, doneStatIcon);
		const statDetail = Formatter.getTypeDetail(fileData, 'stat');

		taggedFileData = fileData.filter(d => d.stats.tags.length > 0);
		const tagSep = Formatter.getTagSep(taggedFileData, appState, doneStatIcon);
		const tagDetail = Formatter.getTypeDetail(taggedFileData, 'tag');

		const allTagsCount = fileData.reduce((acc, d) => acc + d.stats.tags.length, 0);
		const allSep = Formatter.getAllSep(fileData, allTagsCount, appState, doneStatIcon);
		const allDetail = Formatter.getTypeDetail(fileData);

		const items = [];
		const logBits = (() => {
				const li = getLogInfo();
				const typeBits = li.types.filter(t => t.count > 0).map(t => `${t.icon}${t.count}`).join(' ');
				return `${li.total}${typeBits ? ` ${typeBits}` : ''}`;
		})();
		items.push({ label: `${EMO.log}${logBits}`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
		items.push({
			label: `${EMO.log}L`,
			description: "Log",
			detail: logBits,
			isLogType: true,
			alwaysShow: true
		});
		const complPercentage = (globalStats.done + globalStats.todo) > 0 ? Math.round((globalStats.done / (globalStats.done + globalStats.todo)) * 100) : 0;
		const complDetail = SPECS.map(s => {
			const done = globalStats.typeStats[s.prefix]?.done || 0;
			const total = (globalStats.typeStats[s.prefix]?.done || 0) + (globalStats.typeStats[s.prefix]?.todo || 0);
			if (total === 0) return "";
			const pct = Math.round((done / total) * 100);
			return `${s.icon}${pct === 100 ? EMO.completed : pct + '%'}`;
		}).filter(Boolean).join(' ');

		items.push({ label: `Completed ${EMO.completed}${complPercentage}% ${EMO.done}${globalStats.done}${EMO.todo}${globalStats.todo}${EMO.na}${globalStats.na}`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
		items.push({
			label: `${EMO.completed}-`,
			description: "Completed",
			detail: DETAIL_SPACER + complDetail,
			isCompletedType: true,
			alwaysShow: true
		});

		// Priority List item
		items.push({ label: prioSep, kind: vscode.QuickPickItemKind.Separator });
		items.push({ label: `${EMO.priority}!`, description: "Priorities", detail: prioDetail ? DETAIL_SPACER + prioDetail : "", isPriority: true });

		// Status List item
		items.push({ label: statSep, kind: vscode.QuickPickItemKind.Separator });
		items.push({ label: `${EMO.status}@`, description: "Statuses", detail: statDetail ? DETAIL_SPACER + statDetail : "", isStatus: true });

		// Tags List item
		items.push({ label: tagSep, kind: vscode.QuickPickItemKind.Separator });
		items.push({ label: `${EMO.tag}#`, description: "Tags", detail: tagDetail ? DETAIL_SPACER + tagDetail : "", isTags: true });


		// All Items item
		items.push({ label: allSep, kind: vscode.QuickPickItemKind.Separator });
		items.push({ label: `${EMO.all} 0`, description: "All Items", detail: allDetail ? DETAIL_SPACER + allDetail : "", isAll: true });

		SPECS.forEach(s => {
			const tData = fileData.filter(d => d.info?.prefix === s.prefix);
			const tSep = Formatter.getTypeSep(s, tData, appState, doneStatIcon);
			const tDetail = s.desc;

			items.push({ label: tSep, kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: `${s.icon}${s.prefix}`, description: s.name, detail: tDetail ? DETAIL_SPACER + tDetail : "", spec: s });
		});

		initialPrompt = SPECS.map(s => {
			const count = typeCounts[s.prefix] || 0;
			return count > 0 ? `${s.prefix}${s.icon}${count} ` : "";
		}).join('').trim();

		quickPick.prompt = initialPrompt;

		quickPick.canSelectMany = multiSelect;
		const finalItems = inline.apply(items);
		const anyMatch = finalItems.some(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			if (i.isHelp) return false;
			if (i.alwaysShow) return false;
			const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
			if (!q) return true;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let lastIdx = -1;
			for (const c of q) {
				lastIdx = s.indexOf(c, lastIdx + 1);
				if (lastIdx === -1) return false;
			}
			return true;
		});

		if (!anyMatch) {
			quickPick.items = [
				...finalItems.filter(i => i.alwaysShow),
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			quickPick.items = finalItems;
		}

		if (!quickPick.readyToGoBack && formerSelectedKeys.size > 0) {
			quickPick.selectedItems = quickPick.items.filter(i => {
				let key = i.label;
				if (i.isTags) key = 'TAGS';
				else if (i.isAll) key = 'ALL';
				else if (i.isPriority) key = 'PRIORITY';
				else if (i.isStatus) key = 'STATUS';
				else if (i.spec) key = `SPEC:${i.spec.prefix}`;
				return formerSelectedKeys.has(key);
			});
		}


		if (initialFocus) {
			const focusItem = quickPick.items.find(i => {
				if (initialFocus.isAll) return i.isAll;
				if (initialFocus.isPriority) return i.isPriority;
				if (initialFocus.isStatus) return i.isStatus;
				if (initialFocus.isTags) return i.isTags;
				return i.spec && i.spec.prefix === (initialFocus.prefix || initialFocus.spec?.prefix);
			});
			if (focusItem) {
				quickPick.activeItems = [focusItem];
				initialFocus = null;
			}
		} else if (formerActive) {
			const stillThere = quickPick.items.find(i => {
				if (i.isTags && formerActive.isTags) return true;
				if (i.isAll && formerActive.isAll) return true;
				if (i.isPriority && formerActive.isPriority) return true;
				if (i.isStatus && formerActive.isStatus) return true;
				if (i.spec && formerActive.spec && i.spec.prefix === formerActive.spec.prefix) return true;
				return false;
			});
			if (stillThere) quickPick.activeItems = [stillThere];
		} else {
			const firstReal = quickPick.items.find(i => i.kind !== vscode.QuickPickItemKind.Separator && !i.isHelp);
			if (firstReal) quickPick.activeItems = [firstReal];
		}
	};


	quickPick.goBack = () => quickPick.hide();
	quickPick.onAction = (action) => {
		if (action === 'manageTags') showTagManager(refresh, quickPick, context);
		else {
			const am = new ActionsMenu('Types', quickPick, context);
			am.executeAction(action === 'openAlt' ? 'listOpen' : action);
		}
	};

	refresh();
	quickPick.refresh = refresh;
	quickPick.onPauseBack = () => {
		if (quickPick.selectedItems.length > 0) {
			formerSelectedKeys = new Set(quickPick.selectedItems.map(i => {
				if (i.isTags) return 'TAGS';
				if (i.isAll) return 'ALL';
				if (i.isPriority) return 'PRIORITY';
				if (i.isStatus) return 'STATUS';
				if (i.spec) return `SPEC:${i.spec.prefix}`;
				return i.label;
			}));
		}
		quickPick.selectedItems = [];
	};
	quickPick.onCancelBack = () => refresh();

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.onDidAccept(() => {
		const pick = quickPick.activeItems[0];
		if (pick) {
			if (pick.isCompletedType) { showCompletedPicker(context, quickPick); }
			else if (pick.isLogType) { showLogTypePicker(context, quickPick); }
			else if (pick.isTags) { showTagsListMode(context); }
			else if (pick.isPriority) { showPriorityListMode(context); }
			else if (pick.isStatus) { showStatusListMode(context); }
			else if (pick.isAll) {
				const title = `${pick.label} ${pick.description}`;
				showTypePicker({ name: "All", icon: EMO.all, prefix: "*" }, context, openPaths, true, null, null, title);
			}
			else if (pick.spec) {
				const title = `${pick.label} ${pick.description}`;
				showTypePicker(pick.spec, context, openPaths, false, null, null, title);
			}
			quickPick.hide();
		}
	});

	initBackHandler(quickPick, () => quickPick.hide());

	quickPick.show();
}

async function showPriorityListMode(context) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	setWtdContext(true);

	const inline = new Inline([
		{ label: "Priority List Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "F3", description: "Actions Menu" },
		{ label: "Enter", description: "View items by priority" },
		{ label: "F2/F4", description: "Open/Close selected" },
		{ label: "F12", description: "Return to Main Menu" }
	]);

	const quickPick = vscode.window.createQuickPick();
	updateActivePicker(quickPick);
	const initialTitle = "WTD: Priorities";
	const initialPlaceholder = "Filter and select a priority";
	let initialPrompt = "";
	let promptTimer = null;

	quickPick.title = initialTitle;
	quickPick.placeholder = initialPlaceholder;
	quickPick.ignoreFocusOut = true;

	quickPick.onDidChangeActive(items => {
		if (items.length > 0) {
			const focused = items[0];
			if (promptTimer) clearTimeout(promptTimer);

			const title = focused.description || initialTitle;
			const icon = focused.priority?.icon || EMO.priority;
			quickPick.title = title;
			quickPick.placeholder = "Filter a Type";

			const count = focused.priority?.count || 0;
			quickPick.prompt = `Show ${icon} ${count} items of ${title}`;

			promptTimer = setTimeout(() => {
				quickPick.title = initialTitle;
				quickPick.placeholder = initialPlaceholder;
				quickPick.prompt = initialPrompt;
			}, 6000);
		}
	});

	let formerSelectedLabels = new Set();
	const refresh = () => {
		const allFiles = getSpecFiles(noteDir);
		const appState = getAppState();
		const currentOpen = appState.openPaths;
		const currentPreview = appState.previewPaths;

		if (!quickPick.readyToGoBack && quickPick.selectedItems.length > 0) {
			formerSelectedLabels = new Set(quickPick.selectedItems.map(i => i.label));
		}

		const fileData = allFiles.map(f => {
			const info = parseFile(path.basename(f));
			const stats = getFileStats(f);
			return {
				f,
				info,
				stats,
				isOpen: currentOpen.has(f),
				isPreview: currentPreview.has(f)
			};
		});

		const prioStats = PRIORITIES.map(p => ({ ...p, count: 0, byType: {} }));
		fileData.forEach(d => {
			if (d.info) {
				const prio = PRIORITIES.find(p => d.stats.priority.includes(p.icon));
				if (prio) {
					const ps = prioStats.find(p => p.num === prio.num);
					if (ps) {
						ps.count++;
						if (!ps.byType[d.info.prefix]) ps.byType[d.info.prefix] = { total: 0, done: 0 };
						ps.byType[d.info.prefix].total++;
						if (d.stats.completed && !d.stats.isNA) ps.byType[d.info.prefix].done++;
					}
				}
			}
		});

		// Sort: Selected items to top
		if (!quickPick.readyToGoBack && formerSelectedLabels.size > 0) {
			prioStats.sort((a, b) => {
				const labelA = `${a.icon}${a.name.charAt(0).toUpperCase()}!`;
				const labelB = `${b.icon}${b.name.charAt(0).toUpperCase()}!`;
				const aSelected = formerSelectedLabels.has(labelA);
				const bSelected = formerSelectedLabels.has(labelB);
				if (aSelected && !bSelected) return -1;
				if (!aSelected && bSelected) return 1;
				return b.num - a.num;
			});
		} else {
			prioStats.sort((a, b) => b.num - a.num);
		}

		const items = [];
		prioStats.forEach(p => {
			const detailArr = [];
			Object.entries(p.byType).sort().forEach(([pref, s]) => {
				if (s.total > 0) {
					const spec = SPECS.find(sp => sp.prefix === pref);
					const icon = spec ? spec.icon : pref;
					let detailText = `${icon}${s.total}`;
					if (s.done > 0) detailText += `${EMO.done}${s.done}`;
					detailArr.push(detailText);
				}
			});

			items.push({ label: `${p.icon}${p.count}`, kind: vscode.QuickPickItemKind.Separator });

			const firstLetter = p.name.charAt(0).toUpperCase();
			const label = `${p.icon}${firstLetter}!`;
			items.push({
				label: label,
				description: p.name.charAt(0).toUpperCase() + p.name.slice(1),
				detail: detailArr.length > 0 ? DETAIL_SPACER + detailArr.join(' ') : "",
				priority: p,
				files: fileData.filter(d => d.stats.priority.includes(p.icon)).map(d => d.f)
			});
		});

		const prioWithCount = prioStats.filter(p => !['none', 'undetermined'].includes(p.name.toLowerCase())).reduce((acc, p) => acc + p.count, 0);
		const prioIcons = prioStats.filter(p => p.count > 0 && !['none', 'undetermined'].includes(p.name.toLowerCase())).map(p => `${p.icon}${p.count}`).join('');
		initialPrompt = `${prioWithCount}${prioIcons}`;
		quickPick.prompt = initialPrompt;

		const finalItems = inline.apply(items);
		const anyMatch = finalItems.some(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			if (i.isHelp) return false;
			if (i.alwaysShow) return false;
			const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
			if (!q) return true;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let lastIdx = -1;
			for (const c of q) {
				lastIdx = s.indexOf(c, lastIdx + 1);
				if (lastIdx === -1) return false;
			}
			return true;
		});

		if (!anyMatch) {
			quickPick.items = [
				...finalItems.filter(i => i.alwaysShow),
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			quickPick.items = finalItems;
		}

		if (!quickPick.readyToGoBack && formerSelectedLabels.size > 0) {
			quickPick.selectedItems = quickPick.items.filter(i => i.label && formerSelectedLabels.has(i.label));
		}

		let formerActive = (quickPick.activeItems && quickPick.activeItems.length > 0) ? quickPick.activeItems[0] : null;

		if (formerActive) {
			const stillThere = quickPick.items.find(i => i.label === formerActive.label && i.priority?.num === formerActive.priority?.num);
			if (stillThere) {
				quickPick.activeItems = [stillThere];
			}
		} else if (items.length > 0) {
			const firstReal = quickPick.items.find(i => i.kind !== vscode.QuickPickItemKind.Separator && !i.isHelp);
			if (firstReal) quickPick.activeItems = [firstReal];
		}
	};

	quickPick.onDidAccept(() => {
		const pick = quickPick.activeItems[0];
		if (pick && pick.files) {
			quickPick.hide();
			showTypePicker({ name: pick.description, prefix: "PRIO", icon: pick.priority.icon }, context, getOpenPaths(), true, null, pick.files, null, null, null, () => showPriorityListMode(context));
		}
	});

	quickPick.onPauseBack = () => {
		if (quickPick.selectedItems.length > 0) {
			formerSelectedLabels = new Set(quickPick.selectedItems.map(i => i.label));
		}
		quickPick.selectedItems = [];
	};
	quickPick.onCancelBack = () => refresh();

	initBackHandler(quickPick, () => {
		quickPick.hide();
		showMainMenu(context, { isPriority: true });
	});

	quickPick.showActions = (useVisible = false) => {
		refresh();
		new ActionsMenu('Priorities', quickPick, context).show(useVisible);
	};
	quickPick.onAction = async (action) => {
		const am = new ActionsMenu('Priorities', quickPick, context);
		await am.executeAction(action);
	};

	refresh();
	quickPick.refresh = refresh;
	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.show();
}

async function showStatusListMode(context) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	setWtdContext(true);

	const inline = new Inline([
		{ label: "Status List Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "F3", description: "Actions Menu" },
		{ label: "Enter", description: "View items by status" },
		{ label: "F2/F4", description: "Open/Close selected" },
		{ label: "F12", description: "Return to Main Menu" }
	]);

	const quickPick = vscode.window.createQuickPick();
	updateActivePicker(quickPick);
	const initialTitle = "WTD: Statuses";
	const initialPlaceholder = "Filter and select a status";
	let initialPrompt = "";
	let promptTimer = null;

	quickPick.title = initialTitle;
	quickPick.placeholder = initialPlaceholder;
	quickPick.ignoreFocusOut = true;

	quickPick.onDidChangeActive(items => {
		if (items.length > 0) {
			const focused = items[0];
			if (promptTimer) clearTimeout(promptTimer);

			const title = focused.description || initialTitle;
			const icon = focused.status?.icon || EMO.recent;
			quickPick.title = title;
			quickPick.placeholder = "Filter a Type";

			const count = focused.status?.count || 0;
			quickPick.prompt = `Show ${icon} ${count} items of ${title}`;

			promptTimer = setTimeout(() => {
				quickPick.title = initialTitle;
				quickPick.placeholder = initialPlaceholder;
				quickPick.prompt = initialPrompt;
			}, 6000);
		}
	});

	let formerSelectedLabels = new Set();
	const refresh = () => {
		const allFiles = getSpecFiles(noteDir);
		const appState = getAppState();
		const currentOpen = appState.openPaths;
		const currentPreview = appState.previewPaths;

		if (!quickPick.readyToGoBack && quickPick.selectedItems.length > 0) {
			formerSelectedLabels = new Set(quickPick.selectedItems.map(i => i.label));
		}

		const fileData = allFiles.map(f => {
			const info = parseFile(path.basename(f));
			const stats = getFileStats(f);
			return {
				f,
				info,
				stats,
				isOpen: currentOpen.has(f),
				isPreview: currentPreview.has(f)
			};
		});

		const statStats = STATUSES.map(s => ({ ...s, count: 0, byType: {} }));
		fileData.forEach(d => {
			if (d.info) {
				const stat = STATUSES.find(s => d.stats.status.includes(s.icon));
				if (stat) {
					const ss = statStats.find(s => s.name === stat.name);
					if (ss) {
						ss.count++;
						if (!ss.byType[d.info.prefix]) ss.byType[d.info.prefix] = { total: 0, done: 0 };
						ss.byType[d.info.prefix].total++;
						if (d.stats.completed && !d.stats.isNA) ss.byType[d.info.prefix].done++;
					}
				}
			}
		});

		// Sort: Selected items to top
		if (!quickPick.readyToGoBack && formerSelectedLabels.size > 0) {
			statStats.sort((a, b) => {
				const labelA = `${a.icon}${a.name.charAt(0).toUpperCase()}@`;
				const labelB = `${b.icon}${b.name.charAt(0).toUpperCase()}@`;
				const aSelected = formerSelectedLabels.has(labelA);
				const bSelected = formerSelectedLabels.has(labelB);
				if (aSelected && !bSelected) return -1;
				if (!aSelected && bSelected) return 1;
				return 0;
			});
		}

		const items = [];
		statStats.forEach(s => {
			const detailArr = [];
			Object.entries(s.byType).sort().forEach(([pref, st]) => {
				if (st.total > 0) {
					const spec = SPECS.find(sp => sp.prefix === pref);
					const icon = spec ? spec.icon : pref;
					let detailText = `${icon}${st.total}`;
					if (st.done > 0) detailText += `${EMO.done}${st.done}`;
					detailArr.push(detailText);
				}
			});

			items.push({ label: `${s.icon}${s.count}`, kind: vscode.QuickPickItemKind.Separator });

			const firstLetter = s.name.charAt(0).toUpperCase();
			const label = `${s.icon}${firstLetter}@`;
			items.push({
				label: label,
				description: s.name.charAt(0).toUpperCase() + s.name.slice(1),
				detail: detailArr.length > 0 ? DETAIL_SPACER + detailArr.join(' ') : "",
				status: s,
				files: fileData.filter(d => d.stats.status.includes(s.icon)).map(d => d.f)
			});
		});

		const statusWithCount = statStats.filter(p => !['none', 'undetermined'].includes(p.name.toLowerCase())).reduce((acc, p) => acc + p.count, 0);
		const statusIcons = statStats.filter(p => p.count > 0 && !['none', 'undetermined'].includes(p.name.toLowerCase())).map(p => `${p.icon}${p.count}`).join('');
		initialPrompt = `${statusWithCount}${statusIcons}`;
		quickPick.prompt = initialPrompt;

		const finalItems = inline.apply(items);
		const anyMatch = finalItems.some(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			if (i.isHelp) return false;
			if (i.alwaysShow) return false;
			const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
			if (!q) return true;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let lastIdx = -1;
			for (const c of q) {
				lastIdx = s.indexOf(c, lastIdx + 1);
				if (lastIdx === -1) return false;
			}
			return true;
		});

		if (!anyMatch) {
			quickPick.items = [
				...finalItems.filter(i => i.alwaysShow),
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			quickPick.items = finalItems;
		}

		if (!quickPick.readyToGoBack && formerSelectedLabels.size > 0) {
			quickPick.selectedItems = quickPick.items.filter(i => i.label && formerSelectedLabels.has(i.label));
		}

		let formerActive = (quickPick.activeItems && quickPick.activeItems.length > 0) ? quickPick.activeItems[0] : null;

		if (formerActive) {
			const stillThere = quickPick.items.find(i => i.label === formerActive.label && i.status?.name === formerActive.status?.name);
			if (stillThere) {
				quickPick.activeItems = [stillThere];
			}
		} else if (items.length > 0) {
			const firstReal = quickPick.items.find(i => i.kind !== vscode.QuickPickItemKind.Separator && !i.isHelp);
			if (firstReal) quickPick.activeItems = [firstReal];
		}
	};

	quickPick.onDidAccept(() => {
		const pick = quickPick.activeItems[0];
		if (pick && pick.files) {
			quickPick.hide();
			showTypePicker({ name: pick.description, prefix: "STAT", icon: pick.status.icon }, context, getOpenPaths(), true, null, pick.files, null, null, null, () => showStatusListMode(context));
		}
	});

	quickPick.onPauseBack = () => {
		if (quickPick.selectedItems.length > 0) {
			formerSelectedLabels = new Set(quickPick.selectedItems.map(i => i.label));
		}
		quickPick.selectedItems = [];
	};
	quickPick.onCancelBack = () => refresh();

	initBackHandler(quickPick, () => {
		quickPick.hide();
		showMainMenu(context, { isStatus: true });
	});

	quickPick.showActions = (useVisible = false) => {
		refresh();
		new ActionsMenu('Statuses', quickPick, context).show(useVisible);
	};
	quickPick.onAction = async (action) => {
		const am = new ActionsMenu('Statuses', quickPick, context);
		await am.executeAction(action);
	};

	refresh();
	quickPick.refresh = refresh;
	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.show();
}

async function showTypePicker(spec, context, openPaths, isAllMode, initialFocusInfo = null, overrideFiles = null, customTitle = null, activeTagId = null, customInline = null, customBackHandler = null) {
	const noteDir = getNoteDir();
	if (!noteDir) { return; }
	const availableTags = getTags();
	setWtdContext(true);

	const inline = customInline || new Inline([
		{ label: "Files List Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "F3", description: "Actions Menu" },
		{ label: "Enter", description: "Open / View Subitems" },
		{ label: "Insert", description: "Create Subitem" },
		{ label: "F2/F4", description: "Open/Close selected" },
		{ label: "F5/F11", description: "Set Priority/Status" },
		{ label: "F9", description: "Toggle Multi-select" }
	]);

	let multiSelect = false;
	let activeItem = null;
	let lastAction = null;
	let lastItemPath = null;
	const initialTitle = customTitle || (spec && spec.name && spec.prefix && !isAllMode ? `${spec.icon || ''}${spec.prefix} ${spec.name}` : "Items");
	const initialPlaceholder = `Filter ${spec.name}`;
	let initialPrompt = (spec && spec.separator) ? spec.separator : "";
	let promptTimer = null;

	const quickPick = vscode.window.createQuickPick();
	quickPick.title = initialTitle;
	quickPick.placeholder = initialPlaceholder;
	quickPick.prompt = initialPrompt;
	quickPick.activeTagId = activeTagId; // Store it for command access
	updateActivePicker(quickPick);
	quickPick.ignoreFocusOut = true;

	quickPick.onDidChangeActive(items => {
		if (items.length > 0) {
			const focused = items[0];
			if (promptTimer) clearTimeout(promptTimer);

			const title = focused.typeTitle || initialTitle;
			const icon = focused.typeIcon || spec.icon;
			quickPick.title = title;
			quickPick.placeholder = "Filter a Type";

			const count = quickPick.items.filter(i => i.isFile).length;
			quickPick.prompt = `Show ${icon} ${count} items of ${title}`;

			promptTimer = setTimeout(() => {
				quickPick.title = initialTitle;
				quickPick.placeholder = initialPlaceholder;
				quickPick.prompt = initialPrompt;
			}, 6000);
		}
	});

	let isRefreshing = false;
	let isPreservingFocus = false;
	let formerSelectedPaths = new Set();

	// Actions for Files Menu (F3)
	quickPick.showActions = (useVisible = false) => {
		refresh();
		new ActionsMenu(spec.prefix === 'TAG' ? 'TagItems' : 'Items', quickPick, context, { spec, isAllMode }).show(useVisible);
	};

	quickPick.onAction = async (action) => {
		const am = new ActionsMenu(spec.prefix === 'TAG' ? 'TagItems' : 'Items', quickPick, context, { spec, isAllMode });
		await am.executeAction(action);
	};

	// Help for Files Menu (F1)
	quickPick.showHelp = () => inline.toggle(quickPick);

	quickPick.updateState = (activeItems, toggle) => {
		if (toggle) {
			const wasOn = multiSelect;
			multiSelect = !multiSelect;
			if (!wasOn && multiSelect && activeItems && activeItems.length > 0) {
				activeItems.forEach(i => {
					if (i.fullPath) formerSelectedPaths.add(i.fullPath);
					else if (i.val) formerSelectedPaths.add(i.val);
				});
			}
		}
		refresh();
	};

	quickPick.onPauseBack = () => {
		if (quickPick.selectedItems.length > 0) {
			formerSelectedPaths = new Set(quickPick.selectedItems.map(i => i.fullPath || i.val));
		}
		quickPick.selectedItems = [];
	};
	quickPick.onCancelBack = () => refresh();

	const refresh = (focusFirst = false, itemToPreserve = null) => {
		if (isRefreshing) return;
		isRefreshing = true;
		try {
			const appState = getAppState();

			if (!quickPick.readyToGoBack && quickPick.selectedItems.length > 0) {
				formerSelectedPaths = new Set(quickPick.selectedItems.map(i => i.fullPath || i.val));
			}
			let allFiles = overrideFiles || getSpecFiles(noteDir);
			if (activeTagId && overrideFiles) {
				allFiles = getSpecFiles(noteDir).filter(f => getFileStats(f).tags.includes(activeTagId));
			}
			const items = [];

			const currentActive = itemToPreserve || (quickPick.activeItems.length ? quickPick.activeItems[0] : activeItem);

			// Filter files
			let typeFiles = allFiles.filter(f => {
				const info = parseFile(path.basename(f));
				if (!info || (!isAllMode && info.prefix !== spec.prefix)) return false;
				if (overrideFiles) return true;
				if (isAllMode) return info.hierarchy.length === 1;

				// Type Mode: show if it's a "Type Root" (top-level OR parent is different type)
				if (info.hierarchy.length === 1) return true;
				const parentPrefix = info.hierarchy[1].split('-')[0];
				return parentPrefix !== spec.prefix;
			}).map(f => {
				const mdFile = new MdFile(f);
				return {
					path: f,
					info: mdFile.info,
					stats: mdFile.stats,
					detail: mdFile.renderGauge(allFiles, appState),
					childCount: mdFile.getChildren(allFiles).length,
					mdFile
				};
			});

			// Sort: Selected items to top, then by mtime
			if (!quickPick.readyToGoBack && formerSelectedPaths.size > 0) {
				typeFiles.sort((a, b) => {
					const aSelected = formerSelectedPaths.has(a.path);
					const bSelected = formerSelectedPaths.has(b.path);
					if (aSelected && !bSelected) return -1;
					if (!aSelected && bSelected) return 1;
					return b.stats.mtime - a.stats.mtime;
				});
			} else {
				typeFiles.sort((a, b) => b.stats.mtime - a.stats.mtime);
			}

			// Logic for Create
			const userInput = quickPick.value.trim();
			const collision = userInput && typeFiles.find(f => { return f.info.slug === slugify(userInput); });
			if (!collision && userInput && !isAllMode) {
				const typeGlobalCount = allFiles.filter(f => {
					const info = parseFile(path.basename(f));
					return info && info.prefix === spec.prefix;
				}).length;
				items.push({ label: `${EMO.action}Action`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
				items.push({
					label: `$(plus) "${userInput}"`,
					description: `add new ${spec.name}${spec.icon}${typeGlobalCount} in ${spec.icon}${spec.name}`,
					detail: `${spec.prefix}${spec.icon}${typeGlobalCount}`,
					isNewAction: true,
					alwaysShow: true,
					val: userInput
				});
			}

			typeFiles.forEach(f => {
				const itemStatIcon = STATUSES.find(s => f.stats.status && f.stats.status.includes(s.icon))?.icon || EMO.status_undetermined;
				const itemPrioIcon = PRIORITIES.find(p => f.stats.priority && f.stats.priority.includes(p.icon))?.icon || EMO.priority_undetermined;
				const currentSep = `${f.info.spec.name}${f.info.spec.icon} ${EMO.status}:${itemPrioIcon} ${EMO.action}:${itemStatIcon}`;
				items.push({ label: currentSep, kind: vscode.QuickPickItemKind.Separator });

				let complIcon = EMO.todo;
				if (f.stats.isNA) complIcon = EMO.na;
				else if (f.stats.completed) complIcon = EMO.done;

				const openIcon = getFileOpenIcon(f.path, appState);

				items.push({
					label: `${complIcon}${openIcon} ${f.stats.yaml.title || f.info.slug || f.info.idPath}`,
					description: f.stats.yaml.description || "",
					detail: f.mdFile.renderDetail(allFiles, appState, availableTags),
					fullPath: f.path,
					info: f.info,
					isFile: true,
					isCompleted: f.stats.completed,
					childCount: f.childCount,
					mdFile: f.mdFile
				});
			});

			quickPick.canSelectMany = multiSelect;
			const finalItems = inline.apply(items);
			const anyMatch = finalItems.some(i => {
				if (i.kind === vscode.QuickPickItemKind.Separator) return false;
				if (i.isHelp) return false;
				if (i.alwaysShow) return false;
				const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
				if (!q) return true;
				const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
				let lastIdx = -1;
				for (const c of q) {
					lastIdx = s.indexOf(c, lastIdx + 1);
					if (lastIdx === -1) return false;
				}
				return true;
			});

			if (!anyMatch) {
				quickPick.items = [
					...finalItems.filter(i => i.alwaysShow),
					{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
					{ label: "", description: "No Items were found", detail: !isAllMode ? "Try Again or Enter a New Item" : "Try Again", alwaysShow: true }
				];
			} else {
				quickPick.items = finalItems;
			}

			if (!quickPick.readyToGoBack && formerSelectedPaths.size > 0) {
				quickPick.selectedItems = quickPick.items.filter(i => (i.fullPath && formerSelectedPaths.has(i.fullPath)) || (i.val && formerSelectedPaths.has(i.val)));
			}


			if (initialFocusInfo) {
				const focusItem = quickPick.items.find(i => i.isFile && i.info.fullName === initialFocusInfo.fullName);
				if (focusItem) {
					quickPick.activeItems = [focusItem];
					initialFocusInfo = null; // Clear after use
					activeItem = focusItem;
					return;
				}
			}

			if (currentActive) {
				const stillThere = quickPick.items.find(i => {
					if (i.isFile && currentActive.isFile) return i.fullPath === currentActive.fullPath;
					if (i.isNewAction && currentActive.isNewAction) return i.val === currentActive.val;
					return false;
				});
				if (stillThere) {
					isPreservingFocus = true;
					quickPick.activeItems = [stillThere];
					activeItem = stillThere;
					setTimeout(() => { isPreservingFocus = false; }, 10);
				} else if (focusFirst && !currentActive && quickPick.items.length > 0) {
					isPreservingFocus = true;
					const firstReal = quickPick.items.find(i => i.kind !== vscode.QuickPickItemKind.Separator && !i.isHelp);
					quickPick.activeItems = [firstReal || quickPick.items[0]];
					activeItem = firstReal || quickPick.items[0];
					setTimeout(() => { isPreservingFocus = false; }, 10);
				}
			} else if (focusFirst && quickPick.items.length > 0) {
				isPreservingFocus = true;
				const firstReal = quickPick.items.find(i => i.kind !== vscode.QuickPickItemKind.Separator && !i.isHelp);
				quickPick.activeItems = [firstReal || quickPick.items[0]];
				activeItem = firstReal || quickPick.items[0];
				setTimeout(() => { isPreservingFocus = false; }, 10);
			}
		} finally {
			isRefreshing = false;
		}
	};

	quickPick.refresh = refresh;


	quickPick.onDidChangeValue(() => { refresh(); });
	quickPick.onDidChangeActive(active => {
		if (isRefreshing || isPreservingFocus) return;
		const item = active[0];
		if (!item) return;

		const getItemKey = (i) => i.isFile ? i.fullPath : i.label;
		if (activeItem && getItemKey(item) === getItemKey(activeItem)) return;

		activeItem = item;
	});

	quickPick.onDidAccept(async () => {
		const query = quickPick.value.trim();
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems;

		if (selected.length === 0) {
			if (query === '') {
				quickPick.goBack(); // Rule 1: Enter, none, query='', not sub -> go back
			} else if (!isAllMode) {
				const newFile = await showCreationWizard(spec, query, null, context);
				if (!newFile) {
					reFocus(quickPick, refresh);
					return;
				}
				quickPick.value = ''; // Rule 3: clear query
				reFocus(quickPick, () => refresh(false, { isFile: true, fullPath: newFile.fullPath })); // Rule 3: repaint, select new, keep focus
			}
			return;
		}

		if (selected.length === 1 && selected[0].isFile) {
			// Rule 5, 7: Enter on one selected file -> child list
			const active = selected[0];
			quickPick.hide();
			showSubitemNamePicker(null, active.info, context, getOpenPaths());
			return;
		}

		if (selected[0].isNewAction) {
			const newFile = await showCreationWizard(spec, selected[0].val, null, context);
			if (!newFile) {
				reFocus(quickPick, refresh);
				return;
			}
			quickPick.value = '';
			reFocus(quickPick, () => refresh(false, { isFile: true, fullPath: newFile.fullPath }));
			return;
		}

		for (const item of selected) {
			if (!item.isFile) { continue; }
			vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(item.fullPath)), { preserveFocus: true });
		}
		vscode.window.setStatusBarMessage(`WTD: Opened ${selected.length} items`, 4000);
		updateActivePicker(quickPick);
		reFocus(quickPick, refresh);
	});

	initBackHandler(quickPick, () => {
		if (customBackHandler) {
			quickPick.hide();
			customBackHandler();
			return;
		}
		quickPick.hide();
		showMainMenu(context, spec);
	});

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});

	refresh(true);
	quickPick.show();
}

async function showSubitemTypePicker(parentInfo, context, openPaths, initialQuery = '', nameToCreate = null) {
	setWtdContext(true);
	const noteDir = getNoteDir();
	const allFiles = getSpecFiles(noteDir);
	const availableTags = getTags();

	const inline = new Inline([
		{ label: "Subitem Type Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "Enter", description: "Select Type for New Subitem" },
		{ label: "ctrl+backspace", description: "Go back to parent file list" }
	]);

	const quickPick = vscode.window.createQuickPick();
	updateActivePicker(quickPick);
	quickPick.ignoreFocusOut = true;
	quickPick.placeholder = nameToCreate ? `Select Type for Subitem: "${nameToCreate}"` : `WTD: Choose Subitem Type for "${parentInfo.slug || parentInfo.idPath}"`;
	quickPick.value = initialQuery;

	const refresh = () => {
		const items = [];
		const currentOpen = getOpenPaths();

		const typeTagUsages = {};
		availableTags.forEach(t => {
			Object.entries(t.usage.byType).forEach(([p, count]) => {
				typeTagUsages[p] = (typeTagUsages[p] || 0) + count;
			});
		});

		const typeCounts = {};
		const typeDetailInfo = {}; // prefix -> { done, todo, na, t, tp, p, pm, m, mt, tpm, statuses: {} }
		const appState = getAppState();

		allFiles.forEach(f => {
			const info = parseFile(path.basename(f));
			if (!info) return;
			const prefix = info.prefix;
			typeCounts[prefix] = (typeCounts[prefix] || 0) + 1;

			if (!typeDetailInfo[prefix]) {
				typeDetailInfo[prefix] = { done: 0, todo: 0, na: 0, t: 0, tp: 0, p: 0, pm: 0, m: 0, mt: 0, tpm: 0, statuses: {} };
			}
			const st = typeDetailInfo[prefix];
			const fs = getFileStats(f);
			if (fs.isNA) st.na++;
			else if (fs.completed) st.done++;
			else st.todo++;

			const icon = getFileOpenIcon(f, appState);
			if (icon === EMO.t) st.t++;
			else if (icon === EMO.tp) st.tp++;
			else if (icon === EMO.p) st.p++;
			else if (icon === EMO.pm) st.pm++;
			else if (icon === EMO.m) st.m++;
			else if (icon === EMO.mt) st.mt++;
			else if (icon === EMO.tpm) st.tpm++;

			const status = STATUSES.find(s => fs.status && fs.status.includes(s.icon));
			if (status) {
				st.statuses[status.name] = (st.statuses[status.name] || 0) + 1;
			}
		});

		items.push({ label: "Parent Item", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
		const parentPath = allFiles.find(f => path.basename(f) === parentInfo.fullName);
		const parentMdFile = parentPath ? new MdFile(parentPath) : null;
		items.push({
			label: EMO.cursor + CLEAR_SPACER,
			description: `${EMO.sparkle} ${parentInfo.prefix} ${parentInfo.slug || parentInfo.idPath}`,
			detail: parentMdFile ? parentMdFile.renderDetail(allFiles, appState, availableTags) : "",
			isParent: true,
			alwaysShow: true
		});

		// Recents
		let recents = context.globalState.get('wtdRecentSubitemTypes', []);
		if (recents.length > 0) {
			items.push({ label: "Recent Types", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
			recents.forEach(prefix => {
				const s = SPECS.find(sp => sp.prefix === prefix);
				if (s) {
					const count = typeCounts[s.prefix] || 0;
					const tagUsages = typeTagUsages[s.prefix] || 0;
					const st = typeDetailInfo[s.prefix] || { done: 0, todo: 0, na: 0, t: 0, tp: 0, p: 0, pm: 0, m: 0, mt: 0, tpm: 0, statuses: {} };

					const complDetail = [
						st.todo > 0 ? `T${EMO.todo}${st.todo}` : '',
						st.done > 0 ? `D${EMO.done}${st.done}` : '',
						st.na > 0 ? `N${EMO.na}${st.na}` : ''
					].filter(x => x).join(' ');

					const statusDetail = STATUSES.map(stat => {
						const c = st.statuses[stat.name] || 0;
						return c > 0 ? `${stat.name.charAt(0).toUpperCase()}${stat.icon}${c}` : '';
					}).filter(x => x).join(' ');

					const itemDetail = (complDetail + ' ' + statusDetail).trim();

					items.push({
						label: `${s.icon}${s.prefix}`,
						description: s.name,
						detail: itemDetail ? DETAIL_SPACER + itemDetail : "",
						spec: s,
						alwaysShow: true
					});
				}
			});
		}

		items.push({ label: "Available Types", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
		SPECS.forEach(s => {
			const count = typeCounts[s.prefix] || 0;
			const tagUsages = typeTagUsages[s.prefix] || 0;
			const st = typeDetailInfo[s.prefix] || { done: 0, todo: 0, na: 0, t: 0, tp: 0, p: 0, pm: 0, m: 0, mt: 0, tpm: 0, statuses: {} };

			let openStr = "";
			if (st.t > 0) openStr += ` ${EMO.t}${st.t}`;
			if (st.p > 0) openStr += ` ${EMO.p}${st.p}`;
			if (st.m > 0) openStr += ` ${EMO.m}${st.m}`;
			if (st.tp > 0) openStr += ` ${EMO.tp}${st.tp}`;
			if (st.pm > 0) openStr += ` ${EMO.pm}${st.pm}`;
			if (st.mt > 0) openStr += ` ${EMO.mt}${st.mt}`;
			if (st.tpm > 0) openStr += ` ${EMO.tpm}${st.tpm}`;

			const sepLabel = `${s.icon}${count} ${EMO.tag}${tagUsages} ${EMO.todo}${st.todo} ${EMO.done}${st.done} ${EMO.na}${st.na}${openStr}`;
			items.push({ label: sepLabel, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });

			const complDetail = [
				st.todo > 0 ? `T${EMO.todo}${st.todo}` : '',
				st.done > 0 ? `D${EMO.done}${st.done}` : '',
				st.na > 0 ? `N${EMO.na}${st.na}` : ''
			].filter(x => x).join(' ');

			const statusDetail = STATUSES.map(stat => {
				const c = st.statuses[stat.name] || 0;
				return c > 0 ? `${stat.name.charAt(0).toUpperCase()}${stat.icon}${c}` : '';
			}).filter(x => x).join(' ');

			const itemDetail = (complDetail + ' ' + statusDetail).trim();

			items.push({
				label: `${s.icon}${s.prefix}`,
				description: s.name,
				detail: itemDetail ? DETAIL_SPACER + itemDetail : "",
				spec: s
			});
		});
		const finalItems = inline.apply(items);
		const anyMatch = finalItems.some(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			if (i.isHelp) return false;
			if (i.alwaysShow) return false;
			const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
			if (!q) return true;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let lastIdx = -1;
			for (const c of q) {
				lastIdx = s.indexOf(c, lastIdx + 1);
				if (lastIdx === -1) return false;
			}
			return true;
		});

		if (!anyMatch) {
			quickPick.items = [
				...finalItems.filter(i => i.alwaysShow),
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			quickPick.items = finalItems;
		}
	};

	quickPick.showHelp = () => inline.toggle(quickPick);
	quickPick.refresh = refresh;
	refresh();

	initBackHandler(quickPick, () => {
		quickPick.hide();
		showTypePicker(parentInfo.spec || SPECS[0], context, openPaths, false, parentInfo);
	});

	quickPick.onDidAccept(async () => {
		const pick = quickPick.activeItems[0];
		if (pick) {
			if (pick.isParent) {
				quickPick.goBack();
			} else if (pick.spec) {
				// Update recents
				let recents = context.globalState.get('wtdRecentSubitemTypes', []);
				recents = [pick.spec.prefix, ...recents.filter(p => p !== pick.spec.prefix)].slice(0, 4);
				context.globalState.update('wtdRecentSubitemTypes', recents);

				quickPick.hide();
				if (nameToCreate) {
					const res = await showCreationWizard(pick.spec, nameToCreate, parentInfo, context);
					if (!res) {
						reFocus(quickPick, refresh);
						return;
					}
					showSubitemNamePicker(null, parentInfo, context, openPaths, '', res);
				} else {
					showSubitemNamePicker(pick.spec, parentInfo, context, openPaths);
				}
			}
		}
	});

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});

	quickPick.refresh = refresh;
	quickPick.show();
}

async function showSubitemNamePicker(spec, parentInfo, context, openPaths, initialQuery = '', initialFocusItem = null) {
	setWtdContext(true);
	const noteDir = getNoteDir();
	let lastAction = null;
	let lastItemPath = null;
	let focusOnNextRefresh = initialFocusItem;

	const inline = new Inline([
		{ label: "Subitems Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "F3", description: "Actions Menu" },
		{ label: "Enter", description: "Go deeper / Open" },
		{ label: "Insert", description: "Create new subitem here" },
		{ label: "F2/F4", description: "Open/Close subitem" },
		{ label: "F5/F11", description: "Set Priority/Status" },
		{ label: "F9", description: "Toggle Multi-select" },
		{ label: "Backspace", description: "Go back to parent" }
	]);

	let multiSelect = false;
	let formerSelectedPaths = new Set();
	const quickPick = vscode.window.createQuickPick();

	quickPick.placeholder = "Start typing to create a new child";
	quickPick.value = initialQuery;
	updateActivePicker(quickPick);
	quickPick.ignoreFocusOut = true;

	const refresh = (itemToPreserve = null) => {
		const allFiles = getSpecFiles(noteDir);
		const availableTags = getTags();
		const items = [];
		const appState = getAppState();

		let formerActive = itemToPreserve || quickPick.activeItems[0];
		const userInput = quickPick.value.trim();
		if (!quickPick.readyToGoBack && quickPick.selectedItems.length > 0) {
			formerSelectedPaths = new Set(quickPick.selectedItems.map(i => i.fullPath));
		}

		const typeGlobalCounts = {};
		allFiles.forEach(f => {
			const info = parseFile(path.basename(f));
			if (info) typeGlobalCounts[info.prefix] = (typeGlobalCounts[info.prefix] || 0) + 1;
		});

		const parentPath = allFiles.find(f => path.basename(f) === parentInfo.fullName);
		const parentMdFile = parentPath ? new MdFile(parentPath) : null;

		if (parentMdFile) {
			const parentSpec = parentInfo.spec || SPECS.find(s => s.prefix === parentInfo.prefix);
			const parentTypeName = parentSpec ? parentSpec.name : parentInfo.prefix;
			const parentTypeIcon = parentSpec ? parentSpec.icon : '';

			let complIcon = EMO.todo;
			if (parentMdFile.stats.isNA) complIcon = EMO.na;
			else if (parentMdFile.stats.completed) complIcon = EMO.done;

			const openIcon = getFileOpenIcon(parentPath, appState);
			const prioIcon = PRIORITIES.find(p => parentMdFile.stats.priority && parentMdFile.stats.priority.includes(p.icon))?.icon || EMO.priority_undetermined;
			const statIcon = STATUSES.find(s => parentMdFile.stats.status && parentMdFile.stats.status.includes(s.icon))?.icon || EMO.status_undetermined;
			const tagIcons = parentMdFile.renderTags(availableTags);

			quickPick.title = `SubItems: ${parentTypeName}${parentTypeIcon} ${complIcon}${openIcon} ${prioIcon} ${statIcon}${parentMdFile.title} ${tagIcons}`;
		}

		if (userInput) {
			items.push({ label: `${EMO.action}Action`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });

			const parentSpec = parentInfo.spec || SPECS.find(s => s.prefix === parentInfo.prefix);
			const parentTypeStr = parentSpec ? `${parentSpec.icon}${parentSpec.name}` : parentInfo.prefix;

			let actualSpec = spec;
			let actualName = userInput;
			const m = userInput.match(/^([A-Z])\s+(.*)$/);
			if (m) {
				const foundSpec = SPECS.find(s => s.prefix === m[1]);
				if (foundSpec) {
					actualSpec = foundSpec;
					actualName = m[2];
				}
			}

			if (actualSpec) {
				const count = typeGlobalCounts[actualSpec.prefix] || 0;
				items.push({
					label: `$(plus) "${actualName}"`,
					description: `add new ${actualSpec.name}${actualSpec.icon}${count} in ${parentTypeStr}`,
					detail: `${actualSpec.prefix}${actualSpec.icon}${count}`,
					isCreateAction: true,
					val: userInput,
					alwaysShow: true
				});
			} else {
				const childCounts = {};
				const childrenPaths = parentMdFile ? parentMdFile.getChildren(allFiles) : [];
				childrenPaths.forEach(cp => {
					const ci = parseFile(path.basename(cp));
					if (ci) childCounts[ci.prefix] = (childCounts[ci.prefix] || 0) + 1;
				});
				const typeDistribution = SPECS.map(s => {
					const c = childCounts[s.prefix];
					return c ? `${s.icon}${c}` : '';
				}).filter(x => x).join(' ');

				const detailDistribution = SPECS.map(s => {
					const c = childCounts[s.prefix];
					const useCount = typeGlobalCounts[s.prefix] || 0;
					return c ? `${s.prefix}${s.icon}${useCount} ` : '';
				}).filter(x => x).join('');

				items.push({
					label: `$(plus) "${userInput}"`,
					description: `add new item ${typeDistribution ? 'with types ' + typeDistribution : ''} in ${parentTypeStr}`,
					detail: detailDistribution.trim(),
					isCreateAction: true,
					val: userInput,
					alwaysShow: true
				});
			}
		}

		const parentDetail = parentMdFile ? parentMdFile.renderDetail(allFiles, appState, availableTags) : "";
		items.push({ label: `${EMO.sparkle} ${parentInfo.prefix} ${parentInfo.slug || parentInfo.idPath} ${parentDetail}`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });

		const children = parentMdFile ? parentMdFile.getChildren(allFiles).map(f => {
			const mdFile = new MdFile(f);
			return {
				path: f,
				info: mdFile.info,
				stats: mdFile.stats,
				detail: mdFile.renderDetail(allFiles, appState, availableTags),
				childCount: mdFile.getChildren(allFiles).length,
				mdFile
			};
		}).sort((a, b) => {
			if (!quickPick.readyToGoBack && formerSelectedPaths.size > 0) {
				const aSelected = formerSelectedPaths.has(a.path);
				const bSelected = formerSelectedPaths.has(b.path);
				if (aSelected && !bSelected) return -1;
				if (!aSelected && bSelected) return 1;
			}
			return b.stats.mtime - a.stats.mtime;
		}) : [];

		const typeChildren = spec ? children.filter(c => c.info.prefix === spec.prefix) : [];
		const otherChildren = spec ? children.filter(c => c.info.prefix !== spec.prefix) : children;

		if (typeChildren.length > 0) {
			typeChildren.forEach(c => {
				const itemStatIcon = STATUSES.find(s => c.stats.status && c.stats.status.includes(s.icon))?.icon || EMO.status_undetermined;
				const itemPrioIcon = PRIORITIES.find(p => c.stats.priority && c.stats.priority.includes(p.icon))?.icon || EMO.priority_undetermined;
				const currentSep = `${spec ? spec.name : c.info.spec.name}${spec ? spec.icon : c.info.spec.icon} ${EMO.status}:${itemPrioIcon} ${EMO.action}:${itemStatIcon}`;
				items.push({ label: currentSep, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });

				let complIcon = EMO.todo;
				if (c.stats.isNA) complIcon = EMO.na;
				else if (c.stats.completed) complIcon = EMO.done;

				const openIcon = getFileOpenIcon(c.path, appState);

				const label = `${complIcon}${openIcon} ${c.stats.yaml.title || c.info.slug || c.info.idPath}`;
				items.push({
					label,
					description: c.stats.yaml.description || "",
					detail: c.detail,
					fullPath: c.path,
					isFile: true,
					info: c.info,
					mdFile: c.mdFile,
					childCount: c.childCount
				});
			});
		}

		if (otherChildren.length > 0) {
			const grouped = {};
			otherChildren.forEach(c => {
				if (!grouped[c.info.prefix]) grouped[c.info.prefix] = [];
				grouped[c.info.prefix].push(c);
			});

			Object.keys(grouped).forEach(prefix => {
				const cSpec = SPECS.find(s => s.prefix === prefix) || { icon: prefix, name: prefix };
				items.push({ label: `${cSpec.name}${cSpec.icon}`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
				grouped[prefix].forEach(c => {
					let complIcon = EMO.todo;
					if (c.stats.isNA) complIcon = EMO.na;
					else if (c.stats.completed) complIcon = EMO.done;

					const openIcon = getFileOpenIcon(c.path, appState);

					const label = `${complIcon}${openIcon} ${c.stats.yaml.title || c.info.slug || c.info.idPath}`;
					items.push({
						label,
						description: c.stats.yaml.description || "",
						detail: c.detail,
						fullPath: c.path,
						isFile: true,
						info: c.info,
						mdFile: c.mdFile,
						childCount: c.childCount
					});
				});
			});
		}

		quickPick.canSelectMany = multiSelect;
		const finalItems = inline.apply(items);
		const anyMatch = finalItems.some(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			if (i.isHelp) return false;
			if (i.alwaysShow) return false;
			const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
			if (!q) return true;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let lastIdx = -1;
			for (const c of q) {
				lastIdx = s.indexOf(c, lastIdx + 1);
				if (lastIdx === -1) return false;
			}
			return true;
		});

		if (!anyMatch) {
			quickPick.items = [
				...finalItems.filter(i => i.alwaysShow),
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again or Enter a New Item", alwaysShow: true }
			];
		} else {
			quickPick.items = finalItems;
		}

		if (!quickPick.readyToGoBack && formerSelectedPaths.size > 0) {
			quickPick.selectedItems = quickPick.items.filter(i => i.fullPath && formerSelectedPaths.has(i.fullPath));
		}

		if (focusOnNextRefresh) {
			const found = quickPick.items.find(i => i.isFile && i.info.fullName === focusOnNextRefresh.fullName);
			if (found) {
				quickPick.activeItems = [found];
				formerActive = found;
				focusOnNextRefresh = null;
			}
		}

		if (!formerActive && quickPick.items.length > 0) {
			const firstReal = quickPick.items.find(i => i.kind !== vscode.QuickPickItemKind.Separator && !i.isHelp);
			formerActive = firstReal || quickPick.items[0];
		}

		if (formerActive) {
			const stillThere = quickPick.items.find(i => {
				if (i.isFile && formerActive.isFile) return i.fullPath === formerActive.fullPath;
				if (i.isParent && formerActive.isParent) return true;
				return false;
			});
			if (stillThere) quickPick.activeItems = [stillThere];
		}
	};
	quickPick.onPauseBack = () => {
		if (quickPick.selectedItems.length > 0) {
			formerSelectedPaths = new Set(quickPick.selectedItems.map(i => i.fullPath));
		}
		quickPick.selectedItems = [];
	};
	quickPick.onCancelBack = () => refresh();

	quickPick.refresh = refresh;

	quickPick.onDidChangeActive(active => {
		const item = active[0];
		activeItem = item;
	});

	const performBatchAction = async (action) => {
		const am = new ActionsMenu('SubItems', quickPick, context, { spec, parentInfo });
		await am.executeAction(action);
	};

	initBackHandler(quickPick, () => {
		quickPick.hide();
		if (!spec) {
			const pInfo = getParentInfo(parentInfo, getSpecFiles(getNoteDir()));
			if (pInfo) {
				showSubitemNamePicker(null, pInfo, context, getOpenPaths(), '', parentInfo);
			} else {
				showTypePicker(parentInfo.spec || SPECS[0], context, getOpenPaths(), false, parentInfo);
			}
		} else {
			showSubitemTypePicker(parentInfo, context, getOpenPaths());
		}
	});
	quickPick.onAction = performBatchAction;

	// Actions for Subitem Menu (F3)
	quickPick.showActions = (useVisible = false) => {
		refresh();
		new ActionsMenu('SubItems', quickPick, context, { spec, parentInfo }).show(useVisible);
	};

	// Help for Files Menu (F1)
	quickPick.showHelp = () => inline.toggle(quickPick);

	quickPick.updateState = (m, toggle) => {
		if (toggle) { multiSelect = !multiSelect; }
		refresh();
	};

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.onDidChangeValue(() => refresh());
	quickPick.onDidAccept(async () => {
		const query = quickPick.value.trim();
		const selected = quickPick.activeItems[0];

		if (!selected) {
			if (query === '') {
				quickPick.hide();
				showTypePicker(parentInfo.spec || SPECS[0], context, openPaths, false, parentInfo); // Rule 2: Enter, none, query='', sub -> go up
			} else {
				let actualSpec = spec;
				let actualQuery = query;
				const m = actualQuery.match(/^([A-Z])\s+(.*)$/);
				if (m) {
					const foundSpec = SPECS.find(s => s.prefix === m[1]);
					if (foundSpec) {
						actualSpec = foundSpec;
						actualQuery = m[2];
					}
				}

				if (!actualSpec) {
					quickPick.hide();
					showSubitemTypePicker(parentInfo, context, openPaths, "", actualQuery);
					return;
				}
				const newFile = await showCreationWizard(actualSpec, actualQuery, parentInfo, context);
				if (!newFile) return;
				quickPick.value = ''; // Rule 4: clear query
				reFocus(quickPick, () => refresh({ isFile: true, fullPath: newFile.fullPath })); // Rule 4: repaint, select new item
			}
			return;
		}

		if (selected.isCreateAction) {
			let actualSpec = spec;
			let actualQuery = selected.val;
			const m = actualQuery.match(/^([A-Z])\s+(.*)$/);
			if (m) {
				const foundSpec = SPECS.find(s => s.prefix === m[1]);
				if (foundSpec) {
					actualSpec = foundSpec;
					actualQuery = m[2];
				}
			}

			if (!actualSpec) {
				quickPick.hide();
				showSubitemTypePicker(parentInfo, context, openPaths, "", actualQuery);
				return;
			}

			const newFile = await showCreationWizard(actualSpec, actualQuery, parentInfo, context);
			if (!newFile) return;
			quickPick.value = '';
			reFocus(quickPick, () => refresh({ isFile: true, fullPath: newFile.fullPath }));
			return;
		}

		if (selected.isFile) {
			// Rule 6, 8: Enter on selected file -> go deeper
			quickPick.hide();
			showSubitemNamePicker(null, selected.info, context, getOpenPaths());
		}
	});

	refresh();
	quickPick.show();
}

// ==========================
// FILE OPERATIONS
// ==========================

function toggleStatus(fp, status) {
	let content = fs.readFileSync(fp, 'utf8');
	const stats = getFileStats(fp);
	const info = parseFile(path.basename(fp));
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	let newVal = null;
	if (status) { // Mark Done
		if (stats.completed) newVal = 'n/a';
		else if (stats.isNA) newVal = now;
		else newVal = now;
	} else { // Mark Todo
		if (stats.isNA) newVal = '';
		else if (!stats.completed && !stats.isNA) newVal = 'n/a';
		else newVal = '';
	}

	content = Yaml.updateField(content, 'completed', newVal);
	fs.writeFileSync(fp, content, 'utf8');
	const label = newVal === 'n/a' ? 'N/A' : (newVal ? 'Done' : 'Todo');
	writeRuntimeLogEntry('dailylog', [`- toggleStatus: ${path.basename(fp)} => ${label}`]);
	writeRuntimeLogEntry('weeklylog', [`- toggleStatus: ${path.basename(fp)} => ${label}`]);
	writeRuntimeLogEntry('monthlylog', [`- toggleStatus: ${path.basename(fp)} => ${label}`]);
	writeRuntimeLogEntry('quarterlylog', [`- toggleStatus: ${path.basename(fp)} => ${label}`]);
	writeRuntimeLogEntry('yearlylog', [`- toggleStatus: ${path.basename(fp)} => ${label}`]);
	writeRuntimeLogEntry('buglog', [`- action: toggleStatus`, `- file: ${path.basename(fp)}`, `- completed: ${label}`]);
	vscode.window.showInformationMessage(`WTD: ${label} ${info ? info.idPath : path.basename(fp)}`);
}

async function setPriority(fp, priority) {
	let content = fs.readFileSync(fp, 'utf8');
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	const priorityValue = `${priority.name} ${priority.icon}`;

	content = Yaml.batchUpdate(content, {
		'priority': priorityValue,
		'prioritynum': priority.num,
		'updated': now
	});
	fs.writeFileSync(fp, content, 'utf8');
	writeRuntimeLogEntry('buglog', [`- action: setPriority`, `- file: ${path.basename(fp)}`, `- value: ${priorityValue}`]);
}

async function setStatus(fp, status) {
	let content = fs.readFileSync(fp, 'utf8');
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	const statusValue = `${status.name} ${status.icon}`;

	content = Yaml.batchUpdate(content, {
		'status': statusValue,
		'updated': now
	});
	fs.writeFileSync(fp, content, 'utf8');
	writeRuntimeLogEntry('buglog', [`- action: setStatus`, `- file: ${path.basename(fp)}`, `- value: ${statusValue}`]);
}

async function showRecentPicker(context) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	const existingRecents = recentFilePaths.filter(f => fs.existsSync(f));
	if (existingRecents.length === 0) {
		vscode.window.showInformationMessage("WTD: No recent markdown files.");
		return;
	}
	const spec = { name: "Recent Items", prefix: "REC", icon: EMO.recent };
	showTypePicker(spec, context, getOpenPaths(), true, null, existingRecents);
}

function getGlobalStats(allFiles) {
	const stats = {
		priorities: PRIORITIES.map(p => ({ ...p, total: 0, done: 0, byType: {} })),
		statuses: STATUSES.map(s => ({ ...s, total: 0, done: 0, byType: {} })),
		total: 0,
		done: 0,
		todo: 0,
		na: 0
	};

	allFiles.forEach(f => {
		const info = parseFile(path.basename(f));
		if (!info) return;

		const fStats = getFileStats(f);
		stats.total++;
		if (fStats.isNA) stats.na++;
		else if (fStats.completed) stats.done++;
		else stats.todo++;

		const isDone = fStats.completed && !fStats.isNA;

		const prio = PRIORITIES.find(p => fStats.priority && fStats.priority.includes(p.icon)) || PRIORITIES.find(p => p.name === 'none');
		if (prio) {
			const ps = stats.priorities.find(p => p.num === prio.num);
			if (ps) {
				ps.total++;
				if (isDone) ps.done++;
				if (!ps.byType[info.prefix]) ps.byType[info.prefix] = { total: 0, done: 0 };
				ps.byType[info.prefix].total++;
				if (isDone) ps.byType[info.prefix].done++;
			}
		}

		const stat = STATUSES.find(s => fStats.status && fStats.status.includes(s.icon)) || STATUSES.find(s => s.name === 'none');
		if (stat) {
			const ss = stats.statuses.find(s => s.name === stat.name);
			if (ss) {
				ss.total++;
				if (isDone) ss.done++;
				if (!ss.byType[info.prefix]) ss.byType[info.prefix] = { total: 0, done: 0 };
				ss.byType[info.prefix].total++;
				if (isDone) ss.byType[info.prefix].done++;
			}
		}
	});

	return stats;
}

async function showCompletedPicker(context, parentPicker) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	const allFiles = getSpecFiles(noteDir);
	const stats = getGlobalStats(allFiles);

	const complPercentage = (stats.done + stats.todo) > 0 ? Math.round((stats.done / (stats.done + stats.todo)) * 100) : 0;

	const donePercentage = (stats.done + stats.todo) > 0 ? Math.round((stats.done / (stats.done + stats.todo)) * 100) : 0;
	const doneDetail = SPECS.map(s => {
		const count = stats.typeStats[s.prefix]?.done || 0;
		return count > 0 ? `${s.icon}${count}` : "";
	}).filter(Boolean).join(' ');

	const todoPercentage = (stats.done + stats.todo) > 0 ? Math.round((stats.todo / (stats.done + stats.todo)) * 100) : 0;
	const todoDetail = SPECS.map(s => {
		const count = stats.typeStats[s.prefix]?.todo || 0;
		return count > 0 ? `${s.icon}${count}` : "";
	}).filter(Boolean).join(' ');

	const naPercentage = (stats.done + stats.todo) > 0 ? Math.round((stats.na / (stats.done + stats.todo + stats.na)) * 100) : 0; // NA is a bit different
	const naDetail = SPECS.map(s => {
		const count = stats.typeStats[s.prefix]?.na || 0;
		return count > 0 ? `${s.icon}${count}` : "";
	}).filter(Boolean).join(' ');

	const items = [
		{ label: `Completed ${EMO.completed}${EMO.done}${donePercentage}%`, kind: vscode.QuickPickItemKind.Separator },
		{
			label: `${EMO.done}D`,
			description: "Done",
			detail: DETAIL_SPACER + doneDetail,
			complType: 'done',
			alwaysShow: true
		},
		{ label: `Uncompleted ${EMO.completed}${EMO.todo}${todoPercentage}%`, kind: vscode.QuickPickItemKind.Separator },
		{
			label: `${EMO.todo}T`,
			description: "Todo",
			detail: DETAIL_SPACER + todoDetail,
			complType: 'todo',
			alwaysShow: true
		},
		{ label: `Non-Tasks ${EMO.completed}${EMO.na}${naPercentage}%`, kind: vscode.QuickPickItemKind.Separator },
		{
			label: `${EMO.na}N`,
			description: "Non-Task",
			detail: DETAIL_SPACER + naDetail,
			complType: 'na',
			alwaysShow: true
		}
	];

	const quickPick = vscode.window.createQuickPick();
	quickPick.items = items;
	quickPick.title = "Completed Summary";
	quickPick.placeholder = "Select a completion state to view items";
	quickPick.ignoreFocusOut = true;
	updateActivePicker(quickPick);

	initBackHandler(quickPick, () => {
		quickPick.hide();
		if (parentPicker) reFocus(parentPicker, parentPicker.refresh);
	});

	quickPick.onDidAccept(() => {
		const pick = quickPick.activeItems[0];
		if (!pick || !pick.complType) return;
		const filteredFiles = allFiles.filter(f => {
			const s = getFileStats(f);
			if (pick.complType === 'done') return s.completed && !s.isNA;
			if (pick.complType === 'todo') return !s.completed && !s.isNA;
			if (pick.complType === 'na') return s.isNA;
			return false;
		});
		quickPick.hide();
		showTypePicker(
			{ name: `Completed: ${pick.description}`, prefix: "COM", icon: EMO.done },
			context,
			getOpenPaths(),
			true,
			null,
			filteredFiles,
			null,
			null,
			null,
			() => showCompletedPicker(context, parentPicker)
		);
	});

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) updateActivePicker(null);
		quickPick.dispose();
	});
	quickPick.show();
}

function showPriorityMenu(fileItems, refresh, quickPick) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	const allFiles = getSpecFiles(noteDir);
	const globalStats = getGlobalStats(allFiles);

	const currentPriorities = new Set();
	for (const item of fileItems) {
		const stats = getFileStats(item.fullPath);
		const p = PRIORITIES.find(pri => stats.priority && stats.priority.includes(pri.icon)) || PRIORITIES.find(pri => pri.name === 'none');
		if (p) currentPriorities.add(p.num);
	}

	const sortedPriorities = [...PRIORITIES].sort((a, b) => {
		const aSel = currentPriorities.has(a.num);
		const bSel = currentPriorities.has(b.num);
		if (aSel && !bSel) return -1;
		if (!aSel && bSel) return 1;
		return b.num - a.num;
	});

	if (fileItems.length > 0) {
		const appState = getAppState();
		const itemsCount = fileItems.length;
		const first = fileItems[0];
		const firstStats = getFileStats(first.fullPath);
		const firstSpec = SPECS.find(s => s.prefix === first.info?.prefix);
		const firstComplIcon = firstStats.isNA ? EMO.na : (firstStats.completed ? EMO.done : EMO.todo);
		const firstOpenIcon = getFileOpenIcon(first.fullPath, appState);

		const sepLabel = itemsCount === 1 ? `Chosen ${firstSpec ? firstSpec.icon : ""}${firstComplIcon}${firstOpenIcon}${first.label}` : `Chosen ${itemsCount} Items`;
		items.push({ label: sepLabel, kind: vscode.QuickPickItemKind.Separator });

		fileItems.forEach(i => {
			const mdFile = new MdFile(i.fullPath);
			items.push({
				label: " ",
				description: i.label,
				detail: mdFile.renderDetail(allFiles, appState, getTags()),
				alwaysShow: true
			});
		});
	}

	sortedPriorities.forEach(p => {
		const ps = globalStats.priorities.find(pri => pri.num === p.num);
		const total = ps ? ps.total : 0;
		const done = ps ? ps.done : 0;

		const isNone = p.name.toLowerCase() === 'none';
		const todo = total - done;
		const separatorLabel = isNone ? `Priority ${p.icon}` : `Priority ${p.icon} ${total}${EMO.done}${done}${EMO.todo}${todo}`;
		items.push({ label: separatorLabel, kind: vscode.QuickPickItemKind.Separator });

		const detailArr = [];
		if (ps && ps.byType) {
			Object.entries(ps.byType).sort().forEach(([pref, s]) => {
				if (s.total > 0) {
					const spec = SPECS.find(sp => sp.prefix === pref);
					const icon = spec ? spec.icon : pref;
					let detailText = `${pref}${icon}${s.total}`;
					if (s.done > 0) detailText += `${EMO.done}${s.done}`;
					detailArr.push(detailText);
				}
			});
		}

		items.push({
			label: p.icon + p.prefix,
			description: p.name.charAt(0).toUpperCase() + p.name.slice(1),
			detail: detailArr.length > 0 ? DETAIL_SPACER + detailArr.join(' ') : "",
			priority: p
		});
	});

	let menuTitle = "";
	if (fileItems.length === 1) {
		const i = fileItems[0];
		const mdFile = new MdFile(i.fullPath);
		const gauge = mdFile.renderGauge(allFiles, getAppState());
		const stats = getFileStats(i.fullPath);
		const spec = SPECS.find(s => s.prefix === i.info?.prefix);
		const complIcon = stats.isNA ? EMO.na : (stats.completed ? EMO.done : EMO.todo);
		const openIcon = getFileOpenIcon(i.fullPath, getAppState());
		menuTitle = `Set Priority for: ${spec ? spec.icon : ""}${i.label} ${gauge}`;
	} else {
		const total = fileItems.length;
		let done = 0, todo = 0, na = 0;
		fileItems.forEach(fi => {
			const s = getFileStats(fi.fullPath);
			if (s.isNA) na++;
			else if (s.completed) done++;
			else todo++;
		});
		menuTitle = `Set Priority for ${total} Items: ${EMO.done}${done}${EMO.todo}${todo}${EMO.na}${na}`;
	}

	const menu = vscode.window.createQuickPick();
	menu.items = items;
	menu.placeholder = "Set Item Priority";
	menu.prompt = "Set Item Priority to ...";
	menu.title = menuTitle;
	menu.ignoreFocusOut = true;

		menu.onDidAccept(async () => {
			const pick = menu.selectedItems[0];
			if (pick && pick.priority) {
				for (const item of fileItems) await setPriority(item.fullPath, pick.priority);
				menu.hide();
				if (quickPick) reFocus(quickPick, refresh);
			}
		});

	menu.onDidHide(() => {
		menu.wtdClosed = true;
		menu.dispose();
	});
	const baseItems = [...items];
	menu.onDidChangeValue(v => {
		const q = (v || "").toLowerCase().trim().replace(/\s/g, '');
		if (!q) {
			menu.items = baseItems;
			return;
		}
		const matches = baseItems.filter(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let idx = -1;
			for (const c of q) {
				idx = s.indexOf(c, idx + 1);
				if (idx === -1) return false;
			}
			return true;
		});
		const priorityMatches = matches.filter(i => i.priority);
		const chosenRows = baseItems.filter(i => i.label && (i.label === " " || i.label === EMO.chosen));
		if (priorityMatches.length === 0) {
			menu.items = [
				...chosenRows,
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			menu.items = matches;
		}
	});
	menu.show();
}

function showStatusMenu(fileItems, refresh, quickPick) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	const allFiles = getSpecFiles(noteDir);
	const globalStats = getGlobalStats(allFiles);

	const currentStatuses = new Set();
	for (const item of fileItems) {
		const stats = getFileStats(item.fullPath);
		const s = STATUSES.find(stat => stats.status && stats.status.includes(stat.icon)) || STATUSES.find(stat => stat.name === 'none');
		if (s) currentStatuses.add(s.name);
	}

	const sortedStatuses = [...STATUSES].sort((a, b) => {
		const aSel = currentStatuses.has(a.name);
		const bSel = currentStatuses.has(b.name);
		if (aSel && !bSel) return -1;
		if (!aSel && bSel) return 1;
		return 0; // Maintain original order otherwise
	});

	if (fileItems.length > 0) {
		const appState = getAppState();
		const itemsCount = fileItems.length;
		const first = fileItems[0];
		const firstStats = getFileStats(first.fullPath);
		const firstSpec = SPECS.find(s => s.prefix === first.info?.prefix);
		const firstComplIcon = firstStats.isNA ? EMO.na : (firstStats.completed ? EMO.done : EMO.todo);
		const firstOpenIcon = getFileOpenIcon(first.fullPath, appState);

		const sepLabel = itemsCount === 1 ? `Chosen ${firstSpec ? firstSpec.icon : ""}${firstComplIcon}${firstOpenIcon}${first.label}` : `Chosen ${itemsCount} Items`;
		items.push({ label: sepLabel, kind: vscode.QuickPickItemKind.Separator });

		fileItems.forEach(i => {
			const mdFile = new MdFile(i.fullPath);
			items.push({
				label: " ",
				description: i.label,
				detail: mdFile.renderDetail(allFiles, appState, getTags()),
				alwaysShow: true
			});
		});
	}

	sortedStatuses.forEach(s => {
		const ss = globalStats.statuses.find(stat => stat.name === s.name);
		const total = ss ? ss.total : 0;
		const done = ss ? ss.done : 0;

		const isNone = s.name.toLowerCase() === 'none';
		const todo = total - done;
		const separatorLabel = isNone ? `Status ${s.icon}` : `Status ${s.icon} ${total}${EMO.done}${done}${EMO.todo}${todo}`;
		items.push({ label: separatorLabel, kind: vscode.QuickPickItemKind.Separator });

		const detailArr = [];
		if (ss && ss.byType) {
			Object.entries(ss.byType).sort().forEach(([pref, st]) => {
				if (st.total > 0) {
					const spec = SPECS.find(sp => sp.prefix === pref);
					const icon = spec ? spec.icon : pref;
					let detailText = `${pref}${icon}${st.total}`;
					if (st.done > 0) detailText += `${EMO.done}${st.done}`;
					detailArr.push(detailText);
				}
			});
		}

		items.push({
			label: s.icon + s.prefix,
			description: s.name.charAt(0).toUpperCase() + s.name.slice(1),
			detail: detailArr.length > 0 ? DETAIL_SPACER + detailArr.join(' ') : "",
			status: s
		});
	});

	let menuTitle = "";
	if (fileItems.length === 1) {
		const i = fileItems[0];
		const mdFile = new MdFile(i.fullPath);
		const gauge = mdFile.renderGauge(allFiles, getAppState());
		const stats = getFileStats(i.fullPath);
		const spec = SPECS.find(s => s.prefix === i.info?.prefix);
		const complIcon = stats.isNA ? EMO.na : (stats.completed ? EMO.done : EMO.todo);
		const openIcon = getFileOpenIcon(i.fullPath, getAppState());
		menuTitle = `Set Status for: ${spec ? spec.icon : ""}${i.label} ${gauge}`;
	} else {
		const total = fileItems.length;
		let done = 0, todo = 0, na = 0;
		fileItems.forEach(fi => {
			const s = getFileStats(fi.fullPath);
			if (s.isNA) na++;
			else if (s.completed) done++;
			else todo++;
		});
		menuTitle = `Set Status for ${total} Items: ${EMO.done}${done}${EMO.todo}${todo}${EMO.na}${na}`;
	}

	const menu = vscode.window.createQuickPick();
	menu.items = items;
	menu.placeholder = "Set Item Status";
	menu.prompt = "Set Item Status to ...";
	menu.title = menuTitle;
	menu.ignoreFocusOut = true;

		menu.onDidAccept(async () => {
			const pick = menu.selectedItems[0];
			if (pick && pick.status) {
				for (const item of fileItems) await setStatus(item.fullPath, pick.status);
				menu.hide();
				if (quickPick) reFocus(quickPick, refresh);
			}
		});

	menu.onDidHide(() => {
		menu.wtdClosed = true;
		menu.dispose();
	});
	const baseItems = [...items];
	menu.onDidChangeValue(v => {
		const q = (v || "").toLowerCase().trim().replace(/\s/g, '');
		if (!q) {
			menu.items = baseItems;
			return;
		}
		const matches = baseItems.filter(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let idx = -1;
			for (const c of q) {
				idx = s.indexOf(c, idx + 1);
				if (idx === -1) return false;
			}
			return true;
		});
		const statusMatches = matches.filter(i => i.status);
		const chosenRows = baseItems.filter(i => i.label && (i.label === " " || i.label === EMO.chosen));
		if (statusMatches.length === 0) {
			menu.items = [
				...chosenRows,
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			menu.items = matches;
		}
	});
	menu.show();
}

function getTags() {
	const noteDir = getNoteDir();
	if (!noteDir) return [];
	const tagsDir = path.join(noteDir, '_tags');
	if (!fs.existsSync(tagsDir)) return [];

	const allFiles = getSpecFiles(noteDir);
	const tagUsage = {};
	const openPaths = getOpenPaths();

	allFiles.forEach(f => {
		const stats = getFileStats(f);
		const info = parseFile(path.basename(f));
		if (!info) return;
		const isOpen = openPaths.has(f);
		stats.tags.forEach(tag => {
			if (!tagUsage[tag]) tagUsage[tag] = { total: 0, byType: {}, done: 0, todo: 0, na: 0, open: 0 };
			tagUsage[tag].total++;
			if (!tagUsage[tag].byType[info.prefix]) tagUsage[tag].byType[info.prefix] = 0;
			tagUsage[tag].byType[info.prefix]++;
			if (stats.isNA) tagUsage[tag].na++;
			else if (stats.completed) tagUsage[tag].done++;
			else tagUsage[tag].todo++;
			if (isOpen) tagUsage[tag].open++;
		});
	});

	return fs.readdirSync(tagsDir).filter(f => f.endsWith('.md')).map(f => {
		const fp = path.join(tagsDir, f);
		const stats = getFileStats(fp);
		const yaml = stats.yaml;
		const tagId = f.replace('.md', '');

		if (yaml.types) {
			yaml.types = yaml.types.toUpperCase().split('').sort().join('').trim();
		}

		return {
			id: tagId,
			yaml,
			stats,
			usage: tagUsage[tagId] || { total: 0, byType: {}, done: 0, todo: 0, na: 0, open: 0 }
		};
	});
}

async function createNewTagFlow(initialName, context) {
	let title = initialName || await vscode.window.showInputBox({ prompt: "Tag Title", ignoreFocusOut: true });
	if (!title) return null;

	let name = slugify(title);
	if (!name) {
		// If slugify fails (e.g. only emojis), try to use a fallback or ask again
		name = await vscode.window.showInputBox({ prompt: "Invalid filename from title. Enter Tag ID (filename)", value: "tag-" + Date.now(), ignoreFocusOut: true });
		if (!name) return null;
		name = slugify(name);
	}

	const desc = await vscode.window.showInputBox({ prompt: "Tag Description", ignoreFocusOut: true });
	const icon = await showEmojiPicker(context, EMO.tag);

	// Multi-select for types
	const typesData = loadJsonc(context, 'types.jsonc');
	const specs = typesData?.SPECS || [];
	const typesPicker = vscode.window.createQuickPick();
	typesPicker.items = specs.map(s => ({
		label: `${s.icon} ${s.name}`,
		prefix: s.prefix,
		description: `Prefix: ${s.prefix}`
	}));
	typesPicker.canSelectMany = true;
	typesPicker.title = "Select Types (Prefixes)";
	typesPicker.placeholder = "Select one or more types for this tag";
	typesPicker.ignoreFocusOut = true;

	const types = await new Promise((resolve) => {
		typesPicker.onDidAccept(() => {
			const selected = typesPicker.selectedItems.map(i => i.prefix).sort().join('');
			resolve(selected);
			typesPicker.hide();
		});
		typesPicker.onDidHide(() => {
			typesPicker.wtdClosed = true;
			resolve("");
			typesPicker.dispose();
		});
		typesPicker.show();
	});

	const noteDir = getNoteDir();
	if (!noteDir) {
		vscode.window.showErrorMessage("WTD: Cannot create tag. No workspace folder found.");
		return null;
	}
	const tagsDir = path.join(noteDir, '_tags');
	if (!fs.existsSync(tagsDir)) fs.mkdirSync(tagsDir, { recursive: true });

	const fp = path.join(tagsDir, `${name}.md`);
	if (fs.existsSync(fp)) {
		vscode.window.showInformationMessage(`WTD: Tag "${name}" already exists.`);
		return name;
	}

	const zdot = generateZdotValue();
	const content = `---
title: ${title}
icon: ${icon || EMO.tag}
description: ${desc || ''}
types: ${types}
completed: n/a
status: none
priority: None
zdot: ${zdot}
---`;
	fs.writeFileSync(fp, content, 'utf8');
	writeZdoti(zdot, fp);
	vscode.window.showInformationMessage(`WTD: Created tag ${name}.md`);
	return name;
}

async function showTagManager(refreshParent, parentPicker, context, selectedTagId = null) {
	const tags = getTags();
	const openPaths = getOpenPaths();

	const inline = new Inline([
		{ label: "Tag Manager Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "Enter", description: "Create Tag / Select Tag" },
		{ label: "F2", description: "Open tag definition" },
		{ label: "F4", description: "Close tag definition" },
		{ label: "F12", description: "Go back" }
	]);

	const quickPick = vscode.window.createQuickPick();
	quickPick.title = "Tags";
	quickPick.placeholder = "Filter or Type a new tag";
	if (selectedTagId) quickPick.value = "";

	const updateItems = () => {
		const items = [];
		const query = quickPick.value.trim();
		const appState = getAppState();

		if (query !== '') {
			items.push({ label: "Actions", kind: vscode.QuickPickItemKind.Separator });
			items.push({
				label: `$(plus) "${query}"`,
				description: "as New Tag",
				isCreateAction: true,
				alwaysShow: true,
				val: query
			});
		}

		const groupedTags = {};
		const sortedSourceTags = [...tags].sort((a, b) => b.usage.total - a.usage.total);

		sortedSourceTags.forEach(t => {
			const typePrefixesStr = (t.yaml.types || "").toUpperCase().split('').filter(p => p.trim()).sort().join('');
			const groupKey = typePrefixesStr || "All";
			if (!groupedTags[groupKey]) groupedTags[groupKey] = [];
			groupedTags[groupKey].push(t);
		});

		const sortedGroupKeys = Object.keys(groupedTags).sort((a, b) => {
			if (a === "All") return 1;
			if (b === "All") return -1;
			return a.localeCompare(b);
		});

		sortedGroupKeys.forEach(groupKey => {
			const groupTags = groupedTags[groupKey];
			const useCount = groupTags.reduce((acc, t) => acc + t.usage.total, 0);
			const todoCount = groupTags.reduce((acc, t) => acc + t.usage.todo, 0);
			const doneCount = groupTags.reduce((acc, t) => acc + t.usage.done, 0);
			const naCount = groupTags.reduce((acc, t) => acc + t.usage.na, 0);

			const sepLabel = `${EMO.tag}${useCount}${EMO.todo}${todoCount}${EMO.done}${doneCount}${EMO.na}${naCount}`;
			items.push({ label: sepLabel, kind: vscode.QuickPickItemKind.Separator });
			groupedTags[groupKey].forEach(t => {
				const tagPath = path.join(getNoteDir(), '_tags', `${t.id}.md`);
				const typeStats = SPECS.map(s => {
					const count = t.usage.byType[s.prefix] || 0;
					return count > 0 ? `${s.icon}${count}` : '';
				}).filter(x => x).join('');

				const stats = getFileStats(tagPath);
				const completedIcon = stats.isNA ? EMO.na : (stats.completed ? EMO.done : EMO.todo);
				const label = `${completedIcon}${getFileOpenIcon(tagPath, appState)}${t.yaml.icon || '#'}${t.yaml.title || t.id}`;
				items.push({
					label: label,
					description: "",
					detail: `${EMO.all}${t.usage.total}${typeStats}`,
					tagId: t.id,
					tag: t,
					isFile: true,
					fullPath: tagPath
				});
			});
		});
		const finalItems = inline.apply(items);
		const anyMatch = finalItems.some(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			if (i.isHelp) return false;
			if (i.alwaysShow) return false;
			const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
			if (!q) return true;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let lastIdx = -1;
			for (const c of q) {
				lastIdx = s.indexOf(c, lastIdx + 1);
				if (lastIdx === -1) return false;
			}
			return true;
		});

		if (!anyMatch) {
			quickPick.items = [
				...finalItems.filter(i => i.alwaysShow),
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			quickPick.items = finalItems;
		}

		if (selectedTagId) {
			const found = quickPick.items.find(i => i.tagId === selectedTagId);
			if (found) quickPick.activeItems = [found];
			selectedTagId = null;
		}
	};

	updateItems();
	quickPick.refresh = updateItems;
	quickPick.onDidChangeValue(() => updateItems());

	updateActivePicker(quickPick);
	quickPick.showHelp = () => inline.toggle(quickPick);

	quickPick.onAction = async (action) => {
		if (action === 'manageTags') {
			quickPick.goBack();
			return;
		}
		const focused = quickPick.activeItems[0];
		if (!focused || !focused.tagId) return;
		const tagPath = path.join(getNoteDir(), '_tags', `${focused.tagId}.md`);
		if (action === 'open') {
			vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(tagPath)), { preview: false, preserveFocus: true });
			reFocus(quickPick, updateItems);
		} else if (action === 'close') {
			const promises = [];
			vscode.window.tabGroups.all.forEach(g => {
				g.tabs.forEach(t => {
					if (t.input && t.input.uri && t.input.uri.fsPath === tagPath) {
						promises.push(vscode.window.tabGroups.close(t));
					}
				});
			});
			await Promise.all(promises);
			reFocus(quickPick, updateItems);
		}
	};

	quickPick.onDidChangeActive(active => {
		// No prompt update
	});

	initBackHandler(quickPick, () => {
		quickPick.hide();
		reFocus(parentPicker, () => refreshParent(false, null));
	});

	quickPick.onDidAccept(async () => {
		const pick = quickPick.activeItems[0];
		if (!pick) return;
		if (pick.action === 'create' || pick.isCreateAction) {
			const initialName = pick.val || "";
			quickPick.hide();
			const newName = await createNewTagFlow(initialName, context);
			if (newName) {
				showTagManager(refreshParent, parentPicker, context, newName);
			} else {
				showTagManager(refreshParent, parentPicker, context);
			}
		} else {
			quickPick.hide();
			reFocus(parentPicker, () => refreshParent(false, pick));
		}
	});

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.refresh = updateItems;

	quickPick.show();
}

async function showItemTagPicker(fileItems, refreshParent, parentPicker, context, preSelectedTagId = null) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	const allFiles = getSpecFiles(noteDir);
	const tags = getTags();
	const openPaths = getOpenPaths();
	setWtdContext(true);

	const firstInfo = fileItems.length > 0 ? parseFile(path.basename(fileItems[0].fullPath)) : null;
	const typePrefix = firstInfo ? firstInfo.prefix : null;

	const inline = new Inline([
		{ label: "Apply Tags Help", kind: vscode.QuickPickItemKind.Separator },
		{ label: "F1", description: "Toggle this help" },
		{ label: "Enter", description: "Apply selected tags / Create new" },
		{ label: "Space", description: "Toggle tag selection" },
		{ label: "F2/F4", description: "Open/Close tag definition" }
	]);

	const quickPick = vscode.window.createQuickPick();
	quickPick.canSelectMany = true;

	quickPick.title = "Tags";
	quickPick.placeholder = "Filter or Type a new tag";
	if (preSelectedTagId) quickPick.value = "";

	const currentTags = fileItems.length === 1 ? getFileStats(fileItems[0].fullPath).tags : [];
	const currentTagSet = new Set(currentTags);
	if (preSelectedTagId) currentTagSet.add(preSelectedTagId);

	const updateItems = () => {
		const menuItems = [];
		if (fileItems.length > 0) {
			const label = fileItems.length === 1 ? fileItems[0].label : `${fileItems.length} items`;
			const appState = getAppState();
			menuItems.push({ label: `Actions for: ${label}`, kind: vscode.QuickPickItemKind.Separator });
			fileItems.forEach(i => {
				const mdFile = new MdFile(i.fullPath);
				menuItems.push({
					label: " ",
					description: i.label,
					detail: mdFile.renderDetail(allFiles, appState, getTags()),
					alwaysShow: true
				});
			});
		}

		const appState = getAppState();

		const query = quickPick.value.trim();
		if (query !== '') {
			menuItems.push({ label: "Actions", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
			menuItems.push({
				label: `$(plus) "${query}"`,
				description: "as New Tag",
				isCreateAction: true,
				alwaysShow: true,
				val: query
			});
		}

		const getTagItem = (t) => Formatter.createTagQuickPickItem(t, appState);

		const addedTagIds = new Set();
		if (currentTags.length > 0) {
			menuItems.push({ label: "Current Tags", kind: vscode.QuickPickItemKind.Separator });
			currentTags.forEach(tagId => {
				const t = tags.find(tt => tt.id === tagId);
				if (t) {
					const item = getTagItem(t);
					menuItems.push(item);
					addedTagIds.add(t.id);
				}
			});
		}

		let globalRecents = context?.globalState.get('wtdRecentTagsByType', {}) || {};
		let typeRecents = typePrefix ? (globalRecents[typePrefix] || []) : [];
		if (typeRecents.length > 0) {
			let firstRecent = true;
			typeRecents.forEach(tid => {
				if (addedTagIds.has(tid)) return;
				const t = tags.find(tt => tt.id === tid);
				if (t) {
					if (firstRecent) {
						menuItems.push({ label: "Recent Tags", kind: vscode.QuickPickItemKind.Separator });
						firstRecent = false;
					}
					const item = getTagItem(t);
					menuItems.push(item);
					addedTagIds.add(t.id);
				}
			});
		}

		const sortedTags = [...tags].sort((a, b) => {
			if (typePrefix) {
				const countA = a.usage.byType[typePrefix] || 0;
				const countB = b.usage.byType[typePrefix] || 0;
				if (countA !== countB) return countB - countA;
			}
			return b.usage.total - a.usage.total;
		});

		const availGrouped = {};
		sortedTags.forEach(t => {
			if (addedTagIds.has(t.id)) return;
			const typePrefixesStr = (t.yaml.types || "").toUpperCase().split('').filter(p => p.trim()).sort().join('');
			const groupKey = typePrefixesStr || "All";
			if (!availGrouped[groupKey]) availGrouped[groupKey] = [];
			availGrouped[groupKey].push(t);
		});

		const sortedAvailGroupKeys = Object.keys(availGrouped).sort((a, b) => {
			if (a === "All") return 1;
			if (b === "All") return -1;
			return a.localeCompare(b);
		});

		menuItems.push({ label: "Available Tags", kind: vscode.QuickPickItemKind.Separator });
		sortedAvailGroupKeys.forEach(groupKey => {
			const groupTags = availGrouped[groupKey];

			let sepLabel = "";
			if (groupKey === "All") {
				const useCount = groupTags.reduce((acc, t) => acc + t.usage.total, 0);
				sepLabel = `${EMO.tag}${useCount}`;
			} else {
				sepLabel = groupKey.split('').map(p => {
					const spec = SPECS.find(s => s.prefix === p);
					const count = groupTags.reduce((acc, t) => acc + (t.usage.byType[p] || 0), 0);
					return spec ? `${spec.icon}${count}` : '';
				}).join('');
			}

			menuItems.push({ label: sepLabel, kind: vscode.QuickPickItemKind.Separator });
			groupTags.forEach(t => {
				menuItems.push(getTagItem(t));
				addedTagIds.add(t.id);
			});
		});

		const finalItems = inline.apply(menuItems);
		const anyMatch = finalItems.some(i => {
			if (i.kind === vscode.QuickPickItemKind.Separator) return false;
			if (i.isHelp) return false;
			if (i.alwaysShow) return false;
			const q = quickPick.value.toLowerCase().trim().replace(/\s/g, '');
			if (!q) return true;
			const s = (i.label + (i.description || '') + (i.detail || '')).toLowerCase().replace(/\s/g, '');
			let lastIdx = -1;
			for (const c of q) {
				lastIdx = s.indexOf(c, lastIdx + 1);
				if (lastIdx === -1) return false;
			}
			return true;
		});

		if (!anyMatch) {
			quickPick.items = [
				...finalItems.filter(i => i.alwaysShow),
				{ label: `${EMO.info}Info`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true },
				{ label: "", description: "No Items were found", detail: "Try Again", alwaysShow: true }
			];
		} else {
			quickPick.items = finalItems;
		}
		quickPick.selectedItems = quickPick.items.filter(i => i.tagId && currentTagSet.has(i.tagId));
		if (preSelectedTagId) {
			const found = quickPick.items.find(i => i.tagId === preSelectedTagId);
			if (found) quickPick.activeItems = [found];
			preSelectedTagId = null;
		}
	};

	updateItems();
	quickPick.refresh = updateItems;
	quickPick.onDidChangeValue(() => updateItems());

	updateActivePicker(quickPick);
	quickPick.showHelp = () => inline.toggle(quickPick);
	quickPick.refresh = updateItems;

	quickPick.onAction = async (action) => {
		if (action === 'manageTags') {
			quickPick.goBack();
			return;
		}
		const focused = quickPick.activeItems[0];
		if (!focused || !focused.tagId) return;
		const tagPath = path.join(getNoteDir(), '_tags', `${focused.tagId}.md`);
		if (action === 'open') {
			vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(tagPath)), { preview: false, preserveFocus: true });
			reFocus(quickPick, updateItems);
		} else if (action === 'close') {
			const promises = [];
			vscode.window.tabGroups.all.forEach(g => {
				g.tabs.forEach(t => {
					if (t.input && t.input.uri && t.input.uri.fsPath === tagPath) {
						promises.push(vscode.window.tabGroups.close(t));
					}
				});
			});
			await Promise.all(promises);
			reFocus(quickPick, updateItems);
		}
	};

	quickPick.onDidChangeActive(active => {
		// No prompt update
	});

	initBackHandler(quickPick, () => {
		quickPick.hide();
		reFocus(parentPicker, () => refreshParent(false, fileItems.length === 1 ? fileItems[0] : null));
	});

	quickPick.onDidAccept(async () => {
		const picks = quickPick.selectedItems;
		const query = quickPick.value.trim();
		const active = quickPick.activeItems[0];

		if (active && active.isCreateAction) {
			quickPick.hide();
			const newName = await createNewTagFlow(active.val, context);
			if (newName) {
				showItemTagPicker(fileItems, refreshParent, parentPicker, context, newName);
			} else {
				reFocus(quickPick, updateItems);
			}
			return;
		}

		if (query !== '' && quickPick.activeItems.length === 0) {
			quickPick.hide();
			const newName = await createNewTagFlow(query, context);
			if (newName) {
				showItemTagPicker(fileItems, refreshParent, parentPicker, context, newName);
			} else {
				showItemTagPicker(fileItems, refreshParent, parentPicker, context);
			}
			return;
		}

		const pickedTagIds = picks.map(p => p.tagId).filter(id => !!id);

		// Update Recents
		if (context && typePrefix) {
			let globalRecents = context.globalState.get('wtdRecentTagsByType', {}) || {};
			let typeRecents = globalRecents[typePrefix] || [];
			pickedTagIds.forEach(tid => {
				typeRecents = [tid, ...typeRecents.filter(id => id !== tid)].slice(0, 50);
			});
			globalRecents[typePrefix] = typeRecents;
			context.globalState.update('wtdRecentTagsByType', globalRecents);
		}

		for (const item of fileItems) {
			let content = fs.readFileSync(item.fullPath, 'utf8');
			const stats = getFileStats(item.fullPath);

			let finalTags;
			if (fileItems.length === 1) {
				// For a single file, the selection matches what's on screen (Sync)
				finalTags = pickedTagIds;
			} else {
				// For multiple files, we add the selection to existing (Add)
				finalTags = [...new Set([...stats.tags, ...pickedTagIds])];
			}

			const mergedTags = finalTags.join(', ');
			content = Yaml.updateField(content, 'tags', mergedTags);
			fs.writeFileSync(item.fullPath, content);
		}
		quickPick.hide();
		reFocus(parentPicker, () => refreshParent(false, fileItems.length === 1 ? fileItems[0] : null));
	});

	quickPick.onDidHide(() => {
		quickPick.wtdClosed = true;
		if (activePicker === quickPick) {
			activePicker = null;
			setWtdContext(false);
		}
	});

	quickPick.onDidChangeValue(() => updateItems());
	quickPick.show();
}

async function retitleFile(fp, info, title) {
	let content = fs.readFileSync(fp, 'utf8');
	content = content.replace(/^title: .*/m, `title: ${title}`);
	fs.writeFileSync(fp, content, 'utf8');

	const cleanHierarchy = info.hierarchy.map(h => {
		const m = h.match(/^([A-Z]-[\d.]+)/);
		return m ? m[1] : h;
	});
	const newFn = `${cleanHierarchy.join(',')}-${slugify(title)}`;
	const newPath = path.join(path.dirname(fp), `${newFn}.md`);

	if (fp !== newPath) { fs.renameSync(fp, newPath); }
	vscode.window.showInformationMessage(`WTD: Retitled to ${title}`);
}

async function showCreationWizard(spec, name, parent = null, context = null) {
	const noteDir = getNoteDir();
	const allFiles = getSpecFiles(noteDir);
	const typePrefix = spec ? spec.prefix : '*';

	// Stage 1: Completion State
	const doneStats = {}, todoStats = {}, naStats = {};
	let typeDone = 0, typeTodo = 0, typeNA = 0;

	allFiles.forEach(f => {
		const info = parseFile(path.basename(f));
		if (!info) return;
		const stats = getFileStats(f);
		const p = info.prefix;
		if (stats.isNA) {
			naStats[p] = (naStats[p] || 0) + 1;
			if (p === typePrefix || typePrefix === '*') typeNA++;
		} else if (stats.completed) {
			doneStats[p] = (doneStats[p] || 0) + 1;
			if (p === typePrefix || typePrefix === '*') typeDone++;
		} else {
			todoStats[p] = (todoStats[p] || 0) + 1;
			if (p === typePrefix || typePrefix === '*') typeTodo++;
		}
	});

	const getDetail = (statMap) => {
		return Object.entries(statMap).map(([p, count]) => {
			const s = SPECS.find(sp => sp.prefix === p);
			return s ? `${s.icon}${count}` : '';
		}).filter(x => x).join(' ');
	};

	const stateItems = [
		{ label: `${EMO.done}${typeDone}`, kind: vscode.QuickPickItemKind.Separator },
		{ label: `${EMO.done}D`, val: 'done', description: 'Done', detail: getDetail(doneStats), alwaysShow: true },
		{ label: `${EMO.todo}${typeTodo}`, kind: vscode.QuickPickItemKind.Separator },
		{ label: `${EMO.todo}T`, val: 'todo', description: 'Todo', detail: getDetail(todoStats), alwaysShow: true },
		{ label: `${EMO.na}${typeNA}`, kind: vscode.QuickPickItemKind.Separator },
		{ label: `${EMO.na}N`, val: 'n/a', description: 'Not a Task', detail: getDetail(naStats), alwaysShow: true }
	];

	const statePick = await vscode.window.showQuickPick(stateItems, { placeHolder: "Select Completed State" });
	if (!statePick) return null;

	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	const completedVal = statePick.val === 'done' ? now : (statePick.val === 'todo' ? '' : 'n/a');

	// Stage 2: Tags (Multi-select)
	const tags = getTags();
	const appState = getAppState();

	// Recents
	let globalRecents = context?.globalState.get('wtdRecentTagsByType', {}) || {};
	let typeRecents = globalRecents[typePrefix] || [];

	const tagItems = [];
	const addedTagIds = new Set();

	const getTagPickItem = (t, appState) => {
		const tagPath = path.join(getNoteDir(), '_tags', `${t.id}.md`);
		const typeStats = SPECS.map(s => {
			const count = t.usage.byType[s.prefix] || 0;
			return count > 0 ? `${s.icon}${count}` : '';
		}).filter(x => x).join('');

		const stats = getFileStats(tagPath);
		const completedIcon = stats.isNA ? EMO.na : (stats.completed ? EMO.done : EMO.todo);
		const label = `${completedIcon}${getFileOpenIcon(tagPath, appState)}${t.yaml.icon || '#'}${t.yaml.title || t.id}`;

		return {
			label: label,
			description: "",
			detail: `${EMO.all}${t.usage.total}${typeStats}`,
			tagId: t.id
		};
	};

	if (typeRecents.length > 0) {
		let firstRecent = true;
		typeRecents.forEach(tid => {
			const t = tags.find(tt => tt.id === tid);
			if (t) {
				if (firstRecent) {
					tagItems.push({ label: "Recent Tags", kind: vscode.QuickPickItemKind.Separator });
					firstRecent = false;
				}
				const item = getTagPickItem(t, appState);
				tagItems.push(item);
				addedTagIds.add(t.id);
			}
		});
	}

	const sortedTags = [...tags].sort((a, b) => {
		if (typePrefix && typePrefix !== '*') {
			const countA = a.usage.byType[typePrefix] || 0;
			const countB = b.usage.byType[typePrefix] || 0;
			if (countA !== countB) return countB - countA;
		}
		return b.usage.total - a.usage.total;
	});

	const availGrouped = {};
	sortedTags.forEach(t => {
		if (addedTagIds.has(t.id)) return;
		const typePrefixesStr = (t.yaml.types || "").toUpperCase().split('').filter(p => p.trim()).sort().join('');
		const groupKey = typePrefixesStr || "All";
		if (!availGrouped[groupKey]) availGrouped[groupKey] = [];
		availGrouped[groupKey].push(t);
	});

	const sortedAvailGroupKeys = Object.keys(availGrouped).sort((a, b) => {
		if (a === "All") return 1;
		if (b === "All") return -1;
		return a.localeCompare(b);
	});

	tagItems.push({ label: "Available Tags", kind: vscode.QuickPickItemKind.Separator });
	sortedAvailGroupKeys.forEach(groupKey => {
		const groupTags = availGrouped[groupKey];
		const useCount = groupTags.reduce((acc, t) => acc + t.usage.total, 0);
		const todoCount = groupTags.reduce((acc, t) => acc + t.usage.todo, 0);
		const doneCount = groupTags.reduce((acc, t) => acc + t.usage.done, 0);
		const naCount = groupTags.reduce((acc, t) => acc + t.usage.na, 0);

		const sepLabel = `${EMO.tag}${useCount}${EMO.todo}${todoCount}${EMO.done}${doneCount}${EMO.na}${naCount}`;
		tagItems.push({ label: sepLabel, kind: vscode.QuickPickItemKind.Separator });
		availGrouped[groupKey].forEach(t => {
			const item = getTagPickItem(t, appState);
			tagItems.push(item);
		});
	});

	const selectedTagsPick = await vscode.window.showQuickPick(tagItems, {
		placeHolder: `Select Tags for ${name}`,
		canPickMany: true
	});

	if (!selectedTagsPick) return null;

	const selectedIds = selectedTagsPick.map(t => t.tagId);
	// Update recents
	if (selectedIds.length > 0 && context && typePrefix && typePrefix !== '*') {
		selectedIds.forEach(tid => {
			typeRecents = [tid, ...typeRecents.filter(id => id !== tid)].slice(0, 50);
		});
		globalRecents[typePrefix] = typeRecents;
		context.globalState.update('wtdRecentTagsByType', globalRecents);
	}

	const tagString = selectedIds.join(', ');

	// Stage 3: Create File
	return await createNewFile(spec, name, parent, completedVal, tagString);
}

async function createNewFile(spec, name, parent = null, completed = 'n/a', tags = '') {
	const noteDir = getNoteDir();
	let folder = spec.folder;

	if (parent) {
		const rootPart = parent.hierarchy[parent.hierarchy.length - 1];
		const rootPrefix = rootPart.split('-')[0];
		const rootSpec = SPECS.find(s => s.prefix === rootPrefix);
		if (rootSpec) folder = rootSpec.folder;
	}

	const dir = path.join(noteDir, folder);
	if (!fs.existsSync(dir)) { fs.mkdirSync(dir, { recursive: true }); }

	const allFiles = getSpecFiles(noteDir);
	const slug = slugify(name);
	let id = "00001";

	if (parent) {
		let max = 0;
		const parentId = `${parent.prefix}-${parent.idPath}`;
		allFiles.forEach(f => {
			const info = parseFile(path.basename(f));
			if (info && info.hierarchy.length === parent.hierarchy.length + 1 && info.hierarchy[1] === parentId) {
				const match = info.hierarchy[0].match(/-(\d+)/);
				if (match) max = Math.max(max, parseInt(match[1]));
			}
		});
		id = String(max + 1).padStart(5, '0');
	} else {
		let max = 0;
		allFiles.forEach(f => {
			const info = parseFile(path.basename(f));
			if (info && info.hierarchy.length === 1 && info.prefix === spec.prefix) {
				const match = info.idPath.match(/^(\d+)$/);
				if (match) max = Math.max(max, parseInt(match[1]));
			}
		});
		id = String(max + 1).padStart(5, '0');
	}

	let fn = `${spec.prefix}-${id}`;
	if (parent) {
		const idHierarchy = parent.hierarchy.map(p => {
			const m = p.match(/^([A-Z]-[0-9.]+)/);
			return m ? m[1] : p;
		});

		fn = `${fn},${idHierarchy.join(',')}-${slug}`;
	} else {
		fn = `${fn}-${slug}`;
	}

	const fp = path.join(dir, `${fn}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);

	const templateDir = path.join(noteDir, '_templates');
	const templatePath = path.join(templateDir, `${spec.prefix}.md`);
	let body = fs.existsSync(templatePath) ? fs.readFileSync(templatePath, 'utf8') : (INTERNAL_TEMPLATES[spec.prefix] || "# Children\n# Siblings\n# Parent");

	// Inject fields if missing or just prepend
	const zdot = generateZdotValue();
	const frontmatter = `---\ntitle: ${name}\ndescription: \nzdot: ${zdot}\ncreated: ${now}\nupdated: ${now}\ncompleted: ${completed}\ntags: ${tags}\n---`;
	const content = body.startsWith('---') ? body.replace(/^---[\s\S]*?---/, frontmatter) : `${frontmatter}\n${body}`;

	fs.writeFileSync(fp, content);
	writeZdoti(zdot, fp);
	writeAiLogEntry([
		`- Created: [[${fn}]]`,
		`- Path: ${fp}`,
		`- Reasoning: Created via WTD item flow with selected completed/tags state.`
	]);
	vscode.window.showInformationMessage(`WTD: Created ${fn}.md`);
	vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(fp)), { preserveFocus: true });
	return { fullPath: fp, info: parseFile(fn + ".md") };
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	// Load Dynamic Data
	const typesData = loadJsonc(context, 'types.jsonc');
	if (typesData) {
		SPECS = typesData.SPECS.map(s => ({ ...s, folder: s.name.toLowerCase(), separator: '-' }));
		STATUSES = typesData.STATUSES.map(s => ({ ...s, prefix: s.name.charAt(0).toUpperCase() }));
		PRIORITIES = typesData.PRIORITIES.map(p => ({ ...p, prefix: p.name.charAt(0).toUpperCase() }));
	}

	const rawEmojis = loadJsonc(context, 'emoji.jsonc');
	INTERNAL_TEMPLATES = loadJsonc(context, 'templates.jsonc') || {};
	if (rawEmojis) {
		applyEmojiIcons(rawEmojis.icons || {});
		const pickerData = Array.isArray(rawEmojis) ? rawEmojis : (rawEmojis.picker || []);
		EMOJI_DATA = pickerData
			.filter(e => {
				if (!e.label) return false;
				if (e.kind === 'Separator') return true;
				// Filter out labels that are purely text/ascii descriptions as they are missing the actual emoji character
				const isPureText = /^[a-zA-Z0-9\s\-_()]+$/.test(e.label);
				return !isPureText;
			})
			.map(e => {
				if (e.kind === 'Separator') e.kind = vscode.QuickPickItemKind.Separator;
				return e;
			});
	}

	setupUserKeybindings(context);

	context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(e => {
		if (e && e.document.fileName.endsWith('.md')) {
			const fp = e.document.fileName;
			recentFilePaths = [fp, ...recentFilePaths.filter(f => f !== fp)].slice(0, 100);
		}
	}));

	// Copy templates and tags if not present
	const noteDir = getNoteDir();
	if (noteDir) {
		const templatesDir = path.join(noteDir, '_templates');
		const tagsDir = path.join(noteDir, '_tags');

		if (!fs.existsSync(templatesDir)) fs.mkdirSync(templatesDir, { recursive: true });
		if (!fs.existsSync(tagsDir)) fs.mkdirSync(tagsDir, { recursive: true });

		// Write Internalized Templates if missing
		for (const [prefix, content] of Object.entries(INTERNAL_TEMPLATES)) {
			const tPath = path.join(templatesDir, `${prefix}.md`);
			if (!fs.existsSync(tPath)) {
				fs.writeFileSync(tPath, content, 'utf8');
			}
		}

		// Migrate existing tags to have completed: n/a
		fs.readdirSync(tagsDir).forEach(f => {
			if (f.endsWith('.md')) {
				const fp = path.join(tagsDir, f);
				let content = fs.readFileSync(fp, 'utf8');
				if (content.startsWith('---')) {
					content = content.replace(/^completed: .*(\r?\n)?/gm, '');
					content = content.replace(/^---/m, '---\ncompleted: n/a');
					fs.writeFileSync(fp, content, 'utf8');
				}
			}
		});

		const extTagsDir = path.join(context.extensionPath, 'tags');
		if (fs.existsSync(extTagsDir)) {
			fs.readdirSync(extTagsDir).forEach(f => {
				const dest = path.join(tagsDir, f);
				if (!fs.existsSync(dest)) fs.copyFileSync(path.join(extTagsDir, f), dest);
			});
		}
	}

	async function toggleCheckbox() {
		const editor = vscode.window.activeTextEditor;
		if (!editor) return;
		const line = editor.document.lineAt(editor.selection.active.line);
		const text = line.text;
		const match = text.match(/^(\s*)-\s*(?:\[([ xX])\]\s*)?((?:OK|FIXED|NEW|MORE|FAIL|FIX):\s*)?(.*)/);
		if (!match) return;

		const indent = match[1];
		let checkbox = match[2];
		let label = match[3] ? match[3].trim().replace(':', '') : undefined;
		let rest = match[4];

		// Separate text from z-ID in rest
		const zMatch = rest.match(/^(.*?)(\s*z-[0-9]{14,22})?$/);
		let contentText = zMatch ? zMatch[1].trim() : rest.trim();
		let existingZid = zMatch ? zMatch[2] : undefined;

		let currentState = "plain";
		if (!checkbox) {
			currentState = "plain";
		} else if (checkbox === " ") {
			if (label === "NEW" || label === "MORE") currentState = "new";
			else if (label === "FAIL") currentState = "fail_todo";
			else if (label === "FIX") currentState = "fix_todo";
			else currentState = "todo";
		} else if (checkbox === "x") {
			if (label === "FAIL") currentState = "fail_x";
			else if (label === "FIX") currentState = "fix_x";
			else if (label === "OK") currentState = "ok_x";
			else if (label === "FIXED") currentState = "fixed_x";
			else currentState = "done_x";
		} else if (checkbox === "X") {
			if (label === "OK") currentState = "ok_X";
			else if (label === "FIXED") currentState = "fixed_X";
			else currentState = "done_X";
		}

		const mapping = {
			"plain": { next: "todo", prefix: "- [ ] " },
			"todo": { next: "new", prefix: "- [ ] NEW: " },
			"new": { next: "done_X", prefix: "- [X] " },
			"done_x": { next: "done_X", prefix: "- [X] " },
			"done_X": { next: "ok_X", prefix: "- [X] OK: " },
			"ok_x": { next: "ok_X", prefix: "- [X] OK: " },
			"ok_X": { next: "fixed_X", prefix: "- [X] FIXED: " },
			"fixed_x": { next: "fixed_X", prefix: "- [X] FIXED: " },
			"fixed_X": { next: "fail_todo", prefix: "- [ ] FAIL: " },
			"fail_x": { next: "ok_X", prefix: "- [X] OK: " },
			"fail_todo": { next: "fix_todo", prefix: "- [ ] FIX: " },
			"fix_x": { next: "ok_X", prefix: "- [X] OK: " },
			"fix_todo": { next: "plain", prefix: "- " }
		};

		const next = mapping[currentState];
		if (!next) return;

		let newPrefix = next.prefix;

		// Preserve existing zid if present, but don't require or generate new ones
		let finalZid = existingZid || "";

		await editor.edit(e => e.replace(line.range, indent + newPrefix + contentText + finalZid));
	}

	async function shiftPriority(fileItems, refresh, quickPick, direction) {
	for (const item of fileItems) {
		const stats = getFileStats(item.fullPath);
		let currentNum = stats.prioritynum;
		let nextPrio = null;

		if (direction > 0) {
			// Find next higher priority icon
			nextPrio = PRIORITIES.filter(p => p.num > currentNum).sort((a, b) => a.num - b.num)[0];
		} else {
			// Find next lower priority icon
			nextPrio = PRIORITIES.filter(p => p.num < currentNum).sort((a, b) => b.num - a.num)[0];
		}

		if (nextPrio) {
			await setPriority(item.fullPath, nextPrio);
		}
	}
	reFocus(quickPick, refresh);
}

// Activation for new commands
	const help = () => activePicker?.showHelp?.();
	const showActions = (useVisible = false) => {
		if (activePicker) {
			activePicker.showActions?.(useVisible);
		} else {
			onEditorAction('actionMenu');
		}
	};
	const onAction = (a) => activePicker?.onAction?.(a);
	const goBack = () => activePicker?.goBack?.();

	const onEditorAction = async (action) => {
		const editor = vscode.window.activeTextEditor;
		if (!editor) return;
		const fp = editor.document.fileName;
		if (!fp.endsWith('.md')) return;
		const info = parseFile(path.basename(fp));
		if (!info) return;

		const noteDir = getNoteDir() || "";
		const allFiles = getSpecFiles(noteDir);
		const appState = getAppState();
		const availableTags = getTags();
		const stats = getFileStats(fp);
		const mdFile = new MdFile(fp);

		const complIcon = stats.isNA ? EMO.na : (stats.completed ? EMO.done : EMO.todo);
		const openIcon = getFileOpenIcon(fp, appState);

		const fileItem = {
			fullPath: fp,
			label: `${complIcon}${openIcon} ${mdFile.title}`,
			description: mdFile.description,
			detail: mdFile.renderDetail(allFiles, appState, availableTags),
			info,
			isFile: true,
			isCompleted: stats.completed,
			mdFile
		};

		switch (action) {
			case 'markDone': await toggleStatus(fp, true); break;
			case 'markTodo': await toggleStatus(fp, false); break;
			case 'setPriority': showPriorityMenu([fileItem], null, null); break;
			case 'setStatus': showStatusMenu([fileItem], null, null); break;
			case 'manageTags': showItemTagPicker([fileItem], null, null, context); break;
			case 'openMarkdownEditor':
				await vscode.commands.executeCommand('markdown-editor.openEditor', vscode.Uri.file(fp));
				break;
			case 'actionMenu':
				const mockPicker = {
					activeItems: [fileItem],
					selectedItems: [],
					canSelectMany: false,
					refresh: () => {},
					hide: () => {},
					items: [fileItem]
				};
				const menu = new ActionsMenu('Items', mockPicker, context);
				await menu.show();
				break;
			case 'preview': await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(fp)); break;
			case 'closeMarkdownEditor':
				const cmAllFiles = getSpecFiles(getNoteDir() || "");
				const cmPromises = [];
				vscode.window.tabGroups.all.forEach(g => {
					g.tabs.forEach(t => {
						const tPath = getTabPath(t, cmAllFiles);
						if (tPath === fp && isMdEditor(t)) {
							cmPromises.push(vscode.window.tabGroups.close(t));
						}
					});
				});
				await Promise.all(cmPromises);
				break;
			case 'closePreview':
				const cpAllFiles = getSpecFiles(getNoteDir() || "");
				vscode.window.tabGroups.all.forEach(g => {
					g.tabs.forEach(t => {
						const tPath = getTabPath(t, cpAllFiles);
						if (tPath === fp && isMdPreview(t)) {
							vscode.window.tabGroups.close(t);
						}
					});
				});
				break;
		}
	};

	async function closeMarkdownInGroup(allGroups = false) {
		const noteDir = getNoteDir();
		const allFiles = noteDir ? getAllMdFiles(noteDir) : [];
		let tabGroups = [];
		if (allGroups) {
			tabGroups = vscode.window.tabGroups.all;
		} else {
			const activeTab = vscode.window.tabGroups.activeGroup ? vscode.window.tabGroups.activeGroup.activeTab : null;
			if (activeTab) {
				tabGroups = [vscode.window.tabGroups.activeGroup];
			} else {
				// Fallback: try to find a group that has an active tab
				const group = vscode.window.tabGroups.all.find(g => g.activeTab);
				if (group) tabGroups = [group];
			}
		}

		if (tabGroups.length === 0 && !allGroups) {
			tabGroups = vscode.window.tabGroups.all; // Final fallback if only one group
		}

		const promises = [];
		for (const g of tabGroups) {
			if (!g) continue;
			for (const t of g.tabs) {
				const fsPath = getTabPath(t, allFiles);
				if ((fsPath && fsPath.endsWith('.md')) || isMdEditor(t) || isMdPreview(t)) {
					promises.push(vscode.window.tabGroups.close(t));
				}
			}
		}
		await Promise.all(promises);
	}

	const cmds = [
		['wtd.types', () => { showMainMenu(context); }],
		['wtd.help', help],
		['wtd.actions', () => showActions(false)],
		['wtd.actionsAlt', () => showActions(true)],
		['wtd.back', goBack],
		['wtd.cancelBack', () => {
			const p = activePicker || lastUsedPicker;
			if (p && p.cancelBack) p.cancelBack();
		}],
		['wtd.pickRecent', () => showRecentPicker(context)],
		['wtd.open', () => onAction('open')],
		['wtd.openMarkdownEditor', () => {
			if (activePicker) onAction('openMarkdownEditor');
			else onEditorAction('openMarkdownEditor');
		}],
		['wtd.preview', () => {
			if (activePicker) onAction('preview');
			else onEditorAction('preview');
		}],
		['wtd.close', () => onAction('close')],
		['wtd.closeMarkdownEditor', () => {
			if (activePicker) onAction('closeMarkdownEditor');
			else onEditorAction('closeMarkdownEditor');
		}],
		['wtd.closePreview', () => {
			if (activePicker) onAction('closePreview');
			else onEditorAction('closePreview');
		}],
		['wtd.openAlt', () => onAction('openAlt')],
		['wtd.openAltShift', () => onAction('listOpenAll')],
		['wtd.closeAlt', () => onAction('listClosedTop')],
		['wtd.closeAltShift', () => onAction('listClosedAll')],
		['wtd.setPriority', () => {
			if (activePicker) onAction('setPriority');
			else onEditorAction('setPriority');
		}],
		['wtd.setStatus', () => {
			if (activePicker) onAction('setStatus');
			else onEditorAction('setStatus');
		}],
		['wtd.manageTags', () => {
			if (activePicker) onAction('manageTags');
			else onEditorAction('manageTags');
		}],
		['wtd.removeTag', async () => {
			const p = activePicker || lastUsedPicker;
			if (!p || !p.activeTagId) return;
			const selected = p.canSelectMany ? p.selectedItems : p.activeItems;
			const fileItems = selected.filter(i => i.isFile);
			if (fileItems.length === 0) return;

			for (const item of fileItems) {
				let content = fs.readFileSync(item.fullPath, 'utf8');
				const stats = getFileStats(item.fullPath);
				const newTagList = stats.tags.filter(t => t !== p.activeTagId).join(', ');
				content = Yaml.updateField(content, 'tags', newTagList);
				fs.writeFileSync(item.fullPath, content);
			}
			reFocus(p, p.refresh);
			vscode.window.showInformationMessage(`WTD: Removed tag from ${fileItems.length} items`);
		}],
		['wtd.priorityUp', () => {
			const p = activePicker || lastUsedPicker;
			if (!p) return;
			const selected = p.canSelectMany ? p.selectedItems : p.activeItems;
			const fileItems = selected.filter(i => i.isFile);
			if (fileItems.length > 0) shiftPriority(fileItems, p.refresh || (() => {}), p, 1);
		}],
		['wtd.priorityDown', () => {
			const p = activePicker || lastUsedPicker;
			if (!p) return;
			const selected = p.canSelectMany ? p.selectedItems : p.activeItems;
			const fileItems = selected.filter(i => i.isFile);
			if (fileItems.length > 0) shiftPriority(fileItems, p.refresh || (() => {}), p, -1);
		}],
		['wtd.copyAll', () => onAction('copyAll')],
		['wtd.injectAll', () => onAction('injectAll')],
		['wtd.listDone', () => onAction('listDone')],
		['wtd.listTodo', () => onAction('listTodo')],
		['wtd.listUndone', () => onAction('listUndone')],
		['wtd.markDone', () => {
			if (activePicker) onAction('markDone');
			else onEditorAction('markDone');
		}],
		['wtd.markTodo', () => {
			if (activePicker) onAction('markTodo');
			else onEditorAction('markTodo');
		}],
		['wtd.closeAllMarkdownGroup', () => closeMarkdownInGroup(false)],
		['wtd.closeAllMarkdownAllGroups', () => closeMarkdownInGroup(true)],
		['wtd.retitleSelected', () => onAction('retitleSelected')],
		['wtd.toggleMultiSelect', () => {
			const p = activePicker || lastUsedPicker;
			if (!p) return;
			p.updateState?.(null, true);
		}],
		['wtd.newSubitemQuery', () => onAction('newSubitemQuery')],
		['wtd.focus', () => {
			const p = activePicker || lastUsedPicker;
			if (p) {
				updateActivePicker(p);
				p.show();
				reFocus(p, p.refresh);
			}
		}],
		['wtd.copyAsZdash', () => {
			const p = activePicker || lastUsedPicker;
			if (!p) return;
			const selected = p.activeItems[0];
			if (!selected || !selected.isFile) return;
			const stats = getFileStats(selected.fullPath);
			if (stats.zdot) {
				const zdash = stats.zdot.replace(/^z\./, 'z-');
				vscode.env.clipboard.writeText(zdash);
				vscode.window.showInformationMessage(`WTD: Copied ${zdash} to clipboard`);
				vscode.window.setStatusBarMessage(`WTD: Copied ${zdash} to clipboard`, 3000);
			} else {
				vscode.window.showWarningMessage("WTD: Focused item has no zdot");
			}
		}],
		['wtd.openCurrentType', () => {
			const editor = vscode.window.activeTextEditor;
			if (!editor) return;
			const filename = path.basename(editor.document.fileName);
			const info = parseFile(filename);
			if (!info) return;
			const spec = SPECS.find(s => s.prefix === info.prefix);
			if (!spec) return;
			showTypePicker(spec, context, getOpenPaths(), false, info);
		}],
		['wtd.copyWikilink', async () => {
			const editor = vscode.window.activeTextEditor;
			if (!editor) return;
			const filename = path.basename(editor.document.fileName);
			const info = parseFile(filename);
			if (!info) return;
			const wikilink = `[[${path.basename(filename, '.md')}]]`;
			await vscode.env.clipboard.writeText(wikilink);
			vscode.window.showInformationMessage(`WTD: Copied ${wikilink} to clipboard`);
		}],
		['wtd.appendTaskToFeature', async () => {
			const editor = vscode.window.activeTextEditor;
			if (!editor) return;
			const filename = path.basename(editor.document.fileName);
			const info = parseFile(filename);
			if (!info) return;
			const wikilink = `[[${path.basename(filename, '.md')}]]`;
			const noteDir = getNoteDir();
			if (!noteDir) return;
			const featureDir = path.join(noteDir, 'features');
			if (!fs.existsSync(featureDir)) return;
			const featureFiles = getAllMdFiles(featureDir);
			const targetFile = featureFiles.find(f => path.basename(f).toLowerCase().includes('ai-feature-tasks'));
			if (targetFile) {
				let content = fs.readFileSync(targetFile, 'utf8');
				if (content.includes(wikilink)) {
					const doc = await vscode.workspace.openTextDocument(targetFile);
					const editor = await vscode.window.showTextDocument(doc);
					const text = doc.getText();
					const index = text.indexOf(wikilink);
					if (index !== -1) {
						const pos = doc.positionAt(index);
						editor.selection = new vscode.Selection(pos, pos);
						editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
					}
					vscode.window.showInformationMessage(`WTD: Found existing ${wikilink} in ${path.basename(targetFile)}`);
					return;
				}
				if (content.includes('## AI Tasks')) {
					content = content.replace(/(## AI Tasks\r?\n)/, `$1- ${wikilink}\n`);
				} else {
					content += `\n\n## AI Tasks\n- ${wikilink}\n`;
				}
				fs.writeFileSync(targetFile, content, 'utf8');
				vscode.window.showInformationMessage(`WTD: Appended ${wikilink} to ${path.basename(targetFile)}`);
			} else {
				vscode.window.showWarningMessage("WTD: Could not find 'AI Feature Tasks' file in features directory.");
			}
		}],
		['wtd.toggleCheckbox', toggleCheckbox],
		['wtd.findReferences', async () => {
			const p = activePicker || lastUsedPicker;
			if (!p) return;
			const selected = p.activeItems[0];
			if (!selected || !selected.isFile) return;
			const stats = getFileStats(selected.fullPath);
			if (!stats.zdot) {
				vscode.window.showWarningMessage("WTD: Focused item has no zdot");
				return;
			}
			const zdash = stats.zdot.replace(/^z\./, 'z-');
			const noteDir = getNoteDir();
			const allFiles = getAllMdFiles(noteDir);
			const matched = [];

			await vscode.window.withProgress({
				location: vscode.ProgressLocation.Notification,
				title: `Searching for references to ${zdash}`,
				cancellable: false
			}, async () => {
				for (const f of allFiles) {
					try {
						const content = fs.readFileSync(f, 'utf8');
						if (content.includes(zdash)) matched.push(f);
					} catch (e) {}
				}
			});

			if (matched.length === 0) {
				vscode.window.showInformationMessage(`WTD: No references found for ${zdash}`);
			} else {
				if (p.hide) p.hide();
				showTypePicker({ name: `References: ${zdash}`, prefix: "REF", icon: EMO.search }, context, new Set(), true, null, matched);
			}
		}]
	];
	SPECS.forEach(s => { cmds.push([`wtd.${s.name.toLowerCase()}`, () => { showTypePicker(s, context, new Set(), false); }]); });
	cmds.forEach(([id, fn]) => { context.subscriptions.push(vscode.commands.registerCommand(id, fn)); });
}

exports.activate = activate;
