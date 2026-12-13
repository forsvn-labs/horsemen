// Fragments stay in the browser unless we include them in the sign-in return path.
if (location.hash) {
  const login = document.querySelector('a[href^="/auth/login?next="]');
  login.href += encodeURIComponent(location.hash);
}
