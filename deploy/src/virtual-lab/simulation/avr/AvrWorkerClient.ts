/// <reference types="vite/client" />
import AvrWorker from './AvrWorker.ts?worker';

/**
 * Instantiates the ATmega328P Web Worker using Vite's native `?worker` module bundler.
 */
export function createAvrWorker(): Worker {
  return new AvrWorker();
}
