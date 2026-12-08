import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, makeApp, makeFolderNote } from './helpers.mjs';

const { CardItem, CardStyle } = load('card-item.js');

test('hasLink: only cards with a title link are clickable', () => {
	const note = new CardItem('Alpha', CardStyle.Note);
	assert.equal(note.hasLink(), false);
	note.setTitleLink('Top/Alpha.md');
	assert.equal(note.hasLink(), true);
	// a folder card without a folder note is inert
	const folder = new CardItem('Sub', CardStyle.Folder);
	assert.equal(folder.hasLink(), false);
});

test('openCardLink opens the title link, active, in the same leaf by default', async () => {
	const app = makeApp({ 'Top/Alpha.md': 'a' });
	const card = new CardItem('Alpha', CardStyle.Note);
	card.setTitleLink('Top/Alpha.md');
	await card.openCardLink({ target: null, button: 0 }, app);
	assert.deepEqual(app.openedLinks, [
		{ linktext: 'Top/Alpha.md', sourcePath: '', newLeaf: false, openViewState: { active: true } },
	]);
});

test('openCardLink opens in a new leaf on mod-click or middle click', async () => {
	const app = makeApp({ 'Top/Alpha.md': 'a' });
	const card = new CardItem('Alpha', CardStyle.Note);
	card.setTitleLink('Top/Alpha.md');
	await card.openCardLink({ target: null, button: 0, ctrlKey: true }, app);
	await card.openCardLink({ target: null, button: 0, metaKey: true }, app);
	await card.openCardLink({ target: null, button: 1 }, app);
	assert.deepEqual(app.openedLinks.map((l) => l.newLeaf), [true, true, true]);
	assert.ok(app.openedLinks.every((l) => l.linktext === 'Top/Alpha.md' && l.openViewState.active === true));
});

test('openCardLink ignores clicks that start on a link inside the card (no duplicate open)', async () => {
	const app = makeApp({ 'Top/Alpha.md': 'a' });
	const card = new CardItem('Alpha', CardStyle.Note);
	card.setTitleLink('Top/Alpha.md');
	const anchor = { closest: (sel) => (sel === 'a' ? {} : null) };
	await card.openCardLink({ target: anchor, button: 0 }, app);
	assert.deepEqual(app.openedLinks, []);
});

test('openCardLink does nothing on an inert card', async () => {
	const app = makeApp({});
	const card = new CardItem('Sub', CardStyle.Folder);
	await card.openCardLink({ target: null, button: 0 }, app);
	assert.deepEqual(app.openedLinks, []);
});

test('createFolderNote creates the folder note with the expanded template and opens it', async () => {
	const app = makeApp({ 'Top/Child.md': 'c' }, ['Top/Plain']);
	const fn = makeFolderNote(app, 'inside');
	fn.initContent = '# {{FOLDER_NAME}}\n';
	const card = new CardItem('Plain', CardStyle.Folder);
	card.setFolderPath('Top/Plain');
	await card.createFolderNote(app, fn);
	assert.deepEqual(app.paths().filter((p) => p.endsWith('.md')), ['Top/Child.md', 'Top/Plain/Plain.md']);
	const file = app.vault.getAbstractFileByPath('Top/Plain/Plain.md');
	assert.equal(await app.vault.cachedRead(file), '# Plain\n');
	assert.deepEqual(app.openedLinks, [
		{ linktext: 'Top/Plain/Plain.md', sourcePath: '', newLeaf: false, openViewState: { active: true } },
	]);
});

test('createFolderNote follows the note method (outside: note next to the folder)', async () => {
	const app = makeApp({}, ['Top/Plain']);
	const fn = makeFolderNote(app, 'outside');
	fn.initContent = '';
	const card = new CardItem('Plain', CardStyle.Folder);
	card.setFolderPath('Top/Plain');
	await card.createFolderNote(app, fn);
	assert.deepEqual(app.paths().filter((p) => p.endsWith('.md')), ['Top/Plain.md']);
	assert.deepEqual(app.openedLinks.map((l) => l.linktext), ['Top/Plain.md']);
});

test('createFolderNote does not overwrite an existing folder note, but still opens it', async () => {
	const app = makeApp({ 'Top/Plain/Plain.md': 'existing content' }, ['Top']);
	const fn = makeFolderNote(app, 'inside');
	fn.initContent = '# {{FOLDER_NAME}}\n';
	const card = new CardItem('Plain', CardStyle.Folder);
	card.setFolderPath('Top/Plain');
	await card.createFolderNote(app, fn);
	const file = app.vault.getAbstractFileByPath('Top/Plain/Plain.md');
	assert.equal(await app.vault.cachedRead(file), 'existing content');
	assert.deepEqual(app.openedLinks.map((l) => l.linktext), ['Top/Plain/Plain.md']);
});

test('createFolderNote does nothing without a folder path or without the FolderNote', async () => {
	const app = makeApp({}, ['Top/Plain']);
	const fn = makeFolderNote(app, 'inside');
	fn.initContent = '';
	const noPath = new CardItem('Plain', CardStyle.Folder);
	await noPath.createFolderNote(app, fn);
	const card = new CardItem('Plain', CardStyle.Folder);
	card.setFolderPath('Top/Plain');
	await card.createFolderNote(app, undefined);
	assert.deepEqual(app.paths().filter((p) => p.endsWith('.md')), []);
	assert.deepEqual(app.openedLinks, []);
});
