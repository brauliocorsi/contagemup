import { Component, type ReactNode } from 'react';
import { Warehouse3DShell } from './ui/Warehouse3DShell';

interface BoundaryState {
  failed: boolean;
}

/** Keeps a GPU-less or unsupported device on the 2D map instead of a blank tab. */
class SceneBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="flex h-64 items-center justify-center p-8 text-center text-muted-foreground">
          Não foi possível abrir a vista 3D neste dispositivo. Pode continuar no Mapa Visual.
        </div>
      );
    }
    return this.props.children;
  }
}

export default function Warehouse3DView() {
  return (
    <SceneBoundary>
      <Warehouse3DShell />
    </SceneBoundary>
  );
}
