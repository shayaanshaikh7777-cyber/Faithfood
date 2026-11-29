import { INITIAL_STATE } from '@/lib/seedData';
import { FaithFoodState } from '@/types/faithfood';

let memoryState: FaithFoodState | null = null;

export function readServerState(): FaithFoodState {
  if (!memoryState) {
    memoryState = structuredClone(INITIAL_STATE);
  }
  return memoryState;
}

export function writeServerState(nextState: FaithFoodState): FaithFoodState {
  const stamped: FaithFoodState = {
    ...nextState,
    lastUpdated: new Date().toISOString(),
  };
  memoryState = stamped;
  return stamped;
}
