
import { App, TAbstractFile, TFile, TFolder, } from "obsidian";
import { CardStyle, CardBlock, CardItem } from './card-item'
import type { FolderNote } from './folder-note';

// ------------------------------------------------------------
// Folder Brief
// ------------------------------------------------------------

export const ATTACHMENT_EXTENSIONS: readonly string[] = [
    // pdf
    'pdf',
    // images
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'ico', 'tiff',
    // data/doc
    'json', 'yaml', 'yml', 'toml', 'xml', 'csv', 'tsv', 'txt',
    // audio/video
    'mp3', 'wav', 'ogg', 'flac', 'm4a', 'mp4', 'mov', 'webm', 'mkv',
    // archives
    'zip', 'tar', 'gz', '7z', 'rar',
] as const;

const ATTACHMENT_EXT_SET = new Set<string>(ATTACHMENT_EXTENSIONS);

export class FolderBrief {
    app: App;
    folderNote?: FolderNote;
    folderPath: string;
    briefMax: number;
    noteOnly: boolean;
    exclude: string[];
    includeNonNoteFiles: boolean;

    constructor(app: App, folderNote?: FolderNote, options?: { includeNonNoteFiles?: boolean }) {
        this.app = app;
        this.folderNote = folderNote;
        this.folderPath = '';
        this.briefMax = 64;
        this.noteOnly = false;
        this.exclude = [];
        this.includeNonNoteFiles = options?.includeNonNoteFiles ?? false;
    }

    // generate folder overview
    async makeBriefCards(folderPath: string, activeNotePath: string) {
        // set note name
        this.folderPath = folderPath;
        const cardBlock = new CardBlock();

        // children from the vault tree: hidden folders such as .obsidian are not part of it
        const children = this.getChildren(folderPath);
        const subFolderList = children.folders;
        const subFileList = children.files;
        const folderPrefix = folderPath == '/' ? '' : folderPath;

        // sub folders
        if (!this.noteOnly) {
            const skipOutside = !this.folderNote || this.folderNote.isOutsideMethod();
            for (let i = 0; i < subFolderList.length; i++) {
                const subFolderPath = subFolderList[i].path;
                // In Outside mode (or without a FolderNote instance), skip folders that have
                // a sibling <folder>.md note so they appear once as that note card.
                const outsideNoteExists = skipOutside &&
                    this.app.vault.getAbstractFileByPath(subFolderPath + '.md') instanceof TFile;
                if (!outsideNoteExists) {
                    const folderCard = await this.makeFolderCard(folderPrefix, subFolderPath);
                    cardBlock.addCard(folderCard);
                }
            }
        }

        // notes and supported non-md files
        for (let i = 0; i < subFileList.length; i++) {
            const subFile = subFileList[i];
            const subFilePath = subFile.path;
            if (subFilePath == activeNotePath) continue; // omit self includeing
            const ext = subFile.extension.toLowerCase();
            if (ext == 'md') {
                const noteCard = await this.makeNoteCard(folderPrefix, subFilePath);
                cardBlock.addCard(noteCard);
            } else if (ext == 'base') {
                const baseCard = await this.makeBaseCard(folderPrefix, subFilePath);
                cardBlock.addCard(baseCard);
            } else if (ext == 'canvas') {
                const canvasCard = await this.makeCanvasCard(folderPrefix, subFilePath);
                cardBlock.addCard(canvasCard);
            } else if (this.includeNonNoteFiles && ATTACHMENT_EXT_SET.has(ext)) {
                const attachmentCard = await this.makeAttachmentCard(folderPrefix, subFilePath);
                cardBlock.addCard(attachmentCard);
            } else {
                continue;
            }
        }

        // return
        return cardBlock;
    }

    isExcluded(item: TAbstractFile): boolean {
        if (!this.exclude || this.exclude.length === 0) return false;
        const basePrefix = (this.folderPath && this.folderPath !== '/') ? this.folderPath + '/' : '';
        const relPath = (basePrefix && item.path.startsWith(basePrefix))
            ? item.path.substring(basePrefix.length)
            : item.path;
        return this.exclude.some((pattern) => {
            if (!pattern) return false;
            if (pattern.includes('/')) {
                return this.matchPattern(relPath, pattern) || this.matchPattern(item.path, pattern);
            }
            return this.matchPattern(item.name, pattern);
        });
    }

    matchPattern(text: string, pattern: string): boolean {
        if (!pattern.includes('*') && !pattern.includes('?')) {
            return text === pattern;
        }
        const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&');
        const regexStr = '^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$';
        return new RegExp(regexStr).test(text);
    }

    // sorted sub folders and files of a folder, "/" is the vault root
    getChildren(folderPath: string) {
        const folder = (folderPath == '/' || folderPath == '') ?
            this.app.vault.getRoot() : this.app.vault.getAbstractFileByPath(folderPath);
        const folders: TFolder[] = [];
        const files: TFile[] = [];
        if (folder instanceof TFolder) {
            for (const child of folder.children) {
                if (this.isExcluded(child)) continue;
                if (child instanceof TFolder) folders.push(child);
                else if (child instanceof TFile) files.push(child);
            }
        }
        const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
        return { folders: folders.sort(byName), files: files.sort(byName) };
    }

    // make folder brief card
    async makeFolderCard(folderPath: string, subFolderPath: string) {
        // title
        const subFolderName = subFolderPath.split('/').pop();
        const card = new CardItem(subFolderName, CardStyle.Folder);
        card.setFolderPath(subFolderPath);

        // link to the folder's note if one exists
        if (this.folderNote) {
            const notePath = this.folderNote.getFolderNotePath(subFolderPath)[0];
            if (notePath && this.app.vault.getAbstractFileByPath(notePath) instanceof TFile) {
                card.setTitleLink(notePath);
                card.setFolderNotePath(notePath);
            }
        }

        // description
        const subChildren = this.getChildren(subFolderPath);
        const noteCount = subChildren.files.filter(f => f.extension == 'md').length;
        const baseCount = subChildren.files.filter(f => f.extension == 'base').length;
        const canvasCount = subChildren.files.filter(f => f.extension == 'canvas').length;
        const fileCount = this.includeNonNoteFiles
            ? subChildren.files.filter(f => ATTACHMENT_EXT_SET.has(f.extension.toLowerCase())).length
            : 0;
        let folderBrief = `Contains ${subChildren.folders.length} folders, ${noteCount} notes`;
        if (baseCount > 0) {
            folderBrief += `, ${baseCount} bases`;
        }
        if (canvasCount > 0) {
            folderBrief += `, ${canvasCount} canvases`;
        }
        if (this.includeNonNoteFiles && fileCount > 0) {
            folderBrief += `, ${fileCount} files`;
        }
        folderBrief += '.';
        card.setAbstract(folderBrief);

        // footnote, use date in the future
        card.setFootnote(subFolderPath.replace(folderPath ? folderPath + '/' : '', ''));
        
        // return
        return card;
    }

    // make attachment brief card
    async makeAttachmentCard(folderPath: string, filePath: string) {
        const file = this.app.vault.getAbstractFileByPath(filePath);
        const ext = (file instanceof TFile ? file.extension : (filePath.split('.').pop() || '')).toLowerCase();
        const style = ext === 'pdf' ? CardStyle.Pdf : CardStyle.File;

        if (!file || !(file instanceof TFile)) {
            const fileName = filePath.split('/').pop() || filePath;
            const dot = fileName.lastIndexOf('.');
            const title = dot > 0 ? fileName.substring(0, dot) : fileName;
            const card = new CardItem(title, style);
            card.setTitleLink(filePath);
            return card;
        }

        const card = new CardItem(file.basename, style);
        card.setTitleLink(filePath);
        card.setAbstract('Attachment file.');

        if (file.stat) {
            const date = new Date(file.stat.mtime);
            card.setFootnote(date.toLocaleString());
        } else {
            card.setFootnote(filePath.replace(folderPath ? folderPath + '/' : '', ''));
        }

        return card;
    }

    // make base brief card
    async makeBaseCard(folderPath: string, filePath: string) {
        const file = this.app.vault.getAbstractFileByPath(filePath);
        if (!file || !(file instanceof TFile)) {
            const fileName = filePath.split('/').pop() || filePath;
            const dot = fileName.lastIndexOf('.');
            const baseTitle = dot > 0 ? fileName.substring(0, dot) : fileName;
            const card = new CardItem(baseTitle, CardStyle.Base);
            card.setTitleLink(filePath);
            return card;
        }

        const card = new CardItem(file.basename, CardStyle.Base);
        card.setTitleLink(filePath);
        card.setAbstract('Obsidian base.');

        if (file.stat) {
            const date = new Date(file.stat.mtime);
            card.setFootnote(date.toLocaleString());
        } else {
            card.setFootnote(filePath.replace(folderPath ? folderPath + '/' : '', ''));
        }

        return card;
    }

    // make canvas brief card
    async makeCanvasCard(folderPath: string, filePath: string) {
        const file = this.app.vault.getAbstractFileByPath(filePath);
        if (!file || !(file instanceof TFile)) {
            const fileName = filePath.split('/').pop() || filePath;
            const dot = fileName.lastIndexOf('.');
            const canvasTitle = dot > 0 ? fileName.substring(0, dot) : fileName;
            const card = new CardItem(canvasTitle, CardStyle.Canvas);
            card.setTitleLink(filePath);
            return card;
        }

        const card = new CardItem(file.basename, CardStyle.Canvas);
        card.setTitleLink(filePath);
        card.setAbstract('Obsidian canvas.');

        if (file.stat) {
            const date = new Date(file.stat.mtime);
            card.setFootnote(date.toLocaleString());
        } else {
            card.setFootnote(filePath.replace(folderPath ? folderPath + '/' : '', ''));
        }

        return card;
    }

    // make note brief card
    async makeNoteCard(folderPath: string, notePath: string) {
        // titile
        const noteName = notePath.split('/').pop();
        const noteTitle = noteName.substring(0, noteName.length - 3);
        const card = new CardItem(noteTitle, CardStyle.Note);
        card.setTitleLink(notePath);

        // read content
        const file = this.app.vault.getAbstractFileByPath(notePath);
        if (file && file instanceof TFile) {
            const contentOrg = await this.app.vault.cachedRead(file);
            // let content = await this.app.vault.adapter.read(notePath);
            // console.log(content);

            // image
            const imageUrl = this.getContentImage(contentOrg, folderPath);
            if (imageUrl.length > 0) {
                card.setHeadImage(imageUrl);
            }
            
            // content?
            let contentBrief = this.getContentBrief(contentOrg);
            if (contentBrief.length > 0) {
                if (contentBrief.length > this.briefMax) {
                    contentBrief = contentBrief.substring(0, this.briefMax);
                    contentBrief += '...';
                }
                card.setAbstract(contentBrief);
            }

            // foot note
            if (file.stat) {
                const date = new Date(file.stat.mtime);
                card.setFootnote(date.toLocaleString());
            }
            else {
                card.setFootnote(notePath.replace(folderPath + '/', ''));
            }
        }

        // return
        return card;
    }

    getContentImage(contentOrg: string, folderPath: string) {
        let imageUrl = '';
        // for patten: ![xxx.png]
        const regexImg = new RegExp('!\\[(.*?)\\]\\((.*?)\\)');
        let match = regexImg.exec(contentOrg);
        if (match != null) {
            imageUrl = match[2];
        }
        else {
            // for patten: ![[xxx.png]]
            const regexImg2 = new RegExp('!\\[\\[(.*?)\\]\\]');
            match = regexImg2.exec(contentOrg);
            if (match != null) imageUrl = match[1];
        }
        // add image url
        if (imageUrl.length > 0) {
            if (!imageUrl.startsWith('http')) {
                let headPath = folderPath;
                let relativePath = false;
                while (imageUrl.startsWith('../')) {
                    imageUrl = imageUrl.substring(3);
                    headPath = headPath.substring(0, headPath.lastIndexOf('/'));
                    relativePath = true;
                }
                if (relativePath) {
                    imageUrl = headPath + '/' + imageUrl;
                }
                imageUrl = imageUrl.replace(/%20/g, ' ')
                // imageUrl = this.app.vault.adapter.getResourcePath(imageUrl);
            }
        }
        return imageUrl;
    }

    getContentBrief(contentOrg: string) {
        // remove some special content
        let content = contentOrg.trim();

        // skip yaml head
        if (content.startsWith('---\r') || content.startsWith('---\n') ) {
            const hPos2 = content.indexOf('---', 4);
            if (hPos2 >= 0 && (content[hPos2-1] == '\n' || (content[hPos2-1] == '\r'))) {
                content = content.substring(hPos2+4).trim();
            }
        }

        content = content
        // Remove YAML code
        // .replace(/^---[\r\n][^(---)]*[\r\n]---[\r\n]/g, '')
        // Remove HTML tags
        .replace(/<[^>]*>/g, '')
        // wiki style links
        .replace(/!\[\[(.*?)\]\]/g, '')
        .replace(/\[\[(.*?)\]\]/g, '$1')
        // Remove images
        .replace(/!\[(.*?)\][[(].*?[\])]/g, '')
        // Remove inline links
        .replace(/\[(.*?)\][[(].*?[\])]/g, '$1')
        // Remove emphasis (repeat the line to remove double emphasis)
        .replace(/([*_]{1,3})(\S.*?\S{0,1})\1/g, '$2')
        // Remove blockquotes
        .replace(/\n(&gt;|>)(.*)/g, '')
        // Remove code blocks
        .replace(/(```[^\s]*\n[\s\S]*?\n```)/g, '')
        // Remove inline code
        .replace(/`(.+?)`/g, '$1')
        .trim()

        // try to get the first paragraph
        let contentBrief = '';
        content = '\n' + content + '\n';
        const regexP1 = /\n([^\n|^#|^>])([^\n]+)\n/g; 
        let match = null;
        if ((match = regexP1.exec(content)) !== null) {
            contentBrief = match[1] + match[2];
        }

        // console.log('contentBrief', contentBrief);
        contentBrief = contentBrief.trim();

        // use section headings
        if (contentBrief.length == 0) {
            const regexHead = /^#{1,6}(?!#)(.*)[\r\n]/mg;
            while ((match = regexHead.exec(content)) !== null) {
                contentBrief += match[1] + ', ';
                if (contentBrief.length > this.briefMax) {
                    break;
                }
            }
            if (contentBrief.endsWith(', ')) {
                contentBrief = contentBrief.substring(0, contentBrief.length-2);
            }
        }

        // return
        return contentBrief;
    }
}
