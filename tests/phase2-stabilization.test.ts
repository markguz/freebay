/**
 * @jest-environment node
 */

import { NextRequest } from 'next/server';

jest.mock('@/lib/prisma', () => ({
  __esModule: true,
  default: {
    item: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    bid: {
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

import { auth } from '@/auth';
import prisma from '@/lib/prisma';
import { PUT as updateItem, DELETE as deleteItem } from '@/app/api/items/[id]/route';
import { PERMISSIONS, ROLES } from '@/lib/rbac';

const mockAuth = auth as jest.Mock;
const mockPrisma = prisma as unknown as {
  item: Record<string, jest.Mock>;
  bid: Record<string, jest.Mock>;
  $transaction: jest.Mock;
};

describe('Phase 2 Architecture & Listing Lifecycle Verification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Unified RBAC Constants', () => {
    it('matches seeded uppercase roles and canonical permission names', () => {
      expect(ROLES).toEqual({
        BUYER: 'BUYER',
        SELLER: 'SELLER',
        ADMIN: 'ADMIN',
      });
      expect(PERMISSIONS.CREATE_LISTING).toBe('CREATE_LISTING');
      expect(PERMISSIONS.PLACE_BID).toBe('PLACE_BID');
      expect(PERMISSIONS.PURCHASE_ITEM).toBe('PURCHASE_ITEM');
      expect(PERMISSIONS.MANAGE_USERS).toBe('MANAGE_USERS');
      expect(PERMISSIONS.VIEW_SYSTEM_METRICS).toBe('VIEW_SYSTEM_METRICS');
    });
  });

  describe('Listing Edit Lifecycle (Decoupled from startTime)', () => {
    it('allows full pricing edits on an ACTIVE listing with 0 bids', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'seller-1', role: 'SELLER', permissions: ['EDIT_OWN_LISTING'] },
      });
      mockPrisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        ownerId: 'seller-1',
        status: 'ACTIVE',
        _count: { bids: 0 },
      });
      mockPrisma.item.update.mockImplementation(async ({ data }) => ({
        id: 'item-1',
        ...data,
      }));

      const req = new NextRequest('http://localhost:3000/api/items/item-1', {
        method: 'PUT',
        body: JSON.stringify({ name: 'Updated Laptop', startingPrice: 120 }),
      });

      const res = await updateItem(req, { params: Promise.resolve({ id: 'item-1' }) });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.startingPrice).toBe(120);
      expect(data.currentPrice).toBe(120);
    });

    it('locks pricing edits once bids exist, while allowing name/description edits', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'seller-1', role: 'SELLER', permissions: ['EDIT_OWN_LISTING'] },
      });
      mockPrisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        ownerId: 'seller-1',
        status: 'ACTIVE',
        _count: { bids: 2 },
      });

      const blockedReq = new NextRequest('http://localhost:3000/api/items/item-1', {
        method: 'PUT',
        body: JSON.stringify({ startingPrice: 500 }),
      });
      const blockedRes = await updateItem(blockedReq, { params: Promise.resolve({ id: 'item-1' }) });
      expect(blockedRes.status).toBe(400);

      mockPrisma.item.update.mockResolvedValue({ id: 'item-1', name: 'Clarified Title' });
      const allowedReq = new NextRequest('http://localhost:3000/api/items/item-1', {
        method: 'PUT',
        body: JSON.stringify({ name: 'Clarified Title' }),
      });
      const allowedRes = await updateItem(allowedReq, { params: Promise.resolve({ id: 'item-1' }) });
      expect(allowedRes.status).toBe(200);
    });

    it('blocks editing SOLD or CANCELLED listings', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'seller-1', role: 'SELLER', permissions: ['EDIT_OWN_LISTING'] },
      });
      mockPrisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        ownerId: 'seller-1',
        status: 'SOLD',
        _count: { bids: 0 },
      });

      const req = new NextRequest('http://localhost:3000/api/items/item-1', {
        method: 'PUT',
        body: JSON.stringify({ name: 'Should fail' }),
      });
      const res = await updateItem(req, { params: Promise.resolve({ id: 'item-1' }) });
      expect(res.status).toBe(400);
    });
  });

  describe('Listing Delete Lifecycle', () => {
    it('allows seller to delete an ACTIVE listing with 0 bids', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'seller-1', role: 'SELLER', permissions: ['DELETE_OWN_LISTING'] },
      });
      mockPrisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        ownerId: 'seller-1',
        status: 'ACTIVE',
        _count: { bids: 0 },
      });
      mockPrisma.$transaction.mockResolvedValue([{}, {}]);

      const req = new NextRequest('http://localhost:3000/api/items/item-1', {
        method: 'DELETE',
      });
      const res = await deleteItem(req, { params: Promise.resolve({ id: 'item-1' }) });
      expect(res.status).toBe(200);
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('blocks seller from deleting a listing that already has bids, while allowing ADMIN', async () => {
      mockPrisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        ownerId: 'seller-1',
        status: 'ACTIVE',
        _count: { bids: 3 },
      });

      mockAuth.mockResolvedValue({
        user: { id: 'seller-1', role: 'SELLER', permissions: ['DELETE_OWN_LISTING'] },
      });
      const sellerRes = await deleteItem(
        new NextRequest('http://localhost:3000/api/items/item-1', { method: 'DELETE' }),
        { params: Promise.resolve({ id: 'item-1' }) }
      );
      expect(sellerRes.status).toBe(400);

      mockAuth.mockResolvedValue({
        user: { id: 'admin-1', role: 'ADMIN', permissions: ['DELETE_OWN_LISTING'] },
      });
      mockPrisma.$transaction.mockResolvedValue([{}, {}]);
      const adminRes = await deleteItem(
        new NextRequest('http://localhost:3000/api/items/item-1', { method: 'DELETE' }),
        { params: Promise.resolve({ id: 'item-1' }) }
      );
      expect(adminRes.status).toBe(200);
    });

    it('blocks deleting SOLD listings even for ADMIN', async () => {
      mockAuth.mockResolvedValue({
        user: { id: 'admin-1', role: 'ADMIN', permissions: ['DELETE_OWN_LISTING'] },
      });
      mockPrisma.item.findUnique.mockResolvedValue({
        id: 'item-1',
        ownerId: 'seller-1',
        status: 'SOLD',
        _count: { bids: 1 },
      });

      const res = await deleteItem(
        new NextRequest('http://localhost:3000/api/items/item-1', { method: 'DELETE' }),
        { params: Promise.resolve({ id: 'item-1' }) }
      );
      expect(res.status).toBe(400);
    });
  });
});
