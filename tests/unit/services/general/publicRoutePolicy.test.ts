import { appRoutes } from '@/app/router';
import {
  ANONYMOUS_ROUTE_PATHS,
  isAnonymousAllowedPath,
  LOGIN_PATH,
  OAUTH_CONSENT_PATH,
  resolveSafeLoginRedirect,
} from '@/services/general/publicRoutePolicy';
import fs from 'node:fs';
import path from 'node:path';
import { isValidElement, type ReactElement } from 'react';
import { Navigate, type RouteObject } from 'react-router';

const joinRoutePath = (parentPath: string, childPath?: string): string | undefined => {
  if (!childPath) {
    return undefined;
  }
  if (childPath === '*' || childPath.startsWith('/')) {
    return childPath;
  }
  const normalizedParent = parentPath.endsWith('/') ? parentPath.slice(0, -1) : parentPath;
  return `${normalizedParent}/${childPath}`;
};

const collectConfiguredPaths = (
  routes: readonly RouteObject[],
  parentPath = '',
): readonly string[] =>
  routes.flatMap((route) => {
    const fullPath = joinRoutePath(parentPath, route.path);
    const nextParent = fullPath && fullPath !== '*' ? fullPath : parentPath;
    return [
      ...(fullPath ? [fullPath] : []),
      ...collectConfiguredPaths(route.children ?? [], nextParent),
    ];
  });

const findRouteByPath = (
  routes: readonly RouteObject[],
  targetPath: string,
  parentPath = '',
): RouteObject | undefined => {
  for (const route of routes) {
    const fullPath = joinRoutePath(parentPath, route.path);
    if (fullPath === targetPath) {
      return route;
    }
    const nextParent = fullPath && fullPath !== '*' ? fullPath : parentPath;
    const nested = findRouteByPath(route.children ?? [], targetPath, nextParent);
    if (nested) {
      return nested;
    }
  }
  return undefined;
};

const anonymousRoutePathSet = new Set<string>(ANONYMOUS_ROUTE_PATHS);
const configuredProtectedPaths = [...new Set(collectConfiguredPaths(appRoutes))]
  .filter((path) => path !== '*')
  .filter((path) => !anonymousRoutePathSet.has(path));
const caseVariantProtectedPaths = configuredProtectedPaths
  .map((path) => path.replace(/[a-z]/u, (character) => character.toUpperCase()))
  .filter((path, index) => path !== configuredProtectedPaths[index]);

const publicRoot = path.resolve(process.cwd(), 'public');
const collectPublicHtmlPaths = (directory: string): readonly string[] =>
  fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        return collectPublicHtmlPaths(absolutePath);
      }
      return entry.name.endsWith('.html')
        ? [`/${path.relative(publicRoot, absolutePath).split(path.sep).join('/')}`]
        : [];
    })
    .sort();

describe('anonymous route policy', () => {
  it('keeps anonymous entry limited to login/recovery and the self-verifying consent route', () => {
    expect(ANONYMOUS_ROUTE_PATHS).toEqual([
      LOGIN_PATH,
      '/user/login/password_forgot',
      '/user/login/password_reset',
      OAUTH_CONSENT_PATH,
    ]);
  });

  it.each(ANONYMOUS_ROUTE_PATHS)('allows the explicit anonymous entry route %s', (pathname) => {
    expect(isAnonymousAllowedPath(pathname)).toBe(true);
  });

  it.each(configuredProtectedPaths)('protects the configured application route %s', (pathname) => {
    expect(isAnonymousAllowedPath(pathname)).toBe(false);
  });

  it.each(caseVariantProtectedPaths)(
    'protects the case-variant configured application route %s',
    (pathname) => {
      expect(isAnonymousAllowedPath(pathname)).toBe(false);
    },
  );

  it.each([
    '/missing-page',
    '/umi/plugin/openapi',
    '/Review',
    '/Tgdata/processes',
    '/User/Login',
    '/user/login/',
    '/user/login///',
  ])('fails closed for unmatched or case-variant route %s', (pathname) => {
    expect(isAnonymousAllowedPath(pathname)).toBe(false);
  });

  it('keeps the root redirect contract explicit without making root anonymous', () => {
    const rootRoute = findRouteByPath(appRoutes, '/');
    expect(rootRoute).toBeDefined();
    expect(isValidElement(rootRoute?.element)).toBe(true);
    const redirectElement = rootRoute?.element as ReactElement<{ to?: string; replace?: boolean }>;
    expect(redirectElement.type).toBe(Navigate);
    expect(redirectElement.props).toEqual(
      expect.objectContaining({ to: '/welcome', replace: true }),
    );
    expect(isAnonymousAllowedPath('/')).toBe(false);
    expect(isAnonymousAllowedPath('/welcome')).toBe(false);
  });

  it.each([
    [
      '/oauth/consent?authorization_id=jteae32pgurfg3oqqppq2yravsyh4ezw',
      '/oauth/consent?authorization_id=jteae32pgurfg3oqqppq2yravsyh4ezw',
    ],
    ['/welcome#section', '/welcome#section'],
    ['https://evil.example/callback', '/'],
    ['//evil.example/callback', '/'],
    ['/\\evil.example/callback', '/'],
    ['/\t/evil.example/callback', '/'],
    ['javascript:alert(1)', '/'],
    [null, '/'],
  ] as const)('resolves post-login redirect %s to %s', (redirect, expected) => {
    expect(resolveSafeLoginRedirect(redirect)).toBe(expected);
  });

  it('keeps SPA-external HTML limited to error, maintenance, consent and legal documents', () => {
    expect(collectPublicHtmlPaths(publicRoot)).toEqual([
      '/404.html',
      '/maintenance.html',
      '/oauth-consent-bridge.html',
      '/privacy_notice.html',
      '/terms_of_use.html',
    ]);
  });
});
