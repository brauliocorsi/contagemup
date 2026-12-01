import { useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { MapPin, Package, Forklift, GripVertical, Split } from 'lucide-react';
import type { LocationWithProducts } from '@/hooks/useWarehouseMap';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { PrintMenu } from '@/components/scanner/PrintMenu';
import type { LabelItem } from '@/lib/scanner/labels';
import { useQuery } from '@tanstack/react-query';
import { fetchLastEntryDates } from '@/lib/scanner/entryDates';
interface LabelMeta {
  /** total de colis por produto */
  totals: Record<string, number>;
  /** data da última entrada por produto */
  entryDates: Record<string, string>;
}

/** Uma etiqueta por unidade de cada item existente na localização */
function buildLocationUnitLabels(location: LocationWithProducts, meta?: LabelMeta): LabelItem[] {
  const map: globalThis.Map<string, LabelItem> = new globalThis.Map();
  location.products.forEach((p) => {
    const code = (p.productCode || '').trim();
    if (!code || p.quantity <= 0) return;
    const coli = Math.max(1, p.colisNumber || 1);
    const total = Math.max(meta?.totals[p.productId] || 1, coli);
    const coliCode = `${code}-C${coli}`;
    const existing = map.get(coliCode);
    if (existing) {
      existing.copies = (existing.copies || 1) + p.quantity;
      return;
    }
    map.set(coliCode, {
      code: coliCode,
      title: p.productName,
      subtitle: `Código: ${code}`,
      extra: [`Coli ${coli}/${total}`],
      entryDate: meta?.entryDates[p.productId] ?? null,
      copies: p.quantity,
    });
  });
  return Array.from(map.values());
}


// Deliberately read-only copy: the 2D dialog and drag handlers remain untouched.
export function LocationDetailsDialog({ selectedLocation, locationDialogOpen, setLocationDialogOpen }: { selectedLocation: LocationWithProducts | null; locationDialogOpen: boolean; setLocationDialogOpen: (open: boolean) => void }) {
  // Metadados para as etiquetas da localidade selecionada (total de colis + data de entrada)
  const labelProductIds = useMemo(
    () => Array.from(new Set((selectedLocation?.products || []).map((p) => p.productId))).sort(),
    [selectedLocation]
  );
  const { data: labelMeta } = useQuery<LabelMeta>({
    queryKey: ['location-label-meta', labelProductIds],
    enabled: locationDialogOpen && labelProductIds.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select('id, total_colis')
        .in('id', labelProductIds);
      if (error) throw error;
      const totals: Record<string, number> = {};
      (data || []).forEach((p) => {
        totals[p.id] = Math.max(1, p.total_colis || 1);
      });
      const entryDates = await fetchLastEntryDates(labelProductIds);
      return { totals, entryDates };
    },
  });

  return (
      <Dialog open={locationDialogOpen} onOpenChange={setLocationDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <MapPin className="h-5 w-5" />
              {selectedLocation?.code}
              {selectedLocation && (
                <>
                  {selectedLocation.aisleName ? (
                    <Badge variant="outline">
                      Rua {selectedLocation.aisleName}
                    </Badge>
                  ) : (
                    <Badge variant="outline">Zona livre</Badge>
                  )}
                  {selectedLocation.levelName && (
                    <Badge variant="outline">
                      {selectedLocation.levelName}
                    </Badge>
                  )}
                  {selectedLocation.requiresForklift && (
                    <Badge variant="outline" className="text-warning border-warning bg-warning/10">
                      <Forklift className="h-3 w-3 mr-1" />
                      Empilhador
                    </Badge>
                  )}
                </>
              )}
            </DialogTitle>
          </DialogHeader>

          {selectedLocation && (
            <div className="flex-1 overflow-auto space-y-4">
              {/* Stats */}
              <div className="grid grid-cols-3 gap-3">
                <div className="text-center p-3 rounded-lg bg-muted/50">
                  <p className="text-2xl font-bold">{selectedLocation.totalProducts}</p>
                  <p className="text-xs text-muted-foreground">Produtos</p>
                </div>
                <div className="text-center p-3 rounded-lg bg-accent/10">
                  <p className="text-2xl font-bold text-primary">{selectedLocation.totalColis}</p>
                  <p className="text-xs text-muted-foreground">Entradas</p>
                </div>
                <div className="text-center p-3 rounded-lg bg-muted/50">
                  <p className="text-2xl font-bold text-primary">{selectedLocation.totalQuantity}</p>
                  <p className="text-xs text-muted-foreground">Unidades</p>
                </div>
              </div>

              {/* Impressão de etiquetas unidade a unidade */}
              {selectedLocation.products.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">Etiquetas desta localização</p>
                    <p className="text-xs text-muted-foreground">
                      Uma etiqueta por unidade ({selectedLocation.totalQuantity} etiquetas)
                    </p>
                  </div>
                  <PrintMenu
                    label="Imprimir etiquetas"
                    variant="outline"
                    getItems={() => buildLocationUnitLabels(selectedLocation, labelMeta)}
                  />
                </div>
              )}

              {/* Products list */}
              {selectedLocation.products.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>Localização vazia</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Produtos nesta localização:</p>
                  <ScrollArea className="h-[300px]">
                    <div className="space-y-2 pr-4">
                      {selectedLocation.products.map((product, idx) => (
                        <div
                          key={`${product.countId}-${idx}`}
                          
                          className={cn(
                            "flex items-center justify-between gap-2 p-3 rounded-lg border bg-card",
                            
                            product.isSplitEntry && "border-primary/30 bg-accent/10"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1">
                                <p className="font-medium text-sm">{product.productName}</p>
                                {product.isSplitEntry && (
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger>
                                        <Badge variant="outline" className="h-5 text-xs text-primary border-primary/30 gap-0.5">
                                          <Split className="h-3 w-3" />
                                          Dividido
                                        </Badge>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>Este coli está dividido em múltiplas localizações</p>
                                        <p className="text-muted-foreground">
                                          {product.quantity} de {product.totalQuantityForColi} unidades aqui
                                        </p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {product.productCode} • Coli {product.colisNumber}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge className={cn(
                              product.isSplitEntry 
                                ? "bg-accent/10 text-primary hover:bg-accent/10" 
                                : ""
                            )}>
                              {product.quantity} un
                              {product.isSplitEntry && (
                                <span className="text-primary ml-1">
                                  /{product.totalQuantityForColi}
                                </span>
                              )}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>

                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
  );
}
