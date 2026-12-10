export default defineNuxtRouteMiddleware(async (to) => {
  const { authState, fetchMe } = useAuth();
  const isLoginRoute = to.path === '/login';

  if (!authState.value.checked) {
    await fetchMe();
  }

  if (!authState.value.authenticated && !isLoginRoute) {
    return navigateTo({
      path: '/login',
      query: to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
    });
  }

  if (authState.value.authenticated && isLoginRoute) {
    return navigateTo('/');
  }
});
