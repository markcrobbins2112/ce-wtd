// Version: 0.0.55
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

const STATUSES = [
	{ name: 'undetermined', icon: '⬜' },
	{ name: 'none', icon: '⬛' },
	{ name: 'lost', icon: '🟫' },
	{ name: 'preview', icon: '👁️' },
	{ name: 'work', icon: '🏗️' },
	{ name: 'review', icon: '🔬' },
	{ name: 'test', icon: '🧪' },
	{ name: 'final', icon: '🏁' },
	{ name: 'blocked', icon: '🧱' },
	{ name: 'dropped', icon: '◾' },
	{ name: 'duplicate', icon: '♒' },
	{ name: 'hold', icon: '📛' }
];

const PRIORITIES = [
	{ name: 'undetermined', icon: '🤍', num: -1 },
	{ name: 'none', icon: '🖤', num: 0 },
	{ name: 'highest', icon: '❤️', num: 5 },
	{ name: 'high', icon: '🧡', num: 4 },
	{ name: 'normal', icon: '💛', num: 3 },
	{ name: 'low', icon: '💚', num: 2 },
	{ name: 'lowest', icon: '💙', num: 1 }
];

let activePicker = null;
let lastUsedPicker = null;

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

	const desiredBindings = [
		{ command: "wtd.help", key: "f1", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.actions", key: "f3", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.open", key: "f2", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.open", key: "shift+enter", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.close", key: "f4", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.openAlt", key: "alt+f2", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.openAlt", key: "alt+enter", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.openAltShift", key: "alt+shift+f2", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.closeAlt", key: "alt+f4", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.closeAltShift", key: "alt+shift+f4", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.manageTags", key: "f12", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.copyAll", key: "ctrl+insert", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.injectAll", key: "shift+insert", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.listDone", key: "f8", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.listUndone", key: "f7", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.markDone", key: "ctrl+f8", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.markTodo", key: "ctrl+f7", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.retitleSelected", key: "f9", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.setPriority", key: "f5", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.setStatus", key: "f11", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.focus", key: "alt+f10 f10", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.newSubitemQuery", key: "insert", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.removeTag", key: "ctrl+u", when: "wtdPickerVisible && inQuickOpen" },
		{ command: "wtd.back", key: "ctrl+backspace", when: "wtdPickerVisible && inQuickOpen" }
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

		let updated = currentBindings.filter(cb => !legacyCommands.includes(cb.command));

		// Remove priorityUp/Down with alt+=/alt+- if they were manually added or present in legacy logic
		updated = updated.filter(cb => !(cb.command === "wtd.priorityUp" && cb.key === "alt+=") && !(cb.command === "wtd.priorityDown" && cb.key === "alt+-"));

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

function updateActivePicker(picker) {
	activePicker = picker;
	if (picker) {
		lastUsedPicker = picker;
		setWtdContext(true);
	}
}

function reFocus(picker, refreshCb = null) {
	if (!picker) picker = lastUsedPicker;
	if (!picker) return;
	updateActivePicker(picker);
	const poke = () => {
		if (activePicker === picker) {
			setWtdContext(true);
			picker.show();
			// Force focus acknowledgement in some VS Code versions
			if (picker.activeItems.length) {
				const current = picker.activeItems;
				picker.activeItems = [];
				picker.activeItems = current;
			}
		}
	};
	poke();
	if (refreshCb) refreshCb();
	// More frequent polls early on to fight tab-switch focus theft
	[50, 150, 300, 600, 1000, 2000, 4000].forEach(ms => {
		setTimeout(() => {
			if (activePicker === picker) {
				poke();
				if (refreshCb && (ms === 600 || ms === 2000)) refreshCb();
			}
		}, ms);
	});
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
	const rawTags = (yaml.tags || '').split(',').map(t => t.trim()).filter(t => t);
	const uniqueTags = [...new Set(rawTags)];
	return {
		yaml,
		mtime: stats.mtime,
		updated: yaml.updated || 'N/A',
		created: yaml.created || 'N/A',
		completed: !!yaml.completed,
		status: yaml.status || 'undetermined ⬜',
		priority: yaml.priority || 'undetermined 🤍',
		prioritynum: parseInt(yaml.prioritynum) || -1,
		tags: uniqueTags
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
		let text = `${icon}${s.total}${ICON_DONE}${s.done}${ICON_TODO}${s.todo}`;
		if (s.open > 0) text += `${ICON_OPEN}${s.open}`;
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

	const itemStatIcon = STATUSES.find(s => stats.status && stats.status.includes(s.icon))?.icon || '⬜';
	const itemPrioIcon = PRIORITIES.find(p => stats.priority && stats.priority.includes(p.icon))?.icon || '🤍';
	const updatedStr = stats.updated && stats.updated !== 'N/A' ? ` 🕒${stats.updated}` : '';
	const desc = stats.yaml.description || stats.yaml.desc || "";

	return {
		children,
		detail: `${desc} 🚦:${itemPrioIcon} ⚡:${itemStatIcon}${updatedStr}${gaugeText ? ' ' + gaugeText.trim() : ''}`.trim()
	};
}

// ==========================
// PICKER UI
// ==========================

async function showTagsListMode(context) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	setWtdContext(true);

	const quickPick = vscode.window.createQuickPick();
	updateActivePicker(quickPick);
	quickPick.placeholder = "WTD: Select Tag";
	quickPick.ignoreFocusOut = true;

	const refresh = () => {
		const tags = getTags().sort((a, b) => b.usage.total - a.usage.total);
		const openPaths = getOpenPaths();
		const items = [];

		tags.forEach(t => {
			const tagPath = path.join(noteDir, '_tags', `${t.id}.md`);
			const isOpen = openPaths.has(tagPath);

			const typeIcons = (t.yaml.types || '').split('').map(p => {
				const count = t.usage.byType[p] || 0;
				if (count === 0) return '';
				const spec = SPECS.find(s => s.prefix === p);
				return spec ? `${spec.icon}${count}` : '';
			}).filter(x => x).join('');

			const statusIcon = t.stats.completed ? ICON_DONE : ICON_TODO;
			const openIcon = isOpen ? ICON_OPEN : ICON_CLOSED;

			const sepLabel = `🏷️${t.usage.total} ${typeIcons} ${statusIcon}${openIcon}`;
			items.push({ label: sepLabel.trim(), kind: vscode.QuickPickItemKind.Separator });

			const label = `${t.yaml.icon || '🏷️'}${t.id}`;
			items.push({
				label,
				description: t.yaml.title || "",
				detail: t.yaml.description || "",
				tagId: t.id,
				tag: t,
				fullPath: tagPath,
				isFile: true
			});
		});

		quickPick.items = items;
		if (items.length > 0) {
			const firstItem = items.find(i => i.kind !== vscode.QuickPickItemKind.Separator);
			quickPick.activeItems = [firstItem || items[0]];
		}
	};

	quickPick.onAction = async (action) => {
		const focused = quickPick.activeItems[0];
		if (!focused || !focused.tagId) return;
		const tagPath = focused.fullPath;
		if (action === 'open') {
			vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(tagPath)), { preview: false, preserveFocus: true });
			refresh();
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
			refresh();
		}
	};

	quickPick.onDidAccept(() => {
		const pick = quickPick.activeItems[0];
		if (pick && pick.tag) {
			quickPick.hide();
			showTagItemsPicker(pick.tag, context);
		}
	});

	quickPick.goBack = () => {
		quickPick.hide();
		showMainMenu(context);
	};

	refresh();
	quickPick.show();
}

async function showTagItemsPicker(tag, context) {
	const noteDir = getNoteDir();
	const allFiles = getSpecFiles(noteDir);
	const taggedFiles = allFiles.filter(f => getFileStats(f).tags.includes(tag.id));

	const title = `${tag.yaml.icon || '🏷️'} ${tag.yaml.title || tag.id}${tag.yaml.description ? ' ' + tag.yaml.description : ''}`;

	showTypePicker({ name: "Tag Results", prefix: "TAG", icon: tag.yaml.icon || "🏷️" }, context, getOpenPaths(), true, null, taggedFiles, title, tag.id);
}

async function showMainMenu(context, initialFocusSpec = null) {
	const noteDir = getNoteDir();
	const files = getSpecFiles(noteDir);
	const openPaths = getOpenPaths();
	setWtdContext(true);

	let lastAction = null;
	let lastItemLabel = null;

	const quickPick = vscode.window.createQuickPick();
	updateActivePicker(quickPick);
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
		// ... (omitting remaining lines for brevity in thought, but I will include them in tool call)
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
		actions.push({ label: "Manage Tags", action: 'manageTags' });

		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		const p = activePicker;
		updateActivePicker(null);
		vscode.window.showQuickPick(actions, { placeHolder: "WTD: Category Actions" }).then(pick => {
			updateActivePicker(p);
			reFocus(quickPick, refresh);
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) {
				if (pick.action === 'back') quickPick.goBack();
				else if (pick.action === 'manageTags') showTagManager(refresh, quickPick);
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
			{ label: "F12 Tags", description: "Manage tags globally", action: 'manageTags' },
			{ label: "F9 List Todo", description: "List all items in type dir that are Todo", action: 'listTodo' },
			{ label: "F7 List Undone", description: "List all items in type dir that are Todo (Undone)", action: 'listUndone' }
		];
		if (selected) {
			items.push({ label: "Selected Category", kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: selected.label, description: selected.description, detail: selected.detail, alwaysShow: true });
		}
		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		const p = activePicker;
		updateActivePicker(null);
		vscode.window.showQuickPick(items, { placeHolder: "WTD: Category Picker Help" }).then(pick => {
			updateActivePicker(p);
			reFocus(quickPick, refresh);
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) performBatchAction(pick.action, selected);
		});
	};

	const refresh = () => {
		const allFiles = getSpecFiles(noteDir);
		const currentOpen = getOpenPaths();
		const formerActive = quickPick.activeItems;
		const tags = getTags();

		// One pass for stats
		const fileData = allFiles.map(f => {
			const info = parseFile(path.basename(f));
			const stats = getFileStats(f);
			return { f, info, stats, isOpen: currentOpen.has(f) };
		});

		const allDone = fileData.filter(d => d.stats.completed).length;
		const allTodo = fileData.length - allDone;
		const allOpen = fileData.filter(d => d.isOpen).length;

		// Summary for All Items details
		const typeCounts = {};
		fileData.forEach(d => {
			if (d.info) {
				typeCounts[d.info.prefix] = (typeCounts[d.info.prefix] || 0) + 1;
			}
		});
		const allDetails = SPECS.map(s => {
			const count = typeCounts[s.prefix];
			return count ? `${s.icon}${count}` : '';
		}).filter(x => x).join(' ');

		// Tag usage stats per type
		const typeTagUsages = {};
		tags.forEach(t => {
			Object.entries(t.usage.byType).forEach(([p, count]) => {
				typeTagUsages[p] = (typeTagUsages[p] || 0) + count;
			});
		});

		// Tags declared types stats (for #Tags separator)
		const tagDeclaredCounts = {};
		tags.forEach(t => {
			(t.yaml.types || '').split('').forEach(p => {
				tagDeclaredCounts[p] = (tagDeclaredCounts[p] || 0) + 1;
			});
		});
		const tagDeclaredDesc = SPECS.map(s => {
			const count = tagDeclaredCounts[s.prefix];
			return count ? `${s.icon}${count}` : '';
		}).filter(x => x).join(' ');

		const allTagsCount = fileData.reduce((acc, d) => acc + d.stats.tags.length, 0);

		const taggedFileData = fileData.filter(d => d.stats.tags.length > 0);
		const tagsDone = taggedFileData.filter(d => d.stats.completed).length;
		const tagsTodo = taggedFileData.length - tagsDone;
		const tagsOpen = taggedFileData.filter(d => d.isOpen).length;

		const items = [];
		// Tags List item
		items.push({ label: `🏷️${tags.length} ${tagDeclaredDesc} ${ICON_TODO}${tagsTodo} ${ICON_DONE}${tagsDone} ${ICON_OPEN}${tagsOpen}`, kind: vscode.QuickPickItemKind.Separator });
		items.push({ label: `🏷️#`, description: "Tags List", detail: "All tags", isTags: true });

		// All Items item
		items.push({ label: `🌐${fileData.length} 🏷️${allTagsCount} ${ICON_TODO}${allTodo} ${ICON_DONE}${allDone} ${ICON_OPEN}${allOpen}`, kind: vscode.QuickPickItemKind.Separator });
		items.push({ label: `🌐 0`, description: "All Items", detail: allDetails, isAll: true });

		SPECS.forEach(s => {
			const tData = fileData.filter(d => d.info?.prefix === s.prefix);
			const done = tData.filter(d => d.stats.completed).length;
			const todo = tData.length - done;
			const open = tData.filter(d => d.isOpen).length;
			const tagUsages = typeTagUsages[s.prefix] || 0;

			items.push({ label: `${s.icon}${tData.length} 🏷️${tagUsages} ${ICON_TODO}${todo} ${ICON_DONE}${done} ${ICON_OPEN}${open}`, kind: vscode.QuickPickItemKind.Separator });
			items.push({ label: `${s.icon}${s.prefix}`, description: s.name, detail: s.desc, spec: s });
		});

		quickPick.items = items;
		if (initialFocusSpec) {
			const focusItem = items.find(i => {
				if (initialFocusSpec.isAll) return i.isAll;
				return i.spec && i.spec.prefix === (initialFocusSpec.prefix || initialFocusSpec.spec?.prefix);
			});
			if (focusItem) {
				quickPick.activeItems = [focusItem];
				initialFocusSpec = null;
			}
		} else if (formerActive.length) {
			quickPick.activeItems = formerActive;
		}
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
		const allFiles = getSpecFiles(noteDir);
		const currentOpen = getOpenPaths();

		const targets = allFiles.filter(f => {
			const info = parseFile(path.basename(f));
			if (!info) return false;
			const matchesPrefix = targetPrefix === '*' || info.prefix === targetPrefix;
			const isTypeRoot = matchesPrefix && (info.hierarchy.length === 1 || info.hierarchy[1].split('-')[0] !== info.prefix);
			const isHierarchy1 = info.hierarchy.length === 1;

			if (action === 'open' || action === 'close' || action === 'copyAll' || action === 'injectAll') {
				return targetPrefix === '*' ? isHierarchy1 : isTypeRoot;
			}
			if (action === 'listOpenTop') {
				return (targetPrefix === '*' ? isHierarchy1 : isTypeRoot) && currentOpen.has(f);
			}
			if (action === 'listOpenAll') {
				return matchesPrefix && currentOpen.has(f);
			}
			if (action === 'listClosedTop') {
				return (targetPrefix === '*' ? isHierarchy1 : isTypeRoot) && !currentOpen.has(f);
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
			vscode.window.setStatusBarMessage(`WTD: Opened ${targets.length} items.`, 4000);
			updateActivePicker(quickPick);
			reFocus(quickPick, refresh);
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
			vscode.window.setStatusBarMessage(`WTD: Closed ${targets.length} items.`, 4000);
			updateActivePicker(quickPick);
			reFocus(quickPick, refresh);
		} else if (action === 'copyAll') {
			const links = targets.map(f => `[[${path.basename(f, '.md')}]]`).join('\n');
			vscode.env.clipboard.writeText(links);
			vscode.window.setStatusBarMessage(`WTD: Copied ${targets.length} links. Select again to close list.`, 4000);
			reFocus(quickPick, refresh);
		} else if (action === 'injectAll') {
			const links = targets.map(f => `[[${path.basename(f, '.md')}]]`).join('\n');
			const ed = vscode.window.activeTextEditor;
			if (ed) { await ed.edit(e => e.insert(ed.selection.active, links + '\n')); }
			vscode.window.setStatusBarMessage(`WTD: Injected ${targets.length} links`, 4000);
			reFocus(quickPick, refresh);
		} else if (targets.length > 0) {
			// List actions
			quickPick.hide();
			const tempSpec = item.isAll ? { name: "All", icon: "🌐", prefix: "*" } : item.spec;
			showTypePicker(tempSpec, context, currentOpen, item.isAll, null, targets);
			vscode.window.setStatusBarMessage(`WTD: Listing ${targets.length} items`, 4000);
		} else {
			vscode.window.setStatusBarMessage(`WTD: No items found for action`, 4000);
		}
	};

	quickPick.goBack = () => quickPick.hide();
	quickPick.onAction = (action) => {
		if (action === 'manageTags') showTagManager(refresh, quickPick);
		else if (action === 'openAlt') performBatchAction('listOpenTop', quickPick.activeItems[0]);
		else performBatchAction(action, quickPick.activeItems[0]);
	};

	refresh();
	quickPick.refresh = refresh;
	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.onDidAccept(() => {
		const pick = quickPick.activeItems[0];
		if (pick) {
			if (pick.isTags) { showTagsListMode(context); }
			else if (pick.isAll) { showTypePicker({ name: "All", icon: "🌐", prefix: "*" }, context, openPaths, true); }
			else if (pick.spec) { showTypePicker(pick.spec, context, openPaths, false); }
			quickPick.hide();
		}
	});

	quickPick.show();
}

async function showTypePicker(spec, context, openPaths, isAllMode, initialFocusInfo = null, overrideFiles = null, customTitle = null, activeTagId = null) {
	const noteDir = getNoteDir();
	if (!noteDir) { return; }
	const availableTags = getTags();
	setWtdContext(true);

	let multiSelect = false;
	let activeItem = null;
	let lastAction = null;
	let lastItemPath = null;
	const quickPick = vscode.window.createQuickPick();
	if (customTitle) quickPick.title = customTitle;
	quickPick.activeTagId = activeTagId; // Store it for command access
	updateActivePicker(quickPick);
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
		actions.push({ label: "Tags", action: 'manageTags' });
		if (fileItems.length === 1) actions.push({ label: "New Subitem", action: 'newSubitemQuery' });

		actions.push({ label: "Global Actions", kind: vscode.QuickPickItemKind.Separator });
		actions.push({ label: "List Done items of type", action: 'listDone' });
		actions.push({ label: "List Todo items of type", action: 'listTodo' });

		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		const p = activePicker;
		updateActivePicker(null);
		vscode.window.showQuickPick(actions, { placeHolder: "WTD: File Actions" }).then(pick => {
			updateActivePicker(p);
			reFocus(quickPick, refresh);
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) {
				if (pick.action === 'back') quickPick.goBack();
				else performBatchAction(pick.action, fileItems);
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
			{ label: "F5 Set Priority", description: "Set priority of selected items", action: 'setPriority' },
			{ label: "F11 Set Status", description: "Set status of selected items", action: 'setStatus' },
			{ label: "ctrl+c Copy Links", description: "Copy wiki-links of all selected items", action: 'copyAll' },
			{ label: "ctrl+v Inject Links", description: "Inject wiki-links of all selected items", action: 'injectAll' },
			{ label: "F8 List Done", description: "List all items of type that are Done", action: 'listDone' },
			{ label: "ctrl+F8 Mark Done", description: "Mark all selected items as Done", action: 'markDone' },
			{ label: "F7 List Todo", description: "List all items of type that are Todo", action: 'listTodo' },
			{ label: "ctrl+F7 Mark Todo", description: "Mark all selected items as Todo", action: 'markTodo' },
			{ label: "F9 Retitle/Multi", description: "Retitle selected items / Toggle Multi-select", action: 'retitleSelected' },
			{ label: "F12 Tags", description: "Manage tags on items / Global tags", action: 'manageTags' },
			{ label: "ctrl+backspace Go Back", description: "Return to previous list", action: 'back' }
		];
		if (fileItems.length > 0) {
			items.push({ label: "Selection", kind: vscode.QuickPickItemKind.Separator });
			fileItems.forEach(i => items.push({ label: i.label, description: i.description, detail: i.detail, alwaysShow: true }));
		}
		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		const p = activePicker;
		updateActivePicker(null);
		vscode.window.showQuickPick(items, { placeHolder: "WTD: File Picker Help" }).then(pick => {
			updateActivePicker(p);
			reFocus(quickPick, refresh);
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) performBatchAction(pick.action, fileItems);
		});
	};

	const performBatchAction = async (action, overrideItems = null) => {
		const selected = overrideItems || (quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems);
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
			vscode.window.setStatusBarMessage(`WTD: Opened ${fileItems.length} items.`, 4000);
			updateActivePicker(quickPick);
			reFocus(quickPick, refresh);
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
			vscode.window.setStatusBarMessage(`WTD: Closed ${fileItems.length} items.`, 4000);
			updateActivePicker(quickPick);
			reFocus(quickPick, refresh);
		} else if (action === 'copyAll') {
			const links = fileItems.map(i => `[[${path.basename(i.fullPath, '.md')}]]`).join('\n');
			vscode.env.clipboard.writeText(links);
			vscode.window.setStatusBarMessage(`WTD: Copied ${fileItems.length} links. Select again to close list.`, 4000);
			reFocus(quickPick, refresh);
		} else if (action === 'injectAll') {
			const links = fileItems.map(i => `[[${path.basename(i.fullPath, '.md')}]]`).join('\n');
			const ed = vscode.window.activeTextEditor;
			if (ed) { await ed.edit(e => e.insert(ed.selection.active, links + '\n')); }
			vscode.window.setStatusBarMessage(`WTD: Injected ${fileItems.length} links`, 4000);
			reFocus(quickPick, refresh);
		} else if (action === 'newSubitemQuery') {
			const active = fileItems[0];
			if (active && active.isFile) {
				const qValue = quickPick.value.trim();
				// Rule 13: if query empty and no children, pick type for new item
				if (qValue === '' && active.childCount === 0) {
					quickPick.hide();
					showSubitemTypePicker(active.info, context, getOpenPaths());
					return;
				}
				if (qValue) quickPick.value = ''; // Rule 15: clear query
				quickPick.hide();
				showSubitemNamePicker(null, active.info, context, getOpenPaths());
				return;
			}
		} else if (action === 'openAlt') {
			const active = fileItems[0];
			if (active && active.isFile) {
				quickPick.hide();
				showSubitemNamePicker(null, active.info, context, getOpenPaths());
				return;
			}
		} else if (action === 'setPriority') {
			if (fileItems.length > 0) showPriorityMenu(fileItems, refresh, quickPick);
		} else if (action === 'setStatus') {
			if (fileItems.length > 0) showStatusMenu(fileItems, refresh, quickPick);
		} else if (action === 'manageTags') {
			if (fileItems.length > 0) {
				showItemTagPicker(fileItems, refresh, quickPick);
			} else {
				showTagManager(refresh, quickPick);
			}
		} else if (action === 'listDone') {
			const allFiles = getSpecFiles(noteDir);
			const done = allFiles.filter(f => {
				const info = parseFile(path.basename(f));
				return info && (isAllMode || info.prefix === spec.prefix) && getFileStats(f).completed;
			});
			quickPick.hide();
			showTypePicker(spec, context, getOpenPaths(), isAllMode, null, done);
			vscode.window.showInformationMessage(`WTD: Listing ${done.length} Done items`);
		} else if (action === 'listTodo') {
			const allFiles = getSpecFiles(noteDir);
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
			reFocus(quickPick, refresh);
		} else if (action === 'markTodo') {
			for (const item of fileItems) await toggleStatus(item.fullPath, false);
			vscode.window.showInformationMessage(`WTD: Marked ${fileItems.length} items as Todo`);
			reFocus(quickPick, refresh);
		} else if (action === 'retitleSelected') {
			if (fileItems.length === 1) {
				const userInput = quickPick.value.trim();
				if (userInput) await retitleFile(fileItems[0].fullPath, fileItems[0].info, userInput);
				reFocus(quickPick, refresh);
			} else if (fileItems.length > 1) {
				const items = fileItems.map(i => ({ label: i.label, fullPath: i.fullPath, info: i.info }));
				const pick = await vscode.window.showQuickPick(items, { placeHolder: "Select item to retitle (using current query)" });
				if (pick && quickPick.value.trim()) {
					await retitleFile(pick.fullPath, pick.info, quickPick.value.trim());
					reFocus(quickPick, refresh);
				}
			}
		}

		// Combined creation logic for Enter with query (no selection)
		let name = quickPick.value.trim();
		if (!name && (action === 'newSubitemQuery')) {
			name = await vscode.window.showInputBox({ prompt: "WTD: Enter New Item Name" });
		}
		if (name && !isAllMode && (action === 'newSubitemQuery')) {
			const title = await vscode.window.showInputBox({ prompt: "Title", value: name });
			const desc = await vscode.window.showInputBox({ prompt: "Description" });
			const newFile = await createNewFile(spec, name, null, title, desc);
			quickPick.value = '';
			reFocus(quickPick, () => refresh(false, { isFile: true, fullPath: newFile.fullPath }));
		} else if (action === 'newSubitemQuery') {
			reFocus(quickPick, refresh);
		}
	};

	quickPick.goBack = () => {
		quickPick.hide();
		if (overrideFiles) {
			showTypePicker(spec, context, getOpenPaths(), isAllMode);
		} else {
			showMainMenu(context, isAllMode ? { isAll: true } : spec);
		}
	};
	quickPick.onAction = performBatchAction;

	const refresh = (focusFirst = false, itemToPreserve = null) => {
		if (isRefreshing) return;
		isRefreshing = true;
		try {
			const currentOpenPaths = getOpenPaths();
			const formerSelectedPaths = new Set(quickPick.selectedItems.map(i => i.fullPath));
			const allFiles = overrideFiles || getSpecFiles(noteDir);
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
				const info = parseFile(path.basename(f));
				const stats = getFileStats(f);
				const detailInfo = getFileItemDetail(info, stats, allFiles, currentOpenPaths);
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
				const itemStatIcon = STATUSES.find(s => f.stats.status && f.stats.status.includes(s.icon))?.icon || '⬜';
				const itemPrioIcon = PRIORITIES.find(p => f.stats.priority && f.stats.priority.includes(p.icon))?.icon || '🤍';
				const currentSep = `${f.info.spec.name}${f.info.spec.icon} 🚦:${itemPrioIcon} ⚡:${itemStatIcon}`;
				items.push({ label: currentSep, kind: vscode.QuickPickItemKind.Separator });

				items.push({
					label: `${f.stats.completed ? ICON_DONE : ICON_TODO}${currentOpenPaths.has(f.path) ? ICON_OPEN : ICON_CLOSED} ${f.stats.yaml.title || f.info.slug || f.info.idPath}`,
					description: `${f.info.prefix}-${f.info.idPath}`,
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
					const firstReal = items.find(i => i.kind !== vscode.QuickPickItemKind.Separator);
					quickPick.activeItems = [firstReal || items[0]];
					activeItem = firstReal || items[0];
					setTimeout(() => { isPreservingFocus = false; }, 10);
				}
			} else if (focusFirst && items.length > 0) {
				isPreservingFocus = true;
				const firstReal = items.find(i => i.kind !== vscode.QuickPickItemKind.Separator);
				quickPick.activeItems = [firstReal || items[0]];
				activeItem = firstReal || items[0];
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

		if (item.isFile) {
			const stats = getFileStats(item.fullPath);
			const tagString = stats.tags.map(tagId => {
				const tag = availableTags.find(t => t.id === tagId);
				return tag ? (tag.yaml.icon || '🏷️') : tagId;
			}).join(' ');
			quickPick.prompt = `Tags: ${tagString || 'None'}`;
		} else {
			quickPick.prompt = '';
		}
	});
	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.updateState = (m, toggle) => {
		if (toggle) { multiSelect = !multiSelect; }
		refresh(false);
	};

	quickPick.onDidAccept(async () => {
		const query = quickPick.value.trim();
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : quickPick.activeItems;

		if (selected.length === 0) {
			if (query === '') {
				quickPick.goBack(); // Rule 1: Enter, none, query='', not sub -> go back
			} else if (!isAllMode) {
				const newFile = await createNewFile(spec, query); // Rule 3: Enter, none, query!='', not sub -> new item
				quickPick.value = ''; // Rule 3: clear query
				refresh(false, { isFile: true, fullPath: newFile.fullPath }); // Rule 3: repaint, select new
				setTimeout(() => quickPick.show(), 20); // Rule 3: keep focus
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
			const newFile = await createNewFile(spec, selected[0].val);
			quickPick.value = '';
			refresh(false, { isFile: true, fullPath: newFile.fullPath });
			setTimeout(() => quickPick.show(), 20);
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

	refresh(true);
	quickPick.show();
}

async function showSubitemTypePicker(parentInfo, context, openPaths, initialQuery = '') {
	setWtdContext(true);
	const noteDir = getNoteDir();
	const allFiles = getSpecFiles(noteDir);

	const quickPick = vscode.window.createQuickPick();
	updateActivePicker(quickPick);
	quickPick.ignoreFocusOut = true;
	quickPick.placeholder = `WTD: Choose Subitem Type for "${parentInfo.slug || parentInfo.idPath}"`;
	quickPick.value = initialQuery;

	const items = [];
	items.push({ label: "Parent Item", kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });
	const parentPath = allFiles.find(f => path.basename(f) === parentInfo.fullName);
	const parentStats = parentPath ? getFileStats(parentPath) : { yaml: {}, tags: [] };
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

	quickPick.onDidAccept(async () => {
		const pick = quickPick.activeItems[0];
		if (pick) {
			if (pick.isParent) {
				quickPick.goBack();
			} else if (initialQuery) {
				// Creation mode: prompt for title and desc
				quickPick.hide();
				const title = await vscode.window.showInputBox({ prompt: "Title", value: initialQuery });
				const desc = await vscode.window.showInputBox({ prompt: "Description" });
				const newFile = await createNewFile(pick.spec, initialQuery, parentInfo, title, desc);
				showSubitemNamePicker(null, parentInfo, context, openPaths, false, newFile.info); // Return to list with focus
			} else {
				quickPick.hide();
				showSubitemNamePicker(pick.spec, parentInfo, context, openPaths, true); // Auto-prompt for name
			}
		}
	});

	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.refresh = () => {};

	quickPick.show();
}

async function showSubitemNamePicker(spec, parentInfo, context, openPaths, autoPrompt = false, initialFocusInfo = null) {
	setWtdContext(true);
	const noteDir = getNoteDir();
	const allFiles = getSpecFiles(noteDir);
	const availableTags = getTags();
	let lastAction = null;
	let lastItemPath = null;
	const quickPick = vscode.window.createQuickPick();
	quickPick.placeholder = spec ? `Enter Subitem Name of Type ${spec.name}` : `Subitems of "${parentInfo.slug}"`;
	updateActivePicker(quickPick);
	quickPick.ignoreFocusOut = true;

	const refresh = (itemToPreserve = null) => {
		const items = [];
		const currentOpenPaths = getOpenPaths();
		let formerActive = itemToPreserve || quickPick.activeItems[0];
		const userInput = quickPick.value.trim();

		const parentPath = allFiles.find(f => path.basename(f) === parentInfo.fullName);
		const parentStats = parentPath ? getFileStats(parentPath) : { yaml: {}, tags: [] };
		const parentDetail = getFileItemDetail(parentInfo, parentStats, allFiles, currentOpenPaths).detail;
		items.push({ label: `✨ ${parentInfo.prefix} ${parentInfo.slug || parentInfo.idPath} ${parentDetail}`, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });

		if (userInput && spec) {
			items.push({ label: `$(plus) Create Subitem: "${userInput}"`, isCreateAction: true, val: userInput, alwaysShow: true });
		}

		const children = allFiles.filter(f => {
			const info = parseFile(path.basename(f));
			if (!info || info.hierarchy.length <= parentInfo.hierarchy.length) return false;
			const parentId = `${parentInfo.prefix}-${parentInfo.idPath}`;
			return info.hierarchy[1].startsWith(parentId);
		}).map(f => {
			const info = parseFile(path.basename(f));
			const stats = getFileStats(f);
			const detailInfo = getFileItemDetail(info, stats, allFiles, currentOpenPaths);
			return {
				path: f,
				info,
				stats,
				detail: detailInfo.detail,
				childCount: detailInfo.children.length
			};
		});

		quickPick.onDidChangeActive(active => {
		const item = active[0];
		if (item && item.isFile) {
			const stats = getFileStats(item.fullPath);
			const tagString = stats.tags.map(tagId => {
				const tag = availableTags.find(t => t.id === tagId);
				return tag ? (tag.yaml.icon || '🏷️') : tagId;
			}).join(' ');
			quickPick.prompt = `Tags: ${tagString || 'None'}`;
		} else {
			quickPick.prompt = '';
		}
	});

	const typeChildren = spec ? children.filter(c => c.info.prefix === spec.prefix) : [];
		const otherChildren = spec ? children.filter(c => c.info.prefix !== spec.prefix) : children;

		if (typeChildren.length > 0) {
			typeChildren.forEach(c => {
				const itemStatIcon = STATUSES.find(s => c.stats.status && c.stats.status.includes(s.icon))?.icon || '⬜';
				const itemPrioIcon = PRIORITIES.find(p => c.stats.priority && c.stats.priority.includes(p.icon))?.icon || '🤍';
				const currentSep = `${spec.name}${spec.icon} 🚦:${itemPrioIcon} ⚡:${itemStatIcon}`;
				items.push({ label: currentSep, kind: vscode.QuickPickItemKind.Separator, alwaysShow: true });

				const label = `${c.stats.completed ? ICON_DONE : ICON_TODO}${currentOpenPaths.has(c.path) ? ICON_OPEN : ICON_CLOSED} ${c.stats.yaml.title || c.info.slug || c.info.idPath}`;
				const parentTitle = parentStats.yaml.title || parentInfo.slug || parentInfo.idPath;
				const description = `${c.info.prefix}-${c.info.idPath} | ${parentTitle}`;
				const detail = c.detail;

				items.push({ label, description, detail, fullPath: c.path, isFile: true, info: c.info, childCount: c.childCount });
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
					const label = `${c.stats.completed ? ICON_DONE : ICON_TODO}${currentOpenPaths.has(c.path) ? ICON_OPEN : ICON_CLOSED} ${c.stats.yaml.title || c.info.slug || c.info.idPath}`;
					const parentTitle = parentStats.yaml.title || parentInfo.slug || parentInfo.idPath;
					const description = `${c.info.prefix}-${c.info.idPath} | ${parentTitle}`;
					const detail = c.detail;

					items.push({ label, description, detail, fullPath: c.path, isFile: true, info: c.info, childCount: c.childCount });
				});
			});
		}

		quickPick.items = items;

		if (initialFocusInfo) {
			const focusItem = items.find(i => i.isFile && i.info.fullName === initialFocusInfo.fullName);
			if (focusItem) {
				quickPick.activeItems = [focusItem];
				initialFocusInfo = null; // Clear after use
				return;
			}
		}

		if (!formerActive && items.length > 0) {
			const firstReal = items.find(i => i.kind !== vscode.QuickPickItemKind.Separator);
			formerActive = firstReal || items[0];
		}

		if (formerActive) {
			const stillThere = items.find(i => {
				if (i.isFile && formerActive.isFile) return i.fullPath === formerActive.fullPath;
				if (i.isParent && formerActive.isParent) return true;
				return false;
			});
			if (stillThere) quickPick.activeItems = [stillThere];
		}
	};
	quickPick.refresh = refresh;

	quickPick.onDidChangeActive(active => {
		const item = active[0];
		if (item && item.isFile) {
			const stats = getFileStats(item.fullPath);
			const tagString = stats.tags.map(tagId => {
				const tag = availableTags.find(t => t.id === tagId);
				return tag ? (tag.yaml.icon || '🏷️') : tagId;
			}).join(' ');
			quickPick.prompt = `Tags: ${tagString || 'None'}`;
		} else {
			quickPick.prompt = '';
		}
	});

	const performBatchAction = async (action, overrideItems = null) => {
		const selected = overrideItems || [quickPick.activeItems[0]];
		const target = (selected[0] && selected[0].isFile) ? selected[0] : null;

		if (target) {
			if (action === lastAction && target.fullPath === lastItemPath && ['open', 'close', 'copyAll'].includes(action)) {
				quickPick.goBack();
				return;
			}
			lastAction = action;
			lastItemPath = target.fullPath;

			if (action === 'open') {
				vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(target.fullPath)), { preview: false, preserveFocus: true });
				vscode.window.setStatusBarMessage(`WTD: Opened subitem.`, 4000);
				updateActivePicker(quickPick);
				reFocus(quickPick, refresh);
			} else if (action === 'close') {
				const promises = [];
				vscode.window.tabGroups.all.forEach(g => {
					g.tabs.forEach(t => {
						if (t.input && t.input.uri && t.input.uri.fsPath === target.fullPath) {
							promises.push(vscode.window.tabGroups.close(t));
						}
					});
				});
				await Promise.all(promises);
				vscode.window.setStatusBarMessage(`WTD: Closed subitem.`, 4000);
				updateActivePicker(quickPick);
				reFocus(quickPick, refresh);
			} else if (action === 'copyAll') {
				vscode.env.clipboard.writeText(`[[${path.basename(target.fullPath, '.md')}]]`);
				vscode.window.setStatusBarMessage(`WTD: Copied wiki-link. Select again to close list.`, 4000);
				reFocus(quickPick, refresh);
			} else if (action === 'injectAll') {
				const ed = vscode.window.activeTextEditor;
				if (ed) { await ed.edit(e => e.insert(ed.selection.active, `[[${path.basename(target.fullPath, '.md')}]]\n`)); }
				vscode.window.setStatusBarMessage(`WTD: Injected wiki-link`, 4000);
				reFocus(quickPick, refresh);
			} else if (action === 'newSubitemQuery') {
				const qValue = quickPick.value.trim();
				// Rule 13: drill down deeper
				if (qValue === '' && target.childCount === 0) {
					quickPick.hide();
					showSubitemTypePicker(target.info, context, getOpenPaths());
					return;
				}
				quickPick.hide();
				showSubitemNamePicker(null, target.info, context, getOpenPaths());
				return;
			} else if (action === 'openAlt') {
				quickPick.hide();
				showSubitemNamePicker(null, target.info, context, getOpenPaths());
				return;
			} else if (action === 'setPriority') {
				showPriorityMenu([target], refresh, quickPick);
			} else if (action === 'setStatus') {
				showStatusMenu([target], refresh, quickPick);
			} else if (action === 'manageTags') {
				showItemTagPicker([target], refresh, quickPick);
			}
		}

		// Creation logic
		let name = quickPick.value.trim();
		if (!name && action === 'newSubitemQuery') {
			name = await vscode.window.showInputBox({ prompt: "WTD: Enter New Subitem Name" });
		}
		if (name && action === 'newSubitemQuery') {
			if (!spec) {
				quickPick.hide();
				showSubitemTypePicker(parentInfo, context, getOpenPaths(), name);
				return;
			}
			const title = await vscode.window.showInputBox({ prompt: "Title", value: name });
			const desc = await vscode.window.showInputBox({ prompt: "Description" });
			const newFile = await createNewFile(spec, name, parentInfo, title, desc);
			quickPick.value = '';
			reFocus(quickPick, () => refresh({ isFile: true, fullPath: newFile.fullPath }));
		} else if (action === 'newSubitemQuery') {
			reFocus(quickPick, refresh);
		}
	};

	quickPick.goBack = () => {
		quickPick.hide();
		if (!spec) {
			showTypePicker(parentInfo.spec || SPECS[0], context, getOpenPaths(), false, parentInfo);
		} else {
			showSubitemTypePicker(parentInfo, context, getOpenPaths());
		}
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
		actions.push({ label: "Set Priority", action: 'setPriority' });
		actions.push({ label: "Set Status", action: 'setStatus' });
		actions.push({ label: "Tags", action: 'manageTags' });
		actions.push({ label: "Copy wiki-links", action: 'copyAll' });
		actions.push({ label: "Inject wiki-links", action: 'injectAll' });
		actions.push({ label: "New Subitem under this", action: 'newSubitemQuery' });

		const formerActive = quickPick.activeItems;
		const formerSelected = quickPick.selectedItems;
		const p = activePicker;
		updateActivePicker(null);
		vscode.window.showQuickPick(actions, { placeHolder: "WTD: Subitem Picker Actions" }).then(pick => {
			updateActivePicker(p);
			reFocus(quickPick, refresh);
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) {
				if (pick.action === 'back') quickPick.goBack();
				else performBatchAction(pick.action, selected ? [selected] : null);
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
			{ label: "F5 Set Priority", description: "Set priority of selected subitem", action: 'setPriority' },
			{ label: "F11 Set Status", description: "Set status of selected subitem", action: 'setStatus' },
			{ label: "F12 Tags", description: "Manage tags on items / Global tags", action: 'manageTags' },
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
		const p = activePicker;
		updateActivePicker(null);
		vscode.window.showQuickPick(items, { placeHolder: "WTD: Subitem Picker Help" }).then(pick => {
			updateActivePicker(p);
			reFocus(quickPick, refresh);
			if (formerActive.length) quickPick.activeItems = formerActive;
			if (formerSelected.length) quickPick.selectedItems = formerSelected;
			if (pick && pick.action) performBatchAction(pick.action);
		});
	};
	quickPick.onDidHide(() => {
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
				if (!spec) {
					quickPick.hide();
					showSubitemTypePicker(parentInfo, context, openPaths, query);
					return;
				}
				const newFile = await createNewFile(spec, query, parentInfo); // Rule 4: Enter, none, query!='', sub -> new item
				quickPick.value = ''; // Rule 4: clear query
				reFocus(quickPick, () => refresh({ isFile: true, fullPath: newFile.fullPath })); // Rule 4: repaint, select new item
			}
			return;
		}

		if (selected.isCreateAction) {
			const newFile = await createNewFile(spec, selected.val, parentInfo);
			quickPick.value = '';
			reFocus(quickPick, () => refresh({ isFile: true, fullPath: newFile.fullPath }));
		} else if (selected.isFile) {
			// Rule 6, 8: Enter on selected file -> go deeper
			quickPick.hide();
			showSubitemNamePicker(null, selected.info, context, getOpenPaths());
		}
	});

	refresh();
	if (autoPrompt) performBatchAction('newSubitemQuery');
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

async function setPriority(fp, priority) {
	let content = fs.readFileSync(fp, 'utf8');
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	const priorityValue = `${priority.name} ${priority.icon}`;

	if (content.match(/^priority: .*/m)) {
		content = content.replace(/^priority: .*/m, `priority: ${priorityValue}`);
	} else {
		content = content.replace(/^---/m, `---\npriority: ${priorityValue}`);
	}

	if (content.match(/^prioritynum: .*/m)) {
		content = content.replace(/^prioritynum: .*/m, `prioritynum: ${priority.num}`);
	} else {
		content = content.replace(/^---/m, `---\nprioritynum: ${priority.num}`);
	}

	content = content.replace(/^updated: .*/m, `updated: ${now}`);
	fs.writeFileSync(fp, content, 'utf8');
}

async function setStatus(fp, status) {
	let content = fs.readFileSync(fp, 'utf8');
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	const statusValue = `${status.name} ${status.icon}`;

	if (content.match(/^status: .*/m)) {
		content = content.replace(/^status: .*/m, `status: ${statusValue}`);
	} else {
		content = content.replace(/^---/m, `---\nstatus: ${statusValue}`);
	}

	content = content.replace(/^updated: .*/m, `updated: ${now}`);
	fs.writeFileSync(fp, content, 'utf8');
}

function showPriorityMenu(fileItems, refresh, quickPick) {
	const items = [];
	const label = fileItems.length === 1 ? fileItems[0].label : `${fileItems.length} items`;
	items.push({ label: `Set Priority for: ${label}`, kind: vscode.QuickPickItemKind.Separator });
	items.push(...PRIORITIES.map(p => ({ label: `${p.icon} ${p.name}`, priority: p })));

	vscode.window.showQuickPick(items, { placeHolder: "WTD: Set Priority" }).then(async pick => {
		if (pick && pick.priority) {
			for (const item of fileItems) await setPriority(item.fullPath, pick.priority);
			reFocus(quickPick, refresh);
		} else {
			reFocus(quickPick, refresh);
		}
	});
}

function showStatusMenu(fileItems, refresh, quickPick) {
	const items = [];
	const label = fileItems.length === 1 ? fileItems[0].label : `${fileItems.length} items`;
	items.push({ label: `Set Status for: ${label}`, kind: vscode.QuickPickItemKind.Separator });
	items.push(...STATUSES.map(s => ({ label: `${s.icon} ${s.name}`, status: s })));

	vscode.window.showQuickPick(items, { placeHolder: "WTD: Set Status" }).then(async pick => {
		if (pick && pick.status) {
			for (const item of fileItems) await setStatus(item.fullPath, pick.status);
			reFocus(quickPick, refresh);
		} else {
			reFocus(quickPick, refresh);
		}
	});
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
			if (!tagUsage[tag]) tagUsage[tag] = { total: 0, byType: {}, done: 0, todo: 0, open: 0 };
			tagUsage[tag].total++;
			if (!tagUsage[tag].byType[info.prefix]) tagUsage[tag].byType[info.prefix] = 0;
			tagUsage[tag].byType[info.prefix]++;
			if (stats.completed) tagUsage[tag].done++;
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
			usage: tagUsage[tagId] || { total: 0, byType: {}, done: 0, todo: 0, open: 0 }
		};
	});
}

async function showTagManager(refreshParent, parentPicker) {
	const tags = getTags();
	const openPaths = getOpenPaths();
	const quickPick = vscode.window.createQuickPick();
	quickPick.placeholder = "WTD: Manage Tags";

	const updateItems = () => {
		const items = [];
		items.push({ label: "$(plus) Create New Tag", action: 'create' });

		const groupedTags = {};
		tags.forEach(t => {
			const typePrefixes = t.yaml.types ? t.yaml.types.split('').filter(p => p.trim()) : [];
			const typeIcons = typePrefixes.map(p => {
				const spec = SPECS.find(s => s.prefix === p);
				return spec ? spec.icon : p;
			}).join('');
			const sep = typeIcons ? `${typeIcons} ${t.yaml.types}` : "All";
			if (!groupedTags[sep]) groupedTags[sep] = [];
			groupedTags[sep].push(t);
		});

		Object.keys(groupedTags).forEach(sep => {
			items.push({ label: sep, kind: vscode.QuickPickItemKind.Separator });
			groupedTags[sep].forEach(t => {
				const tagPath = path.join(getNoteDir(), '_tags', `${t.id}.md`);
				const isOpen = openPaths.has(tagPath);
				const usageIcons = Object.entries(t.usage.byType).map(([p, count]) => {
					const spec = SPECS.find(s => s.prefix === p);
					return `${spec ? spec.icon : p}${count}`;
				}).join(' ');
				items.push({
					label: `${t.yaml.icon || '🏷️'} ${t.yaml.title || t.id} ${isOpen ? ICON_OPEN : ICON_CLOSED}`,
					description: t.yaml.description || "",
					detail: `Usage: ${t.usage.total} ${usageIcons}`,
					tagId: t.id,
					tag: t
				});
			});
		});
		quickPick.items = items;
	};

	updateItems();

	updateActivePicker(quickPick);

	quickPick.onAction = async (action) => {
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
		const item = active[0];
		if (item && item.tagId) {
			const t = tags.find(tt => tt.id === item.tagId);
			if (t) {
				quickPick.prompt = `${t.yaml.icon || '🏷️'} ${t.yaml.description || t.yaml.title || t.id}`;
			}
		}
	});

	quickPick.goBack = () => {
		quickPick.hide();
		reFocus(parentPicker, refreshParent);
	};

	quickPick.onDidAccept(async () => {
		const pick = quickPick.activeItems[0];
		if (!pick) return;
		if (pick.action === 'create') {
			quickPick.hide();
			const name = await vscode.window.showInputBox({ prompt: "Tag ID (filename safe)" });
			if (name) {
				const title = await vscode.window.showInputBox({ prompt: "Tag Title" });
				const icon = await vscode.window.showInputBox({ prompt: "Tag Icon (Emoji)" });
				const desc = await vscode.window.showInputBox({ prompt: "Tag Description" });
				const types = await vscode.window.showInputBox({ prompt: "Types (Prefixes, e.g. FSBT)" });

				const noteDir = getNoteDir();
				const tagsDir = path.join(noteDir, '_tags');
				const fp = path.join(tagsDir, `${name}.md`);
				const content = `---\ntitle: ${title || name}\nicon: ${icon || '🏷️'}\ndescription: ${desc || ''}\ntypes: ${types || ''}\n---`;
				fs.writeFileSync(fp, content);
				showTagManager(refreshParent, parentPicker);
			} else {
				reFocus(quickPick);
			}
		} else {
			reFocus(parentPicker, refreshParent);
		}
	});

	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			updateActivePicker(null);
		}
	});
	quickPick.refresh = updateItems;

	quickPick.show();
}

async function showItemTagPicker(fileItems, refreshParent, parentPicker) {
	const tags = getTags();
	const openPaths = getOpenPaths();
	const quickPick = vscode.window.createQuickPick();
	quickPick.canSelectMany = true;

	const mainTitle = fileItems.length === 1 ? fileItems[0].label : `${fileItems.length} items`;
	quickPick.title = mainTitle;
	quickPick.placeholder = "WTD: Select Tags";

	const currentTags = fileItems.length === 1 ? getFileStats(fileItems[0].fullPath).tags : [];
	const currentTagSet = new Set(currentTags);

	const sortedTags = tags.sort((a, b) => b.usage.total - a.usage.total);

	const groups = {};
	sortedTags.forEach(t => {
		const tTypes = t.yaml.types ? t.yaml.types.split('').filter(p => p.trim()) : ['All'];
		tTypes.forEach(type => {
			if (!groups[type]) groups[type] = [];
			groups[type].push(t);
		});
	});

	const updateItems = () => {
		const menuItems = [];
		const currentOpen = getOpenPaths();

		const getTagItem = (t) => {
			const tagPath = path.join(getNoteDir(), '_tags', `${t.id}.md`);
			const isOpen = currentOpen.has(tagPath);
			const usageIcons = Object.entries(t.usage.byType).map(([p, count]) => {
				const spec = SPECS.find(s => s.prefix === p);
				return `${spec ? spec.icon : p}${count}`;
			}).join(' ');

			return {
				label: `${t.yaml.icon || '🏷️'} ${t.yaml.title || t.id} ${isOpen ? ICON_OPEN : ICON_CLOSED}`,
				description: t.yaml.description || "",
				detail: `Usage: ${t.usage.total} ${usageIcons}`,
				tagId: t.id
			};
		};

		if (currentTags.length > 0) {
			menuItems.push({ label: "Current Tags", kind: vscode.QuickPickItemKind.Separator });
			currentTags.forEach(tagId => {
				const t = tags.find(tt => tt.id === tagId);
				if (t) menuItems.push(getTagItem(t));
			});
		}

		Object.entries(groups).sort(([a], [b]) => a === 'All' ? 1 : b === 'All' ? -1 : a.localeCompare(b)).forEach(([type, tList]) => {
			const spec = SPECS.find(s => s.prefix === type);
			const label = spec ? `${spec.icon}${type}` : type;
			menuItems.push({ label: label, kind: vscode.QuickPickItemKind.Separator });

			tList.forEach(t => {
				if (currentTagSet.has(t.id)) return;
				menuItems.push(getTagItem(t));
			});
		});

		quickPick.items = menuItems;
		quickPick.selectedItems = menuItems.filter(i => i.tagId && currentTagSet.has(i.tagId));
	};

	updateItems();

	updateActivePicker(quickPick);

	quickPick.onAction = async (action) => {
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
		const item = active[0];
		if (item && item.tagId) {
			const t = tags.find(tt => tt.id === item.tagId);
			if (t) {
				quickPick.prompt = `${t.yaml.icon || '🏷️'} ${t.yaml.description || t.yaml.title || t.id}`;
			}
		}
	});

	quickPick.goBack = () => {
		quickPick.hide();
		reFocus(parentPicker, refreshParent);
	};

	quickPick.onDidAccept(async () => {
		const picks = quickPick.selectedItems;
		const query = quickPick.value.trim();

		if (query !== '' && quickPick.activeItems.length === 0) {
			quickPick.hide();
			const confirmedName = await vscode.window.showInputBox({ prompt: "Tag ID (filename safe)", value: query });
			if (confirmedName) {
				const title = await vscode.window.showInputBox({ prompt: "Tag Title", value: confirmedName });
				const icon = await vscode.window.showInputBox({ prompt: "Tag Icon (Emoji)", value: "🏷️" });
				const desc = await vscode.window.showInputBox({ prompt: "Tag Description" });
				const types = await vscode.window.showInputBox({ prompt: "Types (Prefixes, e.g. FSBT)" });

				const ntDir = getNoteDir();
				const tDir = path.join(ntDir, '_tags');
				if (!fs.existsSync(tDir)) fs.mkdirSync(tDir, { recursive: true });
				const fp = path.join(tDir, `${confirmedName}.md`);
				const content = `---\ntitle: ${title || confirmedName}\nicon: ${icon || '🏷️'}\ndescription: ${desc || ''}\ntypes: ${types || ''}\n---`;
				fs.writeFileSync(fp, content);
				showItemTagPicker(fileItems, refreshParent, parentPicker);
			} else {
				reFocus(parentPicker, refreshParent);
			}
			return;
		}

		for (const item of fileItems) {
			let content = fs.readFileSync(item.fullPath, 'utf8');
			const stats = getFileStats(item.fullPath);
			const pickIds = picks.map(p => p.tagId);
			// For single items, we want to allow removing tags (sync).
			// For multiple items, we stay additive (merge).
			const finalTags = fileItems.length === 1 ? pickIds : [...new Set([...stats.tags, ...pickIds])];
			const tagsValue = finalTags.join(', ');

			if (content.match(/^tags: .*/m)) {
				content = content.replace(/^tags: .*/m, `tags: ${tagsValue}`);
			} else {
				content = content.replace(/^---/m, `---\ntags: ${tagsValue}`);
			}
			fs.writeFileSync(item.fullPath, content);
		}
		quickPick.hide();
		reFocus(parentPicker, refreshParent);
	});

	quickPick.onDidHide(() => {
		if (activePicker === quickPick) {
			activePicker = null;
			setWtdContext(false);
		}
	});

	quickPick.show();
}

async function retitleFile(fp, info, title) {
	let content = fs.readFileSync(fp, 'utf8');
	content = content.replace(/^title: .*/m, `title: ${title}`);
	fs.writeFileSync(fp, content, 'utf8');
	const newPath = path.join(path.dirname(fp), `${info.prefix}-${info.idPath}-${slugify(title)}.md`);
	if (fp !== newPath) { fs.renameSync(fp, newPath); }
	vscode.window.showInformationMessage(`WTD: Retitled to ${title}`);
}

async function createNewFile(spec, name, parent = null, title = null, desc = null) {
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

	const templateDir = path.join(noteDir, '_templates');
	const templatePath = path.join(templateDir, `${spec.prefix}.md`);
	let body = fs.existsSync(templatePath) ? fs.readFileSync(templatePath, 'utf8') : "# Children\n# Siblings\n# Parent";

	// Inject fields if missing or just prepend
	const frontmatter = `---\ntitle: ${title || name}\ndescription: ${desc || ''}\ncreated: ${now}\nupdated: ${now}\ntags: \n---`;
	const content = body.startsWith('---') ? body.replace(/^---[\s\S]*?---/, frontmatter) : `${frontmatter}\n${body}`;

	fs.writeFileSync(fp, content);
	vscode.window.showInformationMessage(`WTD: Created ${fn}.md`);
	vscode.window.showTextDocument(await vscode.workspace.openTextDocument(vscode.Uri.file(fp)), { preserveFocus: true });
	return { fullPath: fp, info: parseFile(fn + ".md") };
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	setupUserKeybindings(context);

	// Copy templates and tags if not present
	const noteDir = getNoteDir();
	if (noteDir) {
		const templatesDir = path.join(noteDir, '_templates');
		const tagsDir = path.join(noteDir, '_tags');

		const extTemplatesDir = path.join(context.extensionPath, 'templates');
		const extTagsDir = path.join(context.extensionPath, 'tags');

		if (!fs.existsSync(templatesDir)) fs.mkdirSync(templatesDir, { recursive: true });
		if (!fs.existsSync(tagsDir)) fs.mkdirSync(tagsDir, { recursive: true });

		if (fs.existsSync(extTemplatesDir)) {
			fs.readdirSync(extTemplatesDir).forEach(f => {
				const dest = path.join(templatesDir, f);
				if (!fs.existsSync(dest)) fs.copyFileSync(path.join(extTemplatesDir, f), dest);
			});
		}
		if (fs.existsSync(extTagsDir)) {
			fs.readdirSync(extTagsDir).forEach(f => {
				const dest = path.join(tagsDir, f);
				if (!fs.existsSync(dest)) fs.copyFileSync(path.join(extTagsDir, f), dest);
			});
		}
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
	const help = () => (activePicker || lastUsedPicker)?.showHelp?.();
	const showActions = () => (activePicker || lastUsedPicker)?.showActions?.();
	const onAction = (a) => (activePicker || lastUsedPicker)?.onAction?.(a);
	const goBack = () => (activePicker || lastUsedPicker)?.goBack?.();

	const cmds = [
		['wtd.types', () => { showMainMenu(context); }],
		['wtd.help', help],
		['wtd.actions', showActions],
		['wtd.back', goBack],
		['wtd.open', () => onAction('open')],
		['wtd.close', () => onAction('close')],
		['wtd.openAlt', () => onAction('openAlt')],
		['wtd.openAltShift', () => onAction('listOpenAll')],
		['wtd.closeAlt', () => onAction('listClosedTop')],
		['wtd.closeAltShift', () => onAction('listClosedAll')],
		['wtd.setPriority', () => onAction('setPriority')],
		['wtd.setStatus', () => onAction('setStatus')],
		['wtd.manageTags', () => onAction('manageTags')],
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
				if (content.match(/^tags: .*/m)) {
					content = content.replace(/^tags: .*/m, `tags: ${newTagList}`);
				} else {
					content = content.replace(/^---/m, `---\ntags: ${newTagList}`);
				}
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
		['wtd.markDone', () => onAction('markDone')],
		['wtd.markTodo', () => onAction('markTodo')],
		['wtd.retitleSelected', () => {
			const p = activePicker || lastUsedPicker;
			if (!p) return;
			// If we are in the category picker, F9 is Todo List logic
			if (p.placeholder === "WTD: Select Category") {
				onAction('listTodo');
			} else {
				// In files list, F9 toggles multi-select or retitles
				if (p.selectedItems && p.selectedItems.length > 0) {
					onAction('retitleSelected');
				} else if (p.activeItems.length > 0 && p.activeItems[0].isFile) {
					onAction('retitleSelected');
				} else {
					p.updateState?.(null, true);
				}
			}
		}],
		['wtd.newSubitemQuery', () => onAction('newSubitemQuery')],
		['wtd.focus', () => {
			const p = activePicker || lastUsedPicker;
			if (p) reFocus(p, p.refresh);
		}]
	];
	SPECS.forEach(s => { cmds.push([`wtd.${s.name.toLowerCase()}`, () => { showTypePicker(s, context, new Set(), false); }]); });
	cmds.forEach(([id, fn]) => { context.subscriptions.push(vscode.commands.registerCommand(id, fn)); });
}

exports.activate = activate;
