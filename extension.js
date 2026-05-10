const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

// ==========================
// CONSTANTS & ICONS
// ==========================
const ICON_OPEN = "🔵";
const ICON_CLOSED = "⚫";
const ICON_DONE = "✅";
const ICON_TODO = "☑️";

/**
 * Parses FSD Filenames: Prefix-ID-Name.md (e.g., F-0001.0002-My-Feature.md)
 */
function parseFSD(fileName, specs) {
	const match = fileName.match(/^([FSDT])-([\d.]+)(?:-(.*))?\.md$/);
	if (!match) return null;
	return {
		prefix: match[1],
		idPath: match[2],
		slug: match[3] || "",
		fullName: fileName,
		spec: specs.find(s => s.prefix === match[1])
	};
}

/**
 * Simple YAML Parser
 */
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
// COMMANDS: COMPLETION
// ==========================

async function setCompletion(status) {
	const editor = vscode.window.activeTextEditor;
	if (!editor) return;

	const doc = editor.document;
	const specs = vscode.workspace.getConfiguration('fsd').get('specs');
	const info = parseFSD(path.basename(doc.uri.fsPath), specs);
	if (!info) return;

	const text = doc.getText();
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	let updatedText = text;

	// 1. Update YAML
	if (status) {
		if (!text.includes('completed:')) {
			updatedText = text.replace(/(updated: .*)/, `$1\ncompleted: ${now}`);
		}
	} else {
		updatedText = text.replace(/^completed: .*\r?\n?/m, '');
	}

	const edit = new vscode.WorkspaceEdit();
	edit.replace(doc.uri, new vscode.Range(0, 0, doc.lineCount, 0), updatedText);
	await vscode.workspace.applyEdit(edit);
	await doc.save();

	// 2. Sync Checkboxes Globally: [ ] [[ID]] <-> [X] [[ID]]
	const id = `${info.prefix}-${info.idPath}`;
	const findBox = status ? "[ ]" : "[X]";
	const replaceBox = status ? "[X]" : "[ ]";
	const target = `${findBox} [[${id}]]`;
	const replacement = `${replaceBox} [[${id}]]`;

	const files = await vscode.workspace.findFiles("**/*.md");
	for (const file of files) {
		const d = await vscode.workspace.openTextDocument(file);
		const t = d.getText();
		if (t.includes(target)) {
			const e = new vscode.WorkspaceEdit();
			e.replace(file, new vscode.Range(0, 0, d.lineCount, 0), t.split(target).join(replacement));
			await vscode.workspace.applyEdit(e);
			await d.save();
		}
	}
}

// ==========================
// CORE LOGIC: PICKER
// ==========================

async function showFSDPicker(action, specFilter = null) {
	const config = vscode.workspace.getConfiguration('fsd');
	const specs = config.get('specs');
	const noteFolder = config.get('noteFolder');

	const files = await vscode.workspace.findFiles(`**/${noteFolder}/**/*.md`);
	const openFiles = new Set(vscode.window.tabGroups.all.flatMap(g => g.tabs).map(t => t.input?.uri?.fsPath?.toLowerCase()));

	const items = [];
	for (const file of files) {
		const name = path.basename(file.fsPath);
		if (name.includes('-index')) continue;

		const info = parseFSD(name, specs);
		if (!info || (specFilter && info.prefix !== specFilter.prefix)) continue;

		const stats = fs.statSync(file.fsPath);
		const yaml = getYaml(fs.readFileSync(file.fsPath, 'utf8'));

		const openIcon = openFiles.has(file.fsPath.toLowerCase()) ? ICON_OPEN : ICON_CLOSED;
		const statusIcon = yaml.completed ? ICON_DONE : ICON_TODO;
		const specIcon = info.spec?.icon || "";

		items.push({
			label: `${specIcon}${statusIcon}${openIcon} ${info.slug || info.idPath}`,
			description: `${info.prefix}-${info.idPath}`,
			detail: `Created: ${yaml.created || 'N/A'} | Updated: ${yaml.updated || 'N/A'}`,
			fullPath: file.fsPath,
			shortId: info.idPath.split('.').pop().padStart(4, '0'),
			idPath: info.idPath,
			mtime: stats.mtime.getTime()
		});
	}

	// Sort Logic
	if (action === 'copy') {
		items.sort((a, b) => b.mtime - a.mtime);
	} else {
		items.sort((a, b) => b.description.localeCompare(a.description, undefined, { numeric: true }));
	}

	const finalItems = [];
	if (action === 'new' || action === 'pick') {
		finalItems.push({ label: `$(file-add) Create New ${specFilter ? specFilter.description : 'Item'}`, isNew: true, spec: specFilter, alwaysShow: true });
	}

	let lastId = null;
	items.forEach(item => {
		if (item.shortId !== lastId) {
			finalItems.push({ label: item.shortId, kind: vscode.QuickPickItemKind.Separator });
			lastId = item.shortId;
		}
		finalItems.push(item);
	});

	const picker = vscode.window.createQuickPick();
	picker.items = finalItems;
	picker.canSelectMany = (action === 'copy');
	picker.placeholder = `${action.toUpperCase()}: ${specFilter ? specFilter.description : 'All'}`;

	picker.onDidAccept(async () => {
		const selected = picker.selectedItems;
		if (selected.length === 0) return;

		if (action === 'copy') {
			await copyAsLinks(selected);
			picker.hide();
		} else {
			const pick = selected[0];
			if (pick.isNew) {
				let s = pick.spec;
				if (!s) {
					const sub = await vscode.window.showQuickPick(specs.map(x => ({ label: x.description, spec: x })));
					if (sub) s = sub.spec;
				}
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

// ==========================
// FILE CREATION
// ==========================

async function createNewFile(spec) {
	const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
	const noteFolder = vscode.workspace.getConfiguration('fsd').get('noteFolder');
	const targetDir = path.join(root, noteFolder, spec.folder);
	if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

	const files = fs.readdirSync(targetDir);
	let maxId = 0;
	const regex = new RegExp(`^${spec.prefix}-(\\d{4})`);
	files.forEach(f => {
		const m = f.match(regex);
		if (m) maxId = Math.max(maxId, parseInt(m[1]));
	});

	const nextId = String(maxId + 1).padStart(4, '0');
	const name = await vscode.window.showInputBox({ prompt: `Name for ${spec.prefix}-${nextId}` });
	if (!name) return;

	const fullPath = path.join(targetDir, `${spec.prefix}-${nextId}${spec.separator}${name}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);

	const content = `---
created: ${now}
updated: ${now}
---
[[${spec.prefix}-index]]

# ${name}

# Children
# Siblings
# Parent
`;
	fs.writeFileSync(fullPath, content);
	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
}

// ==========================
// NAVIGATION & COPY
// ==========================

async function copyAsLinks(items) {
	const editor = vscode.window.activeTextEditor;
	if (!editor) return;
	const currentDir = path.dirname(editor.document.uri.fsPath);
	const links = items.map(i => {
		if (i.kind === vscode.QuickPickItemKind.Separator) return null;
		const rel = path.relative(currentDir, i.fullPath).replace(/\\/g, '/');
		return `[[${rel}|${path.basename(i.fullPath, '.md')}]]`;
	}).filter(Boolean);
	await vscode.env.clipboard.writeText(links.join('\n'));
	vscode.window.showInformationMessage(`Copied ${links.length} links.`);
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	const specs = vscode.workspace.getConfiguration('fsd').get('specs');

	// Generic Commands
	context.subscriptions.push(
		vscode.commands.registerCommand('fsd.pick', () => showFSDPicker('pick')),
		vscode.commands.registerCommand('fsd.new', () => showFSDPicker('new')),
		vscode.commands.registerCommand('fsd.copy', () => showFSDPicker('copy'))
	);

	// Completion
	context.subscriptions.push(
		vscode.commands.registerCommand('fsd.complete', () => setCompletion(true)),
		vscode.commands.registerCommand('fsd.uncomplete', () => setCompletion(false))
	);

	// Dynamic Specific Commands
	specs.forEach(spec => {
		context.subscriptions.push(vscode.commands.registerCommand(`fsd.new${spec.description}`, () => createNewFile(spec)));
		context.subscriptions.push(vscode.commands.registerCommand(`fsd.pick${spec.description}`, () => showFSDPicker('pick', spec)));
	});
}

exports.activate = activate;