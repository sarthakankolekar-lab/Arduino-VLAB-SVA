import type { PlacedComponent } from '../../types';
import type { ButtonRuntimeState, ResolvedPinSignal } from '../SimulationTypes';

export function evaluateButtonModel(
  comp: PlacedComponent,
  displayName: string,
  pressed: boolean,
  pinSignals: Array<ResolvedPinSignal | undefined>,
): ButtonRuntimeState {
  const connectedCount = pinSignals.filter((s) => s?.isConnected).length;
  const connected = connectedCount >= 2;

  return {
    type: 'button',
    componentId: comp.id,
    name: displayName,
    pressed,
    connected,
    statusText: !connected
      ? pressed
        ? 'Pressed · Disconnected'
        : 'Released · Unwired'
      : pressed
        ? 'Pressed (Contacts Closed)'
        : 'Released (Open)',
  };
}
