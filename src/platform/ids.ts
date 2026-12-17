import { randomUUID } from 'expo-crypto';

/** A new id for a person or an entry: a random (version 4) UUID. */
export function newId(): string {
  return randomUUID();
}
