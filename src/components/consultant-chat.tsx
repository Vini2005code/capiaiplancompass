import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { z } from "zod";
import { ArrowUp, LockKeyhole, RotateCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/capi-symbol.png.asset.json";
import { consultantHistoryQuery } from "@/lib/consultant.queries";
import { consultantSendSchema } from "@/lib/consultant";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "./ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "./ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "./ai-elements/prompt-input";
import { Shimmer } from "./ai-elements/shimmer";

const streamEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), id: z.string() }),
  z.object({ type: z.literal("delta"), text: z.string() }),
  z.object({ type: z.literal("complete") }),
  z.object({ type: z.literal("error"), message: z.string(), preserve: z.boolean() }),
]);
type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  parts: { type: "text"; text: string }[];
};

export function ConsultantGuest() {
  return (
    <section className="care-card consultant-guest">
      <img src={logo.url} alt="Capi.ia" />
      <h2>Uma consultora que escuta você.</h2>
      <p>
        Converse sobre seus fios, aproveite os produtos que você já tem e guarde as orientações na
        sua conta.
      </p>
      <Link className="button" to="/painel" search={{ secao: "consultora", pagina: 1 }}>
        Entrar para conversar
      </Link>
      <small>Orientações cosméticas, sem diagnósticos médicos.</small>
    </section>
  );
}

export function ConsultantChat() {
  const queryClient = useQueryClient();
  const history = useSuspenseInfiniteQuery(consultantHistoryQuery());
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState<{ id?: string; question: string; answer: string } | null>(null);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const rows = history.data.pages
    .flatMap((page) => page.exchanges)
    .slice()
    .reverse();
  const pendingSaved = rows.some((row) => row.status === "pending");
  const messages: ChatMessage[] = rows
    .filter((row) => row.id !== live?.id)
    .flatMap((row) => [
      {
        id: row.id + "-user",
        role: "user" as const,
        parts: [{ type: "text" as const, text: row.question }],
      },
      ...(row.answer
        ? [
            {
              id: row.id + "-assistant",
              role: "assistant" as const,
              parts: [{ type: "text" as const, text: row.answer }],
            },
          ]
        : []),
    ]);
  const mutation = useMutation({
    retry: false,
    mutationFn: async (content: string) => {
      const payload = consultantSendSchema.parse({ content, requestId: crypto.randomUUID() });
      setError("");
      setLive({ question: content, answer: "" });
      setDraft("");
      inputRef.current?.focus();
      const session = await supabase.auth.getSession();
      if (!session.data.session) throw new Error("Entre novamente na sua conta para conversar.");
      const response = await fetch("/api/consultora", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.data.session.access_token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const detail = z.object({ error: z.string() }).safeParse(await response.json());
        throw new Error(
          detail.success ? detail.data.error : "Não foi possível enviar sua mensagem.",
        );
      }
      if (!response.body)
        throw new Error(
          "Não foi possível receber a resposta. Atualize a conversa antes de reenviar.",
        );
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let complete = false;
      let failure = "";
      const consume = (line: string) => {
        if (!line.trim()) return;
        const event = streamEvent.parse(JSON.parse(line));
        if (event.type === "started")
          setLive((value) => (value ? { ...value, id: event.id } : value));
        if (event.type === "delta")
          setLive((value) => (value ? { ...value, answer: value.answer + event.text } : value));
        if (event.type === "complete") complete = true;
        if (event.type === "error") {
          failure = event.message;
          if (!event.preserve) setLive((value) => (value ? { ...value, answer: "" } : value));
        }
      };
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        lines.forEach(consume);
      }
      buffer += decoder.decode();
      consume(buffer);
      if (failure) throw new Error(failure);
      if (!complete)
        throw new Error(
          "A conexão terminou antes da confirmação. Atualize a conversa antes de reenviar.",
        );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["consultant-history"] });
      setLive(null);
      inputRef.current?.focus();
    },
    onError: async (failure, content) => {
      setError(
        failure instanceof Error ? failure.message : "Não foi possível concluir a conversa.",
      );
      setDraft(content);
      await queryClient.invalidateQueries({ queryKey: ["consultant-history"] });
      inputRef.current?.focus();
    },
  });
  const busy = mutation.isPending;
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  const submit = (text: string) => {
    const parsed = consultantSendSchema.safeParse({
      content: text,
      requestId: "00000000-0000-4000-8000-000000000000",
    });
    if (!busy && !pendingSaved && parsed.success) mutation.mutate(parsed.data.content);
  };
  const liveMessages: ChatMessage[] = live
    ? [
        { id: "live-user", role: "user", parts: [{ type: "text", text: live.question }] },
        ...(live.answer
          ? [
              {
                id: "live-assistant",
                role: "assistant" as const,
                parts: [{ type: "text" as const, text: live.answer }],
              },
            ]
          : []),
      ]
    : [];
  return (
    <section className="consultant-chat care-card">
      <header className="consultant-chat-header">
        <img src={logo.url} alt="" />
        <div>
          <h2>Capi.ia</h2>
          <p>Seu perfil e seus produtos, um cuidado só seu.</p>
        </div>
        <span>
          <LockKeyhole size={13} /> Salva na sua conta
        </span>
      </header>
      <Conversation className="consultant-transcript" aria-label="Conversa com a Capi.ia">
        <ConversationContent>
          {history.hasNextPage && (
            <button
              className="text-link mx-auto"
              disabled={history.isFetchingNextPage}
              onClick={() => history.fetchNextPage()}
            >
              {history.isFetchingNextPage ? "Carregando…" : "Ver mensagens anteriores"}
            </button>
          )}
          {messages.length === 0 && !live && (
            <div className="consultant-empty">
              <img src={logo.url} alt="" />
              <h3>Vamos cuidar dos seus fios?</h3>
              <p>
                Conte o que está te preocupando. Vou considerar seu perfil e seus produtos para
                orientar seus próximos cuidados.
              </p>
              <div>
                {[
                  "Como cuidar do ressecamento?",
                  "Como usar os produtos que já tenho?",
                  "Por onde começar minha rotina?",
                ].map((text) => (
                  <button key={text} disabled={busy} onClick={() => submit(text)}>
                    {text}
                  </button>
                ))}
              </div>
            </div>
          )}
          {[...messages, ...liveMessages].map((message) => (
            <Message
              key={message.id}
              from={message.role}
              className="consultant-message"
              data-testid={message.id}
            >
              <small>{message.role === "assistant" ? "Capi.ia" : "Você"}</small>
              <MessageContent>
                {message.parts.map((part, index) =>
                  message.role === "assistant" ? (
                    <MessageResponse key={index}>{part.text}</MessageResponse>
                  ) : (
                    <span key={index}>{part.text}</span>
                  ),
                )}
              </MessageContent>
            </Message>
          ))}
          {busy && (
            <div role="status" data-testid="consultant-sending">
              <Shimmer>
                {live?.answer ? "Finalizando e salvando sua resposta…" : "Preparando seu cuidado…"}
              </Shimmer>
            </div>
          )}
          {!busy &&
            rows
              .filter((row) => row.status === "failed")
              .map((row) => (
                <p key={row.id} className="care-error">
                  {row.error_message}
                </p>
              ))}
          {!busy && pendingSaved && (
            <div className="consultant-pending">
              <p>
                Sua última pergunta foi recebida. Atualize para conferir a resposta; não envie
                novamente.
              </p>
              <button
                className="text-link"
                onClick={() => queryClient.invalidateQueries({ queryKey: ["consultant-history"] })}
              >
                <RotateCw size={14} /> Atualizar conversa
              </button>
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton aria-label="Ir para a última mensagem" />
      </Conversation>
      {error && (
        <p className="care-error" role="alert">
          {error}
        </p>
      )}
      <PromptInput
        onSubmit={({ text }) => submit(text)}
        className="consultant-composer"
        maxFiles={0}
      >
        <PromptInputTextarea
          ref={inputRef}
          aria-label="Mensagem para a Capi.ia"
          placeholder="O que seus fios precisam hoje?"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={4000}
        />
        <PromptInputFooter>
          <span>{draft.length}/4.000 · Shift + Enter para nova linha</span>
          <PromptInputSubmit
            aria-label="Enviar mensagem"
            status={busy ? "submitted" : "ready"}
            disabled={busy || pendingSaved || !draft.trim()}
          >
            <ArrowUp size={18} />
          </PromptInputSubmit>
        </PromptInputFooter>
      </PromptInput>
      <p className="consultant-disclaimer">
        Orientações cosméticas, sem diagnósticos ou resultados garantidos. O histórico fica na sua
        conta; as respostas consideram as últimas 12 trocas.
      </p>
    </section>
  );
}
