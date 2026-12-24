#!/bin/bash
# Admin API Verification Script

echo "=== Admin API Structure Verification ==="
echo ""

echo "✓ Checking API Endpoints..."
test -f src/app/api/admin/users/route.ts && echo "  ✓ GET /api/admin/users" || echo "  ✗ Missing users route"
test -f src/app/api/admin/users/[id]/role/route.ts && echo "  ✓ PUT /api/admin/users/[id]/role" || echo "  ✗ Missing role update route"
test -f src/app/api/admin/roles/route.ts && echo "  ✓ GET /api/admin/roles" || echo "  ✗ Missing roles route"
test -f src/app/api/admin/dashboard/stats/route.ts && echo "  ✓ GET /api/admin/dashboard/stats" || echo "  ✗ Missing stats route"

echo ""
echo "✓ Checking RBAC Library..."
test -f src/lib/rbac/middleware.ts && echo "  ✓ RBAC Middleware" || echo "  ✗ Missing middleware"
test -f src/lib/rbac/types.ts && echo "  ✓ Type Definitions" || echo "  ✗ Missing types"
test -f src/lib/rbac/index.ts && echo "  ✓ Index Exports" || echo "  ✗ Missing index"

echo ""
echo "✓ Checking UI Components..."
test -f src/app/dashboard/admin/page.tsx && echo "  ✓ Admin Dashboard Page" || echo "  ✗ Missing dashboard"
test -f src/hooks/usePermissions.ts && echo "  ✓ usePermissions Hook" || echo "  ✗ Missing hook"

echo ""
echo "✓ Checking Tests..."
test -f tests/api/admin/users.test.ts && echo "  ✓ Admin API Tests" || echo "  ✗ Missing tests"

echo ""
echo "✓ Checking Documentation..."
test -f docs/admin-api-documentation.md && echo "  ✓ API Documentation" || echo "  ✗ Missing docs"

echo ""
echo "=== Verification Complete ==="
