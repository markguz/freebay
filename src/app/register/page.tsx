import { Suspense } from 'react';
import { Gavel } from 'lucide-react';
import RegisterForm from './RegisterForm';

export default function RegisterPage() {
  return (
    <main
      role="main"
      className="min-h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center px-4 py-12 sm:px-6 lg:px-8"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="w-11 h-11 mx-auto rounded-xl bg-blue-600 text-white flex items-center justify-center mb-3 shadow-xs">
            <Gavel className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Create Your FreeBay Account
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Sign up to start bidding and claiming items
          </p>
        </div>

        <Suspense
          fallback={
            <div className="flex items-center justify-center p-8" role="status" aria-label="Loading">
              <span className="animate-spin rounded-full h-8 w-8 border-3 border-blue-600 border-t-transparent" />
            </div>
          }
        >
          <RegisterForm />
        </Suspense>
      </div>
    </main>
  );
}
