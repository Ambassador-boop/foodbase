'use client'

/**
 * The last resort: the root layout itself failed.
 *
 * It cannot use the design system's components, because the stylesheet may be
 * what broke. So the colours are written inline, from the same tokens, and the
 * page is still one heading, one sentence and one button.
 */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '12px',
          padding: '24px',
          textAlign: 'center',
          background: '#fdf5ea',
          color: '#1F1611',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Arial, sans-serif',
        }}
      >
        <h1 style={{ fontSize: '28px', lineHeight: '34px', margin: 0 }}>Something went wrong</h1>
        <p style={{ margin: 0, maxWidth: '44ch', fontSize: '16px', lineHeight: '24px', color: '#6b5f55' }}>
          FoodBase could not load. Try again in a moment.
        </p>
        <button
          type="button"
          onClick={reset}
          style={{
            marginTop: '8px',
            height: '44px',
            padding: '0 20px',
            borderRadius: '8px',
            border: 'none',
            background: '#8C3800',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          Try again
        </button>
      </body>
    </html>
  )
}
