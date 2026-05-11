const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

// ==========================
// CONFIGURATION & SPECS
// ==========================
const MODES = ['New', 'Open', 'Copy', 'Inject', 'Done', 'Undone', 'Retitle'];
const MODE_ICONS = { New: '✨', Open: '📖', Copy: '📋', Inject: '💉', Done: '✅', Undone: '☑️', Retitle: '🖋️' };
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
].map(s => ({ ...s, folder: s.name.toLowerCase(), separator: '-' }));

let activePicker = null;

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
	if (!dir || !fs.existsSync(dir)) return fileList;
	const files = fs.readdirSync(dir);
	files.forEach(file => {
		const filePath = path.join(dir, file);
		if (fs.statSync(filePath).isDirectory()) getAllMdFiles(filePath, fileList);
		else if (file.endsWith('.md')) fileList.push(filePath);
	});
	return fileList;
}

function formatBytes(bytes) {
	if (bytes === 0) return '0 B';
	const k = 1024, sizes = ['B', 'KB', 'MB', 'GB'];
	const i = Math.floor(Math.log(bytes) / Math.log(k));
	return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function slugify(text) {
	return text.toString().toLowerCase().replace(/\s+/g, '-').replace(/[^\w\-]+/g, '').replace(/\-\-+/g, '-').replace(/^-+/, '').replace(/-+$/, '');
}

function parseFile(fileName) {
	const match = fileName.match(/^([A-Z])-([\d.]+)(?:-(.*))?\.md$/);
	if (match) return { isIndex: false, prefix: match[1], idPath: match[2], slug: match[3] || "", fullName: fileName.replace('.md', ''), spec: SPECS.find(s => s.prefix === match[1]) };
	const indexMatch = fileName.match(/^([A-Z])-index\.md$/);
	if (indexMatch) return { isIndex: true, prefix: indexMatch[1], idPath: "", slug: "index", fullName: fileName.replace('.md', ''), spec: SPECS.find(s => s.prefix === indexMatch[1]) };
	return null;
}

function getYaml(text) {
	const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (!match) return {};
	const yaml = {};
	match[1].split(/\r?\n/).forEach(line => {
		const parts = line.split(':');
		if (parts.length >= 2) yaml[parts[0].trim()] = parts.slice(1).join(':').trim();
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
		if (content.includes(target)) writePreserveMtime(f, content.split(target).join(replace));
	}
}

async function retitleFile(fullPath, info, newTitle) {
	let content = fs.readFileSync(fullPath, 'utf8');
	content = content.replace(/^title: .*/m, `title: ${newTitle}`);
	writePreserveMtime(fullPath, content);
	const newSlug = slugify(newTitle);
	const newFileName = `${info.prefix}-${info.idPath}-${newSlug}.md`;
	const newPath = path.join(path.dirname(fullPath), newFileName);
	if (fullPath !== newPath) fs.renameSync(fullPath, newPath);
	runUpdate();
}

// ==========================
// HIERARCHY
// ==========================

function updateSection(content, header, targetLinks) {
	const headerRegex = new RegExp(`(^# ${header}\\s*)([\\s\\S]*?)(?=\\n# |$)`, 'm');
	let match = content.match(headerRegex);
	let sectionHeader = `# ${header}\n`, sectionBody = "";
	if (match) { sectionHeader = match[1]; sectionBody = match[2]; }
	targetLinks.forEach(linkName => {
		const info = parseFile(linkName + ".md");
		if (!info) return;
		const escapedId = (info.prefix + "-" + info.idPath).replace(/\./g, '\\.');
		const lineRegex = new RegExp(`^.*\\[\\[${escapedId}[\\|\\]\\-].*$`, 'm');
		if (sectionBody.match(lineRegex)) {
			sectionBody = sectionBody.replace(lineRegex, (line) => line.replace(/\[\[.*?\]\]/, `[[${linkName}]]`));
		} else sectionBody = sectionBody.trim() + `\n- [[${linkName}]]`;
	});
	const finalSection = `${sectionHeader.trim()}\n${sectionBody.trim()}\n`;
	return match ? content.replace(headerRegex, finalSection) : content.trim() + `\n\n` + finalSection;
}

async function runUpdate() {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	const files = getAllMdFiles(noteDir).map(p => ({ path: p, info: parseFile(path.basename(p)) })).filter(f => f.info);
	for (const file of files) {
		let content = fs.readFileSync(file.path, 'utf8');
		let parentLinks = [], siblingLinks = [], childrenLinks = [];
		const segments = file.info.idPath.split('.');
		if (file.info.isIndex) {
			siblingLinks = SPECS.filter(s => s.prefix !== file.info.prefix).map(s => `${s.prefix}-index`);
			childrenLinks = files.filter(f => !f.info.isIndex && f.info.prefix === file.info.prefix && !f.info.idPath.includes('.')).map(f => f.info.fullName);
		} else {
			if (segments.length === 1) parentLinks = [`${file.info.prefix}-index`];
			else {
				const parentId = segments.slice(0, -1).join('.');
				const pf = files.find(f => f.info.prefix === file.info.prefix && f.info.idPath === parentId);
				if (pf) parentLinks = [pf.info.fullName];
			}
			siblingLinks = files.filter(f => !f.info.isIndex && f.info.fullName !== file.info.fullName && f.info.prefix === file.info.prefix && f.info.idPath.split('.').length === segments.length && f.info.idPath.split('.').slice(0, -1).join('.') === segments.slice(0, -1).join('.')).map(f => f.info.fullName);
			childrenLinks = files.filter(f => !f.info.isIndex && f.info.prefix === file.info.prefix && f.info.idPath.split('.').length === segments.length + 1 && f.info.idPath.split('.').slice(0, -1).join('.') === file.info.idPath).map(f => f.info.fullName);
		}
		let nc = updateSection(content, "Parent", parentLinks);
		nc = updateSection(nc, "Siblings", siblingLinks);
		nc = updateSection(nc, "Children", childrenLinks);
		if (nc !== content) writePreserveMtime(file.path, nc);
	}
}

// ==========================
// PICKER UI
// ==========================

async function showMainMenu(context) {
	const noteDir = getNoteDir();
	const files = getAllMdFiles(noteDir);
	setWtdContext(true);

	const stats = SPECS.map(s => {
		const tFiles = files.filter(f => parseFile(path.basename(f))?.prefix === s.prefix);
		const yamlData = tFiles.map(f => ({ yaml: getYaml(fs.readFileSync(f, 'utf8')), stat: fs.statSync(f) }));
		const done = yamlData.filter(y => y.yaml.completed).length;
		const lastUpd = yamlData.length ? new Date(Math.max(...yamlData.map(y => y.stat.mtime))).toISOString().slice(0, 10) : 'N/A';
		const firstCreated = yamlData.length ? yamlData.reduce((a, b) => (a.yaml.created < b.yaml.created ? a : b)).yaml.created?.slice(0, 10) : 'N/A';
		return { spec: s, total: tFiles.length, done, todo: tFiles.length - done, lastUpd, firstCreated };
	});

	const items = stats.map(s => [
		{ label: `${s.total} ${ICON_DONE}${s.done} ${ICON_TODO}${s.todo}`, kind: vscode.QuickPickItemKind.Separator },
		{ label: `${s.spec.prefix} ${s.spec.name}`, description: s.spec.desc, detail: `${s.lastUpd} | ${s.firstCreated}`, spec: s.spec }
	]).flat();

	const pick = await vscode.window.showQuickPick(items, { placeHolder: "WTD: Select Category", onDidHide: () => setWtdContext(false) });
	if (pick && pick.spec) showTypePicker(pick.spec, context);
}

async function showTypePicker(spec, context) {
	const noteDir = getNoteDir();
	if (!noteDir) return;
	setWtdContext(true);

	let mode = context.workspaceState.get('wtdMode', 'Open');
	let multiSelect = false;
	const quickPick = vscode.window.createQuickPick();
	activePicker = quickPick;

	const refresh = () => {
		const files = getAllMdFiles(noteDir);
		const items = [];
		const userInput = quickPick.value.trim(), targetSlug = slugify(userInput);

		items.push({ label: `$(sync) MODE: ${mode.toUpperCase()} ${MODE_ICONS[mode]}`, description: `[Alt+L/R Cycle] | [Alt+1/2 Selection]`, detail: `Selection: ${multiSelect ? 'MULTIPLE 👥' : 'SINGLE 👤'}`, isModeItem: true, alwaysShow: true });

		let typeFiles = files.filter(f => parseFile(path.basename(f))?.prefix === spec.prefix)
			.map(f => ({ path: f, info: parseFile(path.basename(f)), yaml: getYaml(fs.readFileSync(f, 'utf8')), stat: fs.statSync(f) }))
			.sort((a, b) => b.stat.mtime - a.stat.mtime);

		const collision = targetSlug && typeFiles.find(f => f.info.slug === targetSlug);
		if (!collision && userInput && mode === 'New') items.push({ label: `$(plus) Create New: "${userInput}"`, isNewAction: true, alwaysShow: true, val: userInput });
		if (!collision && userInput && mode === 'Retitle') items.push({ label: `$(edit) Retitle Selected to: "${userInput}"`, isRetitleAction: true, alwaysShow: true, val: userInput });

		const totalSize = typeFiles.reduce((acc, f) => acc + f.stat.size, 0);
		items.push({ label: `Files (${formatBytes(totalSize)})`, kind: vscode.QuickPickItemKind.Separator });

		typeFiles.forEach(f => {
			if (mode === 'Done' && f.yaml.completed) return;
			if (mode === 'Undone' && !f.yaml.completed) return;
			items.push({ label: `${spec.icon}${f.yaml.completed ? ICON_DONE : ICON_TODO} ${f.yaml.title || f.info.slug || f.info.idPath}`, detail: f.yaml.tags || "", fullPath: f.path, info: f.info, isFile: true, isCompleted: !!f.yaml.completed });
		});

		quickPick.items = items;
		quickPick.canSelectMany = multiSelect && ['Open', 'Copy', 'Inject', 'Done', 'Undone'].includes(mode);
	};

	quickPick.onDidChangeValue(() => refresh());
	quickPick.onDidHide(() => { activePicker = null; setWtdContext(false); });
	quickPick.updateState = (newMode, multi) => {
		if (newMode) mode = newMode;
		if (multi !== undefined) multiSelect = multi;
		refresh();
		quickPick.placeholder = `[${spec.icon} ${spec.name}] Mode: ${mode}`;
	};

	quickPick.onDidAccept(async () => {
		const selected = quickPick.canSelectMany ? quickPick.selectedItems : [quickPick.activeItems[0]];
		if (!selected.length || selected[0].isModeItem) return;

		if (selected[0].isNewAction) {
			await createNewFile(spec, selected[0].val);
			quickPick.hide();
			return;
		}

		for (const item of selected) {
			if (!item.isFile) continue;
			const link = `[[${path.basename(item.fullPath, '.md')}]]`;
			if (mode === 'Open' || (mode === 'New' && slugify(quickPick.value) === item.info.slug)) {
				await toggleCompletion(item.fullPath, !item.isCompleted);
				const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(item.fullPath));
				await vscode.window.showTextDocument(doc, { preview: false });
			} else if (mode === 'Copy') vscode.env.clipboard.writeText(link);
			else if (mode === 'Inject') {
				const ed = vscode.window.activeTextEditor;
				if (ed) await ed.edit(e => e.insert(ed.selection.active, link + '\n'));
			} else if (mode === 'Done') await toggleCompletion(item.fullPath, true);
			else if (mode === 'Undone') await toggleCompletion(item.fullPath, false);
			else if (mode === 'Retitle' && quickPick.value) await retitleFile(item.fullPath, item.info, quickPick.value.trim());
			else if (mode === 'New') await createNewFile(spec, quickPick.value.trim(), item.info);
		}
		quickPick.hide();
	});

	refresh();
	quickPick.show();
}

async function createNewFile(spec, rawName, parentInfo = null) {
	const noteDir = getNoteDir();
	const targetDir = path.join(noteDir, spec.folder);
	if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

	const slugName = slugify(rawName), files = fs.readdirSync(targetDir);
	let nextId = "0001";

	if (parentInfo) {
		let maxSub = 0;
		files.filter(f => f.startsWith(`${parentInfo.prefix}-${parentInfo.idPath}.`)).forEach(f => {
			const m = f.match(new RegExp(`^${parentInfo.prefix}-${parentInfo.idPath}\\.(\\d+)`));
			if (m) maxSub = Math.max(maxSub, parseInt(m[1]));
		});
		nextId = `${parentInfo.idPath}.${String(maxSub + 1).padStart(4, '0')}`;
	} else {
		let maxId = 0;
		files.forEach(f => {
			const m = f.match(new RegExp(`^${spec.prefix}-(\\d+)-`));
			if (m) maxId = Math.max(maxId, parseInt(m[1]));
		});
		nextId = String(maxId + 1).padStart(4, '0');
	}

	const fullPath = path.join(targetDir, `${spec.prefix}-${nextId}-${slugName}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	fs.writeFileSync(fullPath, `---\ntitle: ${rawName}\ncreated: ${now}\nupdated: ${now}\ntags: \n---\n# Children\n# Siblings\n# Parent`);
	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
	runUpdate();
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	const setMode = (m) => { context.workspaceState.update('wtdMode', m); if (activePicker) activePicker.updateState(m); else vscode.window.setStatusBarMessage(`WTD Mode: ${m}`, 2000); };
	const cycle = (dir) => {
		let m = context.workspaceState.get('wtdMode', 'Open'), idx = MODES.indexOf(m);
		if (dir === 'home') idx = 0; else if (dir === 'end') idx = MODES.length - 1; else idx = (idx + (dir === 'next' ? 1 : -1) + MODES.length) % MODES.length;
		setMode(MODES[idx]);
	};

	const cmds = [
		['wtd.types', () => showMainMenu(context)],
		['wtd.cycleNext', () => cycle('next')],
		['wtd.cyclePrev', () => cycle('prev')],
		['wtd.cycleHome', () => cycle('home')],
		['wtd.cycleEnd', () => cycle('end')],
		['wtd.modeNew', () => setMode('New')],
		['wtd.modeOpen', () => setMode('Open')],
		['wtd.modeCopy', () => setMode('Copy')],
		['wtd.modeInject', () => setMode('Inject')],
		['wtd.modeDone', () => setMode('Done')],
		['wtd.modeUndone', () => setMode('Undone')],
		['wtd.modeRetitle', () => setMode('Retitle')],
		['wtd.selSingle', () => activePicker?.updateState(null, false)],
		['wtd.selMulti', () => activePicker?.updateState(null, true)],
		['wtd.update', () => runUpdate()]
	];

	SPECS.forEach(s => cmds.push([`wtd.${s.name.toLowerCase()}`, () => showTypePicker(s, context)]));
	cmds.forEach(([id, fn]) => context.subscriptions.push(vscode.commands.registerCommand(id, fn)));
}

exports.activate = activate;