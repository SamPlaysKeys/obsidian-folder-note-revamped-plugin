import {
    Plugin,
    MarkdownView,
    TAbstractFile
} from 'obsidian';

import { FolderBrief } from './folder-brief';
import { FolderNote } from './folder-note';
import { ccardProcessor } from './ccard-block';

import { 
    FolderNotePluginSettings, 
    FOLDER_NOTE_DEFAULT_SETTINGS, 
    FolderNoteSettingTab 
} from './settings';

// ------------------------------------------------------------
// FolderNotePlugin
// ------------------------------------------------------------

export default class FolderNotePlugin extends Plugin {
    settings: FolderNotePluginSettings;
    folderNote: FolderNote;
    private registeredDocuments = new WeakSet<Document>();

    async onload() {
        // load settings
        await this.loadSettings();
        
        // for ccard rendering
        this.registerMarkdownCodeBlockProcessor('ccard', async (source, el, ctx) => {
            // run processer
            const proc = new ccardProcessor(this.app);
            await proc.run(source, el, ctx, this.folderNote);
        });

        // for rename event
        this.registerEvent(this.app.vault.on('rename', 
            (newPath, oldPath) => this.handleFileRename(newPath, oldPath)));

        // for remove folder
        this.registerEvent(this.app.vault.on('delete', 
            (file) => this.handleFileDelete(file) ));

        // for settings
        this.addSettingTab(new FolderNoteSettingTab(this.app, this));

        // Register click listeners for file explorer in main window and popout windows
        this.registerDocumentListener(typeof document !== 'undefined' ? document : null);
        if (typeof activeDocument !== 'undefined' && activeDocument) {
            this.registerDocumentListener(activeDocument);
        }

        // Register on newly opened popout windows
        this.registerEvent(this.app.workspace.on('window-open', (_win, window) => {
            if (window?.document) {
                this.registerDocumentListener(window.document);
            }
        }));

        // Register on all existing leaves once layout is ready (or immediately if already ready)
        this.app.workspace.onLayoutReady(() => {
            this.registerAllLeafDocuments();
        });

        // Also track active leaf changes in case leaves move between windows
        this.registerEvent(this.app.workspace.on('active-leaf-change', (leaf) => {
            const doc = leaf?.view?.containerEl?.ownerDocument;
            if (doc) {
                this.registerDocumentListener(doc);
            }
        }));

        this.addCommand({
            id: 'insert-folder-brief',
            name: 'Insert Folder Brief',
            callback: async () => {
                const view = this.app.workspace.getActiveViewOfType(MarkdownView);
                if (view) {
                    const editor = view.editor;
                    const activeFile = this.app.workspace.getActiveFile();
                    if (activeFile) {
                        // generate brief
                        const folderBrief = new FolderBrief(this.app);
                        const folderPath = await this.folderNote.getNoteFolderBriefPath(activeFile.path);
                        const briefCards = await folderBrief.makeBriefCards(folderPath, activeFile.path);
                        editor.replaceSelection(briefCards.getYamlCode(), "end");
                    }
                }
            },
            hotkeys: []
        });

        this.addCommand({
            id: 'note-to-folder',
            name: 'Make Current Note to Folder',
            callback: async () => {
                const view = this.app.workspace.getActiveViewOfType(MarkdownView);
                if (view) {
                    const activeFile = this.app.workspace.getActiveFile();
                    if (activeFile) {
                        this.folderNote.setByNotePath(activeFile.path);
                        await this.folderNote.newNoteFolder();
                    }
                }
            },
            hotkeys: []
        });
    }

    updateFolderNote() {
        this.folderNote = new FolderNote(
            this.app, 
            this.settings.folderNoteType, 
            this.settings.folderNoteName);
        this.folderNote.initContent = this.settings.folderNoteStrInit;
        this.folderNote.hideNoteFile = this.settings.folderNoteHide;
    }

    async loadSettings() {
        this.settings = Object.assign({}, FOLDER_NOTE_DEFAULT_SETTINGS, (await this.loadData()) as Partial<FolderNotePluginSettings> | null);
        this.updateFolderNote();
    }

    async saveSettings() {
        await this.saveData(this.settings);
        this.updateFolderNote();
    }

    // keep notefile name to be the folder name
    async handleFileRename(newPath: TAbstractFile, oldPath: string) {
        if (!this.settings.folderNoteAutoRename) return;
        await this.folderNote.syncName(newPath, oldPath);
    }

    // delete folder
    async handleFileDelete(pathToDel: TAbstractFile) {
        if (!this.settings.folderDelete2Note) return;
        await this.folderNote.deleteFolder(pathToDel.path);
    }

    private registerDocumentListener(doc?: Document | null) {
        if (!doc || this.registeredDocuments.has(doc)) return;
        this.registeredDocuments.add(doc);
        this.registerDomEvent(doc, 'click', (evt: MouseEvent) => {
            this.handleExplorerClick(evt);
        });
    }

    private registerAllLeafDocuments() {
        if (typeof this.app.workspace?.iterateAllLeaves === 'function') {
            this.app.workspace.iterateAllLeaves((leaf) => {
                const doc = leaf?.view?.containerEl?.ownerDocument;
                if (doc) {
                    this.registerDocumentListener(doc);
                }
            });
        }
    }

    private handleExplorerClick(evt: MouseEvent) {
        const target = evt.target;
        const elemTarget = target instanceof Element ? target : (target as Node)?.parentElement;
        if (!elemTarget) return;

        const folderElem = this.folderNote.setByFolderElement(elemTarget);

        // open the info note
        if (this.folderNote.folderPath.length > 0) {
            // any key?
            let newKey = false;
            if (this.settings.folderNoteKey == 'ctrl') {
                newKey = (evt.ctrlKey || evt.metaKey);
            }
            else if (this.settings.folderNoteKey == 'alt') {
                newKey = evt.altKey;
            }

            // open it
            void this.folderNote.openFolderNote(folderElem, newKey);
        }
    }
}
