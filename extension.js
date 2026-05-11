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
	// Standard WTD: F-0001-slug.md
	const match = fileName.match(/^([FSDT])-([\d.]+)(?:-(.*))?\.md$/);
	if (match) {
		const prefix = match[1];
		return {
			isIndex: false,
			prefix,
			idPath: match[2],
			slug: (match[3] || ""),
			fullName: fileName.replace('.md', ''),
			spec: SPECS.find(s => s.prefix === prefix)
		};
	}
	// Index file: F-index.md
	const indexMatch = fileName.match(/^([FSDT])-index\.md$/);
	if (indexMatch) {
		return {
			isIndex: true,
			prefix: indexMatch[1],
			idPath: "",
			slug: "index",
			fullName: fileName.replace('.md', ''),
			spec: SPECS.find(s => s.prefix === indexMatch[1])
		};
	}
	return null;
}

// ==========================
// HIERARCHY UPDATE LOGIC
// ==========================

function updateSection(content, header, targetLinks) {
	// Regex matches from "# Header" until the next "#" or end of file
	const headerRegex = new RegExp(`(^# ${header}\\s*)([\\s\\S]*?)(?=\\n# |$)`, 'm');
	let match = content.match(headerRegex);

	let sectionHeader = `# ${header}\n`;
	let sectionBody = "";

	if (match) {
		sectionHeader = match[1];
		sectionBody = match[2];
	}

	targetLinks.forEach(linkName => {
		const info = parseFile(linkName + ".md");
		if (!info) return;

		// Search for existing link to this ID (e.g. [[F-0001]]) in the block
		const escapedId = (info.prefix + "-" + info.idPath).replace(/\./g, '\\.');
		const lineRegex = new RegExp(`^.*\\[\\[${escapedId}[\\|\\]\\-].*$`, 'm');

		if (sectionBody.match(lineRegex)) {
			// Update the link part, preserve the rest of the line (notes/bullets)
			sectionBody = sectionBody.replace(lineRegex, (line) => {
				return line.replace(/\[\[.*?\]\]/, `[[${linkName}]]`);
			});
		} else {
			// Add new link
			sectionBody = sectionBody.trim() + `\n- [[${linkName}]]`;
		}
	});

	const finalSection = `${sectionHeader.trim()}\n${sectionBody.trim()}\n`;

	if (match) {
		return content.replace(headerRegex, finalSection);
	} else {
		return content.trim() + `\n\n` + finalSection;
	}
}

async function runUpdate() {
	const noteDir = getNoteDir();
	if (!noteDir) return;

	const files = getAllMdFiles(noteDir).map(p => ({
		path: p,
		info: parseFile(path.basename(p))
	})).filter(f => f.info);

	for (const file of files) {
		const info = file.info;
		let content = fs.readFileSync(file.path, 'utf8');

		let parentLinks = [];
		let siblingLinks = [];
		let childrenLinks = [];

		if (info.isIndex) {
			// Index siblings: other indices
			siblingLinks = SPECS.filter(s => s.prefix !== info.prefix).map(s => `${s.prefix}-index`);
			// Index children: root level files of same prefix
			childrenLinks = files.filter(f => !f.info.isIndex && f.info.prefix === info.prefix && !f.info.idPath.includes('.'))
				.map(f => f.info.fullName);
		} else {
			const segments = info.idPath.split('.');

			// Parent
			if (segments.length === 1) {
				parentLinks = [`${info.prefix}-index`];
			} else {
				const parentId = segments.slice(0, -1).join('.');
				const parentFile = files.find(f => f.info.prefix === info.prefix && f.info.idPath === parentId);
				if (parentFile) parentLinks = [parentFile.info.fullName];
			}

			// Siblings
			const parentPath = segments.slice(0, -1).join('.');
			siblingLinks = files.filter(f => {
				if (f.info.isIndex || f.info.fullName === info.fullName || f.info.prefix !== info.prefix) return false;
				const fSegments = f.info.idPath.split('.');
				const fParentPath = fSegments.slice(0, -1).join('.');
				return fSegments.length === segments.length && fParentPath === parentPath;
			}).map(f => f.info.fullName);

			// Children
			childrenLinks = files.filter(f => {
				if (f.info.isIndex || f.info.prefix !== info.prefix) return false;
				const fSegments = f.info.idPath.split('.');
				const fParentPath = fSegments.slice(0, -1).join('.');
				return fSegments.length === segments.length + 1 && fParentPath === info.idPath;
			}).map(f => f.info.fullName);
		}

		let newContent = content;
		newContent = updateSection(newContent, "Parent", parentLinks);
		newContent = updateSection(newContent, "Siblings", siblingLinks);
		newContent = updateSection(newContent, "Children", childrenLinks);

		if (newContent !== content) {
			writePreserveMtime(file.path, newContent);
		}
	}
	vscode.window.showInformationMessage("WTD Hierarchy Updated.");
}

// ==========================
// CORE LOGIC: LINK SYNC & RENAMING
// ==========================

async function performRename(fileInfo, newId, dir, overrideTabs = null) {
	const oldPath = path.join(dir, fileInfo.fullName + ".md");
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

	// Update wikilinks in all files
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
// FILE ACTIONS
// ==========================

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

	const name = await vscode.window.showInputBox({ prompt: `Description for ${spec.prefix}-${nextId}` });
	if (!name) return;

	const fullPath = path.join(targetDir, `${spec.prefix}-${nextId}${spec.separator}${name}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	fs.writeFileSync(fullPath, `---\ncreated: ${now}\nupdated: ${now}\n---\n# Children\n# Siblings\n# Parent`);

	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
	runUpdate(); // Run update to link parent/siblings
}

async function moveItem(dir) {
	const editor = vscode.window.activeTextEditor;
	if (!editor) return;
	const info = parseFile(path.basename(editor.document.uri.fsPath));
	if (!info) return;

	const folder = path.dirname(editor.document.uri.fsPath);
	const siblings = fs.readdirSync(folder)
		.map(f => parseFile(f))
		.filter(f => f && !f.isIndex && f.prefix === info.prefix && f.idPath.split('.').length === info.idPath.split('.').length)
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
	const tempInfo = parseFile(`${info.prefix}-${tempId}${info.slug ? '-' + info.slug : ""}.md`);
	if (tempInfo) await performRename(tempInfo, targetId, folder, currentFileTabs);

	runUpdate(); // Final hierarchy sync
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	const cmds = [
		['wtd.newFeature', () => createNewFile(SPECS[0])],
		['wtd.newSpec', () => createNewFile(SPECS[1])],
		['wtd.newDoc', () => createNewFile(SPECS[2])],
		['wtd.newTask', () => createNewFile(SPECS[3])],
		['wtd.newAnother', async () => {
			const ed = vscode.window.activeTextEditor;
			const info = ed ? parseFile(path.basename(ed.document.uri.fsPath)) : null;
			if (info && !info.isIndex) createNewFile(info.spec);
			else {
				const pick = await vscode.window.showQuickPick(SPECS.map(s => ({ label: s.description, spec: s })));
				if (pick) createNewFile(pick.spec);
			}
		}],
		['wtd.newSubitem', async () => {
			const ed = vscode.window.activeTextEditor;
			const info = ed ? parseFile(path.basename(ed.document.uri.fsPath)) : null;
			if (info && !info.isIndex) createNewFile(info.spec, info);
		}],
		['wtd.moveUp', () => moveItem('up')],
		['wtd.moveDown', () => moveItem('down')],
		['wtd.moveHome', () => moveItem('home')],
		['wtd.moveEnd', () => moveItem('end')],
		['wtd.update', () => runUpdate()]
	];

	cmds.forEach(([id, fn]) => context.subscriptions.push(vscode.commands.registerCommand(id, fn)));
}

exports.activate = activate;