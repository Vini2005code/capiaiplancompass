import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import type { Database } from "@/integrations/supabase/types";
import { consultantInstructions, consultantSendSchema } from "./consultant";
import { profileSchema } from "./care";

export async function consultantEndpoint(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    return Response.json({ error: "Envio não permitido." }, { status: 403, headers });
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined;
  if (!token || token.split(".").length !== 3)
    return Response.json({ error: "Entre na sua conta para conversar." }, { status: 401, headers });
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key)
    return Response.json(
      { error: "Consultora temporariamente indisponível." },
      { status: 503, headers },
    );
  const client = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const claims = await client.auth.getClaims(token);
  const userId = claims.data?.claims.sub;
  if (claims.error || !userId)
    return Response.json(
      { error: "Sua sessão terminou. Entre novamente." },
      { status: 401, headers },
    );
  const raw = await request.text();
  if (raw.length > 20000)
    return Response.json(
      { error: "Escreva uma mensagem de até 4.000 caracteres." },
      { status: 400, headers },
    );
  let parsed;
  try {
    parsed = consultantSendSchema.safeParse(JSON.parse(raw));
  } catch {
    return Response.json({ error: "Mensagem inválida." }, { status: 400, headers });
  }
  if (!parsed.success)
    return Response.json(
      { error: "Escreva uma mensagem de até 4.000 caracteres." },
      { status: 400, headers },
    );
  const { requestId, content } = parsed.data;
  const existing = await client
    .from("consultant_exchanges")
    .select("id,status,answer")
    .eq("user_id", userId)
    .eq("request_id", requestId)
    .maybeSingle();
  if (existing.error)
    return Response.json(
      { error: "Não foi possível consultar sua conversa." },
      { status: 503, headers },
    );
  if (existing.data)
    return Response.json(
      { error: "Esta mensagem já foi recebida. Atualize a conversa para conferir a resposta." },
      { status: 409, headers },
    );
  const claim = await client
    .from("consultant_exchanges")
    .insert({ user_id: userId, request_id: requestId, question: content })
    .select("id")
    .single();
  if (claim.error)
    return Response.json(
      {
        error:
          claim.error.code === "23505"
            ? "Já existe uma resposta em andamento. Atualize a conversa para acompanhar."
            : "Não foi possível guardar sua pergunta. Nenhuma consulta foi iniciada.",
      },
      { status: 409, headers },
    );
  const exchangeId = claim.data.id;
  const encoder = new TextEncoder();
  let connected = true;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: object) => {
        if (connected) {
          try {
            controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
          } catch {
            connected = false;
          }
        }
      };
      emit({ type: "started", id: exchangeId });
      await generateAnswer(client, userId, exchangeId, content, emit);
      if (connected) controller.close();
    },
    cancel() {
      connected = false;
    },
  });
  return new Response(body, {
    headers: {
      ...headers,
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function generateAnswer(
  client: SupabaseClient<Database>,
  userId: string,
  id: string,
  question: string,
  emit: (event: object) => void,
) {
  let answer = "";
  let filteredStop = false;
  try {
    const [profile, products, history] = await Promise.all([
      client.from("hair_profiles").select("*").eq("user_id", userId).maybeSingle(),
      client
        .from("products")
        .select("name,brand,category,ingredients")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id")
        .limit(100),
      client
        .from("consultant_exchanges")
        .select("question,answer")
        .eq("user_id", userId)
        .eq("status", "complete")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(12),
    ]);
    if (profile.error || products.error || history.error) throw new Error("context_read");
    const parsedProfile = profileSchema.safeParse(profile.data);
    const input = [
      ...history.data.reverse().flatMap((row) => [
        { role: "user" as const, content: row.question },
        { role: "assistant" as const, content: row.answer },
      ]),
      { role: "user" as const, content: question },
    ];
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions:
        consultantInstructions(parsedProfile.success ? parsedProfile.data : null, products.data) +
        "\nUse as últimas 12 trocas e até 100 produtos recentes como contexto. Não alegue lembrar todo o histórico. Prefira uma resposta objetiva, com até 5 passos.",
      input,
      max_output_tokens: 2400,
    });
    let completed = false;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta" || event.type === "response.refusal.delta") {
        answer += event.delta;
        emit({ type: "delta", text: event.delta });
      }
      if (event.type === "response.completed") completed = true;
      if (event.type === "response.incomplete") {
        filteredStop = event.response.incomplete_details?.reason === "content_filter";
        throw new Error("generation_incomplete");
      }
    }
    if (!completed || !answer.trim()) throw new Error("generation_incomplete");
    const saved = await client
      .from("consultant_exchanges")
      .update({ answer, status: "complete" })
      .eq("id", id)
      .eq("user_id", userId)
      .select("id")
      .single();
    if (saved.error) {
      emit({
        type: "error",
        message: "A resposta chegou, mas não foi possível salvá-la. Copie o texto antes de sair.",
        preserve: true,
      });
      return;
    }
    emit({ type: "complete" });
  } catch (error) {
    console.error(
      "consultant failed",
      error instanceof GatewayError
        ? { code: error.code, outcome: error.outcome, ids: error.ids, remote: error.remote }
        : { reason: error instanceof Error ? error.message : "unknown" },
    );
    const filtered =
      filteredStop || (error instanceof GatewayError && error.remote?.code === "content_filter");
    const message = filtered
      ? "Não foi possível responder a esse pedido. Faça uma pergunta sobre cuidados cosméticos capilares."
      : "Não foi possível concluir a resposta. Sua pergunta está salva; não repetimos o envio automaticamente.";
    const saved = await client
      .from("consultant_exchanges")
      .update({ status: "failed", error_message: message })
      .eq("id", id)
      .eq("user_id", userId);
    if (saved.error) console.error("consultant status save failed", saved.error.code);
    emit({ type: "error", message, preserve: false });
  }
}
