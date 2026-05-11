const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ==========================
// CONFIGURATION & SPECS
// ==========================
const MODES = ['New', 'Open', 'Copy', 'Inject', 'Done', 'Undone', 'Retitle'];
const MODE_ICONS = { New: '✨', Open: '📖', Copy: '📋', Inject: '💉', Done: '✅', Undone: '☑️', Retitle: '🖋️' };
const MULTI_SUPPORTED_MODES = ['Open', 'Copy', 'Inject', 'Done', 'Undone'];
const ICON_DONE = "✅", ICON_TODO = "☑️";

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

async function setupUserKeybindings() {
	const answer = await vscode.window.showInformationMessage(
		"WTD: Would you like to inject user keybindings into your keybindings.json file?",
		"Yes", "No"
	);

	if (answer !== "Yes") {
		return;
	}

	const platform = process.platform;
	let configPath = '';

	if (platform === 'win32') {
		configPath = path.join(process.env.APPDATA, 'Code', 'User', 'keybindings.json');
	} else if (platform === 'darwin') {
		configPath = path.join(os.homedir(), 'Library', 'Application Support', 'Code', 'User', 'keybindings.json');
	} else {
		configPath = path.join(os.homedir(), '.config', 'Code', 'User', 'keybindings.json');
	}

	if (!fs.existsSync(configPath)) {
		return;
	}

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
		let content = fs.readFileSync(configPath, 'utf8').trim();
		let bindings = [];

		if (content) {
			const cleanJson = content.replace(/\/\/.*/g, '');
			bindings = JSON.parse(cleanJson);
		}

		let added = false;
		newBindings.forEach(nb => {
			if (!bindings.find(b => { return b.command === nb.command; })) {
				bindings.push(nb);
				added = true;
			}
		});

		if (added) {
			fs.writeFileSync(configPath, JSON.stringify(bindings, null, 4), 'utf8');
			vscode.window.showInformationMessage("WTD: User Keybindings successfully injected.");
		}
	} catch (err) {
		console.error("Failed to update keybindings.json", err);
	}
}

// ==========================
// UTILITIES
// ==========================

function setWtdContext(visible) {
	vscode.commands.executeCommand('setContext', 'wtdPickerVisible', visible);
}

function getNoteDir() {
	const config = vscode.workspace.getConfiguration('wtd');
	const noteFolder = config.get('noteFolder') || "notes";
	const root = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
	return root ? path.join(root, noteFolder) : null;
}

function getAllMdFiles(dir, fileList = []) {
	if (!dir || !fs.existsSync(dir)) {
		return fileList;
	}
	const files = fs.readdirSync(dir);
	files.forEach(file => {
		const filePath = path.join(dir, file);
		if (fs.statSync(filePath).isDirectory()) {
			getAllMdFiles(filePath, fileList);
		} else if (file.endsWith('.md')) {
			fileList.push(filePath);
		}
	});
	return fileList;
}

function slugify(text) {
	return text.toString().toLowerCase().replace(/\s+/g, '-').replace(/[^\w\-]+/g, '').replace(/\-\-+/g, '-').replace(/^-+/, '').replace(/-+$/, '');
}

function parseFile(fileName) {
	const match = fileName.match(/^([A-Z])-([\d.]+)(?:-(.*))?\.md$/);
	if (match) {
		return { prefix: match[1], idPath: match[2], slug: match[3] || "", fullName: fileName.replace('.md', ''), spec: SPECS.find(s => { return s.prefix === match[1]; }) };
	}
	return null;
}

function getYaml(text) {
	const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (!match) {
		return {};
	}
	const yaml = {};
	match[1].split(/\r?\n/).forEach(line => {
		const parts = line.split(':');
		if (parts.length >= 2) {
			yaml[parts[0].trim()] = parts.slice(1).join(':').trim();
		}
	});
	return yaml;
}

function writePreserveMtime(filePath, content) {
	const stat = fs.statSync(filePath);
	fs.writeFileSync(filePath, content, 'utf8');
	fs.utimesSync(filePath, stat.atime, stat.mtime);
}

// ==========================
// ACTIONS
// ==========================

async function toggleCompletion(fullPath, status) {
	let text = fs.readFileSync(fullPath, 'utf8');
	const info = parseFile(path.basename(fullPath));
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	text = status ? text.replace(/(updated: .*)/, `$1\ncompleted: ${now}`) : text.replace(/^completed: .*\r?\n?/m, '');
	writePreserveMtime(fullPath, text);

	const allFiles = getAllMdFiles(getNoteDir());
	const target = `${status ? "[ ]" : "[X]"} [[${info.prefix}-${info.idPath}]]`;
	const replace = `${status ? "[X]" : "[ ]"} [[${info.prefix}-${info.idPath}]]`;
	for (const f of allFiles) {
		let content = fs.readFileSync(f, 'utf8');
		if (content.includes(target)) {
			writePreserveMtime(f, content.split(target).join(replace));
		}
	}
	vscode.window.setStatusBarMessage(`WTD: ${status ? 'Done' : 'Undone'} - ${info.idPath}`, 3000);
}

async function retitleFile(fullPath, info, newTitle) {
	let content = fs.readFileSync(fullPath, 'utf8');
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	content = content.replace(/^title: .*/m, `title: ${newTitle}`);
	content = content.replace(/^updated: .*/m, `updated: ${now}`);
	writePreserveMtime(fullPath, content);

	const newSlug = slugify(newTitle);
	const newFileName = `${info.prefix}-${info.idPath}-${newSlug}.md`;
	const newPath = path.join(path.dirname(fullPath), newFileName);

	if (fullPath !== newPath) {
		fs.renameSync(fullPath, newPath);
	}
	vscode.window.showInformationMessage(`Retitled to: ${newTitle}`);
}

// ==========================
// PICKER UI
// ==========================

async function showMainMenu(context) {
	const noteDir = getNoteDir();
	const files = getAllMdFiles(noteDir);
	setWtdContext(true);

	const stats = SPECS.map(s => {
		const tFiles = files.filter(f => { return parseFile(path.basename(f))?.prefix === s.prefix; });
		const yamlData = tFiles.map(f => { return { yaml: getYaml(fs.readFileSync(f, 'utf8')), stat: fs.statSync(f) }; });
		const done = yamlData.filter(y => { return y.yaml.completed; }).length;
		const lastUpd = yamlData.length ? new Date(Math.max(...yamlData.map(y => { return y.stat.mtime; }))).toISOString().slice(0, 10) : 'N/A';
		const firstCreated = yamlData.length ? yamlData.reduce((a, b) => { return (a.yaml.created < b.yaml.created ? a : b); }).yaml.created?.slice(0, 10) : 'N/A';
		return { spec: s, total: tFiles.length, done, todo: tFiles.length - done, lastUpd, firstCreated };
	});

	const items = stats.map(s => {
		return [
			{ label: `${s.total} ${ICON_DONE}${s.done} ${ICON_TODO}${s.todo}`, kind: vscode.QuickPickItemKind.Separator },
			{ label: `${s.spec.prefix} ${s.spec.name}`, description: s.spec.desc, detail: `${s.lastUpd} | ${s.firstCreated}`, spec: s.spec }
		];
	}).flat();

	const pick = await vscode.window.showQuickPick(items, { placeHolder: "WTD: Select Category", onDidHide: () => { setWtdContext(false); } });
	if (pick && pick.spec) {
		showTypePicker(pick.spec, context);
	}
}

async function showTypePicker(spec, context) {
	const noteDir = getNoteDir();
	if (!noteDir) { return; }
	setWtdContext(true);

	let mode = context.workspaceState.get('wtdMode', 'Open');
	let multiSelect = false;
	const quickPick = vscode.window.createQuickPick();
	activePicker = quickPick;

	const refresh = (focusFirst = false) => {
		const files = getAllMdFiles(noteDir);
		const items = [];
		const userInput = quickPick.value.trim(), targetSlug = slugify(userInput);

		const isMultiSupported = MULTI_SUPPORTED_MODES.includes(mode);
		const currentSelectionText = multiSelect ? 'MULTIPLE 👥' : 'SINGLE 👤';

		items.push({
			label: `$(sync) MODE: ${mode.toUpperCase()} ${MODE_ICONS[mode]}`,
			description: isMultiSupported ? `Selection: ${currentSelectionText}` : "",
			detail: `[Alt+L/R Cycle]${isMultiSupported ? ' | [Alt+1 Toggle Multi]' : ''}`,
			isModeItem: true,
			alwaysShow: true
		});

		let typeFiles = files.filter(f => { return parseFile(path.basename(f))?.prefix === spec.prefix; })
			.map(f => { return { path: f, info: parseFile(path.basename(f)), yaml: getYaml(fs.readFileSync(f, 'utf8')), stat: fs.statSync(f) }; })
			.sort((a, b) => { return b.stat.mtime - a.stat.mtime; });

		const collision = targetSlug && typeFiles.find(f => { return f.info.slug === targetSlug; });
		if (!collision && userInput && mode === 'New') {
			items.push({ label: `$(plus) Create New: "${userInput}"`, isNewAction: true, alwaysShow: true, val: userInput });
		}
		if (!collision && userInput && mode === 'Retitle') {
			items.push({ label: `$(edit) Retitle Selected to: "${userInput}"`, isRetitleAction: true, alwaysShow: true, val: userInput });
		}

		items.push({ label: `${spec.name}`, kind: vscode.QuickPickItemKind.Separator });

		typeFiles.forEach(f => {
			if (mode === 'Done' && f.yaml.completed) { return; }
			if (mode === 'Undone' && !f.yaml.completed) { return; }
			items.push({
				label: `${spec.icon}${f.yaml.completed ? ICON_DONE : ICON_TODO} ${f.yaml.title || f.info.slug || f.info.idPath}`,
				detail: f.yaml.tags || "",
				fullPath: f.path,
				info: f.info,
				isFile: true,
				isCompleted: !!f.yaml.completed
			});
		});

		// Fix UI behavior: Reset canSelectMany before setting items to ensure checkboxes render correctly
		quickPick.canSelectMany = multiSelect && isMultiSupported;
		quickPick.items = items;

		if (focusFirst && items.length > 2) {
			quickPick.activeItems = [items[2]];
		}
	};

	quickPick.onDidChangeValue(() => { refresh(); });
	quickPick.onDidHide(() => { activePicker = null; setWtdContext(false); });

	quickPick.updateState = (newMode, multiToggle = false) => {
		if (newMode) {
			mode = newMode;
		}
		if (multiToggle) {
			// Only allow toggle if supported by current mode
			if (MULTI_SUPPORTED_MODES.includes(mode)) {
				multiSelect = !multiSelect;
			} else {
				multiSelect = false;
			}
		}
		refresh(true);
		quickPick.placeholder = `[${spec.icon} ${spec.name}] Mode: ${mode}`;
	};

	quickPick.onDidAccept(async () => {
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems;
		if (!selected.length) { return; }

		// Logic for Mode cycling via Enter
		if (selected[0].isModeItem) {
			const idx = MODES.indexOf(mode);
			const nextMode = MODES[(idx + 1) % MODES.length];
			quickPick.updateState(nextMode);
			return;
		}

		if (selected[0].isNewAction) {
			await createNewFile(spec, selected[0].val);
			quickPick.hide();
			return;
		}

		for (const item of selected) {
			if (!item.isFile) { continue; }
			const link = `[[${path.basename(item.fullPath, '.md')}]]`;
			if (mode === 'Open' || (mode === 'New' && slugify(quickPick.value) === item.info.slug)) {
				await toggleCompletion(item.fullPath, !item.isCompleted);
				const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(item.fullPath));
				await vscode.window.showTextDocument(doc, { preview: false });
				quickPick.hide();
			} else if (mode === 'Copy') {
				vscode.env.clipboard.writeText(link);
				vscode.window.showInformationMessage(`Copied: ${link}`);
			} else if (mode === 'Inject') {
				const ed = vscode.window.activeTextEditor;
				if (ed) { await ed.edit(e => { e.insert(ed.selection.active, link + '\n'); }); }
			} else if (mode === 'Done') {
				await toggleCompletion(item.fullPath, true);
			} else if (mode === 'Undone') {
				await toggleCompletion(item.fullPath, false);
			} else if (mode === 'Retitle' && quickPick.value) {
				await retitleFile(item.fullPath, item.info, quickPick.value.trim());
			} else if (mode === 'New') {
				await createNewFile(spec, quickPick.value.trim(), item.info);
				quickPick.hide();
			}
		}

		if (['Copy', 'Done', 'Undone', 'Retitle', 'Inject'].includes(mode) && !quickPick.canSelectMany) {
			refresh();
		} else if (!quickPick.canSelectMany) {
			quickPick.hide();
		}
	});

	refresh();
	quickPick.show();
}

async function createNewFile(spec, rawName, parentInfo = null) {
	const noteDir = getNoteDir();
	const targetDir = path.join(noteDir, spec.folder);
	if (!fs.existsSync(targetDir)) {
		fs.mkdirSync(targetDir, { recursive: true });
	}

	const slugName = slugify(rawName), files = fs.readdirSync(targetDir);
	let nextId = "0001";

	if (parentInfo) {
		let maxSub = 0;
		files.filter(f => { return f.startsWith(`${parentInfo.prefix}-${parentInfo.idPath}.`); }).forEach(f => {
			const m = f.match(new RegExp(`^${parentInfo.prefix}-${parentInfo.idPath}\\.(\\d+)`));
			if (m) {
				maxSub = Math.max(maxSub, parseInt(m[1]));
			}
		});
		nextId = `${parentInfo.idPath}.${String(maxSub + 1).padStart(4, '0')}`;
	} else {
		let maxId = 0;
		files.forEach(f => {
			const m = f.match(new RegExp(`^${spec.prefix}-(\\d+)-`));
			if (m) {
				maxId = Math.max(maxId, parseInt(m[1]));
			}
		});
		nextId = String(maxId + 1).padStart(4, '0');
	}

	const fullPath = path.join(targetDir, `${spec.prefix}-${nextId}-${slugName}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	fs.writeFileSync(fullPath, `---\ntitle: ${rawName}\ncreated: ${now}\nupdated: ${now}\ntags: \n---\n# Children\n# Siblings\n# Parent`);
	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
}

// ==========================
// ACTIVATION & BINDINGS
// ==========================

function activate(context) {
	// RUN KEYBINDING SETUP
	setupUserKeybindings();

	const setMode = (m) => {
		context.workspaceState.update('wtdMode', m);
		if (activePicker) {
			activePicker.updateState(m);
		} else {
			vscode.window.setStatusBarMessage(`WTD Mode: ${m}`, 2000);
		}
	};

	const cycle = (dir) => {
		let m = context.workspaceState.get('wtdMode', 'Open'), idx = MODES.indexOf(m);
		if (dir === 'home') {
			idx = 0;
		} else if (dir === 'end') {
			idx = MODES.length - 1;
		} else {
			idx = (idx + (dir === 'next' ? 1 : -1) + MODES.length) % MODES.length;
		}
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
		['wtd.selToggle', () => { activePicker?.updateState(null, true); }],
		['wtd.setupBindings', () => { setupUserKeybindings(); }],
		['wtd.update', () => { /* placeholder */ }]
	];

	SPECS.forEach(s => {
		cmds.push([`wtd.${s.name.toLowerCase()}`, () => { showTypePicker(s, context); }]);
	});

	cmds.forEach(([id, fn]) => {
		context.subscriptions.push(vscode.commands.registerCommand(id, fn));
	});
}

exports.activate = activate;