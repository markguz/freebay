/**
 * @jest-environment node
 */

import { NextRequest } from 'next/server';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    item: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    itemImage: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      update: jest.fn(),
    },
    bid: {
      create: jest.fn(),
    },
    purchase: {
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    role: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

import fs from 'fs';
import path from 'path';
import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { GET as getItems } from '@/app/api/items/route';
import { GET as getItemById } from '@/app/api/items/[id]/route';
import { POST as placeBid } from '@/app/api/items/[id]/bids/route';
import { POST as purchaseItem } from '@/app/api/items/[id]/purchase/route';
import { POST as uploadImages } from '@/app/api/items/[id]/images/route';
import { DELETE as deleteImage } from '@/app/api/items/[id]/images/[imageId]/route';
import { POST as linkAccount } from '@/app/api/auth/link-account/route';
import { POST as registerUser } from '@/app/api/auth/register/route';
import { GET as adminGetUsers } from '@/app/api/admin/users/route';
import { proxy } from '@/proxy';

const mockAuth = auth as jest.Mock;
const mockPrisma = prisma as unknown as {
  item: Record<string, jest.Mock>;
  itemImage: Record<string, jest.Mock>;
  bid: Record<string, jest.Mock>;
  purchase: Record<string, jest.Mock>;
  user: Record<string, jest.Mock>;
  role: Record<string, jest.Mock>;
  $transaction: jest.Mock;
};
const TEST_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads', 'items', 'item-sec-test');

describe('Phase 1 Security Remediation Verification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    if (fs.existsSync(TEST_UPLOAD_DIR)) {
      fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
    }
  });

  describe('C-1: Item APIs PII & Password Hash Protection + IDOR Checks', () => {
    it('GET /api/items uses safe select projections instead of owner:true/buyer:true', async () => {
      mockPrisma.item.findMany.mockResolvedValue([]);
      const req = new NextRequest('http://localhost:3000/api/items');
      const res = await getItems(req);

      expect(res.status).toBe(200);
      const queryArg = mockPrisma.item.findMany.mock.calls[0][0];
      expect(queryArg.include.owner).toEqual({ select: { id: true, name: true, image: true } });
      expect(queryArg.include.buyer).toEqual({ select: { id: true, name: true, image: true } });
    });

    it('GET /api/items?ownerId=... returns 401 when unauthenticated', async () => {
      mockAuth.mockResolvedValue(null);
      const req = new NextRequest('http://localhost:3000/api/items?ownerId=user-1');
      const res = await getItems(req);

      expect(res.status).toBe(401);
      expect(mockPrisma.item.findMany).not.toHaveBeenCalled();
    });

    it('GET /api/items?buyerId=... returns 403 when querying another user', async () => {
      mockAuth.mockResolvedValue({ user: { id: 'user-2', role: 'BUYER', permissions: [] } });
      const req = new NextRequest('http://localhost:3000/api/items?buyerId=user-1');
      const res = await getItems(req);

      expect(res.status).toBe(403);
      expect(mockPrisma.item.findMany).not.toHaveBeenCalled();
    });

    it('GET /api/items/[id] uses safe select projections for owner, buyer, and bidder', async () => {
      mockPrisma.item.findUnique.mockResolvedValue({ id: 'item-1', name: 'Test' });
      const req = new NextRequest('http://localhost:3000/api/items/item-1');
      const res = await getItemById(req, { params: Promise.resolve({ id: 'item-1' }) });

      expect(res.status).toBe(200);
      const queryArg = mockPrisma.item.findUnique.mock.calls[0][0];
      expect(queryArg.include.owner).toEqual({ select: { id: true, name: true, image: true } });
      expect(queryArg.include.buyer).toEqual({ select: { id: true, name: true, image: true } });
      expect(queryArg.include.bids.include.bidder).toEqual({
        select: { id: true, name: true, image: true },
      });
    });
  });

  describe('C-2: Image Upload Magic-Byte Validation & Path Traversal Protection', () => {
    it('rejects HTML payload disguised with Content-Type: image/png', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'seller-1', role: 'SELLER', permissions: ['EDIT_OWN_LISTING'] },
      });
      mockPrisma.item.findUnique.mockResolvedValue({ ownerId: 'seller-1', imageUrl: null });
      mockPrisma.itemImage.findMany.mockResolvedValue([]);

      const htmlPayload = Buffer.from('<html><script>alert(1)</script></html>');
      const fakeFile = {
        name: 'evil.html',
        type: 'image/png',
        size: htmlPayload.length,
        arrayBuffer: async () => htmlPayload.buffer.slice(htmlPayload.byteOffset, htmlPayload.byteOffset + htmlPayload.byteLength),
      };
      // Pass instanceof File check in node runtime by constructing a real File
      const realFakeFile = new File([htmlPayload], 'evil.html', { type: 'image/png' });
      const formData = { getAll: () => [realFakeFile] };
      const req = { formData: async () => formData } as unknown as NextRequest;

      const res = await uploadImages(req, { params: Promise.resolve({ id: 'item-sec-test' }) });
      expect(res.status).toBe(400);
      expect(fs.existsSync(TEST_UPLOAD_DIR)).toBe(false);
    });

    it('accepts valid PNG magic bytes and discards attacker filename extension', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'seller-1', role: 'SELLER', permissions: ['EDIT_OWN_LISTING'] },
      });
      mockPrisma.item.findUnique.mockResolvedValue({ ownerId: 'seller-1', imageUrl: null });
      mockPrisma.itemImage.findMany.mockResolvedValue([]);
      mockPrisma.itemImage.create.mockImplementation(async ({ data }) => ({
        id: 'img-1',
        ...data,
      }));
      mockPrisma.item.update.mockResolvedValue({});

      const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
      const realPngFile = new File([validPng], 'xss.html', { type: 'image/png' });
      const formData = { getAll: () => [realPngFile] };
      const req = { formData: async () => formData } as unknown as NextRequest;

      const res = await uploadImages(req, { params: Promise.resolve({ id: 'item-sec-test' }) });
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.images[0].url).toMatch(/^\/uploads\/items\/item-sec-test\/\d+-\d+-[a-f0-9-]+\.png$/);
      expect(data.images[0].url).not.toContain('xss.html');
      const savedPath = path.resolve(process.cwd(), 'public', data.images[0].url.replace(/^\/+/, ''));
      expect(fs.existsSync(savedPath)).toBe(true);
    });

    it('blocks file deletion when stored image.url escapes uploads directory', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'seller-1', role: 'SELLER', permissions: ['EDIT_OWN_LISTING'] },
      });
      mockPrisma.item.findUnique.mockResolvedValue({ ownerId: 'seller-1', imageUrl: null });
      // Target a real file outside public/uploads/items to prove it is NOT deleted
      const protectedFile = path.resolve(process.cwd(), 'package.json');
      expect(fs.existsSync(protectedFile)).toBe(true);

      mockPrisma.itemImage.findUnique.mockResolvedValue({
        id: 'img-1',
        itemId: 'item-sec-test',
        url: '/../package.json',
        order: 0,
      });
      mockPrisma.$transaction.mockImplementation(async (cb) =>
        cb({
          itemImage: {
            delete: jest.fn().mockResolvedValue({}),
            findMany: jest.fn().mockResolvedValue([]),
          },
          item: { update: jest.fn() },
        })
      );

      const req = new NextRequest('http://localhost:3000/api/items/item-sec-test/images/img-1', {
        method: 'DELETE',
      });
      const res = await deleteImage(req, { params: Promise.resolve({ id: 'item-sec-test', imageId: 'img-1' }) });
      expect(res.status).toBe(200);
      expect(fs.existsSync(protectedFile)).toBe(true);
    });
  });

  describe('H-1: Bidding & Purchase Locking, Status Guards, and Error Sanitization', () => {
    it('rejects bidding on SOLD or BUY_IT_NOW-only listings', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'buyer-1', role: 'BUYER', permissions: ['PLACE_BID'] },
      });

      mockPrisma.$transaction.mockImplementation(async (cb) =>
        cb({
          $queryRaw: jest.fn().mockResolvedValue([{ id: 'item-1' }]),
          item: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'item-1',
              status: 'SOLD',
              buyerId: 'other-buyer',
              listingType: 'AUCTION',
              startingPrice: 10,
              currentPrice: 10,
              ownerId: 'seller-1',
              endTime: new Date(Date.now() + 60_000),
            }),
          },
        })
      );

      const req = new NextRequest('http://localhost:3000/api/items/item-1/bids', {
        method: 'POST',
        body: JSON.stringify({ amount: 25 }),
      });
      const res = await placeBid(req, { params: Promise.resolve({ id: 'item-1' }) });
      expect(res.status).toBe(400);

      // Also verify BUY_IT_NOW-only rejection
      mockPrisma.$transaction.mockImplementation(async (cb) =>
        cb({
          $queryRaw: jest.fn().mockResolvedValue([{ id: 'item-2' }]),
          item: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'item-2',
              status: 'ACTIVE',
              buyerId: null,
              listingType: 'BUY_IT_NOW',
              startingPrice: 10,
              currentPrice: 10,
              ownerId: 'seller-1',
              endTime: new Date(Date.now() + 60_000),
            }),
          },
        })
      );

      const req2 = new NextRequest('http://localhost:3000/api/items/item-2/bids', {
        method: 'POST',
        body: JSON.stringify({ amount: 25 }),
      });
      const res2 = await placeBid(req2, { params: Promise.resolve({ id: 'item-2' }) });
      expect(res2.status).toBe(400);
    });

    it('returns 409 when atomic conditional bid update loses a race', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'buyer-1', role: 'BUYER', permissions: ['PLACE_BID'] },
      });
      mockPrisma.$transaction.mockImplementation(async (cb) =>
        cb({
          $queryRaw: jest.fn().mockResolvedValue([{ id: 'item-1' }]),
          item: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'item-1',
              status: 'ACTIVE',
              buyerId: null,
              listingType: 'AUCTION',
              startingPrice: 10,
              currentPrice: 10,
              ownerId: 'seller-1',
              endTime: new Date(Date.now() + 60_000),
            }),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          bid: { create: jest.fn() },
        })
      );

      const req = new NextRequest('http://localhost:3000/api/items/item-1/bids', {
        method: 'POST',
        body: JSON.stringify({ amount: 25 }),
      });
      const res = await placeBid(req, { params: Promise.resolve({ id: 'item-1' }) });
      expect(res.status).toBe(409);
    });

    it('purchase endpoint does not leak internal database error details', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'buyer-1', role: 'BUYER', permissions: ['PURCHASE_ITEM'] },
      });
      mockPrisma.$transaction.mockRejectedValue(
        new Error('Raw PostgreSQL connection string postgresql://secret@db:5432/freebay failed')
      );

      const req = new NextRequest('http://localhost:3000/api/items/item-1/purchase', {
        method: 'POST',
      });
      const res = await purchaseItem(req, { params: Promise.resolve({ id: 'item-1' }) });
      const data = await res.json();

      expect(res.status).toBe(500);
      expect(data.error).toBe('Purchase failed');
      expect(JSON.stringify(data)).not.toContain('postgresql://');
    });
  });

  describe('H-4 & L-1: Account Link Enumeration & Registration Password Policy', () => {
    it('POST /api/auth/link-account returns 403 without querying DB when email != session email', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'user-1', email: 'me@example.com', role: 'BUYER', permissions: [] },
      });

      const req = new NextRequest('http://localhost:3000/api/auth/link-account', {
        method: 'POST',
        body: JSON.stringify({ email: 'victim@example.com', provider: 'google' }),
      });
      const res = await linkAccount(req);

      expect(res.status).toBe(403);
      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('POST /api/auth/register enforces max 72 chars and password complexity server-side', async () => {
      const weakReq = new NextRequest('http://localhost:3000/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: 'user@example.com',
          password: 'alllowercasepassword',
          confirmPassword: 'alllowercasepassword',
        }),
      });
      const weakRes = await registerUser(weakReq);
      expect(weakRes.status).toBe(400);

      const longPw = 'Aa1' + 'x'.repeat(80);
      const longReq = new NextRequest('http://localhost:3000/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email: 'user@example.com',
          password: longPw,
          confirmPassword: longPw,
        }),
      });
      const longRes = await registerUser(longReq);
      expect(longRes.status).toBe(400);
    });
  });

  describe('H-2 & M-1: Admin Fresh RBAC Verification & Safe sortBy Allowlist', () => {
    it('immediately rejects a demoted admin whose JWT still claims MANAGE_USERS', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'demoted-1', role: 'ADMIN', permissions: ['MANAGE_USERS'] },
      });
      // DB reflects user was demoted to BUYER
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'demoted-1',
        role: { name: 'BUYER', permissions: [] },
      });

      const req = new NextRequest('http://localhost:3000/api/admin/users');
      const res = await adminGetUsers(req);

      expect(res.status).toBe(403);
      expect(mockPrisma.user.findMany).not.toHaveBeenCalled();
    });

    it('sanitizes malicious sortBy=password to default createdAt', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'admin-1', role: 'ADMIN', permissions: ['MANAGE_USERS'] },
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'admin-1',
        role: {
          name: 'ADMIN',
          permissions: [{ permission: { name: 'MANAGE_USERS' } }],
        },
      });
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.user.findMany.mockResolvedValue([]);

      const req = new NextRequest(
        'http://localhost:3000/api/admin/users?sortBy=password&sortOrder=evil&page=abc&limit=NaN'
      );
      const res = await adminGetUsers(req);

      expect(res.status).toBe(200);
      const queryArg = mockPrisma.user.findMany.mock.calls[0][0];
      expect(queryArg.orderBy).toEqual({ createdAt: 'desc' });
      expect(queryArg.skip).toBe(0);
      expect(queryArg.take).toBe(10);
    });
  });

  describe('H-5 & M-2: Proxy Rate Limiting & Security Headers', () => {
    it('rate-limits POST /api/auth/register after 5 requests per IP', async () => {
      const ip = '203.0.113.99';
      for (let i = 0; i < 5; i++) {
        const req = new NextRequest('http://localhost:3000/api/auth/register', {
          method: 'POST',
          headers: { 'x-forwarded-for': ip },
        });
        const res = await proxy(req);
        expect(res.status).toBe(200);
      }

      const blockedReq = new NextRequest('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'x-forwarded-for': ip },
      });
      const blockedRes = await proxy(blockedReq);
      expect(blockedRes.status).toBe(429);
    });
  });
});
