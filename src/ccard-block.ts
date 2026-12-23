
import { App, MarkdownPostProcessorContext, TFolder} from "obsidian";
import { FolderBrief } from './folder-brief';
import { FolderNote } from './folder-note';
import { CardBlock, CardBlockYaml } from './card-item';
import * as Yaml from 'yaml';

// ------------------------------------------------------------
// ccards processor
// ------------------------------------------------------------

export class ccardProcessor {
    app: App;
    includeNonNoteFiles: boolean;

    constructor(app: App, includeNonNoteFiles = false) {
        this.app = app;
        this.includeNonNoteFiles = includeNonNoteFiles;
    }
    
    async run(source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext, folderNote: FolderNote) {
        // Change cards code to html element
        try {
            const yaml = Yaml.parse(source) as CardBlockYaml | null;
            if (!yaml) return;

            // set default
            if (yaml.type === undefined) yaml.type = 'static';
            if (yaml.style === undefined) yaml.style = 'card';

            // for different types
            if (yaml.type == 'static') {
                const docEl = await this.docElemStatic(yaml, folderNote);
                if (docEl) {
                    el.appendChild(docEl);
                }
            }
            else if (yaml.type == 'folder_brief_live') {
                const docEl = await this.docElemFolderBriefLive(yaml, folderNote, ctx);
                if (docEl) {
                    el.appendChild(docEl);
                }
            }
            else {
                console.warn(`ccard: unknown type "${yaml.type}", expected "static" or "folder_brief_live".`);
            }
        }
        catch (error) {
            console.error('Code Block: ccard', error)
        }
    }

    // static
    async docElemStatic(yaml: CardBlockYaml, folderNote?: FolderNote) {
        if (yaml.items && (yaml.items instanceof Array)) {
            const cardBlock = new CardBlock();
            cardBlock.fromYamlCards(yaml);
            const cardsElem = cardBlock.getDocElement(this.app, folderNote);
            return cardsElem;
        }
        return null;
    }

    // folder_brief_live
    async docElemFolderBriefLive(yaml: CardBlockYaml, folderNote: FolderNote, ctx: MarkdownPostProcessorContext) {
        let folderPath = '';
        // the note that contains the block, not the active note (hover previews, embeds, canvas)
        const notePath = ctx.sourcePath;
        if (yaml.folder != null) {
            if (yaml.folder == '/' || yaml.folder == '') {
                folderPath = '/';
            }
            else if (this.app.vault.getAbstractFileByPath(yaml.folder) instanceof TFolder) {
                folderPath = yaml.folder;
            }
            else {
                console.warn(`ccard (folder_brief_live): folder "${yaml.folder}" not found in the vault.`);
                return null;
            }
        }
        else if (notePath) {
            folderPath = await folderNote.getNoteFolderBriefPath(notePath);
        }
        else {
            console.warn('ccard (folder_brief_live): no "folder" given and the block has no source note.');
            return null;
        }

        if (folderPath.length == 0) {
            console.warn(`ccard (folder_brief_live): could not determine a folder for note "${notePath}".`);
            return null;
        }

        const folderBrief = new FolderBrief(this.app, folderNote);

        // brief options
        folderBrief.includeNonNoteFiles = (yaml.includeNonNoteFiles !== undefined)
            ? yaml.includeNonNoteFiles
            : this.includeNonNoteFiles;
        if (yaml.briefMax) {
            folderBrief.briefMax = yaml.briefMax;
        }
        if (yaml.noteOnly != undefined) {
            folderBrief.noteOnly = yaml.noteOnly;
        }
        if (typeof yaml.exclude === 'string') {
            if (yaml.exclude.length > 0) {
                folderBrief.exclude = [yaml.exclude];
            }
        }
        else if (Array.isArray(yaml.exclude)) {
            folderBrief.exclude = yaml.exclude
                .filter((item) => item != null && String(item).length > 0)
                .map((item) => String(item));
        }

        // cards options
        const briefCards = await folderBrief.makeBriefCards(folderPath, notePath);
        briefCards.fromYamlOptions(yaml);
        
        // generate el
        const ccardElem = briefCards.getDocElement(this.app, folderNote);
        return ccardElem;
    }
}
