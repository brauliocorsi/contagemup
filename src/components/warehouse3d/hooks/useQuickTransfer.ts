import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { mapDatabaseError } from '@/lib/errorMessages';

export interface TransferItem {
  count_id: string;
  quantity: number;
  location: string | null;
}

const INVALIDATION_KEYS = [
  'warehouse-map-counts',
  'warehouse3d-counts',
  'warehouse3d-movement-dates',
  'counts',
  'products',
] as const;

/** Writes a transfer through the existing atomic RPC and refreshes every view that shows stock. */
export function useQuickTransfer(): { transfer(items: TransferItem[], message: string): Promise<boolean>; pending: boolean } {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (variables: { items: TransferItem[]; message: string }) => {
      const { error } = await supabase.rpc('transfer_stock_location', { p_items: variables.items as unknown as never });
      if (error) throw error;
    },
    onSuccess: async (_data, variables) => {
      await Promise.allSettled(INVALIDATION_KEYS.map(key => queryClient.invalidateQueries({ queryKey: [key] })));
      toast.success(variables.message);
    },
    onError: error => {
      toast.error('Erro na transferência: ' + mapDatabaseError(error));
    },
  });

  async function transfer(items: TransferItem[], message: string): Promise<boolean> {
    try {
      await mutation.mutateAsync({ items, message });
      return true;
    } catch {
      return false;
    }
  }

  return { transfer, pending: mutation.isPending };
}
