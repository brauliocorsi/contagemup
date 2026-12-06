import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

const INVALIDATION_KEYS = ['warehouse-map-counts', 'warehouse3d-counts', 'warehouse3d-movement-dates'] as const;

/** Keeps the 3D map live: every change to counts refreshes it, with a 60 s fallback. */
export function useCountsRealtime(enabled: boolean): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    const invalidate = () => {
      if (!active) return;
      void Promise.allSettled(INVALIDATION_KEYS.map(key => queryClient.invalidateQueries({ queryKey: [key] })));
    };

    const channel = supabase
      .channel('warehouse3d-counts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'counts' }, invalidate)
      .subscribe();

    const interval = window.setInterval(invalidate, 60000);

    return () => {
      active = false;
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [enabled, queryClient]);
}
