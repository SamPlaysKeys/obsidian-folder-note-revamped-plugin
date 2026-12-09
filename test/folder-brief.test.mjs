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
