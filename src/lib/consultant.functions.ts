import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const getConsultantHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ page: z.number().int().min(0).max(100000) }).parse(data))
  .handler(async ({ context, data }) => {
    const result = await context.supabase
      .from("consultant_exchanges")
      .select("id,question,answer,status,error_message,created_at", { count: "exact" })
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(data.page * 20, data.page * 20 + 19);
    if (result.error) throw new Error("Não foi possível carregar sua conversa. Tente novamente.");
    return { exchanges: result.data, count: result.count ?? 0 };
  });
