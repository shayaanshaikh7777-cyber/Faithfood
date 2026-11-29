import fs from 'fs';
import path from 'path';
import { INITIAL_STATE } from '@/lib/seedData';
import { FaithFoodState } from '@/types/faithfood';

const DATA_DIR = path.join(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'faithfood-state.json');

let memoryState: FaithFoodState | null = null;

export function readServerState(): FaithFoodState {
  if (memoryState) return memoryState;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<FaithFoodState>;
      memoryState = {
        ...structuredClone(INITIAL_STATE),
        ...parsed,
        coverPackages: parsed.coverPackages || structuredClone(INITIAL_STATE.coverPackages),
        minaPauseActive: parsed.minaPauseActive ?? false,
      };
      return memoryState;
    }
  } catch {
    // Fallback to initial state
  }
  memoryState = structuredClone(INITIAL_STATE);
  return memoryState;
}

export function writeServerState(nextState: FaithFoodState): FaithFoodState {
  const stamped: FaithFoodState = {
    ...nextState,
    lastUpdated: new Date().toISOString(),
  };
  memoryState = stamped;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(stamped, null, 2), 'utf-8');
  } catch {
    // Ignore filesystem errors in read-only environments
  }
  return stamped;
}
