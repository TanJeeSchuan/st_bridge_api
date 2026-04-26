import { chromium, Page } from "playwright";


enum Direction {
  Left = "left",
  Right = "right",
}

export class STController {
    page: Page;
    selectedCharacterId: number | null;

    constructor(page: Page) {
        this.page = page;
        this.selectedCharacterId = null;
    }

    async getCharacters() {
        return this.page.evaluate(() => {
            return globalThis.SillyTavern.getContext().characters.map((c, i) => ({
                id: i,
                name: c.name,
                avatar: c.avatar,
                description: c.description,
            }));
        });
    }

    async selectCharacter(id) {
        // set class member to selected character id for state management
        this.selectedCharacterId = id;

        return this.page.evaluate((charId) => {
            return globalThis.SillyTavern.getContext().selectCharacterById(charId);
        }, id);
    }

    async sendMessage(text: string) {
        return this.page.evaluate(async (msg) => {
            const ctx = globalThis.SillyTavern.getContext();
            $('#send_textarea').val(msg);
            await ctx.generate('normal');
            return ctx.chat.at(-1);
        }, text);
    }

    async regenerate() {
        return this.page.evaluate(async () => {
            const ctx = globalThis.SillyTavern.getContext();
            await ctx.generate('regenerate');
            return ctx.chat.at(-1);
        });
        
    }

    async swipe(direction: Direction) {
        return this.page.evaluate(async (dir) => {
            const ctx = globalThis.SillyTavern.getContext();
            if (dir === Direction.Left) await ctx.swipe.left();
            else await ctx.swipe.right();
            return ctx.chat.at(-1);
        }, direction);
    }

    async getChatHistoryForCharacter(characterId?: number) {
        if (characterId !== undefined ) {
            console.log(`Selecting character ${characterId} to get chat history`);
            await this.selectCharacter(characterId);
            return await this.getChatHistory()
        }
        throw new Error("characterId is required to get chat history");
    };

    private async getChatHistory(characterId?: number) {
        if (characterId !== undefined) {
            console.log(`Selecting character ${characterId} to get chat history`);
            await this.selectCharacter(characterId);
        }
        return this.page.evaluate(() => {
            return globalThis.SillyTavern.getContext().chat.map(msg => ({
                role: msg.is_user ? 'user' : 'character',
                name: msg.name,
                content: msg.mes,
                timestamp: msg.send_date,
                reasoning: msg.extra?.reasoning || null,
            }));
        });
    }

    async deleteMessage(index) {
        return this.page.evaluate((idx) => {
            return globalThis.SillyTavern.getContext().deleteMessage(idx);
        }, index);
    }

    async waitForReply(timeout = 30000) {
        return this.page.evaluate(async (t) => {
            const ctx = globalThis.SillyTavern.getContext();
            return new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error('Timeout')), t);
                ctx.eventSource.once(ctx.eventTypes.MESSAGE_RECEIVED, (chatId) => {
                    clearTimeout(timer);
                    resolve(ctx.chat[chatId]);
                });
            });
        }, timeout);
    }
}