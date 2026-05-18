const mockAuth = {
  signInWithPassword: jest.fn().mockResolvedValue({ data: { session: { user: { id: "test-user-id" } } }, error: null }),
  signUp: jest.fn().mockResolvedValue({ data: { user: { id: "test-user-id", identities: [{ id: "1" }] }, session: { user: { id: "test-user-id" } } }, error: null }),
  signOut: jest.fn().mockResolvedValue({ error: null }),
  resetPasswordForEmail: jest.fn().mockResolvedValue({ error: null }),
  getSession: jest.fn().mockResolvedValue({ data: { session: { user: { id: "test-user-id" } } }, error: null }),
  onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
  signInWithOAuth: jest.fn().mockResolvedValue({ data: { url: "https://provider.test/auth" }, error: null }),
  exchangeCodeForSession: jest.fn().mockResolvedValue({ error: null }),
  startAutoRefresh: jest.fn().mockResolvedValue(undefined),
  stopAutoRefresh: jest.fn().mockResolvedValue(undefined),
};

const mockFrom = jest.fn(() => ({
  select: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  upsert: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  single: jest.fn().mockResolvedValue({ data: {}, error: null }),
}));

const mockRpc = jest.fn().mockResolvedValue({ data: null, error: null });

const mockClient = {
  auth: mockAuth,
  from: mockFrom,
  rpc: mockRpc,
};

export const createClient = jest.fn(() => mockClient);

// Access mock internals via (createClient as jest.Mock)() in tests.
