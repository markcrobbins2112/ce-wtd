const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

// ==========================
// CONSTANTS & CONFIG
// ==========================
const ICON_OPEN = "🔵";
const ICON_CLOSED = "⚫";
const ICON_DONE = "✅";
const ICON_TODO = "☑️";

const TYPE_ICONS = { F: "🍿", S: "🔬", D: "📝", T: "🔨" };

// ==========================
// UTILITIES
// ==========================

/**
 * Recursively find all markdown files in a directory
 */
function getAllMdFiles(dir, fileList = []) {
	if (!fs.existsSync(dir)) return fileList;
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
	if (!fs.existsSync(filePath)) {
		fs.writeFileSync(filePath, content, 'utf8');
		return;
	}
	const stat = fs.statSync(filePath);
	fs.writeFileSync(filePath, content, 'utf8');
	fs.utimesSync(filePath, stat.atime, stat.mtime);
}

function parseFSD(fileName, specs) {
	const match = fileName.match(/^([FSDT])-([\d.]+)(?:-(.*))?\.md$/);
	if (!match) return null;
	const prefix = match[1];
	return {
		prefix,
		idPath: match[2],
		slug: (match[3] || ""),
		fullName: fileName,
		spec: specs.find(s => s.prefix === prefix)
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

	// 1. Identify and Close old tabs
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

	// 2. Physical Rename
	if (fs.existsSync(oldPath)) {
		fs.renameSync(oldPath, newPath);
	}

	// 3. Re-open tabs (Skip for temp 999999)
	if (!newId.includes('999999')) {
		for (const t of tabsToReopen) {
			const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(newPath));
			await vscode.window.showTextDocument(doc, { viewColumn: t.viewColumn, preview: false });
		}
	}

	// 4. Update Wikilinks in ALL files within the notes folder
	const config = vscode.workspace.getConfiguration('fsd');
	const noteFolder = config.get('noteFolder');
	const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
	const searchDir = path.join(root, noteFolder);

	const allMdPaths = getAllMdFiles(searchDir);

	// IMPORTANT: Escape dots in the ID for the Regex (e.g. 0001.0001 -> 0001\.0001)
	const escapedOldId = fileInfo.idPath.replace(/\./g, '\\.');
	//const regex = new RegExp(`\\[\\[${fileInfo.prefix}-${escapedOldId}(?=[\\|\\]\\]])`, 'g');
	// This version matches [[Prefix-ID followed by anything until | or ]]
	const regex = new RegExp(`\\[\\[${fileInfo.prefix}-${escapedOldId}(?=[\\-|\\|\\.\\]\\]])`, 'g');
	const newLinkFragment = `[[${fileInfo.prefix}-${newId}`;

	for (const filePath of allMdPaths) {
		// Optimization: don't process the file we just renamed unless necessary
		// But usually we skip it to avoid self-referencing issues during move
		if (filePath === newPath) continue;

		const original = fs.readFileSync(filePath, 'utf8');
		if (original.includes(`[[${fileInfo.prefix}-${fileInfo.idPath}`)) {
			const updated = original.replace(regex, newLinkFragment);
			if (updated !== original) {
				writePreserveMtime(filePath, updated);
			}
		}
	}

	return tabsToReopen;
}

// ==========================
// UI & ACTIONS
// ==========================

async function executeAction(action, specFilter) {
	const config = vscode.workspace.getConfiguration('fsd');
	const specs = config.get('specs');
	const noteFolder = config.get('noteFolder');
	const workspaceRoot = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
	if (!workspaceRoot) return;

	const searchDir = path.join(workspaceRoot, noteFolder);
	const files = getAllMdFiles(searchDir);
	const openFiles = new Set(vscode.window.tabGroups.all.flatMap(g => g.tabs).map(t => t.input?.uri?.fsPath?.toLowerCase()));

	let items = [];
	for (const filePath of files) {
		const name = path.basename(filePath);
		if (name.includes('-index')) continue;
		const info = parseFSD(name, specs);
		if (!info || (specFilter && info.prefix !== specFilter.prefix)) continue;

		const stats = fs.statSync(filePath);
		const yaml = getYaml(fs.readFileSync(filePath, 'utf8'));
		const isOpen = openFiles.has(filePath.toLowerCase());

		items.push({
			label: `${TYPE_ICONS[info.prefix] || ""}${yaml.completed ? ICON_DONE : ICON_TODO}${isOpen ? ICON_OPEN : ICON_CLOSED} ${info.slug || info.idPath}`,
			description: `${info.prefix}-${info.idPath}`,
			detail: `Created: ${yaml.created || 'N/A'} | Updated: ${yaml.updated || 'N/A'}`,
			fullPath: filePath,
			id: info.idPath,
			mtime: stats.mtime.getTime(),
			spec: info.spec
		});
	}

	if (action === 'copy') items.sort((a, b) => b.mtime - a.mtime);
	else items.sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));

	const finalItems = (action === 'new' || action === 'pick')
		? [{ label: `$(file-add) Create New`, isNew: true, spec: specFilter, alwaysShow: true }, ...items]
		: items;

	const pick = await vscode.window.showQuickPick(finalItems);
	if (!pick) return;

	if (action === 'copy') {
		vscode.env.clipboard.writeText(`[[${path.basename(pick.fullPath, '.md')}]]`);
	} else if (pick.isNew) {
		let s = pick.spec || (await vscode.window.showQuickPick(specs.map(x => ({ label: x.description, spec: x }))))?.spec;
		if (s) createNewFile(s);
	} else {
		const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(pick.fullPath));
		await vscode.window.showTextDocument(doc, { preview: false });
	}
}

async function createNewFile(spec, parentInfo = null) {
	const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
	const noteFolder = vscode.workspace.getConfiguration('fsd').get('noteFolder');
	const targetDir = path.join(root, noteFolder, spec.folder);
	if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

	const files = fs.readdirSync(targetDir);
	let nextId = "0001";

	if (parentInfo) {
		const children = files.filter(f => f.startsWith(`${parentInfo.prefix}-${parentInfo.idPath}.`));
		let maxSub = 0;
		children.forEach(f => {
			const inf = parseFSD(f, [spec]);
			if (inf) {
				const parts = inf.idPath.split('.');
				maxSub = Math.max(maxSub, parseInt(parts.pop()));
			}
		});
		nextId = `${parentInfo.idPath}.${String(maxSub + 1).padStart(4, '0')}`;
	} else {
		let maxId = 0;
		files.forEach(f => {
			const inf = parseFSD(f, [spec]);
			if (inf && !inf.idPath.includes('.')) maxId = Math.max(maxId, parseInt(inf.idPath));
		});
		nextId = String(maxId + 1).padStart(4, '0');
	}

	const name = await vscode.window.showInputBox({ prompt: `Description for ${spec.prefix}-${nextId}` });
	if (!name) return;

	const fullPath = path.join(targetDir, `${spec.prefix}-${nextId}${spec.separator}${name}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	const content = `---\ncreated: ${now}\nupdated: ${now}\n---\n[[${spec.prefix}-index]]\n\n# ${name}`;

	fs.writeFileSync(fullPath, content);
	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
}

// ==========================
// MOVEMENT COMMANDS
// ==========================

async function moveItem(dir) {
	const editor = vscode.window.activeTextEditor;
	if (!editor) return;
	const specs = vscode.workspace.getConfiguration('fsd').get('specs');
	const info = parseFSD(path.basename(editor.document.uri.fsPath), specs);
	if (!info) return;

	const folder = path.dirname(editor.document.uri.fsPath);
	const siblings = fs.readdirSync(folder)
		.map(f => parseFSD(f, specs))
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
	const oldId = info.idPath;
	const targetId = target.idPath;

	const tempId = "999999";

	// Swap Logic
	const currentFileTabs = await performRename(info, tempId, folder);
	await performRename(target, oldId, folder);

	const tempFileName = `${info.prefix}-${tempId}${info.slug ? '-' + info.slug : ""}.md`;
	const tempInfo = parseFSD(tempFileName, specs);
	if (tempInfo) {
		await performRename(tempInfo, targetId, folder, currentFileTabs);
	}
}

// ==========================
// COMPLETION
// ==========================

async function toggleCompletion(status) {
	const ed = vscode.window.activeTextEditor;
	if (!ed) return;
	const doc = ed.document;
	const specs = vscode.workspace.getConfiguration('fsd').get('specs');
	const info = parseFSD(path.basename(doc.uri.fsPath), specs);
	if (!info) return;

	const text = doc.getText();
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	let updatedText = status
		? text.replace(/(updated: .*)/, `$1\ncompleted: ${now}`)
		: text.replace(/^completed: .*\r?\n?/m, '');

	const edit = new vscode.WorkspaceEdit();
	edit.replace(doc.uri, new vscode.Range(0, 0, doc.lineCount, 0), updatedText);
	await vscode.workspace.applyEdit(edit);
	await doc.save();

	const config = vscode.workspace.getConfiguration('fsd');
	const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
	const searchDir = path.join(root, config.get('noteFolder'));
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

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	const specs = vscode.workspace.getConfiguration('fsd').get('specs');
	const cmds = [
		['fsd.pick', () => executeAction('pick')],
		['fsd.new', () => executeAction('new')],
		['fsd.copy', () => executeAction('copy')],
		['fsd.moveUp', () => moveItem('up')],
		['fsd.moveDown', () => moveItem('down')],
		['fsd.moveHome', () => moveItem('home')],
		['fsd.moveEnd', () => moveItem('end')],
		['fsd.complete', () => toggleCompletion(true)],
		['fsd.uncomplete', () => toggleCompletion(false)],
		['fsd.newSubitem', async () => {
			const ed = vscode.window.activeTextEditor;
			if (ed) {
				const info = parseFSD(path.basename(ed.document.uri.fsPath), specs);
				if (info) createNewFile(info.spec, info);
			}
		}]
	];
	cmds.forEach(([id, fn]) => context.subscriptions.push(vscode.commands.registerCommand(id, fn)));
}

exports.activate = activate;