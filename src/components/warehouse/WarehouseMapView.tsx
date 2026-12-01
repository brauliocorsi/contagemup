import { lazy, Suspense, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Settings, Map, ClipboardCheck, Box } from 'lucide-react';
import { AislesConfig } from './AislesConfig';
import { LevelsConfig } from './LevelsConfig';
import { LocationsConfig } from './LocationsConfig';
import { InteractiveWarehouseMap } from './InteractiveWarehouseMap';
import { LocationAuditView } from './LocationAuditView';

const Warehouse3DView = lazy(() => import('../warehouse3d/Warehouse3DView'));

interface WarehouseMapViewProps {
  onStartAudit?: (auditId: string) => void;
}

export function WarehouseMapView({ onStartAudit }: WarehouseMapViewProps) {
  const [activeTab, setActiveTab] = useState('map');

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-auto flex flex-wrap justify-start gap-1">
          <TabsTrigger value="map" className="gap-2">
            <Map className="h-4 w-4" />
            Mapa Visual
          </TabsTrigger>
          <TabsTrigger value="3d" className="gap-2">
            <Box className="h-4 w-4" />
            Armazém 3D
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-2">
            <ClipboardCheck className="h-4 w-4" />
            Conferência
          </TabsTrigger>
          <TabsTrigger value="config" className="gap-2">
            <Settings className="h-4 w-4" />
            Configurar
          </TabsTrigger>
        </TabsList>

        <TabsContent value="map" className="mt-4">
          <InteractiveWarehouseMap />
        </TabsContent>

        <TabsContent value="3d" className="mt-4">
          <Suspense fallback={<div className="h-64 flex items-center justify-center text-muted-foreground">A carregar o armazém 3D…</div>}>
            <Warehouse3DView />
          </Suspense>
        </TabsContent>

        <TabsContent value="audit" className="mt-4">
          <LocationAuditView onStartAudit={onStartAudit} />
        </TabsContent>

        <TabsContent value="config" className="space-y-4 mt-4">
          <div className="grid gap-4 md:grid-cols-2">
            <AislesConfig />
            <LevelsConfig />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <LocationsConfig />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
