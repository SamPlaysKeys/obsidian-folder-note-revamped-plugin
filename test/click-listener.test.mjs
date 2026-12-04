import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp, load } from './helpers.mjs';

test('FolderNotePlugin: registers click listeners across main document and popout windows with deduplication', async () => {
	const { default: FolderNotePlugin } = load('main.js');
	const app = makeApp();

	const listeners = [];
	const workspaceEvents = new Map();
	let onLayoutReadyCallback = null;

	app.workspace = {
		on: (name, cb) => {
			if (!workspaceEvents.has(name)) workspaceEvents.set(name, []);
			workspaceEvents.get(name).push(cb);
			return { name, cb };
		},
		onLayoutReady: (cb) => { onLayoutReadyCallback = cb; },
		iterateAllLeaves: (cb) => {
			for (const leaf of leaves) cb(leaf);
		},
	};

	const mainDoc = { name: 'mainDoc' };
	const popoutDoc1 = { name: 'popoutDoc1' };
	const popoutDoc2 = { name: 'popoutDoc2' };
	const leaves = [];

	globalThis.document = mainDoc;
	globalThis.activeDocument = mainDoc;

	const plugin = new FolderNotePlugin(app, { id: 'folder-note-revamped', version: '1.0.10' });
	plugin.registerEvent = () => {};
	plugin.registerDomEvent = (el, type, cb) => {
		listeners.push({ el, type, cb });
	};
	plugin.addSettingTab = () => {};
	plugin.registerMarkdownCodeBlockProcessor = () => {};
	plugin.addCommand = () => {};
	plugin.loadData = async () => ({});
	plugin.saveData = async () => {};

	await plugin.onload();

	// Main document should be registered exactly once
	assert.equal(listeners.filter((l) => l.el === mainDoc && l.type === 'click').length, 1);

	// Simulate popout window opening via 'window-open'
	const windowOpenHandlers = workspaceEvents.get('window-open') ?? [];
	for (const h of windowOpenHandlers) {
		h(null, { document: popoutDoc1 });
	}
	assert.equal(listeners.filter((l) => l.el === popoutDoc1 && l.type === 'click').length, 1);

	// Duplicate window-open on popoutDoc1 should be ignored (deduped by WeakSet)
	for (const h of windowOpenHandlers) {
		h(null, { document: popoutDoc1 });
	}
	assert.equal(listeners.filter((l) => l.el === popoutDoc1 && l.type === 'click').length, 1);

	// Simulate existing leaf in another popout window when layout is ready
	leaves.push({ view: { containerEl: { ownerDocument: popoutDoc2 } } });
	if (onLayoutReadyCallback) onLayoutReadyCallback();
	assert.equal(listeners.filter((l) => l.el === popoutDoc2 && l.type === 'click').length, 1);
});
