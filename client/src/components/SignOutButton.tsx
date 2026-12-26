import { useState } from 'react'
import { useSession } from '../session'

/** Says so when signing out failed, because the person would still be signed in. */
export function SignOutButton({ label, failed, className }: { label: string; failed: string; className: string }) {
  const { signOut } = useSession()
  const [problem, setProblem] = useState(false)

  return (
    <>
      <button type="button" onClick={() => signOut().catch(() => setProblem(true))} className={className}>
        {label}
      </button>
      {problem && (
        <span role="alert" className="text-sm font-semibold text-error">
          {failed}
        </span>
      )}
    </>
  )
}
