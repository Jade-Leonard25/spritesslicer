import { signIn, signUp } from './auth-client';
import { completeDashboardSignIn } from './dashboard-redirect';

const form = document.querySelector<HTMLFormElement>('[data-email-auth]');
const errorMessage = document.querySelector<HTMLElement>('[data-auth-error]');
const submitButton = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
const state = new URLSearchParams(window.location.search).get('state');

if (state) {
  document.querySelectorAll<HTMLAnchorElement>('[data-auth-switch]').forEach((link) => {
    const target = new URL(link.href);
    target.searchParams.set('state', state);
    link.href = target.href;
  });
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!form || !submitButton) return;

  submitButton.disabled = true;
  if (errorMessage) {
    errorMessage.hidden = true;
    errorMessage.textContent = '';
  }

  const values = new FormData(form);
  const email = String(values.get('email') ?? '').trim();
  const password = String(values.get('password') ?? '');
  const mode = form.dataset.emailAuth;

  try {
    const result =
      mode === 'signup'
        ? await signUp.email({
            name: String(values.get('name') ?? '').trim(),
            email,
            password,
          })
        : await signIn.email({ email, password });
    if (result.error) throw new Error(result.error.message || 'Email sign-in failed.');
    await completeDashboardSignIn(state);
  } catch (error) {
    if (errorMessage) {
      errorMessage.textContent = error instanceof Error ? error.message : 'Email sign-in failed.';
      errorMessage.hidden = false;
    }
    submitButton.disabled = false;
  }
});
