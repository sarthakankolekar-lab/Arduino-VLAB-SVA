import type { PlacedComponent } from '../../types';
import type { MosfetRuntimeState, ResolvedPinSignal } from '../SimulationTypes';

export const LOGIC_MOSFET_VGS_THRESHOLD_V = 2.0;

/**
 * Evaluates an N-channel logic-level MOSFET (IRLZ44N model) in low-side switching configuration:
 * - Gate (G): high-impedance voltage control input; conducts when V_GS >= 2.0V
 * - Source (S): connected to GND (0V)
 * - Drain (D): sinks current from load to GND when conducting; open (high-Z) when OFF
 */
export function evaluateMosfetModel(
  comp: PlacedComponent,
  name: string,
  gateSignal: ResolvedPinSignal | undefined,
  drainSignal: ResolvedPinSignal | undefined,
  sourceSignal: ResolvedPinSignal | undefined,
): MosfetRuntimeState {
  const missingGate = !gateSignal?.isConnected;
  const missingSourceGround = !sourceSignal?.isConnected || !sourceSignal.hasGroundPath;
  const missingDrainLoad = !drainSignal?.isConnected;

  const sourceVolts = sourceSignal?.hasGroundPath ? 0 : sourceSignal?.voltage ?? 0;
  const gateVoltageV =
    gateSignal?.voltage !== null && gateSignal?.voltage !== undefined
      ? gateSignal.voltage
      : null;

  const vgs = gateVoltageV !== null ? gateVoltageV - sourceVolts : 0;
  const isConducting =
    !missingGate &&
    !missingSourceGround &&
    !gateSignal?.isShorted &&
    vgs >= LOGIC_MOSFET_VGS_THRESHOLD_V;

  let statusText = 'OFF (Gate LOW)';
  if (missingGate && missingSourceGround && missingDrainLoad) {
    statusText = 'Not wired (G, D, S open)';
  } else if (missingSourceGround) {
    statusText = 'Source (S) needs GND';
  } else if (missingGate) {
    statusText = 'Gate (G) floating';
  } else if (drainSignal?.isShorted) {
    statusText = 'Drain Shorted (needs load)';
  } else if (isConducting) {
    statusText = missingDrainLoad
      ? `ON (Vg=${gateVoltageV?.toFixed(1)}V · Drain open)`
      : `ON · Conducting (Vg=${gateVoltageV?.toFixed(1)}V)`;
  } else {
    statusText = `OFF (Vg=${(gateVoltageV ?? 0).toFixed(1)}V < ${LOGIC_MOSFET_VGS_THRESHOLD_V.toFixed(1)}V)`;
  }

  return {
    type: 'mosfet',
    componentId: comp.id,
    name,
    gateVoltageV,
    vgsThresholdV: LOGIC_MOSFET_VGS_THRESHOLD_V,
    isConducting,
    missingGate,
    missingSourceGround,
    missingDrainLoad,
    statusText,
  };
}
