
import { App, Keymap, setIcon, } from "obsidian";
import type { FolderNote } from './folder-note';

// ------------------------------------------------------------
// Card block
// ------------------------------------------------------------

export enum CardStyle {
    Folder, Note, Image,
    Base,      // .base  — Obsidian Bases
    Canvas,    // .canvas — JSON Canvas
    Pdf,       // .pdf
    File,      // everything else: images, audio, archives, unknown extensions
}

// One card as written in a ccard block (all keys are optional user input)
export interface CardDict {
    title?: string;
    head?: string;
    image?: string;
    link?: string;
    brief?: string;
    foot?: string;
}

// The options and items of a ccard block as parsed from its YAML source
export interface CardBlockYaml {
    type?: string;
    style?: string;
    col?: number;
    imagePrefix?: string;
    items?: CardDict[];
    folder?: string;
    briefMax?: number;
    noteOnly?: boolean;
    exclude?: string | string[];
}

export class CardBlock {
    style: string;
    col: number;
    cards: CardItem[];
    imagePrefix: string;

    constructor() {
        this.style = 'card';
        this.cards = [];
        this.col = -1;
        this.imagePrefix = '';
    }

    addCard(card: CardItem) {
        this.cards.push(card);
    }

    clear() {
        this.cards = [];
    }

    getCardNum() {
        return this.cards.length;
    }

    getDocElement(app: App, folderNote?: FolderNote) {
        const cardDiv = createDiv();
        if (this.style == 'strip') {
            cardDiv.addClass('strip-card-band');
            for (const card of this.cards) {
                const cardEl = card.getBoxElement(app, this.imagePrefix, folderNote);
                cardEl.addClass('strip-card-view');
                cardDiv.appendChild(cardEl);
            }
        }
        else { // default: this.style == 'card'
            cardDiv.addClass('cute-card-band');
            for (const card of this.cards) {
                const cardEl = card.getBoxElement(app, this.imagePrefix, folderNote);
                cardEl.addClass('cute-card-view');
                cardDiv.appendChild(cardEl);
            }
            if (this.col > 0) {
                cardDiv.setAttr('style' , 
                `grid-template-columns: repeat(${this.col}, 1fr);`);
            }
        }
        return cardDiv;
    }

    getYamlCode() {
        let yamlStr = '';
        const nCard = this.getCardNum();
        if (nCard > 0) {
            yamlStr = '\n```ccard\nitems: [';
            for (const card of this.cards) {
                yamlStr += '\n  {\n'
                yamlStr += card.getYamlCode('    ');
                yamlStr += '  },'
            }
            // get rid of last period
            yamlStr = yamlStr.substring(0, yamlStr.length - 1);
            yamlStr += '\n]\n';
            if (this.col > 0) {
                yamlStr += `col: ${this.col}\n`;
            }
            yamlStr += '```\n';
        }
        return yamlStr;
    }

    fromYamlCards(yaml: CardBlockYaml) {
        // parser options
        this.fromYamlOptions(yaml);

        // parser items
        if (yaml.items) {
            this.clear();
            for (const cardInfo of yaml.items) {
                if (cardInfo && typeof cardInfo === 'object' && 'title' in cardInfo) {
                    const cardItem = new CardItem(String(cardInfo.title ?? ''), CardStyle.Note);
                    cardItem.fromDict(cardInfo);
                    this.addCard(cardItem);
                }
            }
        }

        // return
        return (this.getCardNum() > 0);
    }

    fromYamlOptions(yaml: CardBlockYaml) {
        if (yaml.style) {
            this.style = yaml.style;
        }
        if (yaml.col) {
            this.col = yaml.col;
        }
        if (yaml.imagePrefix) {
            this.imagePrefix = yaml.imagePrefix;
        }
    }
}

export class CardItem {
    cardStyle: CardStyle;
    headText: string;
    headImage: string;
    title: string;
    titleLink: string;
    abstract: string;
    footnote: string;
    // set on folder cards: the folder the card stands for, and its folder
    // note path when that note exists
    folderPath: string;
    folderNotePath: string;

    constructor(title: string, style: CardStyle) {
        this.title = title;
        this.abstract = "No abstract.";
        this.cardStyle = style;
    }

    setHeadText(text: string) {
        this.headText = text;
    }

    setHeadImage(linkUrl: string) {
        this.headImage = linkUrl;
    }

    setTitle(title: string) {
        this.title = title;
    }

    setTitleLink(linkUrl: string) {
        this.titleLink = linkUrl;
    }

    setAbstract(abstract: string) {
        this.abstract = abstract;
    }

    setFootnote(footnote: string) {
        this.footnote = footnote;
    }

    setFolderPath(folderPath: string) {
        this.folderPath = folderPath;
    }

    setFolderNotePath(notePath: string) {
        this.folderNotePath = notePath;
    }

    // a card is clickable when it links somewhere (note cards, and folder
    // cards whose folder note exists)
    hasLink() {
        return !!this.titleLink;
    }

    // whole-card click: open the card's link. Clicks that start on a link
    // inside the card (the title anchor) are left to Obsidian's own link
    // handling, so the note is not opened twice. A text selection on the
    // page wins over navigation, so card text can be selected and copied.
    async openCardLink(evt: MouseEvent, app: App) {
        if (!this.titleLink) return;
        if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
            const selection = window.getSelection();
            if (selection && selection.toString().length > 0) return;
        }
        const target = evt.target as Element | null;
        if (target && typeof target.closest === 'function' && target.closest('a')) return;
        await app.workspace.openLinkText(
            this.titleLink, '',
            Keymap.isModEvent(evt) || evt.button === 1,
            { active: true });
    }

    // "+" button of an inert folder card: create the folder note (with the
    // configured template) if it does not exist yet, then open it. When the
    // card and button elements are passed in, the rendered card is morphed
    // in place into a linked card (the "+" becomes the "has folder note"
    // badge, the card gets hover/click behavior) without waiting for a
    // code-block re-render.
    async createFolderNote(app: App, folderNote?: FolderNote, cardEl?: HTMLElement, btnEl?: HTMLElement) {
        if (!folderNote || !this.folderPath) return;
        folderNote.setByFolderPath(this.folderPath);
        if (!(await app.vault.adapter.exists(folderNote.notePath))) {
            await folderNote.newFolderNote();
        }
        // the card now links to the folder note
        this.setFolderNotePath(folderNote.notePath);
        this.setTitleLink(folderNote.notePath);
        if (btnEl) {
            // morph the "+" button into the "has folder note" badge
            const iconEl = createDiv();
            iconEl.addClasses(['ccard-badge', 'ccard-folder-note-icon']);
            iconEl.setAttr('title', 'Has folder note');
            setIcon(iconEl, 'file-text');
            btnEl.replaceWith(iconEl);
        }
        if (cardEl && !cardEl.hasClass('has-link')) {
            cardEl.addClass('has-link');
            cardEl.addEventListener('click', (evt) => { void this.openCardLink(evt, app); });
        }
        await app.workspace.openLinkText(folderNote.notePath, '', false, { active: true });
    }

    fromDict(dict: CardDict) {
        if (dict.head !== undefined) {
            this.headText = dict.head;
            if (this.headText == 'Folder') {
                this.cardStyle = CardStyle.Folder;
            }
            else if (this.headText == 'Note') {
                this.cardStyle = CardStyle.Note;
            }
            else if (this.headText == 'Base') {
                this.cardStyle = CardStyle.Base;
            }
            else if (this.headText == 'Canvas') {
                this.cardStyle = CardStyle.Canvas;
            }
            else if (this.headText.toLowerCase() == 'pdf') {
                this.cardStyle = CardStyle.Pdf;
            }
            else if (this.headText == 'File') {
                this.cardStyle = CardStyle.File;
            }
        }
        if (dict.image !== undefined) this.headImage = dict.image;
        if (dict.link !== undefined) this.titleLink = dict.link;
        if (dict.brief !== undefined) this.abstract = dict.brief;
        if (dict.foot !== undefined) this.footnote = dict.foot;
    }

    yamlEscapeQuotes(org: string) {
        return org.replace(/'/gi, "''");
    }

    getYamlCode(prefix: string) {
        let yamlStr = '';
        yamlStr += `${prefix}title: '${this.yamlEscapeQuotes(this.title)}'`;
        if (this.titleLink) yamlStr += `,\n${prefix}link: '${this.yamlEscapeQuotes(this.titleLink)}'`;
        if (this.abstract) yamlStr += `,\n${prefix}brief: '${this.yamlEscapeQuotes(this.abstract)}'`;
        if (this.footnote) yamlStr += `,\n${prefix}foot: '${this.yamlEscapeQuotes(this.footnote)}'`;
        if (this.headImage) {
            yamlStr += `,\n${prefix}image: '${this.yamlEscapeQuotes(this.headImage)}'`;
        } 
        else if (this.headText) {
            yamlStr += `,\n${prefix}head: '${this.yamlEscapeQuotes(this.headText)}'`;
        }
        else {
            if (this.cardStyle == CardStyle.Folder) {
                yamlStr += `,\n${prefix}head: 'Folder'`;
            }
            else if (this.cardStyle == CardStyle.Note) {
                yamlStr += `,\n${prefix}head: 'Note'`;
            }
            else if (this.cardStyle == CardStyle.Base) {
                yamlStr += `,\n${prefix}head: 'Base'`;
            }
            else if (this.cardStyle == CardStyle.Canvas) {
                yamlStr += `,\n${prefix}head: 'Canvas'`;
            }
            else if (this.cardStyle == CardStyle.Pdf) {
                yamlStr += `,\n${prefix}head: 'PDF'`;
            }
            else if (this.cardStyle == CardStyle.File) {
                yamlStr += `,\n${prefix}head: 'File'`;
            }
            else {
                yamlStr += `,\n${prefix}head: 'Card'`;
            }
        }
        yamlStr += '\n';
        return yamlStr;
    }

    getBoxElement(app: App, imagePrefix: string, folderNote?: FolderNote) {
        const cardEl = createDiv();
        // whole-card click for cards that link somewhere
        if (this.hasLink()) {
            cardEl.addClass('has-link');
            cardEl.addEventListener('click', (evt) => { void this.openCardLink(evt, app); });
        }
        // Heading
        const headEl = cardEl.appendChild(createDiv());
        if (this.headImage) {
            this.cardStyle = CardStyle.Image;
            if (this.headImage.startsWith("#")) {
                // color
                headEl.addClass('thumb-color');
                headEl.setAttr('style', `background-color: ${this.headImage};`);
            }
            else if (this.headImage.contains("://")) {
                // app local image
                headEl.addClass('thumb');
                headEl.setAttr('style', `background-image: url(${this.headImage});`);
            } else {
                // asset file name?
                let imageUrl = this.headImage;
                if (imagePrefix.length > 0) {
                    // skip explicitly path
                    const urlPathList = imageUrl.split('/').join(' ').replace(/^\s+/, '');
                    const fixPathList = imagePrefix.split('/').join(' ').replace(/^\s+/, '');
                    if (!urlPathList.startsWith(fixPathList)) {
                        imageUrl = imagePrefix + this.headImage;
                    }
                }
                if (!imageUrl.contains('://')) {
                    imageUrl = app.vault.adapter.getResourcePath(imageUrl);
                }
                headEl.addClass('thumb');
                headEl.setAttr('style', `background-image: url(${imageUrl});`);
            }

            if (this.headText) {
                headEl.textContent = this.headText;
            }
        }
        else if (this.cardStyle == CardStyle.Folder) {
            headEl.addClasses(['thumb-color', 'thumb-color-folder']);
            headEl.textContent = 'Folder';
        }
        else if (this.cardStyle == CardStyle.Note) {
            headEl.addClasses(['thumb-color', 'thumb-color-note']);
            headEl.textContent = 'Note';
        }
        else if (this.cardStyle == CardStyle.Base) {
            headEl.addClasses(['thumb-color', 'thumb-color-base']);
            headEl.textContent = this.headText || 'Base';
        }
        else if (this.cardStyle == CardStyle.Canvas) {
            headEl.addClasses(['thumb-color', 'thumb-color-canvas']);
            headEl.textContent = this.headText || 'Canvas';
        }
        else if (this.cardStyle == CardStyle.Pdf) {
            headEl.addClasses(['thumb-color', 'thumb-color-pdf']);
            headEl.textContent = this.headText || 'PDF';
        }
        else if (this.cardStyle == CardStyle.File) {
            headEl.addClasses(['thumb-color', 'thumb-color-file']);
            headEl.textContent = this.headText || 'File';
        }
        // top-right badge on the thumbnail banner (headEl) of folder cards:
        // a note icon when the folder note exists, a "+" button to create it
        // otherwise. Keeping it on the banner means it never overlaps the
        // article text in strip view.
        if (this.cardStyle == CardStyle.Folder && this.folderPath) {
            if (this.folderNotePath) {
                const iconEl = headEl.appendChild(createDiv());
                iconEl.addClasses(['ccard-badge', 'ccard-folder-note-icon']);
                iconEl.setAttr('title', 'Has folder note');
                setIcon(iconEl, 'file-text');
            }
            else if (folderNote) {
                const btnEl = headEl.appendChild(createEl('button'));
                btnEl.addClasses(['ccard-badge', 'ccard-create-note']);
                btnEl.setAttr('title', 'Create folder note');
                btnEl.setAttr('aria-label', 'Create folder note');
                setIcon(btnEl, 'sparkles');
                btnEl.addEventListener('click', (evt) => {
                    // do not let the card itself react to this click
                    evt.stopPropagation();
                    void this.createFolderNote(app, folderNote, cardEl, btnEl);
                });
            }
        }
        // article
        const articleEl = cardEl.appendChild(createEl('article'));
        // Title
        if (this.titleLink) {
            const titleEl = articleEl.appendChild(createEl('a'));
            if (this.titleLink.endsWith('.md')) {
                titleEl.addClass('internal-link');
            }
            titleEl.href = this.titleLink;
            const h1El = createEl('h1');
            h1El.textContent = this.title;
            titleEl.appendChild(h1El);
        }
        else {
            const titleEl = articleEl.appendChild(createEl('h1'));
            titleEl.textContent = this.title;
        }
        // abstract
        const briefEl = articleEl.appendChild(createEl('p'));
        briefEl.textContent = this.abstract;
        // footnote
        if (this.footnote) {
            const footEl = articleEl.appendChild(createSpan());
            footEl.textContent = this.footnote;
        }
        // close
        return cardEl;
    }
}

