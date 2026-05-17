#!/usr/bin/env node
const fs = require('fs');
const { execSync } = require('child_process');

async function main() {
	const prefix = process.argv[2];
	if (!prefix) {
		console.error("Usage: node unzip-latest.js <prefix>");
		process.exit(1);
	}

	const files = fs.readdirSync('.')
		.filter(f => f.startsWith(prefix) && f.endsWith('.zip'))
		.map(f => ({ name: f, mtime: fs.statSync(f).mtime }))
		.sort((a, b) => b.mtime - a.mtime);

	if (files.length === 0) {
		// console.error(`No zip files starting with "${prefix}" found.`);
		return;
	}

	const latest = files[0].name;
	console.log(`Unzipping ${latest}...`);

	try {
		execSync(`npx -y decompress-cli "${latest}" .`, { stdio: 'inherit' });
		console.log("Unzip complete.");
	} catch (err) {
		console.error("Failed to unzip:", err.message);
		process.exit(1);
	}

	// Delete matching zip files (S-00037)
	files.forEach(f => {
		fs.unlinkSync(f.name);
		console.log(`Deleted ${f.name}`);
	});
}

main();
