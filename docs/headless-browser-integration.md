# Headless Browser Integration

Drive SillyTavern's full send/generate cycle from an external app using a headless browser. All prompt building (character cards, World Info, chat history with token budgeting, system prompts, extensions) is reused for free.

## Architecture

```
External Chat App
  │  POST /chat { "message": "...", "character_id": "..." }
  ▼
Your Backend (Express)
  │  Puppeteer → page.evaluate()
  ▼
Headless Browser (ST frontend, same instance, logged in)
  │  Sets text → calls Generate() → waits for reply
  │  Returns chat[last].mes
  ▼
Your Backend → Response to External App
```

## The Module Scoping Problem

`script.js` is loaded as `<script type="module" src="script.js">`. In ES modules, all top-level declarations are **module-scoped** — they are NOT added to `window`. So from `page.evaluate()`, these do NOT exist:

```js
Generate('normal');                    // ❌ ReferenceError
sendMessageAsUser('Hello');           // ❌
eventSource.on(...);                  // ❌
selectCharacterById(id);             // ❌
chat                                  // ❌
jQuery(() => { ... });               // ✅ works (loaded as regular <script>)
```

## The Solution: `globalThis.SillyTavern.getContext()`

At `script.js:291-295`, the app sets up a global bridge:

```js
globalThis.SillyTavern = {
    libs,
    getContext,
};
```

`globalThis` **crosses module boundaries**, making `getContext()` accessible anywhere — including `page.evaluate()`.

`getContext()` (`st-context.js:114`) returns an object with live references to all the key state and functions imported from `script.js`.

### What's Available via `getContext()`

```js
const ctx = globalThis.SillyTavern.getContext();
```

| Access | Type | Notes |
|--------|------|-------|
| `ctx.chat` | `Array` | Live chat array (same reference as module-level `chat`) |
| `ctx.generate` | `Function` | `Generate(type, options?)` — full pipeline, returns Promise |
| `ctx.eventSource` | `EventEmitter` | `on()`, `once()`, `emit()`, `makeFirst()`, `makeLast()` |
| `ctx.eventTypes` | `Object` | All event type constants |
| `ctx.selectCharacterById(id)` | `Function` | Loads character card + chat history |
| `ctx.saveReply({...})` | `Function` | Finalizes and stores a reply in `chat[]` |
| `ctx.addOneMessage(msg)` | `Function` | Renders a message in the UI |
| `ctx.streamingProcessor` | `Object|null` | Live streaming state during generation |
| `ctx.chatId` | `string` | Current chat ID |
| `ctx.characterId` | `number|null` | Current character index (`this_chid`) |
| `ctx.characters` | `Array` | All loaded characters |
| `ctx.name1` | `string` | User name |
| `ctx.name2` | `string` | Character name |
| `ctx.mainApi` | `string` | Current API type |
| `ctx.chatCompletionSettings` | `Object` | `oai_settings` reference |

### Not Available (not in getContext)

| Function | Why not needed |
|----------|---------------|
| `sendMessageAsUser(text)` | `Generate()` calls it internally |
| `sendTextareaMessage()` | `Generate()` is the core function |
| `setCharacterId(id)` | `selectCharacterById()` is equivalent |

## Key ST Frontend Functions

All defined in `public/script.js`, accessible via `getContext()`:

| Function | Access | Line | Signature |
|----------|--------|------|-----------|
| `generate` | `ctx.generate` | 4229 | `(type, options?, dryRun?) => Promise<any>` — full pipeline: user message → prompt → API → response. Promise resolves when reply is stored. |
| `saveReply` | `ctx.saveReply` | 6571 | `({type, getMessage, ...})` — stores final reply in `chat[chat.length-1]`, emits `MESSAGE_RECEIVED` |
| `selectCharacterById` | `ctx.selectCharacterById` | 872 | `(id, options?)` — switches active character |
| `addOneMessage` | `ctx.addOneMessage` | — | Renders a message object in the chat UI |

## Key Events

Subscribe/unsubscribe via `ctx.eventSource`:

```js
const ctx = globalThis.SillyTavern.getContext();
ctx.eventSource.on(ctx.eventTypes.MESSAGE_RECEIVED, handler);
ctx.eventSource.once(ctx.eventTypes.GENERATION_ENDED, handler);
ctx.eventSource.removeListener(ctx.eventTypes.MESSAGE_RECEIVED, handler);
```

| Event | Constant | When | Payload |
|-------|----------|------|---------|
| `GENERATION_STARTED` | `ctx.eventTypes.GENERATION_STARTED` | Generation begins | `(type, params, dryRun)` |
| `MESSAGE_SENT` | `ctx.eventTypes.MESSAGE_SENT` | User message added to chat | `(chat_id)` |
| `MESSAGE_RECEIVED` | `ctx.eventTypes.MESSAGE_RECEIVED` | Character reply finalized | `(chat_id, type)` |
| `GENERATION_ENDED` | `ctx.eventTypes.GENERATION_ENDED` | Generation fully complete | — |
| `GENERATION_STOPPED` | `ctx.eventTypes.GENERATION_STOPPED` | Generation aborted | — |
| `CHARACTER_MESSAGE_RENDERED` | `ctx.eventTypes.CHARACTER_MESSAGE_RENDERED` | Reply rendered in UI | `(chat_id, type)` |
| `USER_MESSAGE_RENDERED` | `ctx.eventTypes.USER_MESSAGE_RENDERED` | User message rendered | `(chat_id)` |

## Practical Recipes (inside `page.evaluate()`)

### Send a message and get the reply

```js
const ctx = globalThis.SillyTavern.getContext();

$('#send_textarea').val('Hello!');
await ctx.generate('normal');
return ctx.chat.at(-1).mes;
```

### Select a character first

```js
const ctx = globalThis.SillyTavern.getContext();

await ctx.selectCharacterById(characterId);
$('#send_textarea').val('Tell me about yourself');
await ctx.generate('normal');
return ctx.chat.at(-1).mes;
```

### Subscribe to events

```js
const ctx = globalThis.SillyTavern.getContext();

ctx.eventSource.once(ctx.eventTypes.MESSAGE_RECEIVED, (chatId, type) => {
    console.log(`Reply stored at index ${chatId}, type: ${type}`);
    const reply = ctx.chat[chatId].mes;
});

ctx.eventSource.once(ctx.eventTypes.GENERATION_STARTED, () => {
    console.log('Generation started');
});

$('#send_textarea').val('Hello!');
await ctx.generate('normal');
```

### Monitor streaming progress

```js
const ctx = globalThis.SillyTavern.getContext();

ctx.eventSource.on(ctx.eventTypes.GENERATION_STARTED, () => {
    const interval = setInterval(() => {
        if (ctx.streamingProcessor?.isFinished) {
            clearInterval(interval);
            console.log('Final:', ctx.streamingProcessor.result);
            return;
        }
        console.log('Streaming:', ctx.streamingProcessor?.result);
    }, 500);
});
```

## Controller Class Skeleton

```js
class STController {
    browser = null;
    page = null;

    async launch(url = 'http://localhost:8000') {
        this.browser = await puppeteer.launch({ headless: true });
        this.page = await this.browser.newPage();
        await this.page.goto(url, { waitUntil: 'networkidle0' });
    }

    async selectCharacter(characterId) {
        return this.page.evaluate((id) => {
            return globalThis.SillyTavern.getContext().selectCharacterById(id);
        }, characterId);
    }

    async sendMessage(text) {
        return this.page.evaluate(async (msg) => {
            const ctx = globalThis.SillyTavern.getContext();
            $('#send_textarea').val(msg);
            await ctx.generate('normal');
            return ctx.chat.at(-1).mes;
        }, text);
    }

    async sendMessageWithEvents(text) {
        return this.page.evaluate(async (msg) => {
            const ctx = globalThis.SillyTavern.getContext();

            return new Promise((resolve) => {
                ctx.eventSource.once(ctx.eventTypes.MESSAGE_RECEIVED, (chatId) => {
                    resolve(ctx.chat[chatId].mes);
                });

                $('#send_textarea').val(msg);
                ctx.generate('normal');
            });
        }, text);
    }

    async close() {
        await this.browser?.close();
    }
}
```

## How It Works

```
module (script.js) scope:
  export function Generate() {...}
  export let chat = [];
  globalThis.SillyTavern = {
    getContext,          ← crosses module boundary via globalThis
  };

module (st-context.js) scope:
  import { Generate, chat } from '../script.js';
  export function getContext() {
    return { generate: Generate, chat };
  }

page.evaluate():
  globalThis.SillyTavern.getContext().generate('normal');  ← WORKS
```

## Prerequisites

| Item | Detail |
|------|--------|
| Session | Browser inherits existing ST session cookie |
| Setup | Character, API keys, settings configured via normal UI |
| Throughput | Low — single browser instance reused |
| Persistence | Chat history saved to ST's backend automatically |

## Full Pipeline Flow

```
$('#send_textarea').val('Hello!')
  │
  └─ await ctx.generate('normal')           [script.js:4229]
       │
       ├─ sendMessageAsUser(text)           [script.js:5813]
       │    ├─ chat.push({ is_user: true, mes: text, ... })
       │    ├─ eventSource.emit(MESSAGE_SENT, chat_id)
       │    └─ addOneMessage(message)
       │
       ├─ prepareOpenAIMessages()           [openai.js:1519]
       │    └─ builds full messages[] with WI, character, history, token budget
       │
       ├─ createGenerationParameters()      [openai.js:2644]
       │    └─ wraps messages[] into generate_data with temp/model/params
       │
       ├─ sendOpenAIRequest()               [openai.js:2969]
       │    └─ POSTs to ST backend → LLM API → streaming response
       │
       └─ StreamingProcessor               [script.js:3492]
            └─ onFinishStreaming()
                 ├─ saveReply() or finalizeIntermediaryMessage()
                 │    ├─ Stores reply in chat[chat.length-1]
                 │    └─ eventSource.emit(MESSAGE_RECEIVED, chat_id, type)
                 ├─ saves chat
                 └─ plays sound
```
