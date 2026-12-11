import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, makeApp, makeFolderNote } from './helpers.mjs';

const { FolderBrief } = load('folder-brief.js');
const { CardStyle } = load('card-item.js');
const brief = (content) => new FolderBrief(makeApp()).getContentBrief(content);

test('brief skips frontmatter and takes the first paragraph without markup', () => {
	assert.equal(brief('---\ntitle: x\n---\nHello **world** and [site](http://a.b)\n\nSecond'), 'Hello world and site');
	assert.equal(brief('text with `code` and <b>html</b>'), 'text with code and html');
	assert.equal(brief('![img](a.png)\n\nText after'), 'Text after');
	assert.equal(brief('> quote\n\nPlain'), 'Plain');
});

test('brief falls back to the headings, or is empty', () => {
	assert.equal(brief('# Title\n\n## Sub\n\nPara text'), 'Para text');
	assert.equal(brief('# Title\n## Sub\n### Third'), ' Title,  Sub,  Third');
	assert.equal(brief(''), '');
});

test('first image of a note, resolved against the folder', () => {
	const image = (content, folder = 'A/B') => new FolderBrief(makeApp()).getContentImage(content, folder);
	assert.equal(image('![a](pic.png)'), 'pic.png');
	assert.equal(image('![[pic.png]]'), 'pic.png');
	assert.equal(image('![a](../pic.png)'), 'A/pic.png');
	assert.equal(image('![a](https://x/y.png)'), 'https://x/y.png');
	assert.equal(image('![a](my%20pic.png)'), 'my pic.png');
	assert.equal(image('no image'), '');
});

test('cards: notes of a folder, without the active note, and subfolders without an outside note', async () => {
	const app = makeApp(
		{
			'Top/Top.md': 'the folder note',
			'Top/Alpha.md': 'Alpha text',
			'Top/pic.png': '',
			'Top/Sub/x.md': 'x',
			'Top/Done/y.md': 'y',
			'Top/Done.md': 'note of the Done folder',
		},
	);
	const cards = await new FolderBrief(app).makeBriefCards('Top', 'Top/Top.md');
	const yaml = cards.getYamlCode();
	assert.ok(yaml.includes("title: 'Alpha'"), yaml);
	assert.ok(yaml.includes("title: 'Sub'") && yaml.includes("head: 'Folder'"), yaml);
	// folder Done has the outside folder note Done.md: it is listed as a note, not as a folder
	assert.equal(yaml.match(/title: 'Done'/g).length, 1, yaml);
	assert.ok(yaml.includes("link: 'Top/Done.md'"), yaml);
	assert.ok(!yaml.includes("'Top'"), 'the active note is left out: ' + yaml);
	assert.ok(!yaml.includes('pic'), 'non-markdown files are left out: ' + yaml);
});

test('cards: the vault root can be listed with "/"', async () => {
	const app = makeApp({ 'Root.md': 'r', 'Folder/a.md': 'a' });
	const yaml = (await new FolderBrief(app).makeBriefCards('/', '')).getYamlCode();
	assert.ok(yaml.includes('Root') && yaml.includes('Folder'), yaml);
});

test('exclude: exact match and wildcard patterns filter folders and files', async () => {
	const app = makeApp({
		'Top/Top.md': 'top',
		'Top/Keep.md': 'keep',
		'Top/Secret.md': 'secret',
		'Top/_draft.md': 'draft',
		'Top/note-1.md': 'one',
		'Top/note-10.md': 'ten',
		'Top/draft (1).md': 'special chars',
		'Top/cache.tmp': 'tmp',
		'Top/assets/pic.png': '',
		'Top/templates/t.md': 't',
		'Top/_archive/old.md': 'old',
		'Top/build.tmp/out.md': 'out',
		'Top/Sub/keep.md': 'sub keep',
		'Top/Sub/hidden.md': 'sub hidden',
	});
	const fb = new FolderBrief(app, makeFolderNote(app, 'inside'));
	fb.exclude = ['assets', 'Secret.md', '_*', '*.tmp', 'note-?.md', 'draft (1).md', 'Sub/hidden.md'];

	// getChildren filters both folders and non-md files (e.g. cache.tmp)
	const children = fb.getChildren('Top');
	assert.deepEqual(children.folders.map((f) => f.name), ['Sub', 'templates']);
	assert.deepEqual(children.files.map((f) => f.name), ['Keep.md', 'note-10.md', 'Top.md']);

	// subfolder count inside makeFolderCard also respects exclude (Sub/hidden.md excluded -> 1 note)
	const cards = await fb.makeBriefCards('Top', 'Top/Top.md');
	assert.deepEqual(
		cards.cards.map((c) => c.title),
		['Sub', 'templates', 'Keep', 'note-10'],
	);
	assert.equal(cards.cards[0].abstract, 'Contains 0 folders, 1 notes.');
});

test('exclude: exact match does not match substrings', async () => {
	const app = makeApp({
		'Top/assets/a.md': 'a',
		'Top/my-assets/b.md': 'b',
		'Top/note.md': 'n',
		'Top/note-2.md': 'n2',
	});
	const fb = new FolderBrief(app);
	fb.exclude = ['assets', 'note.md'];
	const cards = await fb.makeBriefCards('Top', '');
	assert.deepEqual(cards.cards.map((c) => c.title), ['my-assets', 'note-2']);
});

test('folder card links: Inside layout links folder cards when <folder>/<folder>.md exists', async () => {
	const app = makeApp({
		'Top/Top.md': 'top',
		'Top/WithNote/WithNote.md': 'sub folder note',
		'Top/WithNote/Child.md': 'child',
		'Top/NoNote/Child.md': 'child',
		// Sibling note with same name as NoNote folder must not hide NoNote in Inside mode
		'Top/NoNote.md': 'sibling note',
	});
	const fb = new FolderBrief(app, makeFolderNote(app, 'inside'));
	const cards = await fb.makeBriefCards('Top', 'Top/Top.md');
	const folderCards = cards.cards.filter((c) => c.cardStyle === CardStyle.Folder);
	assert.deepEqual(folderCards.map((c) => c.title), ['NoNote', 'WithNote']);
	assert.equal(folderCards[0].titleLink, undefined);
	assert.equal(folderCards[1].titleLink, 'Top/WithNote/WithNote.md');
	assert.ok(cards.cards.some((c) => c.cardStyle === CardStyle.Note && c.title === 'NoNote'));
});

test('folder card links: Index layout links folder cards when <folder>/<indexBase>.md exists', async () => {
	const app = makeApp({
		'Top/_about_.md': 'top',
		'Top/WithIndex/_about_.md': 'index note',
		'Top/WithIndex/Child.md': 'child',
		'Top/Plain/Child.md': 'child',
	});
	const fb = new FolderBrief(app, makeFolderNote(app, 'index', '_about_'));
	const cards = await fb.makeBriefCards('Top', 'Top/_about_.md');
	const folderCards = cards.cards.filter((c) => c.cardStyle === CardStyle.Folder);
	assert.deepEqual(folderCards.map((c) => c.title), ['Plain', 'WithIndex']);
	assert.equal(folderCards[0].titleLink, undefined);
	assert.equal(folderCards[1].titleLink, 'Top/WithIndex/_about_.md');
});

test('folder cards carry the folder path, and the folder note path when the note exists', async () => {
	const app = makeApp({
		'Top/Top.md': 'top',
		'Top/WithNote/WithNote.md': 'sub folder note',
		'Top/NoNote/Child.md': 'child',
	});
	const fb = new FolderBrief(app, makeFolderNote(app, 'inside'));
	const cards = await fb.makeBriefCards('Top', 'Top/Top.md');
	const byTitle = Object.fromEntries(
		cards.cards.filter((c) => c.cardStyle === CardStyle.Folder).map((c) => [c.title, c]),
	);
	assert.equal(byTitle['WithNote'].folderPath, 'Top/WithNote');
	assert.equal(byTitle['WithNote'].folderNotePath, 'Top/WithNote/WithNote.md');
	assert.equal(byTitle['WithNote'].hasLink(), true);
	assert.equal(byTitle['NoNote'].folderPath, 'Top/NoNote');
	assert.equal(byTitle['NoNote'].folderNotePath, undefined);
	assert.equal(byTitle['NoNote'].hasLink(), false);
});

test('folder card links: Outside layout sets titleLink in makeFolderCard and avoids duplicates in makeBriefCards', async () => {
	const app = makeApp({
		'Top.md': 'top',
		'Top/WithOutside.md': 'outside note',
		'Top/WithOutside/Child.md': 'child',
		'Top/Plain/Child.md': 'child',
	});
	const fb = new FolderBrief(app, makeFolderNote(app, 'outside'));

	const linkedCard = await fb.makeFolderCard('Top', 'Top/WithOutside');
	assert.equal(linkedCard.cardStyle, CardStyle.Folder);
	assert.equal(linkedCard.titleLink, 'Top/WithOutside.md');

	const unlinkedCard = await fb.makeFolderCard('Top', 'Top/Plain');
	assert.equal(unlinkedCard.cardStyle, CardStyle.Folder);
	assert.equal(unlinkedCard.titleLink, undefined);

	const cards = await fb.makeBriefCards('Top', 'Top.md');
	assert.deepEqual(cards.cards.map((c) => c.title), ['Plain', 'WithOutside']);
	assert.equal(cards.cards[0].cardStyle, CardStyle.Folder);
	assert.equal(cards.cards[0].titleLink, undefined);
	assert.equal(cards.cards[1].cardStyle, CardStyle.Note);
	assert.equal(cards.cards[1].titleLink, 'Top/WithOutside.md');
});

test('cards: folder containing .base and .canvas files yields Base and Canvas cards with basename titles and title links', async () => {
	const app = makeApp({
		'Top/Top.md': 'folder note',
		'Top/Alpha.md': 'Alpha markdown note',
		'Top/Projects.base': 'base file content',
		'Top/MindMap.canvas': '{"nodes":[]}',
		'Top/ignore.png': 'image binary',
	});
	const fb = new FolderBrief(app);
	const cardBlock = await fb.makeBriefCards('Top', 'Top/Top.md');

	const cards = cardBlock.cards;
	assert.equal(cards.length, 3, 'Alpha.md, Projects.base, and MindMap.canvas included; ignore.png and Top.md omitted');

	const alphaCard = cards.find((c) => c.title === 'Alpha');
	assert.ok(alphaCard);
	assert.equal(alphaCard.cardStyle, CardStyle.Note);
	assert.equal(alphaCard.titleLink, 'Top/Alpha.md');

	const baseCard = cards.find((c) => c.title === 'Projects');
	assert.ok(baseCard, 'base card exists with basename as title');
	assert.equal(baseCard.cardStyle, CardStyle.Base);
	assert.equal(baseCard.titleLink, 'Top/Projects.base');
	assert.equal(baseCard.abstract, 'Obsidian base.');
	assert.equal(baseCard.headImage, undefined, 'no headImage set on Base card in Package B');

	const canvasCard = cards.find((c) => c.title === 'MindMap');
	assert.ok(canvasCard, 'canvas card exists with basename as title');
	assert.equal(canvasCard.cardStyle, CardStyle.Canvas);
	assert.equal(canvasCard.titleLink, 'Top/MindMap.canvas');
	assert.equal(canvasCard.abstract, 'Obsidian canvas.');
	assert.equal(canvasCard.headImage, undefined, 'no headImage set on Canvas card in Package B');
});

test('cards: folder with only .md files produces unchanged card set', async () => {
	const app = makeApp({
		'Top/Top.md': 'the folder note',
		'Top/First.md': 'First content',
		'Top/Second.md': 'Second content',
		'Top/other.txt': 'ignored text file',
	});
	const fb = new FolderBrief(app);
	const cardBlock = await fb.makeBriefCards('Top', 'Top/Top.md');
	const cards = cardBlock.cards;
	assert.deepEqual(cards.map((c) => ({ title: c.title, style: c.cardStyle, link: c.titleLink })), [
		{ title: 'First', style: CardStyle.Note, link: 'Top/First.md' },
		{ title: 'Second', style: CardStyle.Note, link: 'Top/Second.md' },
	]);
});

test('makeFolderCard: summary count includes bases and canvases when present, unchanged when md-only', async () => {
	// md only
	const appMdOnly = makeApp(
		{ 'Top/Sub/note1.md': '1', 'Top/Sub/note2.md': '2' },
		['Top/Sub/EmptySub'],
	);
	const fbMdOnly = new FolderBrief(appMdOnly);
	const mdOnlyCard = await fbMdOnly.makeFolderCard('Top', 'Top/Sub');
	assert.equal(mdOnlyCard.abstract, 'Contains 1 folders, 2 notes.');

	// with bases only
	const appWithBase = makeApp(
		{ 'Top/Sub/note.md': '1', 'Top/Sub/db.base': 'b' },
	);
	const fbWithBase = new FolderBrief(appWithBase);
	const withBaseCard = await fbWithBase.makeFolderCard('Top', 'Top/Sub');
	assert.equal(withBaseCard.abstract, 'Contains 0 folders, 1 notes, 1 bases.');

	// with canvases only
	const appWithCanvas = makeApp(
		{ 'Top/Sub/note.md': '1', 'Top/Sub/c1.canvas': 'c', 'Top/Sub/c2.canvas': 'c' },
	);
	const fbWithCanvas = new FolderBrief(appWithCanvas);
	const withCanvasCard = await fbWithCanvas.makeFolderCard('Top', 'Top/Sub');
	assert.equal(withCanvasCard.abstract, 'Contains 0 folders, 1 notes, 2 canvases.');

	// with both bases and canvases
	const appWithBoth = makeApp(
		{
			'Top/Sub/note.md': '1',
			'Top/Sub/b1.base': 'b',
			'Top/Sub/b2.base': 'b',
			'Top/Sub/c1.canvas': 'c',
		},
		['Top/Sub/NestedFolder'],
	);
	const fbWithBoth = new FolderBrief(appWithBoth);
	const withBothCard = await fbWithBoth.makeFolderCard('Top', 'Top/Sub');
	assert.equal(withBothCard.abstract, 'Contains 1 folders, 1 notes, 2 bases, 1 canvases.');
});

test('makeBaseCard and makeCanvasCard are stat-only (never call cachedRead or read file content)', async () => {
	const app = makeApp({
		'Top/db.base': 'base content',
		'Top/board.canvas': 'canvas content',
	});
	let readCalled = false;
	const origCachedRead = app.vault.cachedRead;
	app.vault.cachedRead = async (f) => {
		readCalled = true;
		return origCachedRead(f);
	};
	const fb = new FolderBrief(app);
	const baseCard = await fb.makeBaseCard('Top', 'Top/db.base');
	const canvasCard = await fb.makeCanvasCard('Top', 'Top/board.canvas');

	assert.equal(readCalled, false, 'cachedRead must NOT be called for .base or .canvas files');
	assert.equal(baseCard.title, 'db');
	assert.equal(baseCard.cardStyle, CardStyle.Base);
	assert.equal(canvasCard.title, 'board');
	assert.equal(canvasCard.cardStyle, CardStyle.Canvas);
});

test('Package C: setting OFF yields NO attachment cards; Base/Canvas cards still appear', async () => {
	const app = makeApp({
		'Top/Top.md': 'folder note',
		'Top/Doc.pdf': 'pdf binary',
		'Top/Pic.png': 'png binary',
		'Top/Data.json': '{"k": 1}',
		'Top/B.base': 'base data',
		'Top/C.canvas': '{"nodes":[]}',
	});
	const fb = new FolderBrief(app, undefined, { includeNonNoteFiles: false });
	assert.equal(fb.includeNonNoteFiles, false);
	const cards = (await fb.makeBriefCards('Top', 'Top/Top.md')).cards;
	assert.equal(cards.length, 2, 'Doc.pdf, Pic.png, Data.json must NOT yield cards when setting is OFF');
	assert.deepEqual(
		cards.map((c) => ({ title: c.title, style: c.cardStyle })),
		[
			{ title: 'B', style: CardStyle.Base },
			{ title: 'C', style: CardStyle.Canvas },
		]
	);
});

test('Package C: setting ON yields Pdf and File cards, preserves Base/Canvas, uses basenames and title links', async () => {
	const app = makeApp({
		'Top/Top.md': 'folder note',
		'Top/Doc.pdf': 'pdf binary',
		'Top/Pic.png': 'png binary',
		'Top/Data.json': '{"k": 1}',
		'Top/B.base': 'base data',
		'Top/C.canvas': '{"nodes":[]}',
	});
	const fb = new FolderBrief(app, undefined, { includeNonNoteFiles: true });
	assert.equal(fb.includeNonNoteFiles, true);
	const cards = (await fb.makeBriefCards('Top', 'Top/Top.md')).cards;
	assert.equal(cards.length, 5);

	const pdfCard = cards.find((c) => c.title === 'Doc');
	assert.ok(pdfCard);
	assert.equal(pdfCard.cardStyle, CardStyle.Pdf);
	assert.equal(pdfCard.titleLink, 'Top/Doc.pdf');
	assert.equal(pdfCard.headImage, undefined, 'no headImage on attachment card');

	const picCard = cards.find((c) => c.title === 'Pic');
	assert.ok(picCard);
	assert.equal(picCard.cardStyle, CardStyle.File);
	assert.equal(picCard.titleLink, 'Top/Pic.png');
	assert.equal(picCard.headImage, undefined);

	const jsonCard = cards.find((c) => c.title === 'Data');
	assert.ok(jsonCard);
	assert.equal(jsonCard.cardStyle, CardStyle.File);
	assert.equal(jsonCard.titleLink, 'Top/Data.json');
	assert.equal(jsonCard.headImage, undefined);

	assert.ok(cards.find((c) => c.title === 'B' && c.cardStyle === CardStyle.Base));
	assert.ok(cards.find((c) => c.title === 'C' && c.cardStyle === CardStyle.Canvas));
});

test('Package C: whitelist is closed; unknown extensions yield NO card even with setting ON', async () => {
	const app = makeApp({
		'Top/Top.md': 'folder note',
		'Top/script.sh': '#!/bin/sh',
		'Top/.env': 'SECRET=1',
		'Top/secret.pem': '-----BEGIN RSA PRIVATE KEY-----',
		'Top/binary.exe': 'MZ',
	});
	const fb = new FolderBrief(app, undefined, { includeNonNoteFiles: true });
	const cards = (await fb.makeBriefCards('Top', 'Top/Top.md')).cards;
	assert.equal(cards.length, 0, 'unknown or unwhitelisted files must never produce cards');
});

test('Package C: stat-only guarantee; attachment card path never calls cachedRead', async () => {
	const app = makeApp({
		'Top/Doc.pdf': 'huge binary'.repeat(1000),
		'Top/Pic.png': 'huge png'.repeat(1000),
		'Top/empty.txt': '',
	});
	let cachedReadCount = 0;
	const origCachedRead = app.vault.cachedRead;
	app.vault.cachedRead = async (f) => {
		cachedReadCount++;
		return origCachedRead(f);
	};

	const fb = new FolderBrief(app, undefined, { includeNonNoteFiles: true });
	const cardBlock = await fb.makeBriefCards('Top', '');
	assert.equal(cardBlock.cards.length, 3);
	assert.equal(cachedReadCount, 0, 'vault.cachedRead must NEVER be called for attachments');
});

test('Package C: folder summary includes ", N files" only when setting is ON and N > 0', async () => {
	const app = makeApp({
		'Top/Sub/note.md': 'content',
		'Top/Sub/b.base': 'base',
		'Top/Sub/c.canvas': 'canvas',
		'Top/Sub/doc.pdf': 'pdf',
		'Top/Sub/pic.png': 'png',
		'Top/Sub/secret.pem': 'ignored', // not in whitelist, so not counted in files
	});

	// Setting OFF: matches Package B exactly (no files clause)
	const fbOff = new FolderBrief(app, undefined, { includeNonNoteFiles: false });
	const cardOff = await fbOff.makeFolderCard('Top', 'Top/Sub');
	assert.equal(cardOff.abstract, 'Contains 0 folders, 1 notes, 1 bases, 1 canvases.');

	// Setting ON: appends ", 2 files" (doc.pdf and pic.png, secret.pem ignored)
	const fbOn = new FolderBrief(app, undefined, { includeNonNoteFiles: true });
	const cardOn = await fbOn.makeFolderCard('Top', 'Top/Sub');
	assert.equal(cardOn.abstract, 'Contains 0 folders, 1 notes, 1 bases, 1 canvases, 2 files.');

	// Setting ON but 0 attachment files: no ", 0 files" clause
	const appNoFiles = makeApp({
		'Top/Sub2/note.md': 'content',
	});
	const fbOnNoFiles = new FolderBrief(appNoFiles, undefined, { includeNonNoteFiles: true });
	const cardOnNoFiles = await fbOnNoFiles.makeFolderCard('Top', 'Top/Sub2');
	assert.equal(cardOnNoFiles.abstract, 'Contains 0 folders, 1 notes.');
});

