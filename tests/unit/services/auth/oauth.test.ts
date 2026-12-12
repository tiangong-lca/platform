import type { Mock } from 'vitest';
import {
  buildOAuthLoginPath,
  decideOAuthAuthorization,
  getOAuthAuthorizationDetails,
  getVerifiedOAuthSubject,
  isSafeOAuthCallbackUrl,
  listOAuthGrants,
  parseOAuthAuthorizationId,
  redirectToOAuthCallback,
  revokeOAuthGrant,
} from '@/services/auth/oauth';
import { supabase } from '@/services/supabase';

const mockAssignBrowserLocation = vi.fn();

vi.mock('@/utils/browserNavigation', () => ({
  __esModule: true,
  assignBrowserLocation: (...args: unknown[]) => mockAssignBrowserLocation(...args),
}));

vi.mock('@/services/supabase', () => ({
  supabase: {
    auth: {
      getClaims: vi.fn(),
      oauth: {
        getAuthorizationDetails: vi.fn(),
        approveAuthorization: vi.fn(),
        denyAuthorization: vi.fn(),
        listGrants: vi.fn(),
        revokeGrant: vi.fn(),
      },
    },
  },
}));

const auth = supabase.auth as unknown as {
  getClaims: Mock;
  oauth: {
    getAuthorizationDetails: Mock;
    approveAuthorization: Mock;
    denyAuthorization: Mock;
    listGrants: Mock;
    revokeGrant: Mock;
  };
};

const authorizationId = 'jteae32pgurfg3oqqppq2yravsyh4ezw';
const uppercaseUuidAuthorizationId = '123E4567-E89B-42D3-A456-426614174000';

describe('OAuth auth service', () => {
  beforeEach(() => vi.clearAllMocks());

  it('accepts one bounded opaque authorization_id without normalization', () => {
    expect(parseOAuthAuthorizationId(`?authorization_id=${authorizationId}`)).toBe(authorizationId);
    expect(parseOAuthAuthorizationId(`?authorization_id=${uppercaseUuidAuthorizationId}`)).toBe(
      uppercaseUuidAuthorizationId,
    );
    expect(parseOAuthAuthorizationId('')).toBeNull();
    expect(parseOAuthAuthorizationId('?authorization_id=javascript:alert(1)')).toBeNull();
    expect(parseOAuthAuthorizationId('?authorization_id=unsafe%2Fsegment')).toBeNull();
    expect(parseOAuthAuthorizationId('?authorization_id=.')).toBeNull();
    expect(parseOAuthAuthorizationId('?authorization_id=%2E%2E')).toBeNull();
    expect(parseOAuthAuthorizationId(`?authorization_id=${'a'.repeat(257)}`)).toBeNull();
    expect(
      parseOAuthAuthorizationId(
        `?authorization_id=${authorizationId}&authorization_id=${authorizationId}`,
      ),
    ).toBeNull();
  });

  it('builds a same-origin relative login continuation and rejects arbitrary redirects', () => {
    expect(buildOAuthLoginPath(authorizationId)).toBe(
      `/user/login?redirect=${encodeURIComponent(
        `/oauth/consent?authorization_id=${authorizationId}`,
      )}`,
    );
    expect(() => buildOAuthLoginPath('https://evil.example/callback')).toThrow(
      'Invalid OAuth authorization request',
    );
    expect(() => buildOAuthLoginPath('..')).toThrow('Invalid OAuth authorization request');
    expect(buildOAuthLoginPath(uppercaseUuidAuthorizationId)).toContain(
      encodeURIComponent(uppercaseUuidAuthorizationId),
    );
  });

  it.each([
    ['https://mcp.tiangong.earth/callback?code=one', true],
    ['http://127.0.0.1:43821/callback', true],
    ['http://localhost:43821/callback', true],
    ['http://[::1]:43821/callback', true],
    ['http://mcp.example/callback', false],
    ['javascript:alert(1)', false],
    ['data:text/html,unsafe', false],
    ['https://user:password@example.com/callback', false],
    ['/relative/callback', false],
    [`https://example.com/${'a'.repeat(4096)}`, false],
  ])('validates OAuth callback %s as %s', (callback, expected) => {
    expect(isSafeOAuthCallbackUrl(callback)).toBe(expected);
  });

  it('redirects a safe browser callback and rejects an unsafe one', () => {
    expect(redirectToOAuthCallback(window.location.href)).toBe(true);
    expect(mockAssignBrowserLocation).toHaveBeenCalledWith(window.location, window.location.href);
    expect(redirectToOAuthCallback('javascript:alert(1)')).toBe(false);
    expect(mockAssignBrowserLocation).toHaveBeenCalledTimes(1);
  });

  it('uses getClaims for identity verification', async () => {
    auth.getClaims.mockResolvedValueOnce({
      data: { claims: { sub: 'user-1' } },
      error: null,
    });
    expect(await getVerifiedOAuthSubject()).toBe('user-1');

    auth.getClaims.mockResolvedValueOnce({ data: null, error: new Error('invalid') });
    expect(await getVerifiedOAuthSubject()).toBeNull();

    auth.getClaims.mockResolvedValueOnce({ data: { claims: { sub: '' } }, error: null });
    expect(await getVerifiedOAuthSubject()).toBeNull();

    auth.getClaims.mockResolvedValueOnce({ data: { claims: { sub: 42 } }, error: null });
    expect(await getVerifiedOAuthSubject()).toBeNull();
  });

  it('delegates authorization details and decisions to the Supabase OAuth API', async () => {
    const detailsResponse = { data: { authorization_id: authorizationId }, error: null };
    auth.oauth.getAuthorizationDetails.mockResolvedValueOnce(detailsResponse);
    await expect(getOAuthAuthorizationDetails(authorizationId)).resolves.toBe(detailsResponse);
    expect(auth.oauth.getAuthorizationDetails).toHaveBeenCalledWith(authorizationId);

    const decisionResponse = {
      data: { redirect_url: 'https://mcp.tiangong.earth/callback?code=one' },
      error: null,
    };
    auth.oauth.approveAuthorization.mockResolvedValueOnce(decisionResponse);
    auth.oauth.denyAuthorization.mockResolvedValueOnce(decisionResponse);

    await expect(decideOAuthAuthorization(authorizationId, 'approve')).resolves.toBe(
      decisionResponse,
    );
    expect(auth.oauth.approveAuthorization).toHaveBeenCalledWith(authorizationId, {
      skipBrowserRedirect: true,
    });
    await expect(decideOAuthAuthorization(authorizationId, 'deny')).resolves.toBe(decisionResponse);
    expect(auth.oauth.denyAuthorization).toHaveBeenCalledWith(authorizationId, {
      skipBrowserRedirect: true,
    });
  });

  it('lists and revokes user grants through Supabase Auth', async () => {
    const grantsResponse = { data: [], error: null };
    const revokeResponse = { data: {}, error: null };
    auth.oauth.listGrants.mockResolvedValueOnce(grantsResponse);
    auth.oauth.revokeGrant.mockResolvedValueOnce(revokeResponse);

    await expect(listOAuthGrants()).resolves.toBe(grantsResponse);
    await expect(revokeOAuthGrant('client-1')).resolves.toBe(revokeResponse);
    expect(auth.oauth.revokeGrant).toHaveBeenCalledWith({ clientId: 'client-1' });
  });
});
