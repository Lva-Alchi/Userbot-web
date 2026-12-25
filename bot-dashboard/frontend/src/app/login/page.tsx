'use client'

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm p-7">
        <h1 className="text-xl font-semibold">Bot Dashboard</h1>
        <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>
          Manage your WhatsApp and Telegram bots, feature configs and live status.
        </p>
        {/* Same-origin proxy path: keeps the OAuth state cookie on one origin. */}
        <a className="btn btn-primary mt-6 w-full" href="/api/auth/google">
          Continue with Google
        </a>
        <p className="mt-4 text-xs" style={{ color: 'var(--muted)' }}>
          Sessions are httpOnly cookies issued by the API. Google OAuth must be configured in the API env.
        </p>
      </div>
    </main>
  )
}
