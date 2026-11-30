import { createMicEngine } from './mic-engine.js';

export { createMicEngine };
export type MicEngine = ReturnType<typeof createMicEngine>;
export type MicState = ReturnType<MicEngine['getState']>;
