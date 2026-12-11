import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, makeApp, makeFolderNote } from './helpers.mjs';

const { ccardProcessor } = load('ccard-block.js');
const { CardBlock } = load('card-item.js');

// the rendering itself needs a DOM: replace it with a marker
CardBlock.prototype.getDocElement = function () {
	return { yaml: this.getYamlCode() };
};

async function run(source, sourcePath, app = makeApp({ 'Top/Top.md': 'x', 'Top/Alpha.md': 'a', 'Root.md': 'r' }, ['Empty']), folderNote = makeFolderNote(app)) {
	const warnings = [];
	const originalWarn = console.warn;
	console.warn = (...args) => warnings.push(args.join(' '));
	try {
		const el = { children: [], appendChild(child) { this.children.push(child); } };
		await new ccardProcessor(app).run(source, el, { sourcePath }, folderNote);
		return { el, warnings };
	} finally {
		console.warn = originalWarn;
	}
}

test('live brief of a note lists the folder of that note', async () => {
	const { el, warnings } = await run('type: folder_brief_live', 'Top/Alpha.md');
	assert.equal(el.children.length, 1);
	const yaml = el.children[0].yaml;
	assert.ok(yaml.includes("link: 'Top/Top.md'"), yaml);
	assert.ok(!yaml.includes('Alpha'), 'the note that contains the block is left out: ' + yaml);
	assert.deepEqual(warnings, []);
});

test('live brief in a note at the vault root lists the vault root', async () => {
	const { el, warnings } = await run('type: folder_brief_live', 'Root.md');
	assert.equal(el.children.length, 1);
	assert.ok(el.children[0].yaml.includes("title: 'Top'"), el.children[0].yaml);
	assert.deepEqual(warnings, []);
});

test('`folder: /` and an empty `folder:` mean the vault root', async () => {
	for (const source of ['type: folder_brief_live\nfolder: /', 'type: folder_brief_live\nfolder:']) {
		const { el, warnings } = await run(source, 'Top/Alpha.md');
		assert.equal(el.children.length, 1, source);
		assert.ok(el.children[0].yaml.includes("title: 'Top'"), source);
		assert.deepEqual(warnings, [], source);
	}
});

test('a folder that does not exist renders nothing and warns', async () => {
	const { el, warnings } = await run('type: folder_brief_live\nfolder: Nope', 'Top/Alpha.md');
	assert.equal(el.children.length, 0);
	assert.equal(warnings.length, 1);
	assert.ok(warnings[0].includes('Nope'));
});

test('no folder and no source note renders nothing and warns', async () => {
	const { el, warnings } = await run('type: folder_brief_live', '');
	assert.equal(el.children.length, 0);
	assert.equal(warnings.length, 1);
});

test('an unknown type renders nothing and warns', async () => {
	const { el, warnings } = await run('type: nonsense', 'Top/Alpha.md');
	assert.equal(el.children.length, 0);
	assert.equal(warnings.length, 1);
	assert.ok(warnings[0].includes('nonsense'));
});

test('folder_brief_live supports exclude as a single string, array, or empty', async () => {
	const app = makeApp({
		'Top/Top.md': 'top',
		'Top/Keep.md': 'keep',
		'Top/_draft.md': 'draft',
		'Top/assets/a.md': 'a',
		'Top/Sub/Sub.md': 'sub note',
		'Top/cache.tmp/t.md': 't',
	});

	const single = await run('type: folder_brief_live\nexclude: assets', 'Top/Top.md', app);
	assert.equal(single.warnings.length, 0);
	assert.ok(!single.el.children[0].yaml.includes("title: 'assets'"), single.el.children[0].yaml);
	assert.ok(single.el.children[0].yaml.includes("title: 'Sub'"), single.el.children[0].yaml);
	assert.ok(single.el.children[0].yaml.includes("link: 'Top/Sub/Sub.md'"), single.el.children[0].yaml);

	const list = await run("type: folder_brief_live\nexclude: ['assets', '_*', '*.tmp']", 'Top/Top.md', app);
	const listYaml = list.el.children[0].yaml;
	assert.ok(!listYaml.includes('assets') && !listYaml.includes('_draft') && !listYaml.includes('cache.tmp'), listYaml);
	assert.ok(listYaml.includes("title: 'Sub'") && listYaml.includes("title: 'Keep'"), listYaml);

	const empty = await run('type: folder_brief_live\nexclude:', 'Top/Top.md', app);
	const emptyYaml = empty.el.children[0].yaml;
	assert.ok(emptyYaml.includes("title: 'assets'") && emptyYaml.includes("title: '_draft'"), emptyYaml);
});

test('ccardProcessor honors includeNonNoteFiles setting and YAML override', async () => {
	const app = makeApp({
		'Top/Top.md': 'top',
		'Top/Doc.pdf': 'pdf content',
		'Top/Photo.jpg': 'jpg content',
	});
	const folderNote = makeFolderNote(app);

	// Default/false processor: no attachments
	const elOff = { children: [], appendChild(child) { this.children.push(child); } };
	await new ccardProcessor(app, false).run('type: folder_brief_live', elOff, { sourcePath: 'Top/Top.md' }, folderNote);
	assert.equal(elOff.children.length, 1);
	assert.equal(elOff.children[0].yaml, '', 'no cards rendered when setting is false');

	// True processor: attachments appear
	const elOn = { children: [], appendChild(child) { this.children.push(child); } };
	await new ccardProcessor(app, true).run('type: folder_brief_live', elOn, { sourcePath: 'Top/Top.md' }, folderNote);
	assert.equal(elOn.children.length, 1);
	const yamlOn = elOn.children[0].yaml;
	assert.ok(yamlOn.includes("title: 'Doc'"));
	assert.ok(yamlOn.includes("head: 'PDF'"));
	assert.ok(yamlOn.includes("title: 'Photo'"));
	assert.ok(yamlOn.includes("head: 'File'"));

	// False processor with YAML override includeNonNoteFiles: true
	const elOverride = { children: [], appendChild(child) { this.children.push(child); } };
	await new ccardProcessor(app, false).run('type: folder_brief_live\nincludeNonNoteFiles: true', elOverride, { sourcePath: 'Top/Top.md' }, folderNote);
	assert.equal(elOverride.children.length, 1);
	assert.ok(elOverride.children[0].yaml.includes("title: 'Doc'"));
	assert.ok(elOverride.children[0].yaml.includes("title: 'Photo'"));
});
