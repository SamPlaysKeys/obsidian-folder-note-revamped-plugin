import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, makeApp } from './helpers.mjs';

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
