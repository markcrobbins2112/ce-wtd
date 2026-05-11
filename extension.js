const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

// ==========================
// CONFIGURATION & SPECS
// ==========================
const MODES = ['Open', 'New', 'Copy', 'Inject'];
const MODE_ICONS = { Open: '📖', New: '✨', Copy: '📋', Inject: '💉' };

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
].map(s => ({
	...s,
	folder: s.name.toLowerCase(),
	separator: '-'
}));

const ICON_DONE = "✅";
const ICON_TODO = "☑️";

// ==========================
// UTILITIES
// ==========================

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
		if (fs.statSync(filePath).isDirectory()) {
			getAllMdFiles(filePath, fileList);
		} else if (file.endsWith('.md')) {
			fileList.push(filePath);
		}
	});
	return fileList;
}

function formatBytes(bytes) {
	if (bytes === 0) return '0 B';
	const k = 1024;
	const sizes = ['B', 'KB', 'MB', 'GB'];
	const i = Math.floor(Math.log(bytes) / Math.log(k));
	return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function slugify(text) {
	return text.toString().toLowerCase()
		.replace(/\s+/g, '-')
		.replace(/[^\w\-]+/g, '')
		.replace(/\-\-+/g, '-')
		.replace(/^-+/, '')
		.replace(/-+$/, '');
}

function parseFile(fileName) {
	const match = fileName.match(/^([A-Z])-([\d.]+)(?:-(.*))?\.md$/);
	if (match) return { isIndex: false, prefix: match[1], idPath: match[2], slug: (match[3] || ""), fullName: fileName.replace('.md', ''), spec: SPECS.find(s => s.prefix === match[1]) };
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
		} else {
			sectionBody = sectionBody.trim() + `\n- [[${linkName}]]`;
		}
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
		if (file.info.isIndex) {
			siblingLinks = SPECS.filter(s => s.prefix !== file.info.prefix).map(s => `${s.prefix}-index`);
			childrenLinks = files.filter(f => !f.info.isIndex && f.info.prefix === file.info.prefix && !f.info.idPath.includes('.')).map(f => f.info.fullName);
		} else {
			const segments = file.info.idPath.split('.');
			if (segments.length === 1) parentLinks = [`${file.info.prefix}-index`];
			else {
				const parentId = segments.slice(0, -1).join('.');
				const pf = files.find(f => f.info.prefix === file.info.prefix && f.info.idPath === parentId);
				if (pf) parentLinks = [pf.info.fullName];
			}
			siblingLinks = files.filter(f => !f.info.isIndex && f.info.fullName !== file.info.fullName && f.info.prefix === file.info.prefix && f.info.idPath.split('.').length === segments.length && f.info.idPath.split('.').slice(0, -1).join('.') === segments.slice(0, -1).join('.')).map(f => f.info.fullName);
			childrenLinks = files.filter(f => !f.info.isIndex && f.info.prefix === file.info.prefix && f.info.idPath.split('.').length === segments.length + 1 && f.info.idPath.split('.').slice(0, -1).join('.') === file.info.idPath).map(f => f.info.fullName);
		}
		let newContent = updateSection(content, "Parent", parentLinks);
		newContent = updateSection(newContent, "Siblings", siblingLinks);
		newContent = updateSection(newContent, "Children", childrenLinks);
		if (newContent !== content) writePreserveMtime(file.path, newContent);
	}
}

// ==========================
// CORE PICKER LOGIC
// ==========================

async function showMainMenu(context) {
	const noteDir = getNoteDir();
	const allFiles = noteDir ? getAllMdFiles(noteDir) : [];

	const statsMap = SPECS.reduce((acc, s) => {
		acc[s.prefix] = { total: 0, done: 0, todo: 0 };
		return acc;
	}, {});

	allFiles.forEach(f => {
		const info = parseFile(path.basename(f));
		if (info && statsMap[info.prefix]) {
			const yaml = getYaml(fs.readFileSync(f, 'utf8'));
			statsMap[info.prefix].total++;
			yaml.completed ? statsMap[info.prefix].done++ : statsMap[info.prefix].todo++;
		}
	});

	const items = [];
	SPECS.forEach(s => {
		const stats = statsMap[s.prefix];
		if (stats.total > 0) {
			items.push({ label: `${s.prefix} ${s.name} (${stats.total})`, kind: vscode.QuickPickItemKind.Separator });
			items.push({
				label: `${s.icon} ${s.name}`,
				description: s.desc,
				detail: `${ICON_DONE}${stats.done}  ${ICON_TODO}${stats.todo}`,
				spec: s
			});
		} else {
			items.push({ label: `${s.icon} ${s.name}`, description: s.desc, spec: s });
		}
	});

	const selection = await vscode.window.showQuickPick(items, { placeHolder: "Select a Category" });
	if (selection && selection.spec) showTypePicker(selection.spec, context);
}

async function showTypePicker(spec, context) {
	const noteDir = getNoteDir();
	if (!noteDir) return;

	let currentMode = context.workspaceState.get('currentMode', 'Open');
	const quickPick = vscode.window.createQuickPick();

	const buildItems = (userInput = "") => {
		const files = getAllMdFiles(noteDir);
		const items = [];

		// 1. Mode Switcher
		items.push({
			label: `$(sync) MODE: ${currentMode.toUpperCase()} ${MODE_ICONS[currentMode]}`,
			description: `Click to cycle mode`,
			isModeSwitcher: true,
			alwaysShow: true
		});

		// 2. Dynamic New Action
		if (currentMode === 'New') {
			const displayInput = userInput.trim() || "...";
			items.push({
				label: `$(plus) Create New ${spec.name}: "${displayInput}"`,
				description: spec.desc,
				isNewAction: true,
				alwaysShow: true,
				userInput: userInput.trim()
			});
		}

		// 3. File list (Filtered by Category + Sorted by MTime Desc)
		let typeFiles = files.filter(f => {
			const info = parseFile(path.basename(f));
			return info && info.prefix === spec.prefix;
		}).map(f => ({ path: f, mtime: fs.statSync(f).mtime.getTime() }))
			.sort((a, b) => b.mtime - a.mtime);

		const totalSize = typeFiles.reduce((acc, f) => acc + fs.statSync(f.path).size, 0);
		items.push({ label: `Files (${formatBytes(totalSize)})`, kind: vscode.QuickPickItemKind.Separator });

		typeFiles.forEach(fObj => {
			const info = parseFile(path.basename(fObj.path));
			const yaml = getYaml(fs.readFileSync(fObj.path, 'utf8'));
			const statusIcon = yaml.completed ? ICON_DONE : ICON_TODO;
			const displayTitle = yaml.title || info.slug || info.idPath;

			items.push({
				label: `${spec.icon}${statusIcon} ${displayTitle}`,
				description: "",
				detail: yaml.tags || "",
				fullPath: fObj.path,
				isFile: true
			});
		});

		return items;
	};

	quickPick.items = buildItems();
	quickPick.placeholder = `[${spec.icon} ${spec.name}] Mode: ${currentMode} - Type to name new item...`;
	quickPick.ignoreFocusOut = true;

	// Update list dynamically when user types
	quickPick.onDidChangeValue(value => {
		quickPick.items = buildItems(value);
	});

	quickPick.onDidAccept(async () => {
		const selection = quickPick.selectedItems[0];
		if (!selection) return;

		if (selection.isModeSwitcher) {
			const idx = MODES.indexOf(currentMode);
			currentMode = MODES[(idx + 1) % MODES.length];
			context.workspaceState.update('currentMode', currentMode);
			quickPick.items = buildItems(quickPick.value);
			quickPick.placeholder = `[${spec.icon} ${spec.name}] Mode: ${currentMode}`;
			return;
		}

		if (selection.isNewAction) {
			if (!selection.userInput) {
				vscode.window.showErrorMessage("Please type a name in the search bar first.");
				return;
			}
			await createNewFile(spec, selection.userInput);
			quickPick.hide();
			return;
		}

		if (selection.isFile) {
			const link = `[[${path.basename(selection.fullPath, '.md')}]]`;
			if (currentMode === 'Open') {
				const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(selection.fullPath));
				await vscode.window.showTextDocument(doc, { preview: false });
			} else if (currentMode === 'Copy') {
				vscode.env.clipboard.writeText(link);
			} else if (currentMode === 'Inject') {
				const editor = vscode.window.activeTextEditor;
				if (editor) editor.edit(e => e.insert(editor.selection.active, link));
			} else if (currentMode === 'New') {
				if (!quickPick.value.trim()) {
					vscode.window.showErrorMessage("Type a name in the search bar to create a sub-item.");
					return;
				}
				const info = parseFile(path.basename(selection.fullPath));
				await createNewFile(spec, quickPick.value.trim(), info);
			}
			quickPick.hide();
		}
	});

	quickPick.show();
}

async function createNewFile(spec, rawName, parentInfo = null) {
	const noteDir = getNoteDir();
	const targetDir = path.join(noteDir, spec.folder);
	if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

	const slugName = slugify(rawName);
	const files = fs.readdirSync(targetDir);
	let nextId = "0001";

	if (parentInfo) {
		const children = files.filter(f => f.startsWith(`${parentInfo.prefix}-${parentInfo.idPath}.`));
		let maxSub = 0;
		children.forEach(f => {
			const inf = parseFile(f);
			if (inf) {
				const parts = inf.idPath.split('.');
				maxSub = Math.max(maxSub, parseInt(parts.pop()));
			}
		});
		nextId = `${parentInfo.idPath}.${String(maxSub + 1).padStart(4, '0')}`;
	} else {
		let maxId = 0;
		files.forEach(f => {
			const inf = parseFile(f);
			if (inf && !inf.idPath.includes('.')) maxId = Math.max(maxId, parseInt(inf.idPath));
		});
		nextId = String(maxId + 1).padStart(4, '0');
	}

	const fileName = `${spec.prefix}-${nextId}${spec.separator}${slugName}.md`;
	const fullPath = path.join(targetDir, fileName);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	const content = `---\ntitle: ${rawName}\ncreated: ${now}\nupdated: ${now}\ntags: \n---\n# Children\n# Siblings\n# Parent`;

	fs.writeFileSync(fullPath, content);
	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
	runUpdate();
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	context.subscriptions.push(vscode.commands.registerCommand('wtd.types', () => showMainMenu(context)));
	SPECS.forEach(spec => {
		context.subscriptions.push(vscode.commands.registerCommand(`wtd.${spec.name.toLowerCase()}`, () => showTypePicker(spec, context)));
	});
	context.subscriptions.push(vscode.commands.registerCommand('wtd.update', () => runUpdate()));
}

exports.activate = activate;