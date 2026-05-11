const vscode = require('vscode');
const path = require('path');
const fs = require('fs');

// ==========================
// CONFIGURATION & SPECS
// ==========================
const ICON_OPEN = "🔵";
const ICON_CLOSED = "⚫";
const ICON_DONE = "✅";
const ICON_TODO = "☑️";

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

const TYPE_ICONS = SPECS.reduce((acc, s) => ({ ...acc, [s.prefix]: s.icon }), {});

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
	const indexMatch = fileName.match(/^([A-Z])-index\.md$/);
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
// HIERARCHY UPDATE LOGIC
// ==========================

function updateSection(content, header, targetLinks) {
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

		const escapedId = (info.prefix + "-" + info.idPath).replace(/\./g, '\\.');
		const lineRegex = new RegExp(`^.*\\[\\[${escapedId}[\\|\\]\\-].*$`, 'm');

		if (sectionBody.match(lineRegex)) {
			sectionBody = sectionBody.replace(lineRegex, (line) => {
				return line.replace(/\[\[.*?\]\]/, `[[${linkName}]]`);
			});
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

	const files = getAllMdFiles(noteDir).map(p => ({
		path: p,
		info: parseFile(path.basename(p))
	})).filter(f => f.info);

	for (const file of files) {
		const info = file.info;
		let content = fs.readFileSync(file.path, 'utf8');

		let parentLinks = [], siblingLinks = [], childrenLinks = [];

		if (info.isIndex) {
			siblingLinks = SPECS.filter(s => s.prefix !== info.prefix).map(s => `${s.prefix}-index`);
			childrenLinks = files.filter(f => !f.info.isIndex && f.info.prefix === info.prefix && !f.info.idPath.includes('.')).map(f => f.info.fullName);
		} else {
			const segments = info.idPath.split('.');
			if (segments.length === 1) {
				parentLinks = [`${info.prefix}-index`];
			} else {
				const parentId = segments.slice(0, -1).join('.');
				const parentFile = files.find(f => f.info.prefix === info.prefix && f.info.idPath === parentId);
				if (parentFile) parentLinks = [parentFile.info.fullName];
			}

			siblingLinks = files.filter(f => {
				if (f.info.isIndex || f.info.fullName === info.fullName || f.info.prefix !== info.prefix) return false;
				const fSegs = f.info.idPath.split('.');
				return fSegs.length === segments.length && fSegs.slice(0, -1).join('.') === segments.slice(0, -1).join('.');
			}).map(f => f.info.fullName);

			childrenLinks = files.filter(f => {
				if (f.info.isIndex || f.info.prefix !== info.prefix) return false;
				const fSegs = f.info.idPath.split('.');
				return fSegs.length === segments.length + 1 && fSegs.slice(0, -1).join('.') === info.idPath;
			}).map(f => f.info.fullName);
		}

		let newContent = updateSection(content, "Parent", parentLinks);
		newContent = updateSection(newContent, "Siblings", siblingLinks);
		newContent = updateSection(newContent, "Children", childrenLinks);

		if (newContent !== content) writePreserveMtime(file.path, newContent);
	}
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

	const name = await vscode.window.showInputBox({
		prompt: `[${spec.icon} ${spec.name}] - Description for ${spec.prefix}-${nextId}`
	});
	if (!name) return;

	const fullPath = path.join(targetDir, `${spec.prefix}-${nextId}${spec.separator}${name}.md`);
	const now = new Date().toISOString().replace('T', ' ').substring(0, 16);
	fs.writeFileSync(fullPath, `---\ncreated: ${now}\nupdated: ${now}\n---\n# Children\n# Siblings\n# Parent`);

	const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(fullPath));
	await vscode.window.showTextDocument(doc, { preview: false });
	runUpdate();
}

async function handleCopyAction(prefixFilter = null) {
	const noteDir = getNoteDir();
	if (!noteDir) return;

	const files = getAllMdFiles(noteDir);
	const openFiles = new Set(vscode.window.tabGroups.all.flatMap(g => g.tabs).map(t => t.input?.uri?.fsPath?.toLowerCase()));

	let items = [];
	for (const filePath of files) {
		const info = parseFile(path.basename(filePath));
		if (!info || (prefixFilter && info.prefix !== prefixFilter)) continue;

		const yaml = getYaml(fs.readFileSync(filePath, 'utf8'));
		items.push({
			label: `${TYPE_ICONS[info.prefix] || ""}${yaml.completed ? ICON_DONE : ICON_TODO}${openFiles.has(filePath.toLowerCase()) ? ICON_OPEN : ICON_CLOSED} ${info.slug || info.idPath}`,
			description: `${info.prefix}-${info.idPath}`,
			fullPath: filePath
		});
	}

	if (items.length === 0) {
		vscode.window.showInformationMessage(`No files found for type: ${prefixFilter || 'All'}`);
		return;
	}

	items.sort((a, b) => b.label.localeCompare(a.label)); // Sort reverse by label for visibility

	const pick = await vscode.window.showQuickPick(items, { placeHolder: "Select a file to copy its Wikilink" });
	if (pick) {
		const link = `[[${path.basename(pick.fullPath, '.md')}]]`;
		vscode.env.clipboard.writeText(link);
		vscode.window.showInformationMessage(`Copied: ${link}`);
	}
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
	let targetIdx = (dir === 'up') ? idx - 1 : (dir === 'down') ? idx + 1 : (dir === 'home') ? 0 : siblings.length - 1;

	if (targetIdx < 0 || targetIdx >= siblings.length || targetIdx === idx) return;

	const target = siblings[targetIdx];
	const oldId = info.idPath, targetId = target.idPath, tempId = "999999";

	const currentFileTabs = await performRename(info, tempId, folder);
	await performRename(target, oldId, folder);
	const tempInfo = parseFile(`${info.prefix}-${tempId}${info.slug ? '-' + info.slug : ""}.md`);
	if (tempInfo) await performRename(tempInfo, targetId, folder, currentFileTabs);
	runUpdate();
}

// ==========================
// ACTIVATION
// ==========================

function activate(context) {
	// Register Individual New/Copy commands for all 26 specs
	SPECS.forEach(spec => {
		context.subscriptions.push(vscode.commands.registerCommand(`wtd.new${spec.name}`, () => createNewFile(spec)));
		context.subscriptions.push(vscode.commands.registerCommand(`wtd.copy${spec.name}`, () => handleCopyAction(spec.prefix)));
	});

	// Utility Commands
	const utilityCmds = [
		['wtd.newPick', async () => {
			const pick = await vscode.window.showQuickPick(SPECS.map(s => ({ label: `${s.icon} ${s.name}`, description: s.desc, spec: s })), { placeHolder: "Pick a category to create" });
			if (pick) createNewFile(pick.spec);
		}],
		['wtd.copyPick', async () => {
			const pick = await vscode.window.showQuickPick(SPECS.map(s => ({ label: `${s.icon} ${s.name}`, description: s.desc, spec: s })), { placeHolder: "Pick a category to list links" });
			if (pick) handleCopyAction(pick.spec.prefix);
		}],
		['wtd.newAnother', async () => {
			const ed = vscode.window.activeTextEditor;
			const info = ed ? parseFile(path.basename(ed.document.uri.fsPath)) : null;
			if (info && !info.isIndex) createNewFile(info.spec);
			else vscode.commands.executeCommand('wtd.newPick');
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

	utilityCmds.forEach(([id, fn]) => context.subscriptions.push(vscode.commands.registerCommand(id, fn)));
}

exports.activate = activate;