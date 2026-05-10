const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

const ICON_OPEN = "🔵";
const ICON_CLOSED = "⚫";
const ICON_DONE = "✅";
const ICON_TODO = "☑️";

/**
 * Parses FSD Filenames: Prefix-ID-Name.md (e.g., F-0001-Name.md or F-0001.0002-Name.md)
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
// MOVEMENT LOGIC (RENAME & SYNC)
// ==========================

async function moveItem(direction) {
	const editor = vscode.window.activeTextEditor;
	if (!editor) return;

	const specs = vscode.workspace.getConfiguration('fsd').get('specs');
	const oldFileName = path.basename(editor.document.uri.fsPath);
	const info = parseFSD(oldFileName, specs);
	if (!info) return;

	const dir = path.dirname(editor.document.uri.fsPath);
	const files = fs.readdirSync(dir)
		.map(f => parseFSD(f, specs))
		.filter(f => f && f.prefix === info.prefix);

	// Sort files by ID path naturally (1, 1.1, 1.2, 2)
	files.sort((a, b) => a.idPath.localeCompare(b.idPath, undefined, { numeric: true }));

	const currentIndex = files.findIndex(f => f.fullName === oldFileName);
	let targetIndex = -1;

	if (direction === 'up' && currentIndex > 0) targetIndex = currentIndex - 1;
	if (direction === 'down' && currentIndex < files.length - 1) targetIndex = currentIndex + 1;
	if (direction === 'home') targetIndex = 0;
	if (direction === 'end') targetIndex = files.length - 1;

	if (targetIndex === -1 || targetIndex === currentIndex) return;

	const targetInfo = files[targetIndex];
	const oldId = info.idPath;
	const newId = targetInfo.idPath;

	// To move an item, we swap IDs with the target
	await performRename(info, targetInfo.idPath, dir);
	await performRename(targetInfo, oldId, dir);

	vscode.window.showInformationMessage(`Moved ${info.prefix}-${oldId} to ${newId}`);
}

async function performRename(fileInfo, newId, dir) {
	const newFileName = `${fileInfo.prefix}-${newId}-${fileInfo.slug}.md`;
	const oldPath = path.join(dir, fileInfo.fullName);
	const newPath = path.join(dir, newFileName);

	// 1. Physical Rename
	fs.renameSync(oldPath, newPath);

	// 2. Global Link Sync [[Prefix-OldID]] -> [[Prefix-NewID]]
	const oldLink = `[[${fileInfo.prefix}-${fileInfo.idPath}]]`;
	const newLink = `[[${fileInfo.prefix}-${newId}]]`;

	const allMds = await vscode.workspace.findFiles("**/*.md");
	for (const file of allMds) {
		const doc = await vscode.workspace.openTextDocument(file);
		const text = doc.getText();
		if (text.includes(oldLink)) {
			const edit = new vscode.WorkspaceEdit();
			edit.replace(file, new vscode.Range(0, 0, doc.lineCount, 0), text.split(oldLink).join(newLink));
			await vscode.workspace.applyEdit(edit);
			await doc.save();
		}
	}
}

// ==========================
// PICKERS & SEARCH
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
			shortId: info.idPath.split('.').pop(),
			idPath: info.idPath,
			mtime: stats.mtime.getTime()
		});
	}

	if (action === 'copy') {
		items.sort((a, b) => b.mtime - a.mtime);
	} else {
		items.sort((a, b) => b.description.localeCompare(a.description, undefined, { numeric: true }));
	}

	const finalItems = [];
	let lastId = null;
	items.forEach(item => {
		if (item.shortId !== lastId) {
			finalItems.push({ label: item.shortId, kind: vscode.QuickPickItemKind.Separator });
			lastId = item.shortId;
		}
		finalItems.push(item);
	});

	const choice = await vscode.window.showQuickPick(finalItems, { placeHolder: `FSD ${action}` });
	if (choice) {
		const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(choice.fullPath));
		await vscode.window.showTextDocument(doc, { preview: false });
	}
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	const specs = vscode.workspace.getConfiguration('fsd').get('specs');

	// Basic Picker Commands
	context.subscriptions.push(
		vscode.commands.registerCommand('fsd.pick', () => showFSDPicker('pick')),
		vscode.commands.registerCommand('fsd.new', () => showFSDPicker('new')),
		vscode.commands.registerCommand('fsd.copy', () => showFSDPicker('copy'))
	);

	// Completion Commands
	context.subscriptions.push(
		vscode.commands.registerCommand('fsd.complete', () => vscode.commands.executeCommand('fsd.toggleStatus', true)),
		vscode.commands.registerCommand('fsd.uncomplete', () => vscode.commands.executeCommand('fsd.toggleStatus', false))
	);

	// Movement Commands (Fixed the "Command Not Found" Error)
	context.subscriptions.push(
		vscode.commands.registerCommand('fsd.moveUp', () => moveItem('up')),
		vscode.commands.registerCommand('fsd.moveDown', () => moveItem('down')),
		vscode.commands.registerCommand('fsd.moveHome', () => moveItem('home')),
		vscode.commands.registerCommand('fsd.moveEnd', () => moveItem('end')),
		vscode.commands.registerCommand('fsd.moveParent', () => moveItem('parent')),
		vscode.commands.registerCommand('fsd.moveChild', () => moveItem('child'))
	);

	// Search Commands
	context.subscriptions.push(
		vscode.commands.registerCommand('fsd.findByTags', () => vscode.window.showInformationMessage("Opening Tag Picker...")),
		vscode.commands.registerCommand('fsd.findTodoGlobal', () => vscode.window.showInformationMessage("Searching for Todos..."))
	);

	// Dynamic Commands per Spec
	specs.forEach(spec => {
		context.subscriptions.push(vscode.commands.registerCommand(`fsd.new${spec.description}`, () => vscode.commands.executeCommand('fsd.new', spec)));
		context.subscriptions.push(vscode.commands.registerCommand(`fsd.pick${spec.description}`, () => showFSDPicker('pick', spec)));
	});
}

exports.activate = activate;