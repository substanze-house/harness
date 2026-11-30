import { useCallback, useEffect, useRef, useState } from 'react';
import { BrandMark, type RobotMood } from '@/components/BrandMark';
import type { ChatMessage } from '@/stores/chat';

/** Busy states come from the current assistant message, never from a timer. */
export function messageRobotMood(message?: Pick<ChatMessage, 'status' | 'content'>): RobotMood {
 if (message?.status === 'error') return 'confused';
 if (message?.status === 'pending' || message?.status === 'streaming') return message.content.trim() ? 'speaking' : 'thinking';
 return 'idle';
}

export function useChatRobotMood(messages: ChatMessage[], conversationId?: string, hasDraft = false): RobotMood {
 const last = messages.at(-1);
 const assistant = last?.role === 'assistant' ? last : undefined;
 const state = messageRobotMood(assistant);
 const previous = useRef({ conversationId, id: assistant?.id, busy: false });
 const [finished, setFinished] = useState(false);
 useEffect(() => {
  const busy = state === 'thinking' || state === 'speaking';
  const completed = previous.current.conversationId === conversationId && previous.current.id === assistant?.id && previous.current.busy && assistant?.status === 'complete';
  previous.current = { conversationId, id: assistant?.id, busy };
  setFinished(completed);
  if (completed) { const timer = window.setTimeout(() => setFinished(false), 2800); return () => window.clearTimeout(timer); }
 }, [conversationId, assistant?.id, assistant?.status, state]);
 return state !== 'idle' ? state : finished ? 'happy' : hasDraft ? 'curious' : 'idle';
}

const labels = {
 es: {idle:'Listo para ayudarte',curious:'Te escucho',thinking:'Pensando…',speaking:'Respondiendo…',happy:'¡Listo!',surprised:'¡Oh!',confused:'Algo no ha salido bien'},
 en: {idle:'Ready to help',curious:'I’m listening',thinking:'Thinking…',speaking:'Responding…',happy:'All done!',surprised:'Oh!',confused:'Something went wrong'},
};

/** One preview shared by the welcome logo and the composer companion. */
export function useRobotPreview(mood: RobotMood, conversationId?: string) {
 const [selection, setSelection] = useState<{ conversationId?: string; mood: RobotMood } | null>(null);
 const busy = mood === 'thinking' || mood === 'speaking';
 const preview = selection?.conversationId === conversationId ? selection?.mood ?? null : null;
 const setPreview = useCallback((value: RobotMood | null) => setSelection(value ? { conversationId, mood: value } : null), [conversationId]);
 useEffect(() => { if (busy) setSelection(null); }, [busy]);
 useEffect(() => { if (selection) { const timer = window.setTimeout(() => setSelection(null), 4500); return () => window.clearTimeout(timer); } }, [selection]);
 return { preview, shown: busy ? mood : preview ?? mood, setPreview };
}

export function ChatRobot({ mood, lang, preview, onPreviewChange: setPreview }: { mood: RobotMood; lang: string; preview: RobotMood | null; onPreviewChange: (mood: RobotMood | null) => void }) {
 const [open, setOpen] = useState(false);
 const locale = lang === 'es' ? 'es' : 'en';
 const busy = mood === 'thinking' || mood === 'speaking';
 useEffect(() => { if (busy) setOpen(false); }, [busy]);
 const shown = busy ? mood : preview ?? mood;
 return <div className="chat-robot-companion" data-preview={!!preview && !busy} onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); setPreview(null); } }}>
  <BrandMark mood={shown} animated width={44} height={38}/>
  <span className="chat-robot-label" role="status">{preview && !busy ? (locale === 'es' ? 'Vista previa · ' : 'Preview · ') : ''}{labels[locale][shown]}</span>
  <div className="chat-robot-gestures">
   <button type="button" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>{locale === 'es' ? 'Gestos' : 'Expressions'}</button>
   {open && <div className="chat-robot-picker" role="group" aria-label={locale === 'es' ? 'Probar gestos del robot' : 'Try robot expressions'}>{(['curious','thinking','speaking','happy','surprised','confused'] as RobotMood[]).map(value => <button type="button" key={value} aria-pressed={preview === value} onClick={() => setPreview(value)}><BrandMark mood={value} width={30} height={25}/><span>{labels[locale][value]}</span></button>)}</div>}
  </div>
 </div>;
}
