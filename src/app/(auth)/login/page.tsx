// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
import { title } from '@/brand';
import { loginMessage } from '../login-message';
import { LoginForm } from './login-form';

export const metadata = { title: title('Sign in') };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; wait?: string }>;
}) {
  const { error, wait } = await searchParams;
  return <LoginForm message={loginMessage(error, wait)} />;
}
