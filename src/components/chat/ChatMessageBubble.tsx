import React,{Children,isValidElement,useState,type ReactNode} from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {Prism as SyntaxHighlighter} from 'react-syntax-highlighter';
import {oneDark} from 'react-syntax-highlighter/dist/esm/styles/prism';
import {Check,Copy} from 'lucide-react';

interface Props {content:string;isStreaming?:boolean}
const codeTheme={...oneDark,
 'comment':{color:'#8da4b9',fontStyle:'normal'},'prolog':{color:'#8da4b9'},
 'keyword':{color:'#82b5fa'},'property':{color:'#7dd3fc'},'tag':{color:'#7dd3fc'},
 'function':{color:'#7dd3fc'},'string':{color:'#a3d8d1'},'number':{color:'#b1c5f6'},
 'boolean':{color:'#b1c5f6'},'constant':{color:'#b1c5f6'},'symbol':{color:'#7dd3fc'},
 'deleted':{color:'#82b5fa'},'selector':{color:'#a3d8d1'},'attr-name':{color:'#7dd3fc'},
 'char':{color:'#a3d8d1'},'builtin':{color:'#7dd3fc'},'operator':{color:'#c5d8e9'},
 'punctuation':{color:'#9db2c5'},'class-name':{color:'#7dd3fc'},'attr-value':{color:'#a3d8d1'}
};

/** CommonMark/GFM with a dedicated reading hierarchy and independent code surfaces. */
export function ChatMessageBubble({content,isStreaming}:Props){return <div className="chat-answer" aria-busy={isStreaming||undefined}>
 <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
  pre({children}){const child=Children.toArray(children).find(isValidElement);if(isValidElement<{className?:string;children?:ReactNode}>(child)){const lang=/language-([\w+#.-]+)/.exec(child.props.className||'')?.[1]||'text';return <CodeBlock lang={lang} code={String(child.props.children??'').replace(/\n$/,'')}/>;}return <pre>{children}</pre>},
  code({children}){return <code className="chat-inline-code">{children}</code>},
  a({href,children}){return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>},
  table({children}){return <div className="chat-table-region" role="region" aria-label="Tabla de la respuesta" tabIndex={0}><table>{children}</table></div>},
 }} >{content}</ReactMarkdown>
 {isStreaming&&<span className="ui-caret" aria-hidden="true"/>}
 </div>}

function CodeBlock({code,lang}:{code:string;lang:string}){
 const[copied,setCopied]=useState(false);const[copyError,setCopyError]=useState(false);const[expanded,setExpanded]=useState(false);
 const long=code.split('\n').length>18;
 async function onCopy(){try{await navigator.clipboard.writeText(code);setCopied(true);setCopyError(false);setTimeout(()=>setCopied(false),1800)}catch{setCopyError(true)}}
 return <section className="chat-code-block" aria-label={`Código ${lang}`}><div className="chat-code-header"><span>{lang==='text'?'Código':lang}</span><button type="button" onClick={onCopy} aria-label="Copiar código">{copied?<Check size={14}/>:<Copy size={14}/>}<span>{copied?'Copiado':'Copiar'}</span></button></div>
 <div className="chat-code-viewport" data-expanded={expanded||!long} tabIndex={0} aria-label="Contenido del código"><SyntaxHighlighter language={lang} style={codeTheme} customStyle={{margin:0,background:'transparent',fontSize:'inherit',lineHeight:'inherit',padding:'20px 22px'}} codeTagProps={{style:{fontFamily:'inherit'}}}>{code}</SyntaxHighlighter></div>
 {long&&<button type="button" className="chat-code-expand" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?'Reducir código':'Ampliar código'}<span>{code.split('\n').length} líneas</span></button>}
 {copyError&&<p className="chat-code-feedback" role="status">No se pudo copiar. Puedes seleccionar el código y copiarlo manualmente.</p>}
 </section>
}
