
import { App, TAbstractFile } from "obsidian";
import { FolderBrief } from './folder-brief';

// ------------------------------------------------------------
// Folder Note
// ------------------------------------------------------------

enum NoteFileMethod {
    Index, Inside, Outside,
}

function addClass(el: Element, cls: string) {
    if (el.classList) {
        el.classList.add(cls);
    } else if (typeof (el as any).addClass === 'function') {
        (el as any).addClass(cls);
    }
}

function removeClass(el: Element, cls: string) {
    if (el.classList) {
        el.classList.remove(cls);
    } else if (typeof (el as any).removeClass === 'function') {
        (el as any).removeClass(cls);
    }
}

function hasClass(el: Element, cls: string): boolean {
    if (el.classList) {
        return el.classList.contains(cls);
    }
    if (typeof (el as any).hasClass === 'function') {
        return (el as any).hasClass(cls);
    }
    return false;
}

export class FolderNote {
    app: App;
    // copy from settings
    method: NoteFileMethod;
    indexBase: string;
    initContent: string;
    hideNoteFile: boolean;
    // local vars
    folderPath: string;
    notePath: string;
    noteBase: string;
    // for rename
    renameQueue: { from: string, to: string }[] = [];
    renameTimer: number | null = null;
    // Inside-mode sync waits so Obsidian can finish its own rename events first. The value is inherited
    // from the original plugin and its necessity is unverified, so it may be shortened later.
    renameDelayMs = 1000;

    constructor(app: App, methodStr: string, indexBase: string) {
        this.app = app;
        this.setMethod(methodStr, indexBase);
        this.emptyPath();
    }

    // set the method
    setMethod(methodStr: string, indexBase: string) {
        if (methodStr == 'index') {
            this.method = NoteFileMethod.Index;
            this.indexBase = indexBase;
        } 
        else if (methodStr == 'inside') { 
            this.method = NoteFileMethod.Inside;
        }
        else if (methodStr == 'outside') { 
            this.method = NoteFileMethod.Outside;
        }
    }

    // clear
    emptyPath() {
        this.folderPath = '';
        this.notePath = '';
        this.noteBase = '';
    }

    // set by folder path
    setByFolderPath(path: string) {
        this.emptyPath();
        const folderPath = path.trim();
        if (folderPath.length == 0) return;

        // set
        this.folderPath = folderPath;
        const notePaths = this.getFolderNotePath(folderPath);
        this.notePath = notePaths[0];
        this.noteBase = notePaths[1];
    }

    // set by note, should ends with .md
    setByNotePath(path: string) {
        this.emptyPath();
        const notePath = path.trim();
        if (notePath.length == 0) return;
        if (!notePath.endsWith('.md')) return;

        // set
        this.notePath = notePath;
        this.noteBase = this.getFileBaseName(notePath);
        this.folderPath = this.getNoteFolderPath(notePath);
    }

    // set by folder element
    setByFolderElement(folderItemEl: Element) {
        let folderPath = '';
        let folderName = '';

        if (!folderItemEl) {
            this.setByFolderPath('');
            return folderItemEl;
        }

        // Ignore clicks on the collapse/expand chevron
        if (typeof folderItemEl.closest === 'function' && folderItemEl.closest('.nav-folder-collapse-indicator')) {
            this.setByFolderPath('');
            return folderItemEl;
        }

        const className = folderItemEl.className ? folderItemEl.className.toString() : '';
        let folderElem: Element | null = null;

        if (typeof folderItemEl.closest === 'function') {
            folderElem = folderItemEl.closest('.nav-folder-title');
        }

        if (!folderElem) {
            if (className.contains('nav-folder-title-content')) {
                folderElem = folderItemEl.parentElement;
            } else if (className.contains('nav-folder-title')) {
                folderElem = folderItemEl;
            } else {
                folderElem = folderItemEl;
            }
        }

        if (folderElem) {
            folderPath = folderElem.getAttribute?.('data-path') ??
                         folderElem.attributes?.getNamedItem('data-path')?.textContent ?? '';

            // Find folder name from .nav-folder-title-content if present
            const contentEl = folderElem.querySelector?.('.nav-folder-title-content');
            if (contentEl) {
                folderName = (contentEl as any).getText?.() ?? contentEl.textContent ?? '';
            } else if (className.contains('nav-folder-title-content')) {
                folderName = (folderItemEl as any).getText?.() ?? folderItemEl.textContent ?? '';
            } else if (folderElem.lastElementChild) {
                folderName = (folderElem.lastElementChild as any).getText?.() ?? folderElem.lastElementChild.textContent ?? '';
            }
        }

        // fix the folder path
        if (folderPath.length > 0 && folderName.length > 0) {
            const slashLast = folderPath.lastIndexOf('/');
            const folderPathLast = folderPath.split('/').pop();
            if (folderPathLast != folderName) {
                folderPath = folderPath.substring(0, slashLast + 1) + folderName;
            }
        }

        // set to mine
        this.setByFolderPath(folderPath);

        // return the element in usage
        return folderElem;
    }

    // get file base name
    getFileBaseName(filePath: string) {
        let baseName = filePath.split('/').pop();
        const dotPos = baseName.lastIndexOf('.');
        if (dotPos > 0) baseName = baseName.substring(0, dotPos);
        return baseName;
    }

    // get folder note path by folder path
    getFolderNotePath(folderPath: string) {
        let notePath = '';
        let noteBaseName = this.indexBase;
        if (this.method == NoteFileMethod.Index) {
            notePath = folderPath + '/' + noteBaseName + '.md';
        }
        else {
            noteBaseName = folderPath.split('/').pop();
            if (this.method == NoteFileMethod.Inside) {
                notePath = folderPath + '/' + noteBaseName + '.md';
            }
            else if  (this.method == NoteFileMethod.Outside) {
                notePath = folderPath + '.md';
            }
        }
        // console.log('notePath: ', notePath);
        return [notePath, noteBaseName];
    }

    // get note folder, make sure it is a note file
    getNoteFolderPath(notePath: string) {
        let folderPath = '';
        if (this.method == NoteFileMethod.Index) {
            folderPath = notePath.substring(0, notePath.lastIndexOf('/'));
        }
        else if (this.method == NoteFileMethod.Inside) {
            folderPath = notePath.substring(0, notePath.lastIndexOf('/'));
        }
        else if (this.method == NoteFileMethod.Outside) {
            folderPath = notePath.substring(0,  notePath.length-3);
        }
        return folderPath;
    }

    // `Foo/Foo.md` or `A/Foo/Foo.md`, but not `Meeting Notes/Notes.md`:
    // the folder name must be a whole path segment
    isInsideFolderNotePath(notePath: string) {
        const noteBaseName = this.getFileBaseName(notePath);
        const suffix = `${noteBaseName}/${noteBaseName}.md`;
        return notePath == suffix || notePath.endsWith('/' + suffix);
    }

    // check if it is folder note name
    async isFolderNotePath(notePath: string) {
        let isFN = false;
        if (!notePath.endsWith('.md')) return false;

        if (this.method == NoteFileMethod.Index) {
            isFN = notePath.endsWith(`/${this.indexBase}.md`);
        }
        else if (this.method == NoteFileMethod.Inside) {
            isFN = this.isInsideFolderNotePath(notePath);
        }
        else if (this.method == NoteFileMethod.Outside) {
            const folderPath = notePath.substring(0, notePath.length-3);
            isFN = await this.app.vault.adapter.exists(folderPath);
        }
        return isFN;
    }

    // check is folder note file?
    async isFolderNote(notePath: string) {
        let isFN = false;
        if (this.method == NoteFileMethod.Index) {
            isFN = notePath.endsWith(`/${this.indexBase}.md`);
        }
        else if (this.method == NoteFileMethod.Inside) {
            isFN = this.isInsideFolderNotePath(notePath);
        }
        else if (this.method == NoteFileMethod.Outside) {
            const folderPath = notePath.substring(0, notePath.length-3);
            isFN = await this.app.vault.adapter.exists(folderPath);
        }
        return isFN;
    }

    // open note file
    async openFolderNote(folderElem: Element, doCreate: boolean) {
        // check note file
        let folderNoteExists = await this.app.vault.adapter.exists(this.notePath);
        if (!folderNoteExists && doCreate) {
            await this.newFolderNote();
            folderNoteExists = true;
        }

        // open the note
        if (folderNoteExists) {
            if (folderElem) this.hideFolderNote(folderElem);
            // show the note
            await this.app.workspace.openLinkText(this.notePath, '', false, { active: true });
        } 
        else if (folderElem && hasClass(folderElem, 'has-folder-note')) {
            removeClass(folderElem, 'has-folder-note');
        }
    }

    // create folder note
    async newFolderNote() {
        const noteInitContent = await this.expandContent(this.initContent);
        await this.app.vault.adapter.write(this.notePath, noteInitContent);
    }

    // rename through the file manager so links to the file are updated;
    // fall back to the adapter when the vault has not indexed the path yet
    async renamePath(oldPath: string, newPath: string) {
        const file = this.app.vault.getAbstractFileByPath(oldPath);
        if (file) {
            await this.app.fileManager.renameFile(file, newPath);
        }
        else {
            await this.app.vault.adapter.rename(oldPath, newPath);
        }
    }

    // create folder by note
    async newNoteFolder() {
        if (this.method == NoteFileMethod.Outside) {
            const folderExists = await this.app.vault.adapter.exists(this.folderPath);
            if (!folderExists) {
                await this.app.vault.adapter.mkdir(this.folderPath);
            }
        }
        else if (this.method == NoteFileMethod.Inside) {
            const folderPath = this.notePath.substring(0, this.notePath.length-3);
            const folderExists = await this.app.vault.adapter.exists(folderPath);
            if (!folderExists) {
                await this.app.vault.adapter.mkdir(folderPath);
                const newNotePath = folderPath + '/' + this.noteBase + '.md';
                await this.renamePath(this.notePath, newNotePath);
                await this.app.workspace.openLinkText(newNotePath, '', false, { active: true });
            }
        }
    }

    // expand content template
    async expandContent(template: string) {
        // keyword: {{FOLDER_NAME}}, {{FOLDER_PATH}}
        // replacer functions, so `$&`, `$$` etc. in a name or brief are not read as replacement patterns
        const folderName = this.folderPath.split('/').pop();
        let content = template
            .replace(/{{FOLDER_NAME}}/g, () => folderName)
            .replace(/{{FOLDER_PATH}}/g, () => this.folderPath)
        // keyword: {{FOLDER_BRIEF}}
        if (content.contains('{{FOLDER_BRIEF}}')) {
            const folderBrief = new FolderBrief(this.app);
            const briefCards = await folderBrief.makeBriefCards(this.folderPath, this.notePath);
            content = content.replace('{{FOLDER_BRIEF}}', () => briefCards.getYamlCode());
        }
        // keyword: {{FOLDER_BRIEF_LIVE}}
        if (content.contains('{{FOLDER_BRIEF_LIVE}}')) {
            const briefLiveCode = '\n```ccard\ntype: folder_brief_live\n```\n';
            content = content.replace('{{FOLDER_BRIEF_LIVE}}', () => briefLiveCode);
        }
        return content;
    }

    // hide folder note
    hideFolderNote(folderElem: Element) {
        if (!folderElem) return;
        // modify the element
        const hideSetting = this.hideNoteFile;
        addClass(folderElem, 'has-folder-note');
        let parentElem = folderElem.parentElement;
        if (!parentElem) return;
        let fileSelector = ':scope > div.nav-folder-children > div.nav-file > div.nav-file-title';
        const isOutsideMethod = (this.method == NoteFileMethod.Outside);
        if (isOutsideMethod) {
            parentElem = parentElem.parentElement;
            if (!parentElem) return;
            fileSelector = ':scope > div.nav-file > div.nav-file-title';
        }
        // match the full path, not the title: titles have no extension, so
        // Projects.base or Projects.pdf would match Projects.md
        const notePath = this.notePath;
        parentElem.querySelectorAll(fileSelector)
            .forEach(function (fileElem) {
                const filePath = fileElem.getAttribute('data-path');
                if (hideSetting && (filePath == notePath)) {
                    addClass(fileElem, 'is-folder-note');
                }
                else if (!isOutsideMethod) {
                    removeClass(fileElem, 'is-folder-note');
                }
                // console.log('isOutsideMethod: ', isOutsideMethod);
            }
        );
    }
    
    // get the file breif path
    async getNoteFolderBriefPath(notePath: string) {
        if (!notePath || notePath.trim().length == 0) return '';
        const isFN = await this.isFolderNote(notePath);
        if (isFN) {
            return this.getNoteFolderPath(notePath);
        }
        // a note at the vault root has no slash: its folder is the root, "/"
        const slashIndex = notePath.lastIndexOf('/');
        if (slashIndex <= 0) return '/';
        return notePath.substring(0, slashIndex);
    }

    // delete a folder 
    async deleteFolder(pathToDel: string) {
        if (this.method == NoteFileMethod.Outside && !pathToDel.endsWith('.md')) {
            // delete a folder
            const myNotePath = pathToDel + '.md';
            const noteExists = await this.app.vault.adapter.exists(myNotePath);
            if (noteExists) {
                await this.app.vault.adapter.trashLocal(myNotePath);
            }
        }
    }

    // sync folder / note name
    async syncName(newPath: TAbstractFile, oldPath: string) {
        if (this.method == NoteFileMethod.Outside) {
            await this.syncNameOutside(newPath, oldPath);
        }
        else if (this.method == NoteFileMethod.Inside) {
            await this.syncNameInside(newPath, oldPath);
        }
    }

    // sync folder / note name for outside
    async syncNameOutside(newPath: TAbstractFile, oldPath: string) {
        if (!oldPath.endsWith('.md')) {
            // changing folder name
            // console.log('changing folder!!!')
            // console.log('oldPath: ', oldPath);
            // console.log('newPath: ', newPath.path);
            const noteExists = await this.app.vault.adapter.exists(oldPath + '.md');
            if (noteExists) {
                const oldNotePaths = this.getFolderNotePath(oldPath);
                const newNotePaths = this.getFolderNotePath(newPath.path);
                if (oldNotePaths[1] != newNotePaths[1]) {
                    await this.renamePath(oldNotePaths[0], newNotePaths[0]);
                }
            }
        }
        else {
            // changeing note name
            const isFN = await this.isFolderNote(oldPath);
            if (isFN) {
                // console.log('oldPath: ', oldPath);
                // console.log('newPath: ', newPath.path);
                const oldFolderPath = this.getNoteFolderPath(oldPath);
                const newFolderPath = this.getNoteFolderPath(newPath.path);
                await this.renamePath(oldFolderPath, newFolderPath);
            }
        }
    }

    //  sync folder / note name for inside case
    async syncNameInside(newPath: TAbstractFile, oldPath: string) {
        if (!oldPath.endsWith('.md')) {
            // changing folder name
            const oldNotePaths = this.getFolderNotePath(oldPath);
            const newNotePaths = this.getFolderNotePath(newPath.path);
            const oldNotePathNew = newPath.path + '/' + oldNotePaths[1] + '.md';
            const noteExists = await this.app.vault.adapter.exists(oldNotePathNew);
            if (noteExists && newNotePaths[0] != oldNotePathNew) {
                this.queueRename(oldNotePathNew, newNotePaths[0]);
            }
        }
        else if (this.parentPath(oldPath) == this.parentPath(newPath.path)) {
            // changing note name. A note that changes folder is not a rename: it is the
            // event Obsidian sends for the notes inside a folder that was moved or renamed.
            const isFN = await this.isFolderNote(oldPath);
            if (isFN) {
                const oldFolderPath = this.getNoteFolderPath(oldPath);
                const noteBase = this.getFileBaseName(newPath.path);
                const folderParent = this.parentPath(oldFolderPath);
                const newFolderPath = folderParent.length > 0 ? folderParent + '/' + noteBase : noteBase;
                if (oldFolderPath != newFolderPath) {
                    this.queueRename(oldFolderPath, newFolderPath);
                }
            }
        }
    }

    parentPath(path: string) {
        return path.substring(0, Math.max(path.lastIndexOf('/'), 0));
    }

    // Renames are done a moment later, after Obsidian has finished its own rename and
    // sent the events for everything inside the folder. All renames queued in that
    // moment are done, one after the other.
    queueRename(from: string, to: string) {
        if (this.renameQueue.some((item) => item.from == from && item.to == to)) return;
        this.renameQueue.push({ from, to });
        if (this.renameTimer === null) {
            this.renameTimer = window.setTimeout(() => { void this.flushRenames(); }, this.renameDelayMs);
        }
    }

    async flushRenames() {
        if (this.renameTimer !== null) {
            window.clearTimeout(this.renameTimer);
            this.renameTimer = null;
        }
        const queue = this.renameQueue;
        this.renameQueue = [];
        for (const { from, to } of queue) {
            try {
                // the folder may have moved again, or the name may be taken since
                const fromExists = await this.app.vault.adapter.exists(from);
                const toExists = await this.app.vault.adapter.exists(to);
                if (fromExists && !toExists) {
                    await this.renamePath(from, to);
                }
            }
            catch (error) {
                console.error(`Folder Note: could not rename ${from} to ${to}`, error);
            }
        }
    }
}
