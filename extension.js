const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ==========================
// CONFIGURATION & SPECS
// ==========================
const MODES = ['New', 'Open', 'Copy', 'Inject', 'Done', 'Undone', 'Retitle'];
const MODE_ICONS = { New: '✨', Open: '📖', Copy: '📋', Inject: '💉', Done: '✅', Undone: '☑️', Retitle: '🖋️' };
const MODE_CHARS = { New: 'N', Open: 'O', Copy: 'C', Inject: 'I', Done: 'D', Undone: 'U', Retitle: 'R' };
const MULTI_SUPPORTED_MODES = ['Open', 'Copy', 'Inject', 'Done', 'Undone'];
const ICON_DONE = "✅", ICON_TODO = "☑️", ICON_OPEN = "🔵", ICON_CLOSED = "⚫", ICON_CURSOR = "🔹", CLEAR_SPACER = "⠀", DEAD_CURSOR = "⠀⠀";

const SPECS = [
	{ prefix: 'A', name: 'Associates', icon: '😎', desc: 'Contacts, Owners, Managers' },
	{ prefix: 'B', name: 'Bugs', icon: '🐞', desc: 'Defects, Deficiencies, Errors' },
	{ prefix: 'C', name: 'Classes', icon: '🏫', desc: 'Coding Classes' },
	{ prefix: 'D', name: 'Docs', icon: '📝', desc: 'Technical and User Docs' },
	{ prefix: 'E', name: 'Epics', icon: '⚜️', desc: 'Series of Goals' },
	{ prefix: 'F', name: 'Features', icon: '🍿', desc: 'Features of the Application' },
	{ prefix: 'G', name: 'Givens', icon: '🧊', desc: 'Assumptions' },
	{ prefix: 'H', name: 'Hacks', icon: '🪓', desc: 'Workarounds and Unsolvables' },
	{ prefix: 'I', name: 'Instructions', icon: '✨', desc: 'Walkthroughs' },
	{ prefix: 'J', name: 'Jobs', icon: '🏃‍♂️', desc: 'Threading, Batching, Agents' },
	{ prefix: 'K', name: 'Keys', icon: '⌨️', desc: 'Keyboard' },
	{ prefix: 'L', name: 'Libraries', icon: '📚', desc: 'Libraries Required/Potential' },
	{ prefix: 'M', name: 'Modules', icon: '💠', desc: 'Code Modules' },
	{ prefix: 'N', name: 'Next', icon: '🚀', desc: 'Next Steps, Roadmap' },
	{ prefix: 'O', name: 'Objects', icon: '🔰', desc: 'Data, Output' },
	{ prefix: 'P', name: 'Products', icon: '📦', desc: 'Product Flavors' },
	{ prefix: 'Q', name: 'Queries', icon: '❓', desc: 'Code Queries' },
	{ prefix: 'R', name: 'Repo', icon: '🤹‍♂️', desc: 'Repo, Checkins, Branches' },
	{ prefix: 'S', name: 'Specs', icon: '🔬', desc: 'Software Specs' },
	{ prefix: 'T', name: 'Tasks', icon: '🔨', desc: 'Developer Tasks' },
	{ prefix: 'U', name: 'Usecases', icon: '🛤️', desc: 'Operational Paths' },
	{ prefix: 'V', name: 'Versions', icon: '📇', desc: 'Build Versions' },
	{ prefix: 'W', name: 'Workspaces', icon: '📐', desc: 'Platforms, Environments' },
	{ prefix: 'X', name: 'Xtensions', icon: '🧩', desc: 'Extensions' },
	{ prefix: 'Y', name: 'Why', icon: '⛎', desc: 'Human Questions' },
	{ prefix: 'Z', name: 'Zone', icon: '🏈', desc: 'Divisions' }
].map(s => {
	return { ...s, folder: s.name.toLowerCase(), separator: '-' };
});

let activePicker = null;

// ==========================
// PROGRAMMATIC BINDING SETUP
// ==========================

async function setupUserKeybindings(context) {
	const platform = process.platform;
	let configPath = '';
	if (platform === 'win32') { configPath = path.join(process.env.APPDATA, 'Code', 'User', 'keybindings.json'); }
	else if (platform === 'darwin') { configPath = path.join(os.homedir(), 'Library', 'Application Support', 'Code', 'User', 'keybindings.json'); }
	else { configPath = path.join(os.homedir(), '.config', 'Code', 'User', 'keybindings.json'); }

	if (!fs.existsSync(configPath)) { return; }

	const newBindings = [
		{ "command": "wtd.cycleNext", "key": "alt+right", "when": "wtdPickerVisible" },
		{ "command": "wtd.cyclePrev", "key": "alt+left", "when": "wtdPickerVisible" },
		{ "command": "wtd.cycleHome", "key": "alt+home", "when": "wtdPickerVisible" },
		{ "command": "wtd.cycleEnd", "key": "alt+end", "when": "wtdPickerVisible" },
		{ "command": "wtd.modeNew", "key": "alt+n", "when": "wtdPickerVisible" },
		{ "command": "wtd.modeOpen", "key": "alt+o", "when": "wtdPickerVisible" },
		{ "command": "wtd.modeCopy", "key": "alt+c", "when": "wtdPickerVisible" },
		{ "command": "wtd.modeInject", "key": "alt+i", "when": "wtdPickerVisible" },
		{ "command": "wtd.modeDone", "key": "alt+d", "when": "wtdPickerVisible" },
		{ "command": "wtd.modeUndone", "key": "alt+u", "when": "wtdPickerVisible" },
		{ "command": "wtd.modeRetitle", "key": "alt+r", "when": "wtdPickerVisible" },
		{ "command": "wtd.selToggle", "key": "alt+1", "when": "wtdPickerVisible" }
	];

	try {
		const raw = fs.readFileSync(configPath, 'utf8');
		const currentBindings = JSON.parse(raw.replace(/\/\/.*/g, ''));
		const missing = newBindings.filter(nb => {
			return !currentBindings.some(cb => { return cb.command === nb.command; });
		});

		if (missing.length === 0) { return; }

		const answer = await vscode.window.showInformationMessage(
			`WTD: Detected ${missing.length} missing user keybindings. Inject them?`,
			"Yes", "No"
		);

		if (answer === "Yes") {
			const updated = [...currentBindings, ...missing];
			fs.writeFileSync(configPath, JSON.stringify(updated, null, 4), 'utf8');
			vscode.window.showInformationMessage("WTD: Keybindings injected.");
		}
	} catch (e) { console.error(e); }
}

// ==========================
// UTILITIES
// ==========================

function setWtdContext(visible) {
	vscode.commands.executeCommand('setContext', 'wtdPickerVisible', visible);
}

function getNoteDir() {
	const config = vscode.workspace.getConfiguration('wtd');
	const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
	return root ? path.join(root, config.get('noteFolder') || "notes") : null;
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

function slugify(text) {
	return text.toString().toLowerCase().replace(/\s+/g, '-').replace(/[^\w\-]+/g, '').replace(/\-\-+/g, '-').replace(/^-+/, '').replace(/-+$/, '');
}

function parseFile(fileName) {
	const match = fileName.match(/^([A-Z])-([\d.]+)(?:-(.*))?\.md$/);
	if (!match) { return null; }
	return { prefix: match[1], idPath: match[2], slug: (match[3] || "").replace('.md', ''), fullName: fileName, spec: SPECS.find(s => { return s.prefix === match[1]; }) };
}

function getYaml(text) {
	const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (!match) { return {}; }
	const yaml = {};
	match[1].split(/\r?\n/).forEach(line => {
		const parts = line.split(':');
		if (parts.length >= 2) { yaml[parts[0].trim()] = parts.slice(1).join(':').trim(); }
	});
	return yaml;
}

function getModeSeparator(currentMode) {
	return MODES.map(m => {
		const active = m === currentMode;
		return (active ? ICON_CURSOR : DEAD_CURSOR) + MODE_ICONS[m] + MODE_CHARS[m];
	}).join(" ");
}

function getFileStats(filePath) {
	const stats = fs.statSync(filePath);
	const content = fs.readFileSync(filePath, 'utf8');
	const yaml = getYaml(content);
	return {
		yaml,
		mtime: stats.mtime,
		updated: yaml.updated || 'N/A',
		created: yaml.created || 'N/A',
		completed: !!yaml.completed
	};
}

// ==========================
// PICKER UI
// ==========================

async function showMainMenu(context) {
	const noteDir = getNoteDir();
	const files = getAllMdFiles(noteDir);
	const openPaths = new Set(vscode.window.tabGroups.all.flatMap(g => { return g.tabs; }).map(t => { return t.input?.uri?.fsPath; }));
	setWtdContext(true);

	// Stats for "ALL"
	const allYaml = files.map(f => { return getFileStats(f); });
	const allDone = allYaml.filter(d => { return d.completed; }).length;
	const allNewest = allYaml.length ? new Date(Math.max(...allYaml.map(d => { return d.mtime; }))).toISOString().slice(0, 10) : 'N/A';
	const allOldest = allYaml.length ? allYaml.reduce((a, b) => { return (a.yaml.created || '9999') < (b.yaml.created || '9999') ? a : b; }).yaml.created?.slice(0, 10) : 'N/A';

	const items = [
		{ label: `${files.length} ${ICON_DONE}${allDone} ${ICON_TODO}${files.length - allDone}`, kind: vscode.QuickPickItemKind.Separator },
		{ label: `🌐 ALL ITEMS`, description: "View every file across all types", detail: `Update: ${allNewest} | Created: ${allOldest}`, isAll: true }
	];

	SPECS.forEach(s => {
		const tFiles = files.filter(f => { return parseFile(path.basename(f))?.prefix === s.prefix; });
		if (tFiles.length === 0) {
			items.push({ label: `${s.icon} ${s.prefix} ${s.name}`, description: s.desc, detail: "No items", spec: s });
		} else {
			const data = tFiles.map(f => { return getFileStats(f); });
			const done = data.filter(d => { return d.completed; }).length;
			const newest = new Date(Math.max(...data.map(d => { return d.mtime; }))).toISOString().slice(0, 10);
			const oldest = data.length ? data.reduce((a, b) => { return (a.yaml.created || '9999') < (b.yaml.created || '9999') ? a : b; }).yaml.created?.slice(0, 10) : 'N/A';

			items.push({ label: `${tFiles.length} ${ICON_DONE}${done} ${ICON_TODO}${tFiles.length - done}`, kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: `${s.icon} ${s.prefix} ${s.name}`, description: s.desc, detail: `Update: ${newest} | Created: ${oldest}`, spec: s });
		}
	});

	const pick = await vscode.window.showQuickPick(items, {
		placeHolder: "WTD: Select Category",
		onDidHide: () => { setWtdContext(false); }
	});

	if (pick) {
		if (pick.isAll) { showTypePicker({ name: "All", icon: "🌐", prefix: "*" }, context, openPaths, true); }
		else if (pick.spec) { showTypePicker(pick.spec, context, openPaths, false); }
	}
}

async function showTypePicker(spec, context, openPaths, isAllMode) {
	const noteDir = getNoteDir();
	if (!noteDir) { return; }
	setWtdContext(true);

	let mode = context.workspaceState.get('wtdMode', 'Open');
	let multiSelect = false;
	const quickPick = vscode.window.createQuickPick();
	activePicker = quickPick;

	const refresh = (focusFirst = false) => {
		const allFiles = getAllMdFiles(noteDir);
		const items = [];
		const isMultiSupported = MULTI_SUPPORTED_MODES.includes(mode);

		// Prompt Hint Text
		const modeHints = MODES.map(m => MODE_ICONS[m] + MODE_CHARS[m]).join(" ");
		const multiPart = isMultiSupported ? ` ${multiSelect ? "✔️ 1" : CLEAR_SPACER + "  "}` : "";
		quickPick.prompt = `alt+ ←→ home|end ${getModeSeparator(mode)}${multiPart}`;

		// Mode Switcher Item
		items.push({ label: "Select Action", kind: vscode.QuickPickItemKind.Separator });
		items.push({
			label: "",
			description: `$(sync) Mode: ${MODE_ICONS[mode]} ${mode}`,
			// detail: `[Alt+L/R Cycle]${isMultiSupported ? ' | [Alt+1 Toggle Multi]' : ''}`,
			isModeItem: true,
			alwaysShow: true
		});

		// Filter files
		let typeFiles = allFiles.filter(f => {
			const info = parseFile(path.basename(f));
			return info && (isAllMode || info.prefix === spec.prefix);
		}).map(f => {
			const info = parseFile(path.basename(f));
			const stats = getFileStats(f);
			const children = allFiles.filter(cf => { return path.basename(cf).startsWith(`${info.prefix}-${info.idPath}.`); });
			const childData = children.map(cf => { return getFileStats(cf); });
			const cDone = childData.filter(cd => { return cd.completed; }).length;
			return { path: f, info, stats, childStats: { total: children.length, done: cDone, todo: children.length - cDone } };
		}).sort((a, b) => { return b.stats.mtime - a.stats.mtime; });

		// Logic for Create/Retitle
		const userInput = quickPick.value.trim();
		const collision = userInput && typeFiles.find(f => { return f.info.slug === slugify(userInput); });
		if (!collision && userInput && mode === 'New' && !isAllMode) {
			items.push({ label: `$(plus) Create New: "${userInput}"`, isNewAction: true, alwaysShow: true, val: userInput });
		}
		if (!collision && userInput && mode === 'Retitle') {
			items.push({ label: `$(edit) Retitle Selected to: "${userInput}"`, isRetitleAction: true, alwaysShow: true, val: userInput });
		}

		typeFiles.forEach(f => {
			if (mode === 'Done' && f.stats.completed) { return; }
			if (mode === 'Undone' && !f.stats.completed) { return; }

			const fileSpec = f.info.spec || spec;
			if (f.childStats.total > 0) {
				items.push({ label: `${f.childStats.total} ${ICON_DONE}${f.childStats.done} ${ICON_TODO}${f.childStats.todo} ${fileSpec.name} ${fileSpec.icon}`, kind: vscode.QuickPickItemKind.Separator });
			} else {
				items.push({ label: `${fileSpec.name} ${fileSpec.icon}`, kind: vscode.QuickPickItemKind.Separator });
			}

			items.push({
				label: `${f.stats.completed ? ICON_DONE : ICON_TODO}${openPaths.has(f.path) ? ICON_OPEN : ICON_CLOSED} ${f.stats.yaml.title || f.info.slug || f.info.idPath}`,
				description: f.stats.yaml.description || "",
				detail: `${f.stats.updated} | ${f.stats.created}`,
				fullPath: f.path,
				info: f.info,
				isFile: true,
				isCompleted: f.stats.completed
			});
		});

		quickPick.canSelectMany = multiSelect && isMultiSupported;
		quickPick.items = items;
		if (focusFirst && items.length > 2) { quickPick.activeItems = [items[2]]; }
	};

	quickPick.onDidChangeValue(() => { refresh(); });
	quickPick.onDidHide(() => { activePicker = null; setWtdContext(false); });
	quickPick.updateState = (m, toggle, focusFirst = true) => {
		if (m) { mode = m; }
		if (toggle) { multiSelect = MULTI_SUPPORTED_MODES.includes(mode) ? !multiSelect : false; }
		refresh(focusFirst);
	};

	quickPick.onDidAccept(async () => {
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems;
		if (!selected.length) { return; }

		if (selected[0].isModeItem) {
			const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
			quickPick.updateState(next, false, false);
			return;
		}

		if (selected[0].isNewAction) {
			await createNewFile(spec, selected[0].val);
			quickPick.hide();
			return;
		}

		for (const item of selected) {
			if (!item.isFile) { continue; }
			if (mode === 'Open' || (mode === 'New' && slugify(quickPick.value) === item.info.slug)) {
				await toggleStatus(item.fullPath, !item.isCompleted);
				vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(item.fullPath)));
				quickPick.hide();
			} else if (mode === 'Copy') {
				vscode.env.clipboard.writeText(`[[${path.basename(item.fullPath, '.md')}]]`);
				vscode.window.setStatusBarMessage(`Copied ${item.info.idPath}`, 2000);
			} else if (mode === 'Inject') {
				const ed = vscode.window.activeTextEditor;
				if (ed) { await ed.edit(e => { e.insert(ed.selection.active, `[[${path.basename(item.fullPath, '.md')}]]\n`); }); }
			} else if (mode === 'Done') { await toggleStatus(item.fullPath, true); }
			else if (mode === 'Undone') { await toggleStatus(item.fullPath, false); }
			else if (mode === 'Retitle' && quickPick.value) { await retitleFile(item.fullPath, item.info, quickPick.value.trim()); }
			else if (mode === 'New') { await createNewFile(item.info.spec, quickPick.value.trim(), item.info); quickPick.hide(); }
		}
		if (['Copy', 'Done', 'Undone', 'Retitle', 'Inject'].includes(mode) && !quickPick.canSelectMany) { refresh(); }
		else if (!quickPick.canSelectMany) { quickPick.hide(); }
	});

	refresh();
	quickPick.show();
}

// ==========================
// FILE OPERATIONS
// ==========================

function toggleStatus(fp, status) {
	let content = fs.readFileSync(fp, 'utf8');
	const info = parseFile(path.basename(fp));
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	content = status ? content.replace(/(updated: .*)/, `$1\ncompleted: ${now}`) : content.replace(/^completed: .*\r?\n?/m, '');
	fs.writeFileSync(fp, content, 'utf8');
	vscode.window.setStatusBarMessage(`WTD: ${status ? 'Done' : 'Todo'} ${info.idPath}`, 2000);
}

async function retitleFile(fp, info, title) {
	let content = fs.readFileSync(fp, 'utf8');
	content = content.replace(/^title: .*/m, `title: ${title}`);
	fs.writeFileSync(fp, content, 'utf8');
	const newPath = path.join(path.dirname(fp), `${info.prefix}-${info.idPath}-${slugify(title)}.md`);
	if (fp !== newPath) { fs.renameSync(fp, newPath); }
	vscode.window.setStatusBarMessage(`WTD: Retitled to ${title}`, 2000);
}

async function createNewFile(spec, name, parent = null) {
	const dir = path.join(getNoteDir(), spec.folder);
	if (!fs.existsSync(dir)) { fs.mkdirSync(dir, { recursive: true }); }
	const slug = slugify(name), files = fs.readdirSync(dir);
	let id = "0001";
	if (parent) {
		let max = 0;
		files.filter(f => { return f.startsWith(`${parent.prefix}-${parent.idPath}.`); }).forEach(f => {
			const m = f.match(new RegExp(`^${parent.prefix}-${parent.idPath}\\.(\\d+)`));
			if (m) { max = Math.max(max, parseInt(m[1])); }
		});
		id = `${parent.idPath}.${String(max + 1).padStart(4, '0')}`;
	} else {
		let max = 0;
		files.forEach(f => {
			const m = f.match(new RegExp(`^${spec.prefix}-(\\d+)-`));
			if (m) { max = Math.max(max, parseInt(m[1])); }
		});
		id = String(max + 1).padStart(4, '0');
	}
	const fp = path.join(dir, `${spec.prefix}-${id}-${slug}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	fs.writeFileSync(fp, `---\ntitle: ${name}\ndescription: \ncreated: ${now}\nupdated: ${now}\ntags: \n---\n# Children\n# Siblings\n# Parent`);
	vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(fp)));
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	setupUserKeybindings(context);
	const setMode = (m) => { context.workspaceState.update('wtdMode', m); if (activePicker) { activePicker.updateState(m); } };
	const cycle = (dir) => {
		let m = context.workspaceState.get('wtdMode', 'Open'), idx = MODES.indexOf(m);
		if (dir === 'home') { idx = 0; } else if (dir === 'end') { idx = MODES.length - 1; }
		else { idx = (idx + (dir === 'next' ? 1 : -1) + MODES.length) % MODES.length; }
		setMode(MODES[idx]);
	};

	const cmds = [
		['wtd.types', () => { showMainMenu(context); }],
		['wtd.cycleNext', () => { cycle('next'); }],
		['wtd.cyclePrev', () => { cycle('prev'); }],
		['wtd.cycleHome', () => { cycle('home'); }],
		['wtd.cycleEnd', () => { cycle('end'); }],
		['wtd.modeNew', () => { setMode('New'); }],
		['wtd.modeOpen', () => { setMode('Open'); }],
		['wtd.modeCopy', () => { setMode('Copy'); }],
		['wtd.modeInject', () => { setMode('Inject'); }],
		['wtd.modeDone', () => { setMode('Done'); }],
		['wtd.modeUndone', () => { setMode('Undone'); }],
		['wtd.modeRetitle', () => { setMode('Retitle'); }],
		['wtd.selToggle', () => { activePicker?.updateState(null, true); }]
	];
	SPECS.forEach(s => { cmds.push([`wtd.${s.name.toLowerCase()}`, () => { showTypePicker(s, context, new Set(), false); }]); });
	cmds.forEach(([id, fn]) => { context.subscriptions.push(vscode.commands.registerCommand(id, fn)); });
}

exports.activate = activate;