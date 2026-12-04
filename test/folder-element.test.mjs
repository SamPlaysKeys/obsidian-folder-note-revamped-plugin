import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, makeFolderNote } from './helpers.mjs';

function makeFolderDom(folderPath, folderName) {
	const contentEl = {
		className: 'nav-folder-title-content',
		textContent: folderName,
		getText() { return folderName; },
		parentElement: null,
		closest(sel) {
			if (sel === '.nav-folder-title-content') return contentEl;
			if (sel === '.nav-folder-title') return titleEl;
			return null;
		},
		querySelector() { return null; },
	};
	const iconChildEl = {
		className: 'folder-icon-span',
		textContent: '📁',
		parentElement: contentEl,
		closest(sel) {
			if (sel === '.nav-folder-title-content') return contentEl;
			if (sel === '.nav-folder-title') return titleEl;
			return null;
		},
		querySelector() { return null; },
	};
	const indicatorEl = {
		className: 'nav-folder-collapse-indicator',
		parentElement: null,
		closest(sel) {
			if (sel === '.nav-folder-collapse-indicator') return indicatorEl;
			if (sel === '.nav-folder-title') return titleEl;
			return null;
		},
		querySelector() { return null; },
	};
	const titleEl = {
		className: 'nav-folder-title',
		getAttribute(name) { return name === 'data-path' ? folderPath : null; },
		attributes: {
			getNamedItem(name) {
				return name === 'data-path' ? { textContent: folderPath } : null;
			},
		},
		parentElement: null,
		lastElementChild: contentEl,
		querySelector(sel) {
			if (sel === '.nav-folder-title-content') return contentEl;
			return null;
		},
		closest(sel) {
			if (sel === '.nav-folder-title') return titleEl;
			return null;
		},
	};
	contentEl.parentElement = titleEl;
	indicatorEl.parentElement = titleEl;
	return { titleEl, contentEl, iconChildEl, indicatorEl };
}

test('setByFolderElement: clicking nav-folder-title sets folderPath and returns title element', () => {
	const fn = makeFolderNote(makeApp(), 'inside');
	const { titleEl } = makeFolderDom('Projects/Alpha', 'Alpha');
	const el = fn.setByFolderElement(titleEl);
	assert.equal(fn.folderPath, 'Projects/Alpha');
	assert.equal(el, titleEl);
});

test('setByFolderElement: clicking nav-folder-title-content sets folderPath and returns title element', () => {
	const fn = makeFolderNote(makeApp(), 'inside');
	const { titleEl, contentEl } = makeFolderDom('Projects/Alpha', 'Alpha');
	const el = fn.setByFolderElement(contentEl);
	assert.equal(fn.folderPath, 'Projects/Alpha');
	assert.equal(el, titleEl);
});

test('setByFolderElement: clicking a nested child (e.g. icon) inside title content resolves to title and sets folderPath', () => {
	const fn = makeFolderNote(makeApp(), 'inside');
	const { titleEl, iconChildEl } = makeFolderDom('Projects/Alpha', 'Alpha');
	const el = fn.setByFolderElement(iconChildEl);
	assert.equal(fn.folderPath, 'Projects/Alpha');
	assert.equal(el, titleEl);
});

test('setByFolderElement: clicking the collapse indicator ignores the click and leaves folderPath empty', () => {
	const fn = makeFolderNote(makeApp(), 'inside');
	const { indicatorEl } = makeFolderDom('Projects/Alpha', 'Alpha');
	const el = fn.setByFolderElement(indicatorEl);
	assert.equal(fn.folderPath, '');
	assert.equal(el, indicatorEl);
});

test('setByFolderElement: handles null, undefined, or malformed elements without throwing', () => {
	const fn = makeFolderNote(makeApp(), 'inside');
	assert.doesNotThrow(() => {
		const resNull = fn.setByFolderElement(null);
		assert.equal(resNull, null);
		assert.equal(fn.folderPath, '');

		const resEmpty = fn.setByFolderElement({});
		assert.equal(fn.folderPath, '');

		const resNoPath = fn.setByFolderElement({
			className: 'nav-folder-title',
			closest: () => null,
		});
		assert.equal(fn.folderPath, '');
	});
});

test('hideFolderNote: handles null or elements without parent without throwing', () => {
	const fn = makeFolderNote(makeApp(), 'inside');
	assert.doesNotThrow(() => {
		fn.hideFolderNote(null);
		fn.hideFolderNote({ parentElement: null });
	});
});
