ALTER TABLE public.location_audit_items DROP CONSTRAINT location_audit_items_product_id_fkey;
ALTER TABLE public.location_audit_items ADD CONSTRAINT location_audit_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;
ALTER TABLE public.reconciliation_items DROP CONSTRAINT reconciliation_items_product_id_fkey;
ALTER TABLE public.reconciliation_items ADD CONSTRAINT reconciliation_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE SET NULL;