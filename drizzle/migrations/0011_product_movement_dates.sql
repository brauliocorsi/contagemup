CREATE OR REPLACE FUNCTION public.product_movement_dates()
RETURNS TABLE(product_id uuid, last_exit timestamptz, last_entry timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT m.product_id,
         max(m.created_at) FILTER (WHERE m.movement_type = 'saida') AS last_exit,
         max(m.created_at) FILTER (WHERE m.movement_type = 'entrada') AS last_entry
  FROM public.stock_movements m
  WHERE m.reversed_at IS NULL
  GROUP BY m.product_id;
$$;

GRANT EXECUTE ON FUNCTION public.product_movement_dates() TO authenticated, service_role;