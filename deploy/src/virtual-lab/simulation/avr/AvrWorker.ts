import { AvrRunner } from './AvrRunner';
import type { AvrWorkerCommand, AvrWorkerEvent } from './AvrWorkerTypes';
import { IntelHexError } from './IntelHexLoader';

const DEFAULT_BATCH_CYCLES = 200_000; // 12.5 ms simulated UNO time per yielding batch
const MAX_BATCH_WALL_MS = 12;

const runner = new AvrRunner();
let batchTimer: ReturnType<typeof setTimeout> | null = null;
let batchCycles = DEFAULT_BATCH_CYCLES;
let lastSnapshotWallMs = 0;

function post(event: AvrWorkerEvent): void {
  self.postMessage(event);
}

function clearLoop(): void {
  if (batchTimer !== null) {
    clearTimeout(batchTimer);
    batchTimer = null;
  }
}

function scheduleNextBatch(): void {
  clearLoop();
  if (runner.getStatus() !== 'running') return;

  batchTimer = setTimeout(() => {
    batchTimer = null;
    if (runner.getStatus() !== 'running') return;

    const result = runner.runCycles(batchCycles, MAX_BATCH_WALL_MS);
    if (result.error) {
      post({
        type: 'ERROR',
        message: result.error,
        code: 'AVR_RUNTIME_ERROR',
        snapshot: runner.getSnapshot(),
      });
      return;
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastSnapshotWallMs >= 25) {
      lastSnapshotWallMs = now;
      post({ type: 'SNAPSHOT', snapshot: runner.getSnapshot() });
    }

    if (runner.getStatus() === 'running') {
      scheduleNextBatch();
    }
  }, 0);
}

self.onmessage = (event: MessageEvent<AvrWorkerCommand>) => {
  const cmd = event.data;
  if (!cmd || typeof cmd !== 'object') return;
  const activeRequestId = cmd.type === 'LOAD' ? cmd.requestId : undefined;

  try {
    if (
      'epoch' in cmd &&
      cmd.epoch !== undefined &&
      cmd.type !== 'LOAD' &&
      cmd.type !== 'UNLOAD' &&
      cmd.type !== 'RESET'
    ) {
      if (cmd.epoch < runner.getEpoch()) {
        return;
      }
    }

    switch (cmd.type) {
      case 'LOAD': {
        clearLoop();
        const summary = runner.loadHex(cmd.hex, cmd.epoch);
        post({
          type: 'LOADED',
          summary,
          snapshot: runner.getSnapshot(),
          requestId: cmd.requestId,
        });
        break;
      }

      case 'UNLOAD': {
        clearLoop();
        runner.unload(cmd.epoch);
        post({
          type: 'UNLOADED',
          snapshot: runner.getSnapshot(),
        });
        break;
      }

      case 'SET_INPUTS': {
        runner.applyExternalInputs(cmd.inputs);
        break;
      }

      case 'START': {
        if (cmd.batchCycles && cmd.batchCycles > 0) {
          batchCycles = Math.min(800_000, Math.floor(cmd.batchCycles));
        }
        runner.start();
        lastSnapshotWallMs = 0;
        post({ type: 'SNAPSHOT', snapshot: runner.getSnapshot() });
        scheduleNextBatch();
        break;
      }

      case 'PAUSE': {
        clearLoop();
        runner.pause();
        post({ type: 'SNAPSHOT', snapshot: runner.getSnapshot() });
        break;
      }

      case 'RESUME': {
        runner.resume();
        post({ type: 'SNAPSHOT', snapshot: runner.getSnapshot() });
        scheduleNextBatch();
        break;
      }

      case 'STEP': {
        clearLoop();
        if (!runner.hasFirmware()) {
          throw new IntelHexError('NO_PROGRAM_DATA', 'Load firmware before stepping.');
        }
        if (runner.getStatus() === 'running') {
          runner.pause();
        }
        if (cmd.inputs) {
          runner.applyExternalInputs(cmd.inputs);
        }
        const cyclesToRun = Math.max(1, Math.min(800_000, Math.floor(cmd.cycles ?? 16_000)));
        const res = runner.runCycles(cyclesToRun, 25);
        if (res.error) {
          post({
            type: 'ERROR',
            message: res.error,
            code: 'AVR_RUNTIME_ERROR',
            snapshot: runner.getSnapshot(),
          });
        } else {
          post({ type: 'SNAPSHOT', snapshot: runner.getSnapshot() });
        }
        break;
      }

      case 'RESET': {
        clearLoop();
        runner.reset(cmd.epoch);
        post({ type: 'SNAPSHOT', snapshot: runner.getSnapshot() });
        break;
      }

      case 'TERMINATE': {
        clearLoop();
        runner.terminate();
        post({ type: 'TERMINATED', snapshot: runner.getSnapshot() });
        self.close();
        break;
      }
    }
  } catch (err) {
    clearLoop();
    const message = err instanceof Error ? err.message : 'AVR Worker error';
    const code = err instanceof IntelHexError ? err.code : 'AVR_WORKER_ERROR';
    runner.setStatusError(message);
    post({
      type: 'ERROR',
      message,
      code,
      snapshot: runner.getSnapshot(),
      requestId: activeRequestId,
    });
  }
};

post({ type: 'READY', snapshot: runner.getSnapshot() });
