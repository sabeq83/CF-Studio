/**
 * Authentication & Session Management Module for MAKNA Grid (RBAC)
 */

import crypto from 'crypto';
import { getDb } from './db.js';
import { pgQuery } from './db-pg.js';
import { hashPassword, ALL_MENU_KEYS } from './schema/user-schema.js';
import { tenantContext } from './tenant-context.js';
import {
  OperatorAuthError,
  assertAllowedMcpTool,
  resolveOperatorCredentialAccess,
  resolveRequiredOperatorScopeForRequest
} from './operator-auth.js';

const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'makna_session';
const SESSION_DURATION_DAYS = 7;

// Session cache for synchronous lookup
export const activeSessionsCache = {};

export async function loadSessionsCache() {
  try {
    const now = new Date().toISOString();
    const sessions = await pgQuery(`
      SELECT s.token, s.expires_at, u.id, u.username, u.email, u.role, u.status, u.tenant_id
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      LEFT JOIN tenants t ON u.tenant_id = t.id
      WHERE s.expires_at > ? AND u.status = 'active'
        AND (u.role = 'superadmin' OR t.status = 'active')
    `.replace('?', '$1'), [now]);

    for (const sess of sessions.rows) {
      const contextTenant = sess.role === 'superadmin' ? '__none__' : (sess.tenant_id || 'default_tenant');
      const userObj = await tenantContext.run(contextTenant, () => buildUserObject(getDb(), sess));
      activeSessionsCache[sess.token] = userObj;
    }
    console.log(`[PostgreSQL Cache] ${Object.keys(activeSessionsCache).length} active user sessions cached successfully.`);
  } catch (e) {
    console.warn('[PostgreSQL Cache Warning] Failed to load sessions cache:', e.message);
  }
}

// Automatically load sessions cache at boot unless disabled for testing
if (process.env.DISABLE_STARTUP_DB_CACHES !== 'true') {
  setTimeout(() => {
    loadSessionsCache().catch(err => console.error('Failed to load sessions cache:', err));
  }, 700);
}

export async function loginUser(username, password) {
  const cleanUsername = (username || '').trim().toLowerCase();
  const cleanPassword = (password || '').trim();

  const userResult = await pgQuery(`
    SELECT u.* FROM users u
    LEFT JOIN tenants t ON u.tenant_id = t.id
    WHERE LOWER(u.username) = $1 AND u.status = 'active'
      AND (u.role = 'superadmin' OR t.status = 'active')
    LIMIT 1
  `, [cleanUsername]);
  const user = userResult.rows[0];
  if (!user) {
    return { success: false, error: 'Username atau password salah' };
  }

  const hashedPassword = hashPassword(cleanPassword);
  if (user.password_hash !== hashedPassword) {
    return { success: false, error: 'Username atau password salah' };
  }

  const session = await createSession(user.id);
  const contextTenant = user.role === 'superadmin' ? '__none__' : (user.tenant_id || 'default_tenant');
  const userObj = await tenantContext.run(contextTenant, () => buildUserObject(getDb(), user));
  activeSessionsCache[session.token] = userObj;
  
  return { success: true, user: userObj, token: session.token, expiresAt: session.expiresAt };
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const sessionId = `sess_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const expiresAt = new Date(Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString();

  await pgQuery(`
    INSERT INTO sessions (id, user_id, token, expires_at)
    VALUES ($1, $2, $3, $4)
  `, [sessionId, userId, token, expiresAt]);

  return { token, expiresAt };
}

export async function destroySession(token) {
  if (!token) return;
  delete activeSessionsCache[token];
  const db = getDb();
  await db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export async function buildUserObject(db, user) {
  if (!user) return null;

  let menuPermissions = [];
  if (user.role === 'admin' || user.role === 'superadmin') {
    menuPermissions = ALL_MENU_KEYS.map(m => m.key);
  } else {
    const rows = await db.prepare(`
      SELECT menu_key FROM user_menu_permissions
      WHERE user_id = ? AND (can_read = 1 OR can_write = 1)
    `).all(user.id);
    menuPermissions = rows.map(r => r.menu_key);
  }

  const assignedBrands = user.role === 'superadmin' ? [] : (
    user.role === 'admin'
      ? await db.prepare('SELECT id as brand_id, brand_name FROM brand_profiles WHERE tenant_id = ?').all(user.tenant_id || 'default_tenant')
      : await db.prepare(`
          SELECT ub.brand_id, bp.brand_name FROM user_brands ub
          LEFT JOIN brand_profiles bp ON ub.brand_id = bp.id AND bp.tenant_id = ?
          WHERE ub.user_id = ?
        `).all(user.tenant_id || 'default_tenant', user.id)
  );
  const brandIds = assignedBrands.map(b => b.brand_id);
  const brandNames = assignedBrands.map(b => b.brand_name).filter(Boolean);

  let tenantDisabledMenus = [];
  if (user.role !== 'superadmin' && user.tenant_id) {
    try {
      const tRes = await pgQuery('SELECT disabled_menus FROM tenants WHERE id = $1', [user.tenant_id]);
      if (tRes.rows[0]?.disabled_menus) {
        const raw = tRes.rows[0].disabled_menus;
        tenantDisabledMenus = Array.isArray(raw) ? raw : (typeof raw === 'string' ? JSON.parse(raw) : []);
      }
    } catch {}
  }

  const resolvedTenantId = user.role === 'superadmin' ? '__none__' : (user.tenant_id || 'default_tenant');
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    tenantId: resolvedTenantId,
    tenant_id: resolvedTenantId,
    menuPermissions,
    tenantDisabledMenus,
    assignedBrandIds: brandIds,
    assignedBrandNames: brandNames
  };
}

export function getSessionUser(token) {
  if (!token) return null;
  return activeSessionsCache[token] || null;
}

export function getCurrentUser(req) {
  let token = null;

  // 1. Check HTTP Cookies
  const cookiesHeader = req?.headers?.get ? req.headers.get('cookie') : req?.headers?.cookie;
  if (cookiesHeader) {
    const cookies = Object.fromEntries(
      cookiesHeader.split(';').map(c => {
        const [k, v] = c.trim().split('=');
        return [k, decodeURIComponent(v || '')];
      })
    );
    token = cookies[SESSION_COOKIE_NAME];
  }

  // 2. Check Authorization Header fallback
  if (!token) {
    const authHeader = req?.headers?.get ? req.headers.get('authorization') : req?.headers?.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
    }
  }

  if (token) {
    const userFromToken = getSessionUser(token);
    if (userFromToken) {
      tenantContext.enterWith(userFromToken.tenantId || 'default_tenant');
      return userFromToken;
    }
  }

  return null;
}

export async function getCurrentUserAsync(req) {
  let token = null;

  // 1. Check HTTP Cookies
  const cookiesHeader = req?.headers?.get ? req.headers.get('cookie') : req?.headers?.cookie;
  if (cookiesHeader) {
    const cookies = Object.fromEntries(
      cookiesHeader.split(';').map(c => {
        const [k, v] = c.trim().split('=');
        return [k, decodeURIComponent(v || '')];
      })
    );
    token = cookies[SESSION_COOKIE_NAME];
  }

  // 2. Check Authorization Header fallback
  if (!token) {
    const authHeader = req?.headers?.get ? req.headers.get('authorization') : req?.headers?.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
    }
  }

  if (token) {
    let userFromToken = getSessionUser(token);
    if (!userFromToken) {
      try {
        const now = new Date().toISOString();
        const sessRes = await pgQuery(`
          SELECT s.token, s.expires_at, u.id, u.username, u.email, u.role, u.status, u.tenant_id
          FROM sessions s
          JOIN users u ON s.user_id = u.id
          LEFT JOIN tenants t ON u.tenant_id = t.id
          WHERE s.token = $1 AND s.expires_at > $2 AND u.status = 'active'
            AND (u.role = 'superadmin' OR t.status = 'active')
          LIMIT 1
        `, [token, now]);
        if (sessRes.rows[0]) {
          const sess = sessRes.rows[0];
          const contextTenant = sess.role === 'superadmin' ? '__none__' : (sess.tenant_id || 'default_tenant');
          userFromToken = await tenantContext.run(contextTenant, () => buildUserObject(getDb(), sess));
          activeSessionsCache[token] = userFromToken;
        }
      } catch (e) {
        console.warn('[getCurrentUserAsync DB Fallback Error]:', e.message);
      }
    }
    // Fallback: Check Operator credentials (allows MCP & Operator API tokens to access withTenantContext routes)
    if (!userFromToken) {
      try {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const opRes = await pgQuery(`
          SELECT c.*
          FROM operator_credentials c
          JOIN tenants t ON t.id = c.tenant_id
          WHERE c.token_hash = $1 AND c.status = 'active' AND t.status = 'active'
          LIMIT 1
        `, [tokenHash]);
        if (opRes.rows[0]) {
          const overrideReq = req?.headers?.get?.('x-tenant-override') || req?.headers?.get?.('x-tenant-id');
          const opIdentity = await resolveOperatorCredentialAccess(opRes.rows[0], overrideReq);

          let opDisabledMenus = [];
          try {
            const tMenuRes = await pgQuery('SELECT disabled_menus FROM tenants WHERE id = $1 LIMIT 1', [opIdentity.tenantId]);
            const rawMenus = tMenuRes.rows[0]?.disabled_menus;
            if (rawMenus) {
              opDisabledMenus = Array.isArray(rawMenus) ? rawMenus : (typeof rawMenus === 'string' ? JSON.parse(rawMenus) : []);
            }
          } catch {}

          userFromToken = {
            id: opIdentity.actor,
            username: opIdentity.name || 'operator',
            role: 'admin',
            tenantId: opIdentity.tenantId,
            tenant_id: opIdentity.tenantId,
            isOperator: true,
            isMaster: opIdentity.isMaster,
            scopes: opIdentity.scopes,
            allowedTenantIds: opIdentity.allowedTenantIds,
            allowedTools: opIdentity.allowedTools,
            allowedBrandIds: opIdentity.allowedBrandIds,
            expiresAt: opIdentity.expiresAt,
            tenantDisabledMenus: opDisabledMenus
          };
        } else {
          const configuredToken = process.env.CF_STUDIO_OPERATOR_API_TOKEN || process.env.MAKNA_OPERATOR_API_TOKEN || '';
          if (configuredToken && token === configuredToken) {
            const envTenantId = process.env.CF_STUDIO_OPERATOR_TENANT_ID || process.env.MAKNA_OPERATOR_TENANT_ID || 'default_tenant';
            const overrideReq = (req?.headers?.get?.('x-tenant-override') || req?.headers?.get?.('x-tenant-id') || '').trim();
            if (overrideReq && overrideReq !== envTenantId) {
              throw new OperatorAuthError('Akses ke tenant ini tidak diizinkan untuk kredensial Anda.', 'TENANT_FORBIDDEN', 403);
            }
            let envDisabledMenus = [];
            try {
              const tMenuRes = await pgQuery('SELECT disabled_menus FROM tenants WHERE id = $1 LIMIT 1', [envTenantId]);
              const rawMenus = tMenuRes.rows[0]?.disabled_menus;
              if (rawMenus) {
                envDisabledMenus = Array.isArray(rawMenus) ? rawMenus : (typeof rawMenus === 'string' ? JSON.parse(rawMenus) : []);
              }
            } catch {}
            userFromToken = {
              id: 'operator-env',
              username: 'Operator Env User',
              role: 'admin',
              tenantId: envTenantId,
              tenant_id: envTenantId,
              isOperator: true,
              isMaster: false,
              scopes: ['content:create', 'content:read', 'content:approve', 'automation:write', 'automation:read'],
              allowedTenantIds: [envTenantId],
              allowedTools: null,
              allowedBrandIds: null,
              expiresAt: null,
              tenantDisabledMenus: envDisabledMenus
            };
          }
        }
      } catch (opErr) {
        if (opErr instanceof OperatorAuthError || opErr?.name === 'OperatorAuthError') {
          throw opErr;
        }
        console.warn('[getCurrentUserAsync Operator Fallback Error]:', opErr.message);
      }
    }
    if (userFromToken) {
      tenantContext.enterWith(userFromToken.tenantId || 'default_tenant');
      return userFromToken;
    }
  }

  return null;
}

export function getDataScope(currentUser, filterUserId = null, filterBrandId = null) {
  if (!currentUser) {
    return { isGlobal: true, userId: null, brandIds: [], tenantId: 'default_tenant' };
  }

  if (currentUser.role === 'superadmin') {
    return {
      isGlobal: false,
      userId: null,
      brandIds: [],
      tenantId: '__none__' // Superadmin has no access to operational data of any tenant
    };
  }

  const tenantId = currentUser.tenantId || 'default_tenant';

  if (currentUser.role === 'admin') {
    return {
      isGlobal: false,
      filterUserId: filterUserId || null,
      filterBrandId: filterBrandId || null,
      brandIds: [],
      tenantId
    };
  }

  return {
    isGlobal: false,
    filterUserId: currentUser.id,
    filterBrandId: filterBrandId || null,
    brandIds: currentUser.assignedBrandIds || [],
    tenantId
  };
}

export function requireSuperadmin(req) {
  const user = getCurrentUser(req);
  if (!user || user.role !== 'superadmin') {
    const error = new Error('Akses ditolak. Khusus Superadmin.');
    error.status = 403;
    throw error;
  }
  return user;
}

export function requireTenantAdmin(req) {
  const user = getCurrentUser(req);
  if (!user || user.role !== 'admin' || !user.tenantId || user.tenantId === '__none__') {
    const error = new Error('Akses ditolak. Khusus Admin Tenant.');
    error.status = 403;
    throw error;
  }
  return user;
}

export function withTenantContext(handler) {
  return async (request, ...args) => {
    try {
      const user = await getCurrentUserAsync(request) || getCurrentUser(request);
      if (!user) {
        return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), {
          status: 401,
          headers: { 'content-type': 'application/json' }
        });
      }
      if (user.tenantId === '__none__') {
        return new Response(JSON.stringify({ success: false, error: 'Forbidden' }), {
          status: 403,
          headers: { 'content-type': 'application/json' }
        });
      }
      if (user.isOperator) {
        assertAllowedMcpTool(user.allowedTools, request);
      }
      if (user.isOperator && !isMasterOperator(user)) {
        const requiredAnyScopes = resolveRequiredOperatorScopeForRequest(request);
        if (Array.isArray(requiredAnyScopes) && requiredAnyScopes.length > 0) {
          const userScopes = Array.isArray(user.scopes) ? user.scopes : [];
          const hasAnyScope = requiredAnyScopes.some(scope => userScopes.includes(scope));
          if (!hasAnyScope) {
            return new Response(JSON.stringify({
              success: false,
              code: 'OPERATOR_SCOPE_FORBIDDEN',
              error_code: 'OPERATOR_SCOPE_FORBIDDEN',
              error: `Scope operator tidak mencukupi (membutuhkan salah satu: ${requiredAnyScopes.join(' atau ')}).`
            }), {
              status: 403,
              headers: { 'content-type': 'application/json' }
            });
          }
        }
      }
      return await tenantContext.run(user.tenantId || 'default_tenant', () => handler(request, ...args, user));
    } catch (err) {
      if (err instanceof OperatorAuthError || err?.name === 'OperatorAuthError') {
        return new Response(JSON.stringify({
          success: false,
          code: err.code,
          error_code: err.code,
          error: err.message
        }), {
          status: err.status || 403,
          headers: { 'content-type': 'application/json' }
        });
      }
      console.error('[API Wrapper Error]', err);
      return new Response(JSON.stringify({ success: false, error: err.message }), {
        status: err.status || 500,
        headers: { 'content-type': 'application/json' }
      });
    }
  };
}

export function withYouTubeStudioAccess(mode, handler) {
  return withTenantContext(async (request, context, user) => {
    const isMenuDisabled = user.tenantDisabledMenus?.includes('youtube_studio');
    const hasPermission = user.menuPermissions?.includes('youtube_studio');
    
    if (isMenuDisabled || !hasPermission) {
      return new Response(JSON.stringify({ success: false, error: 'Forbidden' }), {
        status: 403,
        headers: { 'content-type': 'application/json' }
      });
    }
    return await handler(request, context, user);
  });
}

export function isTenantMenuDisabled(user, menuKey) {
  if (!user || user.role === 'superadmin') return false;
  return Array.isArray(user.tenantDisabledMenus) && user.tenantDisabledMenus.includes(menuKey);
}

export function isMasterOperator(user) {
  if (!user?.isOperator) return false;
  if (user.isMaster === true) return true;
  const scopes = Array.isArray(user.scopes) ? user.scopes : [];
  return scopes.includes('tenant:superadmin') || scopes.includes('system:admin') || scopes.includes('*');
}

export function requireOperatorScope(user, requiredScope) {
  if (!user?.isOperator) return null;
  if (isMasterOperator(user)) return null;
  const scopes = Array.isArray(user.scopes) ? user.scopes : [];
  if (requiredScope && scopes.includes(requiredScope)) return null;
  return new Response(JSON.stringify({
    success: false,
    error_code: 'SCOPE_REQUIRED',
    error: `Operator token requires scope "${requiredScope}".`,
    tenant_id: user.tenantId || null
  }), {
    status: 403,
    headers: { 'content-type': 'application/json' }
  });
}

export function checkUniverseManagerAccess(user, requiredScope = 'content:read') {
  if (isTenantMenuDisabled(user, 'universe_manager')) {
    return new Response(JSON.stringify({
      success: false,
      error_code: 'MENU_DISABLED',
      error: 'Akses ditolak: Modul Universe Manager dinonaktifkan untuk tenant ini.',
      tenant_id: user?.tenantId || null
    }), {
      status: 403,
      headers: { 'content-type': 'application/json' }
    });
  }
  return requireOperatorScope(user, requiredScope);
}

export function withAutoPipelineAccess(handler) {
  return withTenantContext(async (request, context, user) => {
    if (isTenantMenuDisabled(user, 'auto_pipeline')) {
      return new Response(JSON.stringify({ success: false, error: 'Akses ditolak: Modul Auto Pipeline dinonaktifkan untuk tenant ini.' }), {
        status: 403,
        headers: { 'content-type': 'application/json' }
      });
    }
    return await handler(request, context, user);
  });
}

export function withThreadsLabsAccess(handler) {
  return withTenantContext(async (request, context, user) => {
    if (isTenantMenuDisabled(user, 'threads_labs')) {
      return new Response(JSON.stringify({ success: false, error: 'Akses ditolak: Modul Threads Labs dinonaktifkan untuk tenant ini.' }), {
        status: 403,
        headers: { 'content-type': 'application/json' }
      });
    }
    return await handler(request, context, user);
  });
}

export function withProductResearchAccess(handler) {
  return withTenantContext(async (request, ...rest) => {
    const user = rest[rest.length - 1];
    if (user?.isOperator) {
      return new Response(JSON.stringify({
        success: false,
        code: 'WEB_SESSION_REQUIRED',
        error: 'Endpoint Radar Produk hanya tersedia untuk sesi pengguna web yang berwenang.'
      }), {
        status: 403,
        headers: { 'content-type': 'application/json' }
      });
    }
    if (isTenantMenuDisabled(user, 'product_research')) {
      return new Response(JSON.stringify({
        success: false,
        error: 'Akses ditolak: Modul Radar Produk dinonaktifkan untuk tenant ini.'
      }), {
        status: 403,
        headers: { 'content-type': 'application/json' }
      });
    }
    const isAdmin = user?.role === 'admin';
    const hasMenuPermission = Array.isArray(user?.menuPermissions) && user.menuPermissions.includes('product_research');
    if (!isAdmin && !hasMenuPermission) {
      return new Response(JSON.stringify({
        success: false,
        error: 'Akses ditolak: Anda tidak memiliki izin menu Radar Produk.'
      }), {
        status: 403,
        headers: { 'content-type': 'application/json' }
      });
    }
    return await handler(request, ...rest);
  });
}
