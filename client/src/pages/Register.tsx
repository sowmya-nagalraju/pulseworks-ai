
import { useState, type FormEvent } from 'react'
import {
  Activity,
  UserRound,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react'

import { useAuth } from '../context/AuthContext'

interface RegisterProps {
  onShowLogin: () => void
}

function Register({ onShowLogin }: RegisterProps) {
  const { register } = useAuth()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const passwordChecks = [
    {
      label: 'At least 12 characters',
      valid: password.length >= 12,
    },
    {
      label: 'One lowercase letter',
      valid: /[a-z]/.test(password),
    },
    {
      label: 'One uppercase letter',
      valid: /[A-Z]/.test(password),
    },
    {
      label: 'One number',
      valid: /[0-9]/.test(password),
    },
    {
      label: 'One special character',
      valid: /[^A-Za-z0-9]/.test(password),
    },
  ]

  const passwordIsValid = passwordChecks.every(
    (check) => check.valid
  )

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setError('')

    if (name.trim().length < 2) {
      setError('Name must contain at least 2 characters.')
      return
    }

    if (!passwordIsValid) {
      setError('Please satisfy all password requirements.')
      return
    }

    setIsSubmitting(true)

    try {
      await register(name.trim(), email.trim(), password)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Registration failed. Please try again.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0B1426] px-4 py-10">
      <div className="w-full max-w-md">

        <div className="mb-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-950/40">
            <Activity size={30} className="text-white" />
          </div>

          <h1 className="mt-5 text-3xl font-bold tracking-tight text-white">
            PulseWorks
          </h1>

          <p className="mt-2 text-xs font-semibold tracking-[4px] text-indigo-300">
            AI WORKSPACE
          </p>
        </div>

        <div className="rounded-2xl border border-slate-700 bg-[#14223A] p-6 shadow-2xl sm:p-8">

          <div className="mb-7">
            <h2 className="text-2xl font-bold text-white">
              Create your account
            </h2>

            <p className="mt-2 text-sm text-slate-400">
              Join PulseWorks and start collaborating securely.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">

            <div>
              <label
                htmlFor="register-name"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Full Name
              </label>

              <div className="relative">
                <UserRound
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  id="register-name"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter your name"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Email Address
              </label>

              <div className="relative">
                <Mail
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  id="register-email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter your email"
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Password
              </label>

              <div className="relative">
                <LockKeyhole
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  id="register-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={72}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Create a strong password"
                  className={`${inputClass} pr-12`}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>

              <div className="mt-3 rounded-xl border border-slate-700 bg-[#0B1426] p-4">
                <p className="mb-3 text-xs font-semibold text-slate-300">
                  Password requirements
                </p>

                <div className="grid grid-cols-1 gap-2">
                  {passwordChecks.map((check) => (
                    <div
                      key={check.label}
                      className="flex items-center gap-2 text-xs"
                    >
                      {check.valid ? (
                        <CheckCircle2
                          size={15}
                          className="text-emerald-400"
                        />
                      ) : (
                        <XCircle
                          size={15}
                          className="text-slate-500"
                        />
                      )}

                      <span
                        className={
                          check.valid
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                        }
                      >
                        {check.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !passwordIsValid}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Creating account...' : 'Create Account'}

              {!isSubmitting && <ArrowRight size={18} />}
            </button>
          </form>

          <div className="mt-7 border-t border-slate-700 pt-6 text-center">
            <p className="text-sm text-slate-400">
              Already have an account?{' '}
              <button
                type="button"
                onClick={onShowLogin}
                className="font-semibold text-indigo-400 transition hover:text-indigo-300"
              >
                Sign In
              </button>
            </p>
          </div>

          <p className="mt-5 text-center text-xs text-slate-500">
            New accounts receive Member access by default.
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          Secure enterprise workspace · PulseWorks AI
        </p>
      </div>
    </div>
  )
}

export default Register
