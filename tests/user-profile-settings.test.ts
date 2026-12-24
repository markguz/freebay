/**
 * @jest-environment node
 */

import { NextRequest } from 'next/server';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { GET, PATCH } from '@/app/api/auth/user-profile/route';

const mockAuth = auth as jest.Mock;
const mockPrisma = prisma as unknown as {
  user: Record<string, jest.Mock>;
};

describe('User Profile API (/api/auth/user-profile)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET returns 401 when unauthenticated', async () => {
    mockAuth.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('GET returns profile with role and linkedProviders (no password)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'user-1', email: 'u@example.com' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'u@example.com',
      name: 'Alice',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      image: null,
      role: { name: 'SELLER' },
      accounts: [{ provider: 'google' }],
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.role).toBe('SELLER');
    expect(data.linkedProviders).toEqual(['google']);
    expect(data.password).toBeUndefined();
  });

  it('PATCH rejects empty or overly long display names with 400', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'user-1' } });

    const emptyRes = await PATCH(
      new NextRequest('http://localhost:3000/api/auth/user-profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: '   ' }),
      })
    );
    expect(emptyRes.status).toBe(400);

    const longRes = await PATCH(
      new NextRequest('http://localhost:3000/api/auth/user-profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: 'A'.repeat(100) }),
      })
    );
    expect(longRes.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('PATCH updates authenticated user display name in database', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'user-1' } });
    mockPrisma.user.update.mockResolvedValue({
      id: 'user-1',
      email: 'u@example.com',
      name: 'Alice Updated',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      image: null,
    });

    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/auth/user-profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: '  Alice Updated  ' }),
      })
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: { name: 'Alice Updated' },
      })
    );
  });
});
