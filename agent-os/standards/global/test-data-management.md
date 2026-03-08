# Testing: Data Management

Tests need predictable, isolated data. Factories generate it, cleanup prevents contamination.

> **Analogía:** Como un laboratorio — cada experimento necesita ingredientes frescos y un espacio limpio. Si usas los restos del experimento anterior, los resultados son impredecibles. Los factories son tu dispensario de ingredientes.

## Test Data Factories

```ts
// tests/factories/user.factory.ts
import { faker } from '@faker-js/faker';

export function createTestUser(overrides?: Partial<User>): User {
  return {
    id: faker.string.uuid(),
    email: faker.internet.email(),
    name: faker.person.fullName(),
    role: 'user',
    created_at: new Date().toISOString(),
    ...overrides, // Override any field
  };
}

// Usage in tests
const admin = createTestUser({ role: 'admin' });
const seller = createTestUser({ role: 'seller', name: 'Test Seller' });
```

```ts
// tests/factories/product.factory.ts
export function createTestProduct(overrides?: Partial<Product>): Product {
  return {
    id: faker.string.uuid(),
    title: faker.commerce.productName(),
    price: Number(faker.commerce.price({ min: 5, max: 500 })),
    seller_id: faker.string.uuid(),
    status: 'active',
    ...overrides,
  };
}
```

## Test Isolation

```ts
// Each test gets clean data — never share state between tests
describe('ProductService', () => {
  let testUser: User;
  let testProduct: Product;

  beforeEach(() => {
    // Fresh data for each test
    testUser = createTestUser({ role: 'seller' });
    testProduct = createTestProduct({ seller_id: testUser.id });
  });

  it('should calculate total with tax', () => {
    // Uses fresh testProduct — not affected by other tests
    expect(calculateTotal(testProduct.price)).toBe(/* ... */);
  });
});
```

## Database Seeding (Integration/E2E Tests)

```ts
// tests/setup/seed.ts
export async function seedTestDatabase() {
  // Create test users
  const { data: user } = await supabase.auth.admin.createUser({
    email: 'test@example.com',
    password: 'test-password-123',
  });

  // Create test data
  await supabase.from('products').insert([
    createTestProduct({ seller_id: user.id, title: 'Test Product 1' }),
    createTestProduct({ seller_id: user.id, title: 'Test Product 2' }),
  ]);

  return { user };
}

// Cleanup after test suite
export async function cleanupTestDatabase() {
  await supabase.from('products').delete().eq('title', 'Test Product%');
  // Use soft-delete patterns from soft-deletes standard
}
```

## Rules

- **Factories over hardcoded data** — `createTestUser()` not `{ id: '123', name: 'John' }`
- **`@faker-js/faker`** for realistic random data — install as devDependency
- **Override pattern** — factories accept `Partial<T>` for customization
- **Fresh data per test** — use `beforeEach`, never share mutable state between tests
- **Database cleanup** — always clean up after integration/E2E tests
- **Never test against production data** — always use test/staging Supabase project
- **Deterministic when needed** — use `faker.seed(123)` for reproducible tests
- See also: `testing-strategy` for file organization and where factories live (`tests/factories/`)
