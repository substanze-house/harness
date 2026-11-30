import React from 'react';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {ChatMessageBubble} from '../src/components/chat/ChatMessageBubble';

test('response keeps semantic paragraphs, headings and ordered lists',()=>{
 const html=renderToStaticMarkup(<ChatMessageBubble content={'## Decisión\n\nPrimer párrafo.\n\nSegundo párrafo.\n\n1. Preparar\n2. Verificar'}/>);
 assert.match(html,/<h2>Decisión<\/h2>/);assert.match(html,/<p>Primer párrafo\.<\/p>/);assert.match(html,/<p>Segundo párrafo\.<\/p>/);assert.match(html,/<ol>/);
});
test('fenced code without language is a code block and preserves the complete source',()=>{
 const code=Array.from({length:24},(_,i)=>`line_${i}`).join('\n');
 const html=renderToStaticMarkup(<ChatMessageBubble content={'```\n'+code+'\n```'}/>);
 assert.match(html,/chat-code-block/);assert.match(html,/Copiar código/);assert.match(html,/Ampliar código/);assert.match(html,/line_23/);assert.doesNotMatch(html,/class="chat-inline-code"/);
});
test('inline code remains inline and raw HTML cannot become executable content',()=>{
 const html=renderToStaticMarkup(<ChatMessageBubble content={'Usa `npm run build`.\n\n<script>alert(1)</script>'}/>);
 assert.match(html,/chat-inline-code/);assert.doesNotMatch(html,/<script>/);
});
test('tables remain readable within their own keyboard accessible scroll region',()=>{
 const html=renderToStaticMarkup(<ChatMessageBubble content={'| Modelo | Uso |\n| --- | --- |\n| Local | Código |'}/>);
 assert.match(html,/role="region"/);assert.match(html,/tabindex="0"/);assert.match(html,/<table>/);assert.match(html,/<th>Modelo<\/th>/);
});
