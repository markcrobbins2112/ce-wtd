const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

// ==========================
// CONSTANTS & SPECS
// ==========================
const ICON_OPEN = "🔵";
const ICON_CLOSED = "⚫";
const ICON_DONE = "✅";
const ICON_TODO = "☑️";
const TYPE_ICONS = { F: "🍿", S: "🔬", D: "📝", T: "🔨" };

const SPECS = [
	{ prefix: 'F', folder: 'features', separator: '-', description: 'Feature' },
	{ prefix: 'S', folder: 'specs', separator: '-', description: 'Spec' },
	{ prefix: 'D', folder: 'docs', separator: '-', description: 'Doc' },
	{ prefix: 'T', folder: 'tasks', separator: '-', description: 'Task' }
];

// ==========================
// UTILITIES
// ==========================

function getNoteDir() {
	const config = vscode.workspace.getConfiguration('fsd');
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

function parseFSD(fileName) {
	const match = fileName.match(/^([FSDT])-([\d.]+)(?:-(.*))?\.md$/);
	if (!match) return null;
	const prefix = match[1];
	return {
		prefix,
		idPath: match[2],
		slug: (match[3] || ""),
		fullName: fileName,
		spec: SPECS.find(s => s.prefix === prefix)
	};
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
// CORE LOGIC: LINK SYNC & RENAMING
// ==========================

async function performRename(fileInfo, newId, dir, overrideTabs = null) {
	const oldPath = path.join(dir, fileInfo.fullName);
	const slugPart = fileInfo.slug ? `-${fileInfo.slug}` : "";
	const newFileName = `${fileInfo.prefix}-${newId}${slugPart}.md`;
	const newPath = path.join(dir, newFileName);

	if (oldPath === newPath) return [];

	const oldUriStr = vscode.Uri.file(oldPath).toString();
	const tabsToReopen = overrideTabs || [];

	if (!overrideTabs) {
		for (const group of vscode.window.tabGroups.all) {
			for (const tab of group.tabs) {
				if (tab.input instanceof vscode.TabInputText && tab.input.uri.toString() === oldUriStr) {
					tabsToReopen.push({ viewColumn: group.viewColumn, isPinned: tab.isPinned });
					await vscode.window.tabGroups.close(tab);
				}
			}
		}
	}

	if (fs.existsSync(oldPath)) fs.renameSync(oldPath, newPath);

	if (!newId.includes('999999')) {
		for (const t of tabsToReopen) {
			const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(newPath));
			await vscode.window.showTextDocument(doc, { viewColumn: t.viewColumn, preview: false });
		}
	}

	const searchDir = getNoteDir();
	const allMdPaths = getAllMdFiles(searchDir);
	const escapedOldId = fileInfo.idPath.replace(/\./g, '\\.');
	const regex = new RegExp(`\\[\\[${fileInfo.prefix}-${escapedOldId}(?=[\\-|\\|\\.\\]\\]])`, 'g');

	for (const filePath of allMdPaths) {
		if (filePath === newPath) continue;
		const original = fs.readFileSync(filePath, 'utf8');
		if (original.includes(`[[${fileInfo.prefix}-${fileInfo.idPath}`)) {
			const updated = original.replace(regex, `[[${fileInfo.prefix}-${newId}`);
			if (updated !== original) writePreserveMtime(filePath, updated);
		}
	}
	return tabsToReopen;
}

// ==========================
// COMMAND HANDLERS
// ==========================

async function executeAction(action, prefixFilter = null) {
	const noteDir = getNoteDir();
	if (!noteDir) return;

	const files = getAllMdFiles(noteDir);
	const openFiles = new Set(vscode.window.tabGroups.all.flatMap(g => g.tabs).map(t => t.input?.uri?.fsPath?.toLowerCase()));

	let items = [];
	for (const filePath of files) {
		const info = parseFSD(path.basename(filePath));
		if (!info || (prefixFilter && info.prefix !== prefixFilter)) continue;
		const yaml = getYaml(fs.readFileSync(filePath, 'utf8'));
		items.push({
			label: `${TYPE_ICONS[info.prefix] || ""}${yaml.completed ? ICON_DONE : ICON_TODO}${openFiles.has(filePath.toLowerCase()) ? ICON_OPEN : ICON_CLOSED} ${info.slug || info.idPath}`,
			description: `${info.prefix}-${info.idPath}`,
			fullPath: filePath,
			id: info.idPath,
			prefix: info.prefix,
			info: info
		});
	}

	items.sort((a, b) => action === 'copy' ? b.id.localeCompare(a.id) : a.id.localeCompare(b.id, undefined, { numeric: true }));

	const pick = await vscode.window.showQuickPick(items, { placeHolder: `Select item to ${action}` });
	if (!pick) return null;

	if (action === 'copy') {
		vscode.env.clipboard.writeText(`[[${path.basename(pick.fullPath, '.md')}]]`);
		vscode.window.showInformationMessage(`Copied link.`);
	} else {
		const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(pick.fullPath));
		await vscode.window.showTextDocument(doc, { preview: false });
	}
	return pick.info;
}

async function createNewFile(spec, parentInfo = null) {
	const noteDir = getNoteDir();
	const targetDir = path.join(noteDir, spec.folder);
	if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

	const files = fs.readdirSync(targetDir);
	let nextId = "0001";

	if (parentInfo) {
		// Child Logic: Parent-ID.0001
		const children = files.filter(f => f.startsWith(`${parentInfo.prefix}-${parentInfo.idPath}.`));
		let maxSub = 0;
		children.forEach(f => {
			const inf = parseFSD(f);
			if (inf) {
				const parts = inf.idPath.split('.');
				maxSub = Math.max(maxSub, parseInt(parts.pop()));
			}
		});
		nextId = `${parentInfo.idPath}.${String(maxSub + 1).padStart(4, '0')}`;
	} else {
		// Root Logic: 0001
		let maxId = 0;
		files.forEach(f => {
			const inf = parseFSD(f);
			if (inf && !inf.idPath.includes('.')) maxId = Math.max(maxId, parseInt(inf.idPath));
		});
		nextId = String(maxId + 1).padStart(4, '0');
	}

	const name = await vscode.window.showInputBox({ prompt: `Description for ${spec.prefix}-${nextId}` });
	if (!name) return;

	const fullPath = path.join(targetDir, `${spec.prefix}-${nextId}${spec.separator}${name}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	fs.writeFileSync(fullPath, `---\ncreated: ${now}\nupdated: ${now}\n---\n[[${spec.prefix}-index]]\n\n# ${name}`);

	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
}

// ==========================
// SPECIAL LOGIC COMMANDS
// ==========================

async function handleNewAnother() {
	const editor = vscode.window.activeTextEditor;
	const info = editor ? parseFSD(path.basename(editor.document.uri.fsPath)) : null;

	if (info) {
		// Sibling of current type
		createNewFile(info.spec, null);
	} else {
		const pick = await vscode.window.showQuickPick(SPECS.map(s => ({ label: s.description, spec: s })));
		if (pick) createNewFile(pick.spec);
	}
}

async function handleNewSubitem() {
	const editor = vscode.window.activeTextEditor;
	const info = editor ? parseFSD(path.basename(editor.document.uri.fsPath)) : null;

	if (info) {
		// Child of current file
		createNewFile(info.spec, info);
	} else {
		// Prompt to pick ANY file as a parent
		const parentInfo = await executeAction('pick');
		if (parentInfo) createNewFile(parentInfo.spec, parentInfo);
	}
}

// ==========================
// MOVEMENT
// ==========================

async function moveItem(dir) {
	const editor = vscode.window.activeTextEditor;
	if (!editor) return;
	const info = parseFSD(path.basename(editor.document.uri.fsPath));
	if (!info) return;

	const folder = path.dirname(editor.document.uri.fsPath);
	const siblings = fs.readdirSync(folder)
		.map(f => parseFSD(f))
		.filter(f => f && f.prefix === info.prefix && f.idPath.split('.').length === info.idPath.split('.').length)
		.sort((a, b) => a.idPath.localeCompare(b.idPath, undefined, { numeric: true }));

	const idx = siblings.findIndex(s => s.fullName === info.fullName);
	let targetIdx = -1;
	if (dir === 'up') targetIdx = idx - 1;
	if (dir === 'down') targetIdx = idx + 1;
	if (dir === 'home') targetIdx = 0;
	if (dir === 'end') targetIdx = siblings.length - 1;

	if (targetIdx < 0 || targetIdx >= siblings.length || targetIdx === idx) return;

	const target = siblings[targetIdx];
	const oldId = info.idPath, targetId = target.idPath, tempId = "999999";

	const currentFileTabs = await performRename(info, tempId, folder);
	await performRename(target, oldId, folder);
	const tempInfo = parseFSD(`${info.prefix}-${tempId}${info.slug ? '-' + info.slug : ""}.md`);
	if (tempInfo) await performRename(tempInfo, targetId, folder, currentFileTabs);
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	const cmds = [
		// New Commands
		['fsd.newFeature', () => createNewFile(SPECS[0])],
		['fsd.newSpec', () => createNewFile(SPECS[1])],
		['fsd.newDoc', () => createNewFile(SPECS[2])],
		['fsd.newTask', () => createNewFile(SPECS[3])],
		['fsd.newAnother', () => handleNewAnother()],
		['fsd.newSubitem', () => handleNewSubitem()],

		// Copy Commands
		['fsd.copyFeature', () => executeAction('copy', 'F')],
		['fsd.copySpec', () => executeAction('copy', 'S')],
		['fsd.copyDoc', () => executeAction('copy', 'D')],
		['fsd.copyTask', () => executeAction('copy', 'T')],
		['fsd.copyAnother', () => {
			const ed = vscode.window.activeTextEditor;
			const info = ed ? parseFSD(path.basename(ed.document.uri.fsPath)) : null;
			executeAction('copy', info ? info.prefix : null);
		}],

		// Utilities
		['fsd.pick', () => executeAction('pick')],
		['fsd.moveUp', () => moveItem('up')],
		['fsd.moveDown', () => moveItem('down')],
		['fsd.moveHome', () => moveItem('home')],
		['fsd.moveEnd', () => moveItem('end')],
		['fsd.complete', () => toggleCompletion(true)],
		['fsd.uncomplete', () => toggleCompletion(false)]
	];

	cmds.forEach(([id, fn]) => context.subscriptions.push(vscode.commands.registerCommand(id, fn)));
}

async function toggleCompletion(status) {
	const ed = vscode.window.activeTextEditor;
	if (!ed) return;
	const info = parseFSD(path.basename(ed.document.uri.fsPath));
	if (!info) return;

	const text = ed.document.getText();
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	let updatedText = status
		? text.replace(/(updated: .*)/, `$1\ncompleted: ${now}`)
		: text.replace(/^completed: .*\r?\n?/m, '');

	const edit = new vscode.WorkspaceEdit();
	edit.replace(ed.document.uri, new vscode.Range(0, 0, ed.document.lineCount, 0), updatedText);
	await vscode.workspace.applyEdit(edit);
	await ed.document.save();

	const searchDir = getNoteDir();
	const allMds = getAllMdFiles(searchDir);
	const target = `${status ? "[ ]" : "[X]"} [[${info.prefix}-${info.idPath}]]`;
	const replacement = `${status ? "[X]" : "[ ]"} [[${info.prefix}-${info.idPath}]]`;

	for (const filePath of allMds) {
		const original = fs.readFileSync(filePath, 'utf8');
		if (original.includes(target)) {
			writePreserveMtime(filePath, original.split(target).join(replacement));
		}
	}
}

exports.activate = activate;