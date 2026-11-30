import { uiText as ui } from '@/lib/ui-locale';
import { useWorkspaceUI } from '@/stores/workspace-ui';
import { BrandMark, type RobotMood } from '@/components/BrandMark';
import { ChatRobot, messageRobotMood, useChatRobotMood, useRobotPreview } from '@/components/chat/ChatRobot';
import { useUiLanguage } from '@/lib/use-ui-language';
import { providerMessageForDisplay } from '@/lib/provider-error';
import { ChatControls } from '@/components/chat/ChatControls';
import { runChat } from '@/lib/chat-runtime';
import { ModelPicker } from '@/components/models/ModelPicker';
import { ModelConnectionStatus } from '@/components/models/ModelConnectionStatus';
import { describeSelection } from '@/lib/model-selection';
import { useEffect, useRef, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Send, Square, Paperclip, Mic, Plus, Sparkles, ChevronDown, Image as ImageIcon, Globe, Activity, KeyRound, FileText, Loader2, X, ThumbsUp, ThumbsDown, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { useChat, type ChatMessage } from "@/stores/chat";
import { useSettings } from "@/stores/settings";
import { complete, buildPromptHistory, isNoProviderError } from "@/lib/ai-client";
import { getSystemPrompt, type PromptKey } from "@/lib/prompts";
import { agentPromptBlock } from "@/lib/agent-prompt";
import { appCapabilitiesPrompt } from "@/lib/app-context";
import { memoryPrompt } from "@/lib/session-memory";
import { platform } from "@/lib/platform";
import { useAgents } from "@/stores/agents";
import { useSessionLog } from "@/stores/session-log";
import {
  readAttachment,
  composeMessageContent,
  toMessageAttachments,
  imageDataUrls,
  type PendingAttachment,
} from "@/lib/chat-attachments";
import {
  dictationAvailable,
  DictationRecorder,
  transcribeBlob,
} from "@/lib/speech-to-text";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn, formatDate, uid } from "@/lib/utils";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { ComposerTriggerMenu } from "@/components/chat/ComposerTriggerMenu";
import { maskSecrets } from "@/lib/secret-mask";
import { motion } from "framer-motion";
import { fadeUp } from "@substanze-ui";
import { useT } from "@/lib/i18n";

export function ChatView() {
  useUiLanguage();
  const navigate = useNavigate();
  const { convId } = useParams();
  const {
    conversations,
    activeId,
    setActive,
    createConversation,
    appendMessage,
    updateMessage,
  } = useChat();
  const {
    defaultModel,
    streamingEnabled,
    showTimestamps,
    sendOnEnter,
    lang,
    chatPersona,
    setChatPersona,
    chatDensity,
    chatWidth,
  } = useSettings();
  const t = useT();

  const draftKey = convId ?? activeId ?? 'new';
  const input = useWorkspaceUI(s => s.drafts[draftKey] ?? '');
  const updateDraft = useWorkspaceUI(s => s.setDraft);
  const setInput = useCallback((value: string | ((previous: string) => string)) => updateDraft(draftKey, value), [draftKey, updateDraft]);
  const [isThinking, setIsThinking] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [pending, setPending] = useState<PendingAttachment[]>([]);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<DictationRecorder | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const followResponse = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // resolve current conversation
  useEffect(() => {
    if (convId && convId !== activeId) {
      setActive(convId);
    } else if (!convId && activeId) {
      navigate(`/chat/${activeId}`, { replace: true });
    }
  }, [convId, activeId, setActive, navigate]);

  const current = conversations.find((c) => c.id === activeId) ?? conversations[0];
  const messages = current?.messages ?? [];
  const robotMood = useChatRobotMood(messages, current?.id, !!input.trim());
  const { preview: robotPreview, shown: robotShownMood, setPreview: setRobotPreview } = useRobotPreview(robotMood, current?.id);
  const selectedModel = current?.model ?? defaultModel;
  const agentPresets = useAgents((s) => s.agents);
  const defaultAgentId = useAgents((s) => s.activeId);
  const agentMode = current?.mode === "agent";
  const currentAgent = agentMode
    ? agentPresets.find((a) => a.id === (current?.agentId ?? defaultAgentId)) ?? null
    : null;
  const assistantAuthor = currentAgent?.name ?? describeSelection(selectedModel).provider ?? "Asistente";

  useEffect(() => {
    followResponse.current = true;
    setShowLatest(false);
  }, [current?.id]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const viewport = el.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]") ?? el;
    const onScroll = () => {
      const nearBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 96;
      followResponse.current = nearBottom;
      setShowLatest(!nearBottom);
    };
    viewport.addEventListener('scroll', onScroll, {passive:true});
    return () => viewport.removeEventListener('scroll', onScroll);
  }, [current?.id, messages.length === 0]);

  // Follow new output only while the reader remains near the bottom.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const viewport = el.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]") ?? el;
    if (followResponse.current) viewport.scrollTo({ top: viewport.scrollHeight, behavior: "auto" });
  }, [current?.id, messages.length, messages[messages.length - 1]?.content]);

  const handleSend = useCallback(
    async (textOverride?: string) => {
      const rawText = (textOverride ?? input).trim();
      const okPendings = pending.filter((p) => p.status === "ok");
      const hasReadable = okPendings.length > 0;
      if ((!rawText && !hasReadable) || isThinking) return;
      // Si aún hay archivos leyéndose, espera a que terminen.
      if (pending.some((p) => p.status === "reading")) return;
      followResponse.current = true;
      setShowLatest(false);

      // El texto de los archivos se INYECTA en el mensaje (persiste y llega
      // a cualquier proveedor); las imágenes van como partes vision aparte.
      const textFiles = okPendings.filter((p) => p.kind === "text");
      const content = composeMessageContent(
        rawText,
        textFiles.map((p) => ({ name: p.file.name, text: p.text, truncated: p.truncated }))
      );
      const images = imageDataUrls(okPendings);
      const text = rawText || "(archivos adjuntos)";

      if (!describeSelection(useChat.getState().conversations.find(c => c.id === activeId)?.model ?? defaultModel).concrete) { toast.error(ui("Elige primero el proveedor y un modelo concreto del chat.")); return; }
      let convId = activeId;
      if (!convId) {
        convId = createConversation(defaultModel);
        navigate(`/chat/${convId}`);
        // small delay to let the store update
        await new Promise((r) => setTimeout(r, 0));
      }

      const requestModel = useChat.getState().conversations.find(c => c.id === convId)?.model ?? defaultModel;
      const userMsgId = appendMessage(convId!, {
        role: "user",
        content,
        status: "complete",
        attachments: toMessageAttachments(okPendings),
      });

      // clear input
      setInput("");
      setPending([]);

      // Auto-title from first message
      const conv = useChat.getState().conversations.find((c) => c.id === convId);
      if (conv && (conv.title === "New conversation" || conv.title.startsWith("New "))) {
        useChat.getState().renameConversation(
          convId!,
          text.length > 60 ? text.slice(0, 60) + "…" : text
        );
      }

      // append placeholder assistant message
      const assistantMsgId = appendMessage(convId!, {
        role: "assistant",
        content: "",
        status: streamingEnabled ? "streaming" : "pending",
        model: requestModel,
      });

      setIsThinking(true);

      const abort = new AbortController();
      abortRef.current = abort;
      const persona: PromptKey = chatPersona;

      try {
        // Chat de Work: un solo modelo, foco. La orquestación vive en su sala.
        const fullConv = useChat.getState().conversations.find((c) => c.id === convId)!;
        const agentsState = useAgents.getState();
        const isAgentMode = (fullConv.mode ?? "normal") === "agent";
        const isCreatorMode = (fullConv.mode ?? "normal") === "creator";
        const agent = isAgentMode
          ? agentsState.agents.find((a) => a.id === (fullConv.agentId ?? agentsState.activeId)) ?? null
          : null;
        const selection = describeSelection(requestModel);
        const systemPrompt =
          getSystemPrompt(persona, lang) +
          appCapabilitiesPrompt({
            lang,
            modelLabel: `${selection.provider} · ${selection.modelName}`,
            modelId: requestModel,
            folders: fullConv.folders ?? [],
            permissionMode: fullConv.permissionMode ?? "read-only",
            mode: isCreatorMode ? "creator" : isAgentMode ? "agent" : "normal",
          }) +
          agentPromptBlock(agent);
        const memory = useSessionLog.getState().recent(convId ?? undefined, 5);
        const systemFull = systemPrompt + memoryPrompt(memory, lang);
        const history = buildPromptHistory(fullConv, { systemPrompt: systemFull });

        const result = await runChat({
          model: requestModel,
          reasoningEffort: conv?.reasoningEffort,
          messages: history,
          systemPrompt: systemFull,
          images,
          temperature: 0.3,
          stream: streamingEnabled,
          onDelta: (acc) => {
            updateMessage(convId!, assistantMsgId, { content: acc });
          },
          signal: abort.signal,
        }, { permissionMode:conv?.permissionMode,folders:conv?.folders,collaboration:conv?.collaboration,collaboratorModel:conv?.collaboratorModel,mode:fullConv.mode ?? 'normal',onTasks:tasks=>updateMessage(convId!,assistantMsgId,{collaborationTasks:tasks}) });

        updateMessage(convId!, assistantMsgId, {
          content: result.content,
          status: "complete",
          usage: result.usage,
        });
        useSessionLog.getState().append({
          conversationId: convId!,
          title: fullConv.title ?? "",
          user: rawText,
          assistant: result.content,
        });
        setNeedsSetup(false);
      } catch (err: any) {
        if (err?.name === "AbortError") {
          const final = useChat
            .getState()
            .conversations.find((c) => c.id === convId)
            ?.messages.find((m) => m.id === assistantMsgId);
          updateMessage(convId!, assistantMsgId, {
            status: "complete",
            content: (final?.content ?? "") + "\n\n" + t("chat.stopped"),
          });
        } else if (isNoProviderError(err)) {
          setNeedsSetup(true);
          updateMessage(convId!, assistantMsgId, {
            status: "error",
            error: "NO_PROVIDER",
            content: t("chat.noProvider"),
          });
        } else {
          updateMessage(convId!, assistantMsgId, {
            status: "error",
            error: String(err?.message ?? err),
            content: t("chat.error", { message: String(err?.message ?? err) }),
          });
        }
      } finally {
        setIsThinking(false);
        abortRef.current = null;
      }
    },
    [
      input,
      isThinking,
      activeId,
      defaultModel,
      streamingEnabled,
      pending,
      chatPersona,
      lang,
      appendMessage,
      createConversation,
      navigate,
      updateMessage,
      t,
    ]
  );

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (sendOnEnter && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Adjuntos: se LEEN al soltarlos (texto → contenido, imagen → dataURL).
  const onAttach = (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      const entryId = uid();
      // placeholder para pintar el chip mientras lee
      setPending((prev) => [
        ...prev,
        { id: entryId, file, kind: "text", status: "reading" },
      ]);
      readAttachment(file).then((p) => {
        // conservar el id del placeholder para que el chip se actualice
        setPending((prev) => prev.map((x) => (x.id === entryId ? { ...p, id: entryId } : x)));
      });
    }
  };

  const removePending = (id: string) =>
    setPending((prev) => prev.filter((p) => p.id !== id));

  // Dictado: grabar → Whisper → texto en el input.
  const canDictate = dictationAvailable();
  const onMic = async () => {
    if (recording) {
      setRecording(false);
      const blob = await recorderRef.current?.stop();
      recorderRef.current = null;
      if (!blob) return;
      try {
        const said = await transcribeBlob(blob);
        if (said) setInput((s) => (s ? s + " " : "") + said);
      } catch (e: any) {
        toast.error(String(e?.message ?? e));
      }
      return;
    }
    try {
      const rec = new DictationRecorder();
      await rec.start();
      recorderRef.current = rec;
      setRecording(true);
    } catch (e: any) {
      toast.error(String(e?.message ?? e));
    }
  };

  const suggestions = [
    {
      icon: Globe,
      title: "Build a website",
      prompt:
        "Help me scope a new website. I'll tell you the brief in 2-3 sentences and you turn it into a production spec.",
    },
    {
      icon: Sparkles,
      title: "Brainstorm",
      prompt: "I have a rough idea I want to pressure-test. Can you ask me 5 sharp questions to sharpen it?",
    },
    {
      icon: ImageIcon,
      title: "Image brief",
      prompt: "I'm about to commission a hero image. Help me write a tight creative brief I can hand off.",
    },
  ];

  const empty = messages.length === 0;
  return <div className="depadua-chat" data-empty={empty} data-density={chatDensity} data-width={chatWidth} data-robot-mood={robotMood}>
    {!empty && <ScrollArea className="chat-transcript" ref={scrollRef}><div className="chat-messages"><div className="space-y-8">{messages.map((m,i)=><MessageRow key={m.id} message={m} isLast={i===messages.length-1} showTimestamps={showTimestamps} author={assistantAuthor} robotMood={i===messages.length-1 ? robotMood : 'idle'}/>)}</div></div></ScrollArea>}
    {showLatest && <button className="chat-return-latest" type="button" onClick={() => {followResponse.current=true;setShowLatest(false);const el=scrollRef.current;const viewport=el?.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]')??el;viewport?.scrollTo({top:viewport.scrollHeight,behavior:'auto'});}}>{ui('Ver última respuesta')}</button>}
    {empty && <div className="workbench-empty-stage"><div className="chat-welcome"><span className="chat-welcome-mark"><BrandMark width={120} height={104} mood={robotShownMood} animated/></span><h2>SubstanzeHouse</h2><p className="chat-welcome-badge">Harness Comprehensive</p><p className="chat-welcome-tagline">Never Lost Context</p></div></div>}
    <section className="chat-dock" aria-label={ui("Escribir un mensaje")}>
      <ChatRobot key={current?.id ?? 'new'} mood={robotMood} lang={lang} preview={robotPreview} onPreviewChange={setRobotPreview}/>
            {needsSetup && (
        <div className="chat-setup">
          <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-start gap-3">
            <KeyRound className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-amber-500 mb-0.5">
                {t("chat.noProviderTitle")}
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                {t("chat.noProviderBody")}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => navigate("/settings")}
              >
                {t("welcome.openSettings")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => setNeedsSetup(false)}
              >
                {t("common.dismiss")}
              </Button>
            </div>
          </div>
        </div>
      )}
      <div className="chat-composer-card relative">
        <ComposerTriggerMenu input={input} conversation={current} onReplace={setInput} />
        {pending.length > 0 && (
            <div className="composer-attachments">
              {pending.map((p) => (
                <div
                  key={p.id}
                  className={cn(
                    "flex items-center gap-1.5 text-xs px-2 py-1 rounded-md border",
                    p.status === "error"
                      ? "border-rose-500/40 bg-rose-500/5 text-rose-400"
                      : "bg-muted border-transparent"
                  )}
                  title={p.error ?? (p.kind === "text" ? ui("Texto — se envía con el mensaje") : ui("Imagen — la ven los modelos con visión"))}
                >
                  {p.status === "reading" ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <FileText className="h-3 w-3" />
                  )}
                  <span className="truncate max-w-[180px]">{p.file.name}</span>
                  {p.status === "ok" && p.kind === "text" && p.truncated && (
                    <span className="text-[9px] text-muted-foreground">{ui("truncado")}</span>
                  )}
                  <button
                    onClick={() => removePending(p.id)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

                  <Textarea
                aria-label={ui("Escribir un mensaje")}
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={lang === "es" ? ui("Pregunta, imagina o empieza a crear…") : ui("Ask, imagine, or start creating…")}
              className="chat-draft"
              rows={1}
              disabled={isThinking}
            />
      <ChatControls key={current?.id??'new'} conversation={current} model={selectedModel} running={isThinking} leading={<>            <label className="composer-icon" title={ui("Adjuntar archivos")} aria-label={ui("Adjuntar archivos")}>
              <Paperclip className="h-4 w-4" />
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  onAttach(e.target.files);
                  e.target.value = "";
                }}
              />
            </label></>} actions={<>            {(canDictate || recording) && (
              <button
                type="button"
                onClick={onMic}
                disabled={isThinking}
                title={recording ? t("chat.dictStop") : t("chat.dictStart")}
                className={cn(
                  "h-8 w-8 rounded-lg flex items-center justify-center transition-colors shrink-0",
                  recording
                    ? "bg-rose-500 text-white animate-pulse"
                    : "hover:bg-muted text-muted-foreground"
                )}
              >
                <Mic className="h-4 w-4" />
              </button>
            )}

            {isThinking ? (
              <Button
                onClick={handleStop}
                size="icon"
                variant="destructive"
                aria-label={ui("Detener respuesta")} data-stopping="true" className="composer-send"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </Button>
            ) : (
              <Button
                onClick={() => handleSend()}
                disabled={!input.trim() && pending.every((p) => p.status !== "ok")}
                size="icon"
                variant="default"
                aria-label={ui("Enviar mensaje")} className="composer-send"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            )}</>}/>
      </div>
      {empty && <div className="chat-suggestions">{suggestions.map((suggestion,i)=><button type="button" key={suggestion.title} onClick={()=>{setInput(lang==='es'?['Ayúdame a definir una web a partir de mi idea.','Quiero explorar una idea. Hazme preguntas para concretarla.','Ayúdame a preparar un encargo para crear una imagen.'][i]:suggestion.prompt);inputRef.current?.focus();}}><suggestion.icon/><span>{lang==='es'?['Crear una web','Explorar una idea','Preparar una imagen'][i]:suggestion.title}</span></button>)}</div>}
    </section>
  </div>;
}

export function MessageRow({
  message,
  isLast,
  showTimestamps,
  author,
  robotMood,
}: {
  message: ChatMessage;
  isLast: boolean;
  showTimestamps: boolean;
  author?: string;
  robotMood?: RobotMood;
}) {
  useUiLanguage();
  const t = useT();
  const isUser = message.role === "user";
  const [copiedResponse,setCopiedResponse] = useState(false);
  const copyResponse = async () => { try { await navigator.clipboard.writeText(message.content); setCopiedResponse(true); setTimeout(() => setCopiedResponse(false),1800); } catch { toast.error(ui("No se pudo copiar la respuesta.")); } };
  const updateMessage = useChat((s) => s.updateMessage);
  const activeId = useChat((s) => s.activeId);
  const toggleFeedback = (f: "like" | "dislike") => {
    if (!activeId) return;
    updateMessage(activeId, message.id, { feedback: message.feedback === f ? undefined : f });
  };
  return (
    <motion.div
      data-role={message.role}
      variants={fadeUp}
      initial="hidden"
      animate="show"
      className={cn(
        "chat-message flex gap-3 group",
        isUser ? "flex-row-reverse" : "flex-row"
      )}
    >
      {!isUser ? <BrandMark className="chat-robot-avatar" mood={robotMood ?? messageRobotMood(message)} animated={isLast}/> : <Avatar className="h-7 w-7 shrink-0 mt-1">
        <AvatarFallback
          className={cn(
            "text-xs",
            isUser
              ? "bg-muted text-foreground"
              : "bg-brand-500 text-white"
          )}
        >
          L
        </AvatarFallback>
      </Avatar>}

      <div className={cn("flex-1 min-w-0", isUser && "flex flex-col items-end")}>
        <div data-message-heading className="flex items-center gap-2 mb-1">
          <span className="text-xs font-semibold">{isUser ? t("chat.you") : (author ?? "Wren")}</span>
          {showTimestamps && (
            <span className="text-[10px] text-muted-foreground">
              {formatDate(message.createdAt)}
            </span>
          )}
          {message.status === "streaming" && (
            <span className="flex items-center gap-1 text-[10px] text-brand-500">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500 animate-pulse" />
              {t("chat.thinking")}
            </span>
          )}
          {message.status === "error" && (
            <span className="text-[10px] text-destructive">{t("chat.errorStatus")}</span>
          )}
        </div>

        <div
          data-message-bubble
          className={cn(
            "rounded-2xl px-4 py-2.5 text-sm max-w-[85%]",
            isUser
              ? "bg-brand-500 text-white"
              : "bg-card border border-border"
          )}
        >
          {message.collaborationTasks && message.collaborationTasks.length > 0 && <details className="chat-task-list"><summary>{ui("Actividad de herramientas")} <span>{message.collaborationTasks.length}</span></summary><ul>{message.collaborationTasks.map(task=><li key={task.id}><span>{task.status==='done'?'✓':task.status==='error'?'!':task.status==='running'?'…':'○'} {ui(task.label)}</span><small>{describeSelection(task.model).provider} · {describeSelection(task.model).modelName}</small></li>)}</ul></details>}
          <ChatMessageBubble
            content={providerMessageForDisplay(
              isUser ? maskSecrets(message.content) : message.content,
              message.status
            )}
            isStreaming={message.status === "streaming"}
          />
        </div>

        {!isUser && message.status === "complete" && (
          <div data-message-actions role="group" aria-label={ui("Acciones de la respuesta")} className="flex items-center gap-2 mt-1 text-[10px]" style={{ color: "var(--ui-fg-dim)" }}>
            <button type="button" onClick={copyResponse} aria-label={ui("Copiar respuesta")} className="chat-copy-response">{copiedResponse?<Check size={14}/>:<Copy size={14}/>}<span>{ui(copiedResponse?"Copiado":"Copiar respuesta")}</span></button>
            {message.usage && (
              <>
                <span>↑ {message.usage.prompt ?? 0}</span>
                <span>↓ {message.usage.completion ?? 0}</span>
                {message.usage.total ? <span>· {message.usage.total} tokens</span> : null}
              </>
            )}
            <span className="flex items-center gap-0.5 ml-1">
              <button
                type="button"
                aria-label={ui("Me gusta")}
                title={ui("Me gusta")}
                onClick={() => toggleFeedback("like")}
                className="p-1 rounded hover:bg-white/5"
                style={{ color: message.feedback === "like" ? "var(--ui-accent)" : "inherit" }}
              >
                <ThumbsUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                aria-label={ui("No me gusta")}
                title={ui("No me gusta")}
                onClick={() => toggleFeedback("dislike")}
                className="p-1 rounded hover:bg-white/5"
                style={{ color: message.feedback === "dislike" ? "var(--ui-accent)" : "inherit" }}
              >
                <ThumbsDown className="h-3 w-3" />
              </button>
            </span>
          </div>
        )}

        {/* Adjuntos enviados (metadatos — el contenido viajó en el mensaje) */}
        {isUser && message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {message.attachments.map((a) => (
              <span
                key={a.id}
                className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted/60 border border-border rounded-full px-2 py-0.5 max-w-full"
                title={`${a.name} · ${(a.size / 1024).toFixed(1)} KB`}
              >
                <FileText className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate max-w-[160px]">{a.name}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
