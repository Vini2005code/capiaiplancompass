import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ createClient: vi.fn(), inference: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
vi.mock("@lovable.dev/ai-gateway", () => ({
  streamResponse: mocks.inference,
  GatewayError: class extends Error {},
}));
import { consultantEndpoint } from "@/lib/consultant.server";

function query(result: object) {
  const chain = {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result),
    single: vi.fn().mockResolvedValue(result),
    limit: vi.fn().mockResolvedValue(result),
  };
  chain.select.mockReturnValue(chain);
  chain.eq.mockReturnValue(chain);
  chain.order.mockReturnValue(chain);
  chain.insert.mockReturnValue(chain);
  chain.update.mockReturnValue(chain);
  return chain;
}
function request(
  content = "Como cuidar dos fios?",
  requestId = "00000000-0000-4000-8000-000000000001",
) {
  return new Request("http://localhost:8080/api/consultora", {
    method: "POST",
    headers: {
      Authorization: "Bearer header.payload.signature",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ content, requestId }),
  });
}
const userId = "00000000-0000-4000-8000-000000000002";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_URL", "https://example.invalid");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-publishable");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
function clientWith(...queries: ReturnType<typeof query>[]) {
  const from = vi.fn();
  queries.forEach((value) => from.mockReturnValueOnce(value));
  const client = {
    auth: {
      getClaims: vi.fn().mockResolvedValue({ data: { claims: { sub: userId } }, error: null }),
    },
    from,
  };
  mocks.createClient.mockReturnValue(client);
  return client;
}
describe("Atendimento protegido e sem reenvio automático", () => {
  it("não chama IA sem uma sessão", async () => {
    const response = await consultantEndpoint(
      new Request("http://localhost:8080/api/consultora", { method: "POST" }),
    );
    expect(response.status).toBe(401);
    expect(mocks.inference).not.toHaveBeenCalled();
  });
  it("recusa origem externa antes de acessar dados", async () => {
    const response = await consultantEndpoint(
      new Request("http://localhost:8080/api/consultora", {
        method: "POST",
        headers: { Origin: "https://example.invalid" },
      }),
    );
    expect(response.status).toBe(403);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
  it("não consulta IA nem histórico para mensagem vazia", async () => {
    const client = clientWith();
    const response = await consultantEndpoint(request("   "));
    expect(response.status).toBe(400);
    expect(client.from).not.toHaveBeenCalled();
    expect(mocks.inference).not.toHaveBeenCalled();
  });
  it("reconhece uma mensagem já recebida sem faturar nova resposta", async () => {
    const existing = query({
      data: { id: "saved", status: "complete", answer: "Orientação salva" },
      error: null,
    });
    clientWith(existing);
    const response = await consultantEndpoint(request());
    expect(response.status).toBe(409);
    expect(existing.eq).toHaveBeenCalledWith("user_id", userId);
    expect(mocks.inference).not.toHaveBeenCalled();
  });
  it("não inicia outra geração quando a conta já tem resposta em andamento", async () => {
    clientWith(query({ data: null, error: null }), query({ data: null, error: { code: "23505" } }));
    const response = await consultantEndpoint(request());
    expect(response.status).toBe(409);
    expect(mocks.inference).not.toHaveBeenCalled();
  });
  it("salva falha na conta e não repete a geração por conta própria", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const saved = query({ data: { id: "exchange" }, error: null });
    clientWith(
      query({ data: null, error: null }),
      query({ data: { id: "exchange" }, error: null }),
      query({ data: null, error: null }),
      query({ data: [], error: null }),
      query({ data: [], error: null }),
      saved,
    );
    mocks.inference.mockRejectedValueOnce(new Error("provider unavailable"));
    const response = await consultantEndpoint(request());
    const events = await response.text();
    expect(events).toContain('"type":"error"');
    expect(saved.update).toHaveBeenCalledWith(expect.objectContaining({ status: "failed" }));
    expect(saved.eq).toHaveBeenCalledWith("user_id", userId);
    expect(mocks.inference).toHaveBeenCalledTimes(1);
  });
});

describe("Confirmação e armazenamento da resposta", () => {
  function prepare() {
    const saved = query({ data: { id: "exchange" }, error: null });
    clientWith(
      query({ data: null, error: null }),
      query({ data: { id: "exchange" }, error: null }),
      query({ data: null, error: null }),
      query({ data: [], error: null }),
      query({ data: [], error: null }),
      saved,
    );
    return saved;
  }
  it("só confirma a resposta depois de gravar o texto completo", async () => {
    const saved = prepare();
    mocks.inference.mockResolvedValueOnce({
      async *[Symbol.asyncIterator]() {
        yield { type: "response.output_text.delta", delta: "Cuide dos fios." };
        yield { type: "response.completed" };
      },
    });
    const response = await consultantEndpoint(request());
    const events = await response.text();
    expect(saved.update).toHaveBeenCalledWith({ answer: "Cuide dos fios.", status: "complete" });
    expect(events).toContain('"type":"complete"');
  });
  it("não salva texto parcial como orientação concluída", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const saved = prepare();
    mocks.inference.mockResolvedValueOnce({
      async *[Symbol.asyncIterator]() {
        yield { type: "response.output_text.delta", delta: "Resposta parcial" };
      },
    });
    const response = await consultantEndpoint(request());
    const events = await response.text();
    expect(saved.update).toHaveBeenCalledWith(expect.objectContaining({ status: "failed" }));
    expect(saved.update).not.toHaveBeenCalledWith(expect.objectContaining({ status: "complete" }));
    expect(events).toContain('"preserve":false');
    expect(mocks.inference).toHaveBeenCalledTimes(1);
  });
  it("descarta uma resposta filtrada sem repetir a consulta", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const saved = prepare();
    mocks.inference.mockResolvedValueOnce({
      async *[Symbol.asyncIterator]() {
        yield { type: "response.output_text.delta", delta: "Trecho filtrado" };
        yield {
          type: "response.incomplete",
          response: { incomplete_details: { reason: "content_filter" } },
        };
      },
    });
    const response = await consultantEndpoint(request());
    const events = await response.text();
    expect(saved.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "failed",
        error_message: expect.stringContaining("cuidados cosméticos capilares"),
      }),
    );
    expect(events).toContain('"preserve":false');
    expect(mocks.inference).toHaveBeenCalledTimes(1);
  });
});
