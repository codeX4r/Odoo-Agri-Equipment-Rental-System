import { MotionConfig } from 'motion/react'
import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { PortalShimmer } from './components/Shimmer'
import { contentOf, type Language } from './languages'
import { LandingPage } from './pages/LandingPage'
import { PasswordPage } from './pages/PasswordPage'
import { RequestPage } from './pages/RequestPage'
import { SignInPage } from './pages/SignInPage'
import { StaffStore } from './portal/StaffStore'
import { useSavedLanguage } from './savedLanguage'
import { RequireRole, SessionProvider } from './SessionProvider'
import { Footer } from './sections/Footer'
import { Header } from './sections/Header'
import { useDocumentLanguage } from './useDocumentLanguage'

// Farmers visiting the public site do not download the staff pages.
const StaffPortal = lazy(() => import('./portal/StaffPortal'))
const LivePortal = lazy(() => import('./portal/LivePortal'))
const livePortals = ['mechanic', 'operator', 'farmer'] as const

/** The router does not scroll by itself. Go to the linked section, or to the top of a new page. */
function ScrollToLocation() {
  const { pathname, hash, key } = useLocation()

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
    else window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash, key])

  return null
}

type PublicLayoutProps = { language: Language; setLanguage: (language: Language) => Promise<void> }

function PublicLayout({ language, setLanguage }: PublicLayoutProps) {
  useDocumentLanguage(language)
  const text = contentOf(language)

  return (
    <div className="relative">
      <div aria-hidden className="clouds absolute inset-x-0 top-0 h-[460px] mask-b-from-50%" />
      <Header text={text} language={language} setLanguage={setLanguage} />
      <main className="relative">
        <Outlet />
      </main>
      <Footer text={text} />
    </div>
  )
}

export default function App() {
  // Farmers start in Hindi. Staff pages start in English. Both choices are remembered.
  const [language, setLanguage] = useSavedLanguage('language')
  const text = contentOf(language)

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToLocation />
        <SessionProvider>
          <StaffStore>
            <Suspense fallback={<PortalShimmer />}>
              <Routes>
                <Route element={<PublicLayout language={language} setLanguage={setLanguage} />}>
                  {/* The key restarts the landing animations when the language changes. */}
                  <Route path="/" element={<LandingPage key={language} text={text} />} />
                  <Route path="/request" element={<RequestPage text={text} language={language} />} />
                  <Route path="/sign-in" element={<SignInPage text={text} />} />
                  <Route path="/password" element={<PasswordPage text={text} />} />
                </Route>
                <Route path="/portal/manager/*" element={<RequireRole role="manager"><StaffPortal role="manager" /></RequireRole>} />
                <Route path="/portal/owner/*" element={<RequireRole role="owner"><StaffPortal role="owner" /></RequireRole>} />
                {livePortals.map((role) => (
                  <Route
                    key={role}
                    path={`/portal/${role}/*`}
                    element={
                      <RequireRole role={role}>
                        <LivePortal role={role} language={language} setLanguage={setLanguage} />
                      </RequireRole>
                    }
                  />
                ))}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </StaffStore>
        </SessionProvider>
      </BrowserRouter>
    </MotionConfig>
  )
}
