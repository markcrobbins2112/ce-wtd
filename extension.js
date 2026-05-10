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

/**
 * Renames file and manages tabs.
 * Returns the state of closed tabs so they can be passed to subsequent renames.
 */
async function performRename(fileInfo, newId, dir, overrideTabs = null) {
	const oldPath = path.join(dir, fileInfo.fullName);
	const slugPart = fileInfo.slug ? `-${fileInfo.slug}` : "";
	const newFileName = `${fileInfo.prefix}-${newId}${slugPart}.md`;
	const newPath = path.join(dir, newFileName);

	if (oldPath === newPath) return [];

	// 1. Identify and Close old tabs
	const oldUriStr = vscode.Uri.file(oldPath).toString();
	const tabsToReopen = overrideTabs || [];

	// If no override tabs provided, look for currently open ones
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

	// 3. Re-open tabs for the NEW path
	// Skip reopening if it's the temporary swap ID (999999)
	if (!newId.includes('999999')) {
		for (const t of tabsToReopen) {
			const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(newPath));
			await vscode.window.showTextDocument(doc, {
				viewColumn: t.viewColumn,
				preview: false,
				pinned: t.isPinned
			});
		}
	}

	// 4. Update Wikilinks (mtime preserved)
	const oldLinkPrefix = `[[${fileInfo.prefix}-${fileInfo.idPath}`;
	const regex = new RegExp(`\\[\\[${fileInfo.prefix}-${fileInfo.idPath}(?=[\\|\\]\\]])`, 'g');
	const allMds = await vscode.workspace.findFiles("**/*.md");

	for (const uri of allMds) {
		if (uri.fsPath === newPath) continue;
		const original = fs.readFileSync(uri.fsPath, 'utf8');
		if (original.includes(oldLinkPrefix)) {
			const updated = original.replace(regex, `[[${fileInfo.prefix}-${newId}`);
			writePreserveMtime(uri.fsPath, updated);
		}
	}

	return tabsToReopen; // Return captured tabs for the next step in the move swap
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

	const files = await vscode.workspace.findFiles(`**/${noteFolder}/**/*.md`);
	const openFiles = new Set(vscode.window.tabGroups.all.flatMap(g => g.tabs).map(t => t.input?.uri?.fsPath?.toLowerCase()));

	let items = [];
	for (const file of files) {
		const name = path.basename(file.fsPath);
		if (name.includes('-index')) continue;
		const info = parseFSD(name, specs);
		if (!info || (specFilter && info.prefix !== specFilter.prefix)) continue;

		const stats = fs.statSync(file.fsPath);
		const yaml = getYaml(fs.readFileSync(file.fsPath, 'utf8'));
		const isOpen = openFiles.has(file.fsPath.toLowerCase());

		items.push({
			label: `${TYPE_ICONS[info.prefix] || ""}${yaml.completed ? ICON_DONE : ICON_TODO}${isOpen ? ICON_OPEN : ICON_CLOSED} ${info.slug || info.idPath}`,
			description: `${info.prefix}-${info.idPath}`,
			detail: `Created: ${yaml.created || 'N/A'} | Updated: ${yaml.updated || 'N/A'}`,
			fullPath: file.fsPath,
			id: info.idPath,
			mtime: stats.mtime.getTime(),
			spec: info.spec
		});
	}

	if (action === 'copy') items.sort((a, b) => b.mtime - a.mtime);
	else items.sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));

	const finalItems = [];
	if (action === 'new' || action === 'pick') {
		finalItems.push({ label: `$(file-add) Create New`, isNew: true, spec: specFilter, alwaysShow: true });
	}

	let lastId = null;
	items.forEach(item => {
		const topId = item.id.split('.')[0];
		if (topId !== lastId) {
			finalItems.push({ label: topId, kind: vscode.QuickPickItemKind.Separator });
			lastId = topId;
		}
		finalItems.push(item);
	});

	const picker = vscode.window.createQuickPick();
	picker.items = finalItems;
	picker.canSelectMany = (action === 'copy');
	picker.onDidAccept(async () => {
		const selected = picker.selectedItems;
		if (selected.length === 0) return;
		if (action === 'copy') {
			const editor = vscode.window.activeTextEditor;
			if (!editor) return;
			const links = selected.map(i => `[[${path.basename(i.fullPath, '.md')}]]`);
			vscode.env.clipboard.writeText(links.join('\n'));
			picker.hide();
		} else {
			const pick = selected[0];
			if (pick.isNew) {
				let s = pick.spec || (await vscode.window.showQuickPick(specs.map(x => ({ label: x.description, spec: x }))))?.spec;
				if (s) createNewFile(s);
			} else {
				const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(pick.fullPath));
				await vscode.window.showTextDocument(doc, { preview: false });
			}
			picker.hide();
		}
	});
	picker.show();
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

	// 1. Rename Current to Temp (Capture tabs, but don't reopen yet)
	const currentFileTabs = await performRename(info, tempId, folder);

	// 2. Rename Target to Old ID (Migrate target's tabs immediately)
	await performRename(target, oldId, folder);

	// 3. Rename Temp to Target ID (Re-open the initial tabs here)
	const slugPart = info.slug ? `-${info.slug}` : "";
	const tempFileName = `${info.prefix}-${tempId}${slugPart}.md`;
	const tempInfo = parseFSD(tempFileName, specs);

	if (tempInfo) {
		await performRename(tempInfo, targetId, folder, currentFileTabs);
	}
}

// ==========================
// TAGS & COMPLETION
// ==========================

async function findByTags(selectedTags = []) {
	const noteFolder = vscode.workspace.getConfiguration('fsd').get('noteFolder');
	const files = await vscode.workspace.findFiles(`**/${noteFolder}/**/*.md`);
	const tagStats = new Map();
	const filteredFiles = [];

	for (const uri of files) {
		const content = fs.readFileSync(uri.fsPath, 'utf8');
		const yaml = getYaml(content);
		const tags = (yaml.tags || "").replace(/[\[\]]/g, '').split(',').map(t => t.trim()).filter(Boolean);
		if (selectedTags.every(st => tags.includes(st))) filteredFiles.push({ uri, tags, yaml });
	}

	filteredFiles.forEach(f => f.tags.forEach(tag => {
		if (!tagStats.has(tag)) tagStats.set(tag, { matchCount: 0, done: 0, todo: 0 });
		const s = tagStats.get(tag);
		s.matchCount++;
		f.yaml.completed ? s.done++ : s.todo++;
	}));

	const items = Array.from(tagStats.entries()).map(([tag, s]) => ({
		label: tag,
		description: `Match: ${s.matchCount}`,
		detail: `✅ Done: ${s.done} | ☑️ Todo: ${s.todo}`,
		tag
	}));

	if (selectedTags.length > 0) items.unshift({ label: "Show Items", action: 'show', alwaysShow: true });

	const pick = await vscode.window.showQuickPick(items);
	if (!pick) return;
	if (pick.action === 'show') {
		const fPick = await vscode.window.showQuickPick(filteredFiles.map(f => ({ label: path.basename(f.uri.fsPath), uri: f.uri })));
		if (fPick) vscode.window.showTextDocument(await vscode.workspace.openTextDocument(fPick.uri));
	} else findByTags([...selectedTags, pick.tag]);
}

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

	const allMds = await vscode.workspace.findFiles("**/*.md");
	const target = `${status ? "[ ]" : "[X]"} [[${info.prefix}-${info.idPath}]]`;
	const replacement = `${status ? "[X]" : "[ ]"} [[${info.prefix}-${info.idPath}]]`;

	for (const uri of allMds) {
		const original = fs.readFileSync(uri.fsPath, 'utf8');
		if (original.includes(target)) writePreserveMtime(uri.fsPath, original.split(target).join(replacement));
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
		['fsd.findByTags', () => findByTags()],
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