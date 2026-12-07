DROP POLICY IF EXISTS "Ver formas de pagamento" ON public.payment_methods;
CREATE POLICY "Ver formas de pagamento" ON public.payment_methods FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = (SELECT auth.uid())));