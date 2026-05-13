// Version: 0.0.47
const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ==========================
// CONFIGURATION & SPECS
// ==========================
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

	const legacyCommands = [
		"wtd.cycleNext", "wtd.cyclePrev", "wtd.cycleHome", "wtd.cycleEnd",
		"wtd.modeNew", "wtd.modeOpen", "wtd.modeCopy", "wtd.modeInject",
		"wtd.modeDone", "wtd.modeUndone", "wtd.modeRetitle", "wtd.modeSubitem",
		"wtd.selToggle"
	];

	try {
		const raw = fs.readFileSync(configPath, 'utf8');
		const currentBindings = JSON.parse(raw.replace(/\/\/.*/g, ''));
		const toRemove = currentBindings.filter(cb => legacyCommands.includes(cb.command));

		if (toRemove.length === 0) { return; }

		const updated = currentBindings.filter(cb => !legacyCommands.includes(cb.command));
		fs.writeFileSync(configPath, JSON.stringify(updated, null, 4), 'utf8');
		console.log(`WTD: Removed ${toRemove.length} legacy keybindings.`);
	} catch (e) { console.error(e); }
}

// ==========================
// UTILITIES
// ==========================

function setWtdContext(visible) {
	vscode.commands.executeCommand('setContext', 'wtdPickerVisible', visible);
}

function getOpenPaths() {
	return new Set(vscode.window.tabGroups.all.flatMap(g => g.tabs).map(t => t.input?.uri?.fsPath));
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
	const openPaths = getOpenPaths();
	setWtdContext(true);

	let lastAction = null;
	let lastItemLabel = null;

	const quickPick = vscode.window.createQuickPick();
	activePicker = quickPick;
	quickPick.placeholder = "WTD: Select Category";
	quickPick.ignoreFocusOut = true;

	// Actions for Main Menu (F3)
	quickPick.showActions = () => {
		const selected = quickPick.activeItems[0];
		const actions = [];
		if (selected) {
			const label = selected.isAll ? "🌐 ALL ITEMS" : selected.spec?.name;
			actions.push({ label: `Actions for: ${label}`, kind: vscode.QuickPickItemKind.Separator });
			actions.push({ label: selected.label, description: selected.description, detail: selected.detail, alwaysShow: true });
		}

		actions.push({ label: "Batch Actions", kind: vscode.QuickPickItemKind.Separator });
		actions.push({ label: "Open ALL top-level", action: 'open' });
		actions.push({ label: "Close ALL top-level", action: 'close' });
		actions.push({ label: "Copy ALL top-level links", action: 'copyAll' });
		actions.push({ label: "Inject ALL top-level links", action: 'injectAll' });
		actions.push({ label: "List Open top-level", action: 'listOpenTop' });
		actions.push({ label: "List All open", action: 'listOpenAll' });
		actions.push({ label: "List Closed top-level", action: 'listClosedTop' });
		actions.push({ label: "List All closed", action: 'listClosedAll' });
		actions.push({ label: "List Done items", action: 'listDone' });
		actions.push({ label: "List Todo items", action: 'listTodo' });
		actions.push({ label: "List Undone items", action: 'listUndone' });

		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		vscode.window.showQuickPick(actions, { placeHolder: "WTD: Category Actions" }).then(pick => {
			quickPick.show();
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) {
				if (pick.action === 'back') quickPick.goBack();
				else performBatchAction(pick.action, selected);
			}
		});
	};

	// Help for Main Menu (F1)
	quickPick.showHelp = () => {
		const selected = quickPick.activeItems[0];
		const items = [
			{ label: "Types List Commands", kind: vscode.QuickPickItemKind.Separator },
			{ label: "F1 Help", description: "This help menu" },
			{ label: "F3 Actions", description: "Show Actions Menu" },
			{ label: "F2 Open", description: "Open all top-level items of type", action: 'open' },
			{ label: "alt+F2 List Open", description: "List all top-level open items", action: 'listOpenTop' },
			{ label: "alt+shift+F2 List All Open", description: "List ALL items that are open", action: 'listOpenAll' },
			{ label: "F4 Close", description: "Close all top-level items of type", action: 'close' },
			{ label: "alt+F4 List Closed", description: "List all top-level closed items", action: 'listClosedTop' },
			{ label: "alt+shift+F4 List All Closed", description: "List ALL items that are closed", action: 'listClosedAll' },
			{ label: "ctrl+backspace Go Back", description: "Return to previous list", action: 'back' },
			{ label: "ctrl+c Copy All", description: "Copy wiki-links to all top-level items", action: 'copyAll' },
			{ label: "ctrl+v Inject All", description: "Inject wiki-links to all top-level items", action: 'injectAll' },
			{ label: "F8 List Done", description: "List all items in type dir that are Done", action: 'listDone' },
			{ label: "F9 List Todo", description: "List all items in type dir that are Todo", action: 'listTodo' },
			{ label: "F7 List Undone", description: "List all items in type dir that are Todo (Undone)", action: 'listUndone' }
		];
		if (selected) {
			items.push({ label: "Selected Category", kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: selected.label, description: selected.description, detail: selected.detail, alwaysShow: true });
		}
		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		vscode.window.showQuickPick(items, { placeHolder: "WTD: Category Picker Help" }).then(pick => {
			quickPick.show();
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) performBatchAction(pick.action, selected);
		});
	};

	const refresh = () => {
		const allFiles = getAllMdFiles(noteDir);
		const currentOpen = getOpenPaths();
		const formerActive = quickPick.activeItems;

		// Stats for "ALL"
		const allYaml = allFiles.map(f => { return getFileStats(f); });
		const allDone = allYaml.filter(d => { return d.completed; }).length;
		const allNewest = allYaml.length ? new Date(Math.max(...allYaml.map(d => { return d.mtime; }))).toISOString().slice(0, 10) : 'N/A';
		const allOldest = allYaml.length ? allYaml.reduce((a, b) => { return (a.yaml.created || '9999') < (b.yaml.created || '9999') ? a : b; }).yaml.created?.slice(0, 10) : 'N/A';

		const items = [
			{ label: `${allFiles.length} ${ICON_DONE}${allDone} ${ICON_TODO}${allFiles.length - allDone}`, kind: vscode.QuickPickItemKind.Separator },
			{ label: `🌐 ALL ITEMS`, description: "View every file across all types", detail: `Update: ${allNewest} | Created: ${allOldest}`, isAll: true }
		];

		SPECS.forEach(s => {
			const tFiles = allFiles.filter(f => { return parseFile(path.basename(f))?.prefix === s.prefix; });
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

		quickPick.items = items;
		if (formerActive.length) quickPick.activeItems = formerActive;
	};

	const performBatchAction = async (action, item) => {
		if (!item || (!item.spec && !item.isAll)) return;

		const itemKey = item.isAll ? "ALL" : item.spec.prefix;
		if (action === lastAction && itemKey === lastItemLabel && ['open', 'close', 'copyAll'].includes(action)) {
			quickPick.goBack();
			return;
		}
		lastAction = action;
		lastItemLabel = itemKey;

		const targetPrefix = item.isAll ? '*' : item.spec.prefix;
		const allFiles = getAllMdFiles(noteDir);
		const currentOpen = getOpenPaths();

		const targets = allFiles.filter(f => {
			const info = parseFile(path.basename(f));
			if (!info) return false;
			const isHierarchy1 = info.hierarchy.length === 1;
			const matchesPrefix = targetPrefix === '*' || info.prefix === targetPrefix;

			if (action === 'open' || action === 'close' || action === 'copyAll' || action === 'injectAll') {
				return matchesPrefix && isHierarchy1;
			}
			if (action === 'listOpenTop') {
				return matchesPrefix && isHierarchy1 && currentOpen.has(f);
			}
			if (action === 'listOpenAll') {
				return matchesPrefix && currentOpen.has(f);
			}
			if (action === 'listClosedTop') {
				return matchesPrefix && isHierarchy1 && !currentOpen.has(f);
			}
			if (action === 'listClosedAll') {
				return matchesPrefix && !currentOpen.has(f);
			}
			if (action === 'listDone') {
				return matchesPrefix && getFileStats(f).completed;
			}
			if (action === 'listTodo' || action === 'listUndone') {
				return matchesPrefix && !getFileStats(f).completed;
			}
			return false;
		});

		if (action === 'open') {
			for (const f of targets) {
				vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(f)), { preview: false, preserveFocus: true });
			}
			vscode.window.showInformationMessage(`WTD: Opened ${targets.length} items. Select again to close list.`);
			refresh();
			quickPick.show();
		} else if (action === 'close') {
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
			vscode.window.showInformationMessage(`WTD: Closed ${targets.length} items. Select again to close list.`);
			refresh();
			quickPick.show();
		} else if (action === 'copyAll') {
			const links = targets.map(f => `[[${path.basename(f, '.md')}]]`).join('\n');
			vscode.env.clipboard.writeText(links);
			vscode.window.showInformationMessage(`WTD: Copied ${targets.length} links. Select again to close list.`);
			refresh();
		} else if (action === 'injectAll') {
			const links = targets.map(f => `[[${path.basename(f, '.md')}]]`).join('\n');
			const ed = vscode.window.activeTextEditor;
			if (ed) { await ed.edit(e => e.insert(ed.selection.active, links + '\n')); }
			vscode.window.showInformationMessage(`WTD: Injected ${targets.length} links`);
		} else if (targets.length > 0) {
			// List actions
			quickPick.hide();
			const tempSpec = item.isAll ? { name: "All", icon: "🌐", prefix: "*" } : item.spec;
			showTypePicker(tempSpec, context, currentOpen, item.isAll, null, targets);
			vscode.window.showInformationMessage(`WTD: Listing ${targets.length} items`);
		} else {
			vscode.window.showInformationMessage(`WTD: No items found for action`);
		}
	};

	quickPick.goBack = () => quickPick.hide();
	quickPick.onAction = (action) => performBatchAction(action, quickPick.activeItems[0]);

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

	quickPick.items = items;
	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			activePicker = null;
			setWtdContext(false);
		}
	});
	quickPick.onDidAccept(() => {
		const pick = quickPick.activeItems[0];
		if (pick) {
			if (pick.isAll) { showTypePicker({ name: "All", icon: "🌐", prefix: "*" }, context, openPaths, true); }
			else if (pick.spec) { showTypePicker(pick.spec, context, openPaths, false); }
			quickPick.hide();
		}
	});

	quickPick.show();
}

async function showTypePicker(spec, context, openPaths, isAllMode, initialFocusInfo = null, overrideFiles = null) {
	const noteDir = getNoteDir();
	if (!noteDir) { return; }
	setWtdContext(true);

	let multiSelect = false;
	let activeItem = null;
	let lastAction = null;
	let lastItemPath = null;
	const quickPick = vscode.window.createQuickPick();
	activePicker = quickPick;
	quickPick.ignoreFocusOut = true;

	let isRefreshing = false;
	let isPreservingFocus = false;

	// Actions for Files Menu (F3)
	quickPick.showActions = () => {
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems;
		const fileItems = selected.filter(i => i.isFile);
		const actions = [];

		if (fileItems.length > 0) {
			const label = fileItems.length === 1 ? fileItems[0].label : `${fileItems.length} items`;
			actions.push({ label: `Actions for: ${label}`, kind: vscode.QuickPickItemKind.Separator });
			fileItems.forEach(i => actions.push({ label: i.label, description: i.description, detail: i.detail, alwaysShow: true }));
		}

		actions.push({ label: "Commands", kind: vscode.QuickPickItemKind.Separator });
		actions.push({ label: "Open selected", action: 'open' });
		actions.push({ label: "Close selected", action: 'close' });
		actions.push({ label: "Copy wiki-links", action: 'copyAll' });
		actions.push({ label: "Inject wiki-links", action: 'injectAll' });
		actions.push({ label: "Mark as Done", action: 'markDone' });
		actions.push({ label: "Mark as Todo", action: 'markTodo' });
		actions.push({ label: "Retitle", action: 'retitleSelected' });
		if (fileItems.length === 1) actions.push({ label: "New Subitem", action: 'newSubitemQuery' });

		actions.push({ label: "Global Actions", kind: vscode.QuickPickItemKind.Separator });
		actions.push({ label: "List Done items of type", action: 'listDone' });
		actions.push({ label: "List Todo items of type", action: 'listTodo' });

		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		vscode.window.showQuickPick(actions, { placeHolder: "WTD: File Actions" }).then(pick => {
			quickPick.show();
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) {
				if (pick.action === 'back') quickPick.goBack();
				else performBatchAction(pick.action);
			}
		});
	};

	// Help for Files Menu (F1)
	quickPick.showHelp = () => {
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems;
		const fileItems = selected.filter(i => i.isFile);
		const items = [
			{ label: "Files List Commands", kind: vscode.QuickPickItemKind.Separator },
			{ label: "F1 Help", description: "This help menu" },
			{ label: "F3 Actions", description: "Show Actions Menu" },
			{ label: "Enter Open/Toggle", description: "Open/Toggle status of item" },
			{ label: "Insert Create Sub", description: "New Sub-Item of selected", action: 'newSubitemQuery' },
			{ label: "F2 Open", description: "Open selected items", action: 'open' },
			{ label: "F4 Close", description: "Close selected items", action: 'close' },
			{ label: "ctrl+c Copy Links", description: "Copy wiki-links of all selected items", action: 'copyAll' },
			{ label: "ctrl+v Inject Links", description: "Inject wiki-links of all selected items", action: 'injectAll' },
			{ label: "F8 List Done", description: "List all items of type that are Done", action: 'listDone' },
			{ label: "ctrl+F8 Mark Done", description: "Mark all selected items as Done", action: 'markDone' },
			{ label: "F7 List Todo", description: "List all items of type that are Todo", action: 'listTodo' },
			{ label: "ctrl+F7 Mark Todo", description: "Mark all selected items as Todo", action: 'markTodo' },
			{ label: "F9 Retitle/Multi", description: "Retitle selected items / Toggle Multi-select", action: 'retitleSelected' },
			{ label: "ctrl+backspace Go Back", description: "Return to previous list", action: 'back' }
		];
		if (fileItems.length > 0) {
			items.push({ label: "Selection", kind: vscode.QuickPickItemKind.Separator });
			fileItems.forEach(i => items.push({ label: i.label, description: i.description, detail: i.detail, alwaysShow: true }));
		}
		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		vscode.window.showQuickPick(items, { placeHolder: "WTD: File Picker Help" }).then(pick => {
			quickPick.show();
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) performBatchAction(pick.action);
		});
	};

	const performBatchAction = async (action) => {
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems;
		const fileItems = selected.filter(i => i.isFile);

		const itemKey = fileItems.map(i => i.fullPath).join(',');
		if (action === lastAction && itemKey === lastItemPath && ['open', 'close', 'copyAll', 'listDone', 'listTodo', 'listUndone'].includes(action)) {
			quickPick.goBack();
			return;
		}
		lastAction = action;
		lastItemPath = itemKey;

		if (action === 'open') {
			for (const item of fileItems) {
				vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(item.fullPath)), { preview: false, preserveFocus: true });
			}
			vscode.window.showInformationMessage(`WTD: Opened ${fileItems.length} items. Select again to close list.`);
			refresh();
			quickPick.show();
		} else if (action === 'close') {
			const paths = new Set(fileItems.map(i => i.fullPath));
			const promises = [];
			vscode.window.tabGroups.all.forEach(g => {
				g.tabs.forEach(t => {
					if (t.input && t.input.uri && paths.has(t.input.uri.fsPath)) {
						promises.push(vscode.window.tabGroups.close(t));
					}
				});
			});
			await Promise.all(promises);
			vscode.window.showInformationMessage(`WTD: Closed ${fileItems.length} items. Select again to close list.`);
			refresh();
			quickPick.show();
		} else if (action === 'copyAll') {
			const links = fileItems.map(i => `[[${path.basename(i.fullPath, '.md')}]]`).join('\n');
			vscode.env.clipboard.writeText(links);
			vscode.window.showInformationMessage(`WTD: Copied ${fileItems.length} links. Select again to close list.`);
			refresh();
		} else if (action === 'injectAll') {
			const links = fileItems.map(i => `[[${path.basename(i.fullPath, '.md')}]]`).join('\n');
			const ed = vscode.window.activeTextEditor;
			if (ed) { await ed.edit(e => e.insert(ed.selection.active, links + '\n')); }
			vscode.window.showInformationMessage(`WTD: Injected ${fileItems.length} links`);
		} else if (action === 'listDone') {
			const allFiles = getAllMdFiles(noteDir);
			const done = allFiles.filter(f => {
				const info = parseFile(path.basename(f));
				return info && (isAllMode || info.prefix === spec.prefix) && getFileStats(f).completed;
			});
			quickPick.hide();
			showTypePicker(spec, context, getOpenPaths(), isAllMode, null, done);
			vscode.window.showInformationMessage(`WTD: Listing ${done.length} Done items`);
		} else if (action === 'listTodo') {
			const allFiles = getAllMdFiles(noteDir);
			const todo = allFiles.filter(f => {
				const info = parseFile(path.basename(f));
				return info && (isAllMode || info.prefix === spec.prefix) && !getFileStats(f).completed;
			});
			quickPick.hide();
			showTypePicker(spec, context, getOpenPaths(), isAllMode, null, todo);
			vscode.window.showInformationMessage(`WTD: Listing ${todo.length} Todo items`);
		} else if (action === 'markDone') {
			for (const item of fileItems) await toggleStatus(item.fullPath, true);
			vscode.window.showInformationMessage(`WTD: Marked ${fileItems.length} items as Done`);
			refresh();
		} else if (action === 'markTodo') {
			for (const item of fileItems) await toggleStatus(item.fullPath, false);
			vscode.window.showInformationMessage(`WTD: Marked ${fileItems.length} items as Todo`);
			refresh();
		} else if (action === 'retitleSelected') {
			if (fileItems.length === 1) {
				const userInput = quickPick.value.trim();
				if (userInput) await retitleFile(fileItems[0].fullPath, fileItems[0].info, userInput);
				refresh();
			} else if (fileItems.length > 1) {
				const items = fileItems.map(i => ({ label: i.label, fullPath: i.fullPath, info: i.info }));
				const pick = await vscode.window.showQuickPick(items, { placeHolder: "Select item to retitle (using current query)" });
				if (pick && quickPick.value.trim()) {
					await retitleFile(pick.fullPath, pick.info, quickPick.value.trim());
					refresh();
				}
			}
		} else if (action === 'newSubitemQuery') {
			const userInput = quickPick.value.trim();
			const activeItem = quickPick.activeItems[0];
			if (userInput && activeItem && activeItem.isFile) {
				await createNewFile(activeItem.info.spec, userInput, activeItem.info);
				refresh();
			}
		}
	};

	quickPick.goBack = () => {
		quickPick.hide();
		if (overrideFiles) {
			showTypePicker(spec, context, getOpenPaths(), isAllMode);
		} else {
			showMainMenu(context);
		}
	};
	quickPick.onAction = performBatchAction;

	const refresh = (focusFirst = false, itemToPreserve = null) => {
		if (isRefreshing) return;
		isRefreshing = true;
		try {
			const formerSelectedPaths = new Set(quickPick.selectedItems.map(i => i.fullPath));
			const allFiles = overrideFiles || getAllMdFiles(noteDir);
			const items = [];

			const currentActive = itemToPreserve || (quickPick.activeItems.length ? quickPick.activeItems[0] : activeItem);

			// Filter files
			let typeFiles = allFiles.filter(f => {
				const info = parseFile(path.basename(f));
				if (!info || (!isAllMode && info.prefix !== spec.prefix)) return false;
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

			// Logic for Create
			const userInput = quickPick.value.trim();
			const collision = userInput && typeFiles.find(f => { return f.info.slug === slugify(userInput); });
			if (!collision && userInput && !isAllMode) {
				items.push({ label: `$(plus) Create New: "${userInput}"`, isNewAction: true, alwaysShow: true, val: userInput });
			}

			typeFiles.forEach(f => {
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

			quickPick.canSelectMany = multiSelect;
			quickPick.items = items;

			if (formerSelectedPaths.size > 0) {
				quickPick.selectedItems = items.filter(i => i.isFile && formerSelectedPaths.has(i.fullPath));
			}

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
					if (i.isNewAction && currentActive.isNewAction) return i.val === currentActive.val;
					return false;
				});
				if (stillThere) {
					isPreservingFocus = true;
					quickPick.activeItems = [stillThere];
					activeItem = stillThere;
					setTimeout(() => { isPreservingFocus = false; }, 10);
				} else if (focusFirst && items.length > 0) {
					isPreservingFocus = true;
					quickPick.activeItems = [items[0]];
					activeItem = items[0];
					setTimeout(() => { isPreservingFocus = false; }, 10);
				}
			} else if (focusFirst && items.length > 0) {
				isPreservingFocus = true;
				quickPick.activeItems = [items[0]];
				activeItem = items[0];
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

		const getItemKey = (i) => i.isFile ? i.fullPath : i.label;
		if (activeItem && getItemKey(item) === getItemKey(activeItem)) return;

		activeItem = item;
	});
	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			activePicker = null;
			setWtdContext(false);
		}
	});
	quickPick.updateState = (m, toggle) => {
		if (toggle) { multiSelect = !multiSelect; }
		refresh(false);
	};

	quickPick.onDidAccept(async () => {
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems;
		if (!selected.length) { return; }

		if (selected[0].isNewAction) {
			await createNewFile(spec, selected[0].val);
			refresh();
			return;
		}

		for (const item of selected) {
			if (!item.isFile) { continue; }
			// Default: Open and Toggle status
			await toggleStatus(item.fullPath, !item.isCompleted);
			vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(item.fullPath)), { preserveFocus: true });
		}
		refresh();
	});

	refresh(true);
	quickPick.show();
}

async function showSubitemTypePicker(parentInfo, context, openPaths) {
	setWtdContext(true);
	const noteDir = getNoteDir();
	const allFiles = getAllMdFiles(noteDir);

	const quickPick = vscode.window.createQuickPick();
	activePicker = quickPick;
	quickPick.ignoreFocusOut = true;
	quickPick.placeholder = `WTD: Choose Subitem Type for "${parentInfo.slug || parentInfo.idPath}"`;

	const items = [];
	items.push({ label: "Parent Item", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
	const parentStats = getFileStats(path.join(noteDir, parentInfo.spec.folder, parentInfo.fullName));
	items.push({
		label: ICON_CURSOR + CLEAR_SPACER,
		description: `✨ ${parentInfo.prefix} ${parentInfo.slug || parentInfo.idPath}`,
		detail: getFileItemDetail(parentInfo, parentStats, allFiles, openPaths).detail,
		isParent: true,
		alwaysShow: true
	});

	SPECS.forEach(s => {
		items.push({ label: `${s.icon} ${s.prefix} ${s.name}`, description: s.desc, spec: s });
	});
	quickPick.items = items;

	quickPick.goBack = () => {
		quickPick.hide();
		showTypePicker(parentInfo.spec || SPECS[0], context, openPaths, false, parentInfo);
	};

	quickPick.onDidAccept(() => {
		const pick = quickPick.activeItems[0];
		if (pick) {
			if (pick.isParent) {
				quickPick.goBack();
			} else {
				quickPick.hide();
				showSubitemNamePicker(pick.spec, parentInfo, context, openPaths);
			}
		}
	});

	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			activePicker = null;
			setWtdContext(false);
		}
	});

	quickPick.show();
}

async function showSubitemNamePicker(spec, parentInfo, context, openPaths) {
	setWtdContext(true);
	const noteDir = getNoteDir();
	const allFiles = getAllMdFiles(noteDir);
	let lastAction = null;
	let lastItemPath = null;
	const quickPick = vscode.window.createQuickPick();
	quickPick.placeholder = spec ? `Enter Subitem Name of Type ${spec.name}` : `Subitems of "${parentInfo.slug}"`;
	activePicker = quickPick;
	quickPick.ignoreFocusOut = true;

	const refresh = () => {
		const items = [];
		const formerActive = quickPick.activeItems[0];
		const userInput = quickPick.value.trim();

		items.push({ label: "Parent Item", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
		const parentStats = getFileStats(path.join(noteDir, parentInfo.spec.folder, parentInfo.fullName));
		const parentLabel = `✨ ${parentInfo.prefix} ${parentInfo.slug || parentInfo.idPath}`;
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
		if (formerActive) {
			const stillThere = items.find(i => i.isFile && i.fullPath === formerActive.fullPath);
			if (stillThere) quickPick.activeItems = [stillThere];
		}
	};

	const performBatchAction = async (action) => {
		const selected = quickPick.activeItems[0];
		if (!selected || !selected.isFile) return;

		if (action === lastAction && selected.fullPath === lastItemPath && ['open', 'close', 'copyAll'].includes(action)) {
			quickPick.goBack();
			return;
		}
		lastAction = action;
		lastItemPath = selected.fullPath;

		if (action === 'open') {
			vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(selected.fullPath)), { preview: false, preserveFocus: true });
			vscode.window.showInformationMessage(`WTD: Opened subitem. Select again to close list.`);
			refresh();
			quickPick.show();
		} else if (action === 'close') {
			const promises = [];
			vscode.window.tabGroups.all.forEach(g => {
				g.tabs.forEach(t => {
					if (t.input && t.input.uri && t.input.uri.fsPath === selected.fullPath) {
						promises.push(vscode.window.tabGroups.close(t));
					}
				});
			});
			await Promise.all(promises);
			vscode.window.showInformationMessage(`WTD: Closed subitem. Select again to close list.`);
			refresh();
			quickPick.show();
		} else if (action === 'copyAll') {
			vscode.env.clipboard.writeText(`[[${path.basename(selected.fullPath, '.md')}]]`);
			vscode.window.showInformationMessage(`WTD: Copied wiki-link. Select again to close list.`);
			refresh();
		} else if (action === 'injectAll') {
			const ed = vscode.window.activeTextEditor;
			if (ed) { await ed.edit(e => e.insert(ed.selection.active, `[[${path.basename(selected.fullPath, '.md')}]]\n`)); }
			vscode.window.showInformationMessage(`WTD: Injected wiki-link`);
		} else if (action === 'newSubitemQuery') {
			const userInput = quickPick.value.trim();
			if (userInput) {
				await createNewFile(selected.info.spec, userInput, selected.info);
				quickPick.hide();
			}
		}
	};

	quickPick.goBack = () => {
		quickPick.hide();
		showSubitemTypePicker(parentInfo, context, getOpenPaths());
	};
	quickPick.onAction = performBatchAction;

	// Actions for Subitem Menu (F3)
	quickPick.showActions = () => {
		const selected = quickPick.activeItems[0];
		const actions = [];
		if (selected && selected.isFile) {
			actions.push({ label: `Actions for: ${selected.label}`, kind: vscode.QuickPickItemKind.Separator });
			actions.push({ label: selected.label, description: selected.description, detail: selected.detail, alwaysShow: true });
		}

		actions.push({ label: "Commands", kind: vscode.QuickPickItemKind.Separator });
		actions.push({ label: "Open selected", action: 'open' });
		actions.push({ label: "Close selected", action: 'close' });
		actions.push({ label: "Copy wiki-links", action: 'copyAll' });
		actions.push({ label: "Inject wiki-links", action: 'injectAll' });
		actions.push({ label: "New Subitem under this", action: 'newSubitemQuery' });

		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		vscode.window.showQuickPick(actions, { placeHolder: "WTD: Subitem Picker Actions" }).then(pick => {
			quickPick.show();
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) {
				if (pick.action === 'back') quickPick.goBack();
				else performBatchAction(pick.action);
			}
		});
	};

	// Help for Files Menu (F1)
	quickPick.showHelp = () => {
		const selected = quickPick.activeItems[0];
		const items = [
			{ label: "Subitem Commands", kind: vscode.QuickPickItemKind.Separator },
			{ label: "F1 Help", description: "This help menu" },
			{ label: "F3 Actions", description: "Show Actions Menu" },
			{ label: "Enter Open", description: "Open selected item" },
			{ label: "Enter Create", description: "Create subitem from query", action: 'newSubitemQuery' },
			{ label: "Insert Create", description: "New Sub-Item of selected from query text", action: 'newSubitemQuery' },
			{ label: "F2 Open", description: "Open selected items", action: 'open' },
			{ label: "F4 Close", description: "Close selected items", action: 'close' },
			{ label: "ctrl+c Copy Links", description: "Copy wiki-links", action: 'copyAll' },
			{ label: "ctrl+v Inject Links", description: "Inject wiki-links", action: 'injectAll' },
			{ label: "ctrl+backspace Go Back", description: "Return to previous list", action: 'back' }
		];
		if (selected) {
			items.push({ label: "Selection", kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: selected.label, description: selected.description, detail: selected.detail, alwaysShow: true });
		}
		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		vscode.window.showQuickPick(items, { placeHolder: "WTD: Subitem Picker Help" }).then(pick => {
			quickPick.show();
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) performBatchAction(pick.action);
		});
	};
	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			activePicker = null;
			setWtdContext(false);
		}
	});
	quickPick.onDidChangeValue(() => refresh());
	quickPick.onDidAccept(async () => {
		const selected = quickPick.activeItems[0];
		if (!selected) return;

		if (selected.isCreateAction) {
			await createNewFile(spec, selected.val, parentInfo);
			refresh();
		} else if (selected.isFile) {
			vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(selected.fullPath)), { preserveFocus: true });
			refresh();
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
	vscode.window.showInformationMessage(`WTD: ${status ? 'Done' : 'Todo'} ${info.idPath}`);
}

async function retitleFile(fp, info, title) {
	let content = fs.readFileSync(fp, 'utf8');
	content = content.replace(/^title: .*/m, `title: ${title}`);
	fs.writeFileSync(fp, content, 'utf8');
	const newPath = path.join(path.dirname(fp), `${info.prefix}-${info.idPath}-${slugify(title)}.md`);
	if (fp !== newPath) { fs.renameSync(fp, newPath); }
	vscode.window.showInformationMessage(`WTD: Retitled to ${title}`);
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
	vscode.window.showInformationMessage(`WTD: Created ${fn}.md`);
	vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(fp)), { preserveFocus: true });
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	setupUserKeybindings(context);

	// Activation for new commands
	const help = () => activePicker?.showHelp();
	const showActions = () => activePicker?.showActions?.();
	const onAction = (a) => activePicker?.onAction?.(a);
	const goBack = () => activePicker?.goBack?.();

	const cmds = [
		['wtd.types', () => { showMainMenu(context); }],
		['wtd.help', help],
		['wtd.actions', showActions],
		['wtd.back', goBack],
		['wtd.open', () => onAction('open')],
		['wtd.close', () => onAction('close')],
		['wtd.openAlt', () => onAction('listOpenTop')],
		['wtd.openAltShift', () => onAction('listOpenAll')],
		['wtd.closeAlt', () => onAction('listClosedTop')],
		['wtd.closeAltShift', () => onAction('listClosedAll')],
		['wtd.copyAll', () => onAction('copyAll')],
		['wtd.injectAll', () => onAction('injectAll')],
		['wtd.listDone', () => onAction('listDone')],
		['wtd.listTodo', () => onAction('listTodo')],
		['wtd.listUndone', () => onAction('listUndone')],
		['wtd.markDone', () => onAction('markDone')],
		['wtd.markTodo', () => onAction('markTodo')],
		['wtd.retitleSelected', () => {
			if (!activePicker) return;
			// If we are in the category picker, F9 is Todo List logic
			if (activePicker.placeholder === "WTD: Select Category") {
				onAction('listTodo');
			} else {
				// In files list, F9 toggles multi-select or retitles
				if (activePicker.selectedItems && activePicker.selectedItems.length > 0) {
					onAction('retitleSelected');
				} else if (activePicker.activeItems.length > 0 && activePicker.activeItems[0].isFile) {
					onAction('retitleSelected');
				} else {
					activePicker.updateState(null, true);
				}
			}
		}],
		['wtd.newSubitemQuery', () => onAction('newSubitemQuery')]
	];
	SPECS.forEach(s => { cmds.push([`wtd.${s.name.toLowerCase()}`, () => { showTypePicker(s, context, new Set(), false); }]); });
	cmds.forEach(([id, fn]) => { context.subscriptions.push(vscode.commands.registerCommand(id, fn)); });
}

exports.activate = activate;
