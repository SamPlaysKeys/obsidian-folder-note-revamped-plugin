import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, makeApp, makeFolderNote } from './helpers.mjs';

const { CardItem, CardStyle } = load('card-item.js');

// Rendering (getBoxElement) uses Obsidian's global DOM helpers (createDiv,
// createEl, createSpan), which do not exist in Node: install a minimal fake
// element good enough for the card structure (classes, attrs, children,
// click listeners, replaceWith).
class FakeEl {
	constructor(tag) {
		this.tagName = tag.toUpperCase();
		this.children = [];
		this.classes = new Set();
		this.attrs = {};
		this.listeners = {};
		this.textContent = '';
		this.parent = null;
	}
	appendChild(child) { child.parent = this; this.children.push(child); return child; }
	addClass(...names) { names.forEach((n) => this.classes.add(n)); }
	addClasses(names) { names.forEach((n) => this.classes.add(n)); }
	removeClass(...names) { names.forEach((n) => this.classes.delete(n)); }
	hasClass(name) { return this.classes.has(name); }
	setAttr(name, value) { this.attrs[name] = String(value); }
	addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
	replaceWith(node) {
		if (!this.parent) return;
		const i = this.parent.children.indexOf(this);
		if (i >= 0) { this.parent.children.splice(i, 1, node); node.parent = this.parent; }
	}
	dispatchClick() {
		const evt = { target: this, button: 0, stopPropagation() {} };
		(this.listeners.click || []).forEach((fn) => fn(evt));
	}
	find(pred) {
		for (const child of this.children) {
			if (pred(child)) return child;
			const hit = child.find(pred);
			if (hit) return hit;
		}
		return null;
	}
}

function installDomStubs() {
	globalThis.createDiv = () => new FakeEl('div');
	globalThis.createEl = (tag) => new FakeEl(tag);
	globalThis.createSpan = () => new FakeEl('span');
}

// lets the floating promise of a dispatched click (void this.createFolderNote(...)) settle
async function flush() {
	for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
}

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

test('openCardLink does not navigate while text is selected (so it can be copied)', async () => {
	const app = makeApp({ 'Top/Alpha.md': 'a' });
	const card = new CardItem('Alpha', CardStyle.Note);
	card.setTitleLink('Top/Alpha.md');
	globalThis.window.getSelection = () => ({ toString: () => 'highlighted card text' });
	await card.openCardLink({ target: null, button: 0 }, app);
	assert.deepEqual(app.openedLinks, []);
});

test('openCardLink navigates again once the selection is empty', async () => {
	const app = makeApp({ 'Top/Alpha.md': 'a' });
	const card = new CardItem('Alpha', CardStyle.Note);
	card.setTitleLink('Top/Alpha.md');
	globalThis.window.getSelection = () => ({ toString: () => '' });
	await card.openCardLink({ target: null, button: 0 }, app);
	assert.deepEqual(app.openedLinks.map((l) => l.linktext), ['Top/Alpha.md']);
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

test('getBoxElement puts the folder-note badge on the thumbnail banner, not on the card', () => {
	installDomStubs();
	const app = makeApp({ 'Top/Plain/Plain.md': 'note' }, ['Top']);
	const fn = makeFolderNote(app, 'inside');
	const card = new CardItem('Plain', CardStyle.Folder);
	card.setFolderPath('Top/Plain');
	card.setFolderNotePath('Top/Plain/Plain.md');
	const cardEl = card.getBoxElement(app, '', fn);
	const headEl = cardEl.children[0];
	assert.ok(headEl.hasClass('thumb-color-folder'), 'first child is the banner');
	const badge = headEl.children.find((el) => el.hasClass('ccard-badge'));
	assert.ok(badge, 'badge is inside the banner');
	assert.ok(badge.hasClass('ccard-folder-note-icon'));
	assert.equal(badge.attrs.title, 'Has folder note');
	assert.equal(badge.icon, 'file-text');
	assert.ok(!cardEl.children.some((el) => el.hasClass('ccard-badge')), 'no badge directly on the card');
	assert.ok(cardEl.children.some((el) => el.tagName === 'ARTICLE'), 'article is still on the card');
});

test('getBoxElement puts the create-note "+" button on the thumbnail banner of inert folder cards', () => {
	installDomStubs();
	const app = makeApp({}, ['Top/Plain']);
	const fn = makeFolderNote(app, 'inside');
	const card = new CardItem('Plain', CardStyle.Folder);
	card.setFolderPath('Top/Plain');
	const cardEl = card.getBoxElement(app, '', fn);
	const headEl = cardEl.children[0];
	const btnEl = headEl.children.find((el) => el.hasClass('ccard-create-note'));
	assert.ok(btnEl, 'plus button is inside the banner');
	assert.equal(btnEl.tagName, 'BUTTON');
	assert.equal(btnEl.attrs.title, 'Create folder note');
	assert.equal(btnEl.icon, 'sparkles');
	assert.ok(!cardEl.children.some((el) => el.hasClass('ccard-badge')), 'no badge directly on the card');
	assert.equal(cardEl.hasClass('has-link'), false);
	assert.equal((cardEl.listeners.click || []).length, 0, 'inert card has no click handler');
});

test('clicking "+" morphs the card in place: badge swap, has-link, card click opens the note', async () => {
	installDomStubs();
	const app = makeApp({ 'Top/Child.md': 'c' }, ['Top/Plain']);
	const fn = makeFolderNote(app, 'inside');
	fn.initContent = '# {{FOLDER_NAME}}\n';
	const card = new CardItem('Plain', CardStyle.Folder);
	card.setFolderPath('Top/Plain');
	const cardEl = card.getBoxElement(app, '', fn);
	const headEl = cardEl.children[0];
	const btnEl = headEl.children.find((el) => el.hasClass('ccard-create-note'));
	assert.ok(btnEl);
	assert.equal(btnEl.icon, 'sparkles');

	btnEl.dispatchClick();
	await flush();

	// the folder note was created with the expanded template and opened
	const file = app.vault.getAbstractFileByPath('Top/Plain/Plain.md');
	assert.ok(file);
	assert.equal(await app.vault.cachedRead(file), '# Plain\n');
	assert.deepEqual(app.openedLinks.map((l) => l.linktext), ['Top/Plain/Plain.md']);

	// the model now links to the folder note
	assert.equal(card.folderNotePath, 'Top/Plain/Plain.md');
	assert.equal(card.titleLink, 'Top/Plain/Plain.md');
	assert.equal(card.hasLink(), true);

	// the DOM morphed in place: the button became the badge inside the banner
	assert.ok(!headEl.children.some((el) => el.hasClass('ccard-create-note')));
	const badge = headEl.children.find((el) => el.hasClass('ccard-badge'));
	assert.ok(badge);
	assert.ok(badge.hasClass('ccard-folder-note-icon'));
	assert.equal(badge.attrs.title, 'Has folder note');
	assert.equal(badge.icon, 'file-text');

	// the card is now hover-elevated and clickable without a re-render
	assert.ok(cardEl.hasClass('has-link'));
	assert.equal((cardEl.listeners.click || []).length, 1);
	cardEl.dispatchClick();
	await flush();
	assert.equal(app.openedLinks.length, 2);
	assert.equal(app.openedLinks[1].linktext, 'Top/Plain/Plain.md');
});

test('createFolderNote with card/button elements morphs in place even when the note already exists', async () => {
	installDomStubs();
	const app = makeApp({ 'Top/Plain/Plain.md': 'existing content' }, ['Top']);
	const fn = makeFolderNote(app, 'inside');
	fn.initContent = '# {{FOLDER_NAME}}\n';
	const card = new CardItem('Plain', CardStyle.Folder);
	card.setFolderPath('Top/Plain');
	const cardEl = card.getBoxElement(app, '', fn);
	const headEl = cardEl.children[0];
	const btnEl = headEl.children.find((el) => el.hasClass('ccard-create-note'));

	await card.createFolderNote(app, fn, cardEl, btnEl);
	const file = app.vault.getAbstractFileByPath('Top/Plain/Plain.md');
	assert.equal(await app.vault.cachedRead(file), 'existing content', 'existing note is not overwritten');
	assert.equal(card.titleLink, 'Top/Plain/Plain.md');
	assert.equal(card.folderNotePath, 'Top/Plain/Plain.md');
	assert.ok(cardEl.hasClass('has-link'));
	assert.ok(headEl.children.some((el) => el.hasClass('ccard-folder-note-icon')));
	assert.deepEqual(app.openedLinks.map((l) => l.linktext), ['Top/Plain/Plain.md']);

	// a second call does not attach a second click handler
	await card.createFolderNote(app, fn, cardEl, btnEl);
	assert.equal((cardEl.listeners.click || []).length, 1);
});
