// Runs before every test file (Jest `setupFilesAfterEnv`).

// expo-crypto is a native module. Under Jest its native side is an empty
// mock and `randomUUID()` returns undefined, so tests use Node's own
// generator instead. `require` is inside the factory because Jest hoists
// `jest.mock` above the imports and does not allow outside variables in it.
jest.mock('expo-crypto', () => ({
  randomUUID: (): string => require('node:crypto').randomUUID(),
}));
