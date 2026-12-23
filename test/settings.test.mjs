import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, makeApp } from './helpers.mjs';

const { FOLDER_NOTE_DEFAULT_SETTINGS } = load('settings.js');
const { ATTACHMENT_EXTENSIONS } = load('folder-brief.js');
const { ccardProcessor } = load('ccard-block.js');

test('Package C: default settings has includeNonNoteFiles: false', () => {
	assert.equal(FOLDER_NOTE_DEFAULT_SETTINGS.includeNonNoteFiles, false);
});

test('Package C: ATTACHMENT_EXTENSIONS contains all required categories and no md or wildcards', () => {
	assert.ok(Array.isArray(ATTACHMENT_EXTENSIONS));
	assert.ok(ATTACHMENT_EXTENSIONS.includes('pdf'));
	// images
	for (const ext of ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'ico', 'tiff']) {
		assert.ok(ATTACHMENT_EXTENSIONS.includes(ext), `missing image ext: ${ext}`);
	}
	// data/doc
	for (const ext of ['json', 'yaml', 'yml', 'toml', 'xml', 'csv', 'tsv', 'txt']) {
		assert.ok(ATTACHMENT_EXTENSIONS.includes(ext), `missing doc ext: ${ext}`);
	}
	// audio/video
	for (const ext of ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'mp4', 'mov', 'webm', 'mkv']) {
		assert.ok(ATTACHMENT_EXTENSIONS.includes(ext), `missing media ext: ${ext}`);
	}
	// archives
	for (const ext of ['zip', 'tar', 'gz', '7z', 'rar']) {
		assert.ok(ATTACHMENT_EXTENSIONS.includes(ext), `missing archive ext: ${ext}`);
	}
	// must NOT include markdown, bases, canvas, or wildcards
	assert.ok(!ATTACHMENT_EXTENSIONS.includes('md'));
	assert.ok(!ATTACHMENT_EXTENSIONS.includes('base'));
	assert.ok(!ATTACHMENT_EXTENSIONS.includes('canvas'));
	assert.ok(!ATTACHMENT_EXTENSIONS.includes('*'));
});

test('Package C: ccardProcessor threads includeNonNoteFiles to FolderBrief in live mode', async () => {
	const app = makeApp({
		'Folder/Folder.md': 'folder note',
		'Folder/doc.pdf': 'pdf content',
		'Folder/pic.png': 'png content',
	});

	const procOff = new ccardProcessor(app, false);
	assert.equal(procOff.includeNonNoteFiles, false);

	const procOn = new ccardProcessor(app, true);
	assert.equal(procOn.includeNonNoteFiles, true);
});

test('Package C: FolderNote threads includeNonNoteFiles to {{FOLDER_BRIEF}} template expansion', async () => {
	const { FolderNote } = load('folder-note.js');
	const app = makeApp({
		'Folder/Folder.md': 'folder note',
		'Folder/doc.pdf': 'pdf content',
		'Folder/pic.png': 'png content',
	});

	const fnOff = new FolderNote(app, 'inside', 'Folder');
	fnOff.folderPath = 'Folder';
	fnOff.notePath = 'Folder/Folder.md';
	fnOff.includeNonNoteFiles = false;
	const expandedOff = await fnOff.expandContent('{{FOLDER_BRIEF}}');
	assert.ok(!expandedOff.includes('doc'), 'attachment excluded when flag is false');
	assert.ok(!expandedOff.includes('pic'), 'attachment excluded when flag is false');

	const fnOn = new FolderNote(app, 'inside', 'Folder');
	fnOn.folderPath = 'Folder';
	fnOn.notePath = 'Folder/Folder.md';
	fnOn.includeNonNoteFiles = true;
	const expandedOn = await fnOn.expandContent('{{FOLDER_BRIEF}}');
	assert.ok(expandedOn.includes("title: 'doc'"), 'attachment included when flag is true');
	assert.ok(expandedOn.includes("head: 'PDF'"), 'PDF has head: PDF');
	assert.ok(expandedOn.includes("title: 'pic'"), 'image attachment included when flag is true');
	assert.ok(expandedOn.includes("head: 'File'"), 'image attachment has head: File');
});
