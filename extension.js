// Version: 0.0.40
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ==========================
// CONFIGURATION & SPECS
// ==========================
const MODES = ['New', 'Open', 'Copy', 'Inject', 'Done', 'Undone', 'Retitle', 'New Subitem'];
const MODE_ICONS = { New: '✨', Open: '📖', Copy: '📋', Inject: '💉', Done: '✅', Undone: '☑️', Retitle: '🖋️', 'New Subitem': '🌱' };
const MODE_CHARS = { New: 'N', Open: 'O', Copy: 'C', Inject: 'I', Done: 'D', Undone: 'U', Retitle: 'R', 'New Subitem': 'S' };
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
	const clean = fileName.replace(".md", "");
	const parts = clean.split(",");
	const first = parts[0];
	const last = parts[parts.length - 1];
	const match = first.match(/^([A-Z])-([\d.]+)/);
	if (!match) { return null; }

	let slug = "";
	if (parts.length === 1) {
		const m = first.match(/^([A-Z])-([\d.]+)-(.*)$/);
		if (m) slug = m[3];
	} else {
		// Example: A-0001,A-0001-test-slug
		// Slug is everything after the lead ID in the last part.
		const dMatch = last.match(/^([A-Z]-[\d.]+)-(.*)$/);
		if (dMatch) slug = dMatch[2];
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

function getModeSeparator(currentMode, allowedModes = MODES) {
	return allowedModes.map(m => {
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

function getFileItemDetail(info, stats, allFiles, openPaths) {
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
			isOpen: openPaths.has(cf)
		};
	});
	const cDone = childData.filter(cd => cd.stats.completed).length;
	const typeStats = {};
	childData.forEach(cd => {
		if (!typeStats[cd.prefix]) {
			typeStats[cd.prefix] = { total: 0, done: 0, todo: 0, open: 0 };
		}
		typeStats[cd.prefix].total++;
		if (cd.stats.completed) typeStats[cd.prefix].done++;
		else typeStats[cd.prefix].todo++;
		if (cd.isOpen) typeStats[cd.prefix].open++;
	});

	const typeIcons = Object.entries(typeStats).map(([p, s]) => {
		const spec = SPECS.find(sp => sp.prefix === p);
		const icon = spec ? spec.icon : p;
		let text = `${icon}${s.total}/${s.done}/${s.todo}`;
		if (s.open > 0) text += `/${s.open}`;
		return text;
	}).join(" ");

	let gaugeText = "";
	if (children.length > 0) {
		const pct = Math.round((cDone / children.length) * 100);
		const filled = Math.floor(pct / 10);
		// Phase 1d: Completed = 🔲, Todo = ◼️
		const gauge = "🔲".repeat(filled) + "◼️".repeat(10 - filled);
		gaugeText = ` Children: ${children.length} ${typeIcons} ${gauge} ${pct}%`;
	}

	return {
		children,
		detail: `${stats.updated} | ${stats.created}${gaugeText}`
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

async function showTypePicker(spec, context, openPaths, isAllMode, initialFocusInfo = null) {
	const noteDir = getNoteDir();
	if (!noteDir) { return; }
	setWtdContext(true);

	let mode = context.workspaceState.get('wtdMode', 'Open');
	let multiSelect = false;
	let activeItem = null;
	const quickPick = vscode.window.createQuickPick();
	activePicker = quickPick;

	let isRefreshing = false;
	let isPreservingFocus = false;

	const refresh = (focusFirst = false, itemToPreserve = null) => {
		if (isRefreshing) return;
		isRefreshing = true;
		try {
			const allFiles = getAllMdFiles(noteDir);
			const items = [];
			const isMultiSupported = MULTI_SUPPORTED_MODES.includes(mode);

			const currentActive = itemToPreserve || (quickPick.activeItems.length ? quickPick.activeItems[0] : activeItem);
			const activeHasChildren = !!(currentActive && currentActive.isFile && currentActive.childCount > 0);
			const allowedModes = MODES.filter(m => m !== 'New Subitem' || activeHasChildren);

			if (!allowedModes.includes(mode)) {
				mode = 'Open';
				context.workspaceState.update('wtdMode', mode);
			}

			// Prompt Hint Text
			const multiPart = isMultiSupported ? ` ${multiSelect ? "✔️ 1" : CLEAR_SPACER + "  "}` : "";
			const newPrompt = `alt+ ←→ home|end ${getModeSeparator(mode, allowedModes)}${multiPart}`;
			if (quickPick.prompt !== newPrompt) quickPick.prompt = newPrompt;

			// Mode Switcher Item
			items.push({ label: "Select Action", kind: vscode.QuickPickItemKind.Separator });
			items.push({
				label: "Action",
				description: `$(sync) Mode: ${MODE_ICONS[mode]} ${mode}`,
				isModeItem: true,
				alwaysShow: true
			});

			// Filter files
			let typeFiles = allFiles.filter(f => {
				const info = parseFile(path.basename(f));
				if (!info || (!isAllMode && info.prefix !== spec.prefix)) return false;

				if (mode === 'New Subitem') {
					const children = allFiles.filter(cf => {
						const cInfo = parseFile(path.basename(cf));
						return cInfo && cInfo.hierarchy.length > 1 && cInfo.hierarchy.includes(info.hierarchy[0]);
					});
					return info.hierarchy.length === 1 && children.length > 0;
				}
				return info.hierarchy.length === 1;
			}).map(f => {
				const info = parseFile(path.basename(f));
				const stats = getFileStats(f);
				const detailInfo = getFileItemDetail(info, stats, allFiles, openPaths);
				return {
					path: f,
					info,
					stats,
					detail: detailInfo.detail,
					childCount: detailInfo.children.length
				};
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

				items.push({
					label: `${f.stats.completed ? ICON_DONE : ICON_TODO}${openPaths.has(f.path) ? ICON_OPEN : ICON_CLOSED} ${f.stats.yaml.title || f.info.slug || f.info.idPath}`,
					description: f.stats.yaml.description || "",
					detail: f.detail,
					fullPath: f.path,
					info: f.info,
					isFile: true,
					isCompleted: f.stats.completed,
					childCount: f.childCount
				});
			});

			quickPick.canSelectMany = multiSelect && isMultiSupported;
			quickPick.items = items;

			if (initialFocusInfo) {
				const focusItem = items.find(i => i.isFile && i.info.fullName === initialFocusInfo.fullName);
				if (focusItem) {
					quickPick.activeItems = [focusItem];
					initialFocusInfo = null; // Clear after use
					return;
				}
			}

			if (currentActive) {
				const stillThere = items.find(i => {
					if (i.isFile && currentActive.isFile) return i.fullPath === currentActive.fullPath;
					if (i.isModeItem && currentActive.isModeItem) return true;
					if (i.isNewAction && currentActive.isNewAction) return i.val === currentActive.val;
					if (i.isRetitleAction && currentActive.isRetitleAction) return i.val === currentActive.val;
					return false;
				});
				if (stillThere) {
					isPreservingFocus = true;
					quickPick.activeItems = [stillThere];
					activeItem = stillThere;
					setTimeout(() => { isPreservingFocus = false; }, 10);
				} else if (focusFirst && items.length > 2) {
					isPreservingFocus = true;
					quickPick.activeItems = [items[2]];
					activeItem = items[2];
					setTimeout(() => { isPreservingFocus = false; }, 10);
				}
			} else if (focusFirst && items.length > 2) {
				isPreservingFocus = true;
				quickPick.activeItems = [items[2]];
				activeItem = items[2];
				setTimeout(() => { isPreservingFocus = false; }, 10);
			}
		} finally {
			isRefreshing = false;
		}
	};


	quickPick.onDidChangeValue(() => { refresh(); });
	quickPick.onDidChangeActive(active => {
		if (isRefreshing || isPreservingFocus) return;
		const item = active[0];
		if (!item) return;

		const getItemKey = (i) => i.isFile ? i.fullPath : (i.isModeItem ? 'MODE' : i.label);
		if (activeItem && getItemKey(item) === getItemKey(activeItem)) return;

		// Don't trigger child-related refresh for non-files (except to update prompt)
		const wasHasChildren = !!(activeItem?.isFile && activeItem.childCount > 0);
		const isHasChildren = !!(item.isFile && item.childCount > 0);

		activeItem = item;

		if (wasHasChildren !== isHasChildren) {
			refresh(false, item);
		}
	});
	quickPick.onDidHide(() => { activePicker = null; setWtdContext(false); });
	quickPick.updateState = (m, toggle) => {
		if (m) { mode = m; }
		if (toggle) { multiSelect = MULTI_SUPPORTED_MODES.includes(mode) ? !multiSelect : false; }
		refresh(false);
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
			if ((mode === 'Open' || (mode === 'New' && slugify(quickPick.value) === item.info.slug))) {
				await toggleStatus(item.fullPath, !item.isCompleted);
				vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(item.fullPath)));
				quickPick.hide();
			} else if (mode === 'New' && quickPick.value === '') {
				quickPick.updateState('New Subitem');
				showSubitemTypePicker(item.info, context, openPaths);
				return;
			} else if (mode === 'New Subitem') {
				showSubitemNamePicker(null, item.info, context, openPaths);
				return;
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

	refresh(true);
	quickPick.show();
}

async function showSubitemTypePicker(parentInfo, context, openPaths) {
	setWtdContext(true);
	const noteDir = getNoteDir();
	const allFiles = getAllMdFiles(noteDir);
	const items = [];
	items.push({ label: "Parent Item", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });

	const parentStats = getFileStats(path.join(noteDir, parentInfo.spec.folder, parentInfo.fullName));
	const parentLabel = `${MODE_ICONS['New']} ${parentInfo.prefix} ${parentInfo.slug || parentInfo.idPath}`;
	items.push({
		label: ICON_CURSOR + CLEAR_SPACER,
		description: parentLabel,
		detail: getFileItemDetail(parentInfo, parentStats, allFiles, openPaths).detail,
		isParent: true,
		alwaysShow: true
	});

	SPECS.forEach(s => {
		items.push({ label: `${s.icon} ${s.prefix} ${s.name}`, description: s.desc, spec: s });
	});

	const pick = await vscode.window.showQuickPick(items, {
		placeHolder: `WTD: Choose Subitem Type for "${parentInfo.slug || parentInfo.idPath}"`,
		onDidHide: () => { setWtdContext(false); }
	});

	if (pick) {
		if (pick.isParent) {
			showTypePicker(parentInfo.spec || SPECS[0], context, openPaths, false, parentInfo);
		} else {
			showSubitemNamePicker(pick.spec, parentInfo, context, openPaths);
		}
	}
}

async function showSubitemNamePicker(spec, parentInfo, context, openPaths) {
	setWtdContext(true);
	const noteDir = getNoteDir();
	const allFiles = getAllMdFiles(noteDir);
	const quickPick = vscode.window.createQuickPick();
	quickPick.placeholder = spec ? `Enter Subitem Name of Type ${spec.name}` : `Subitems of "${parentInfo.slug}"`;
	activePicker = quickPick;

	const refresh = () => {
		const items = [];
		const userInput = quickPick.value.trim();

		items.push({ label: "Parent Item", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
		const parentStats = getFileStats(path.join(noteDir, parentInfo.spec.folder, parentInfo.fullName));
		const parentLabel = `${MODE_ICONS['New']} ${parentInfo.prefix} ${parentInfo.slug || parentInfo.idPath}`;
		items.push({
			label: ICON_CURSOR + CLEAR_SPACER,
			description: parentLabel,
			detail: getFileItemDetail(parentInfo, parentStats, allFiles, openPaths).detail,
			isParent: true,
			alwaysShow: true
		});

		if (userInput && spec) {
			items.push({ label: `$(plus) Create Subitem: "${userInput}"`, isCreateAction: true, val: userInput, alwaysShow: true });
		}

		const children = allFiles.filter(f => {
			const info = parseFile(path.basename(f));
			return info && info.hierarchy.length > parentInfo.hierarchy.length && info.hierarchy.includes(parentInfo.hierarchy[0]);
		}).map(f => {
			const info = parseFile(path.basename(f));
			const stats = getFileStats(f);
			return { path: f, info, stats, detail: getFileItemDetail(info, stats, allFiles, openPaths).detail };
		});

		const typeChildren = spec ? children.filter(c => c.info.prefix === spec.prefix) : [];
		const otherChildren = spec ? children.filter(c => c.info.prefix !== spec.prefix) : children;

		if (typeChildren.length > 0) {
			items.push({ label: `Child Items of ${spec.name}`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
			typeChildren.forEach(c => {
				items.push({ label: `${c.stats.completed ? ICON_DONE : ICON_TODO} ${c.stats.yaml.title || c.info.slug || c.info.idPath}`, description: c.info.idPath, detail: c.detail, fullPath: c.path, isFile: true, info: c.info });
			});
		}

		if (otherChildren.length > 0) {
			items.push({ label: spec ? "Child Items of All Types" : "All Subitems", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
			otherChildren.forEach(c => {
				const cSpec = c.info.spec;
				items.push({ label: `${c.stats.completed ? ICON_DONE : ICON_TODO} ${cSpec.icon} ${c.stats.yaml.title || c.info.slug || c.info.idPath}`, description: c.info.idPath, detail: c.detail, fullPath: c.path, isFile: true, info: c.info });
			});
		}

		quickPick.items = items;
	};

	quickPick.onDidChangeValue(() => refresh());
	quickPick.onDidAccept(async () => {
		const selected = quickPick.activeItems[0];
		if (!selected) return;

		if (selected.isCreateAction) {
			await createNewFile(spec, selected.val, parentInfo);
			quickPick.hide();
		} else if (selected.isFile) {
			const m = context.workspaceState.get('wtdMode', 'Open');
			if (m === 'New') {
				// Browse children or pick one?
				vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(selected.fullPath)));
				quickPick.hide();
			} else {
				// Handle other modes for subitems if needed
				vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(selected.fullPath)));
				quickPick.hide();
			}
		} else if (selected.isParent) {
			quickPick.hide();
			showTypePicker(parentInfo.spec || SPECS[0], context, openPaths, false, parentInfo);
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

	const allFiles = getAllMdFiles(noteDir);
	const slug = slugify(name);
	let id = "0001";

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
		id = String(max + 1).padStart(4, '0');
	} else {
		let max = 0;
		allFiles.forEach(f => {
			const info = parseFile(path.basename(f));
			if (info && info.hierarchy.length === 1 && info.prefix === spec.prefix) {
				const match = info.idPath.match(/^(\d+)$/);
				if (match) max = Math.max(max, parseInt(match[1]));
			}
		});
		id = String(max + 1).padStart(4, '0');
	}

	let fn = `${spec.prefix}-${id}`;
	if (parent) {
		const idHierarchy = parent.hierarchy.map(p => {
			const m = p.match(/^([A-Z]-[\d.]+)/);
			return m ? m[1] : p;
		});

		let finalSlug = slug;
		if (parent.slug && slug.startsWith(parent.slug + '-')) {
			finalSlug = slug.substring(parent.slug.length + 1);
		}
		const accumulatedSlug = parent.slug ? `${parent.slug}-${finalSlug}` : finalSlug;
		fn = `${fn},${idHierarchy.join(',')}-${accumulatedSlug}`;
	} else {
		fn = `${fn}-${slug}`;
	}

	const fp = path.join(dir, `${fn}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);

	const templateDir = path.join(noteDir, 'templates');
	const templatePath = path.join(templateDir, `${spec.prefix}.md`);
	let body = fs.existsSync(templatePath) ? fs.readFileSync(templatePath, 'utf8') : "# Children\n# Siblings\n# Parent";

	// Inject fields if missing or just prepend
	const frontmatter = `---\ntitle: ${name}\ndescription: \ncreated: ${now}\nupdated: ${now}\ntags: \n---`;
	const content = body.startsWith('---') ? body.replace(/^---[\s\S]*?---/, frontmatter) : `${frontmatter}\n${body}`;

	fs.writeFileSync(fp, content);
	vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(fp)));
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	setupUserKeybindings(context);
	const setMode = (m) => { context.workspaceState.update('wtdMode', m); if (activePicker) { activePicker.updateState(m); } };
	const cycle = (dir) => {
		let m = context.workspaceState.get('wtdMode', 'Open');
		const activeHasChildren = activePicker?.activeItems[0]?.isFile && activePicker.activeItems[0].childCount > 0;
		const allowedModes = MODES.filter(mod => mod !== 'New Subitem' || activeHasChildren);

		let idx = allowedModes.indexOf(m);
		if (idx === -1) { idx = allowedModes.indexOf('Open'); }

		if (dir === 'home') { idx = 0; }
		else if (dir === 'end') { idx = allowedModes.length - 1; }
		else { idx = (idx + (dir === 'next' ? 1 : -1) + allowedModes.length) % allowedModes.length; }
		setMode(allowedModes[idx]);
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

// Version: 0.0.40
