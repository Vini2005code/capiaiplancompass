CREATE TABLE public.consultant_exchanges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 request_id uuid NOT NULL,
 question text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 4000),
 answer text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','complete','failed')),
 error_message text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,request_id)
);
CREATE INDEX consultant_exchanges_owner_history ON public.consultant_exchanges(user_id,created_at DESC,id);
CREATE UNIQUE INDEX consultant_exchanges_one_pending ON public.consultant_exchanges(user_id) WHERE status='pending';
GRANT SELECT,INSERT,UPDATE,DELETE ON public.consultant_exchanges TO authenticated;
GRANT ALL ON public.consultant_exchanges TO service_role;
ALTER TABLE public.consultant_exchanges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Clients own their conversation" ON public.consultant_exchanges FOR ALL TO authenticated USING(user_id=(select auth.uid())) WITH CHECK(user_id=(select auth.uid()));