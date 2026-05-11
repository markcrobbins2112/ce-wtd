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

function writePreserveMtime(filePath, content) {
	const stat = fs.statSync(filePath);
	fs.writeFileSync(filePath, content, 'utf8');
	fs.utimesSync(filePath, stat.atime, stat.mtime);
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
// PICKER LOGIC
// ==========================

/**
 * Top level menu listing all 26 Categories
 */
async function showMainMenu(context) {
	const items = SPECS.map(s => ({
		label: `${s.icon} ${s.name}`,
		description: s.desc,
		spec: s
	}));

	const selection = await vscode.window.showQuickPick(items, {
		placeHolder: "Select a Category"
	});

	if (selection) {
		showTypePicker(selection.spec, context);
	}
}

/**
 * Secondary menu listing files within a category + Mode switcher
 */
async function showTypePicker(spec, context) {
	const noteDir = getNoteDir();
	if (!noteDir) return;

	let currentMode = context.workspaceState.get('currentMode', 'Open');

	const buildItems = () => {
		const files = getAllMdFiles(noteDir);
		const items = [];

		items.push({
			label: `$(sync) MODE: ${currentMode.toUpperCase()} ${MODE_ICONS[currentMode]}`,
			description: `Click to cycle mode`,
			isModeSwitcher: true,
			alwaysShow: true
		});

		if (currentMode === 'New') {
			items.push({
				label: `$(plus) Create New ${spec.name}`,
				description: spec.desc,
				isNewAction: true,
				alwaysShow: true
			});
		}

		const typeFiles = files.filter(f => {
			const info = parseFile(path.basename(f));
			return info && info.prefix === spec.prefix;
		});

		typeFiles.forEach(f => {
			const info = parseFile(path.basename(f));
			const yaml = getYaml(fs.readFileSync(f, 'utf8'));
			items.push({
				label: `${info.slug || info.idPath}`,
				description: `${info.prefix}-${info.idPath}`,
				detail: yaml.completed ? ICON_DONE : ICON_TODO,
				fullPath: f,
				isFile: true
			});
		});

		return items;
	};

	const quickPick = vscode.window.createQuickPick();
	quickPick.items = buildItems();
	quickPick.placeholder = `[${spec.icon} ${spec.name}] Mode: ${currentMode}`;
	quickPick.ignoreFocusOut = true;

	quickPick.onDidAccept(async () => {
		const selection = quickPick.selectedItems[0];
		if (!selection) return;

		if (selection.isModeSwitcher) {
			const idx = MODES.indexOf(currentMode);
			currentMode = MODES[(idx + 1) % MODES.length];
			context.workspaceState.update('currentMode', currentMode);
			quickPick.items = buildItems();
			quickPick.placeholder = `[${spec.icon} ${spec.name}] Mode: ${currentMode}`;
			return;
		}

		if (selection.isNewAction) {
			await createNewFile(spec);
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
				const info = parseFile(path.basename(selection.fullPath));
				await createNewFile(spec, info);
			}
			quickPick.hide();
		}
	});
	quickPick.show();
}

async function createNewFile(spec, parentInfo = null) {
	const noteDir = getNoteDir();
	const targetDir = path.join(noteDir, spec.folder);
	if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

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

	const name = await vscode.window.showInputBox({ prompt: `[${spec.icon} ${spec.name}] - Description for ${spec.prefix}-${nextId}` });
	if (!name) return;

	const fullPath = path.join(targetDir, `${spec.prefix}-${nextId}${spec.separator}${name}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	fs.writeFileSync(fullPath, `---\ncreated: ${now}\nupdated: ${now}\n---\n# Children\n# Siblings\n# Parent`);
	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
	runUpdate();
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	// Register the master Types menu
	context.subscriptions.push(vscode.commands.registerCommand('wtd.types', () => showMainMenu(context)));

	// Register individual direct category commands
	SPECS.forEach(spec => {
		context.subscriptions.push(vscode.commands.registerCommand(`wtd.${spec.name.toLowerCase()}`, () => showTypePicker(spec, context)));
	});

	context.subscriptions.push(vscode.commands.registerCommand('wtd.update', () => runUpdate()));
}

exports.activate = activate;