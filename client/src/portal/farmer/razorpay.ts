export type Proof = { payment_id: string; signature: string }
type Checkout = { open: () => void }
declare global {
  interface Window {
    Razorpay?: new (options: object) => Checkout
  }
}

const address = 'https://checkout.razorpay.com/v1/checkout.js'
/** Only loaded when someone pays. */
const load = () =>
  new Promise<boolean>((done) => {
    if (window.Razorpay) return done(true)
    const script = Object.assign(document.createElement('script'), { src: address, onload: () => done(true), onerror: () => done(false) })
    document.head.append(script)
  })

/** Opens Razorpay's page. Gives null when it is closed without paying, and undefined when it could not open. */
export async function payWithRazorpay(key: string, order_id: string, description: string): Promise<Proof | null | undefined> {
  if (!(await load()) || !window.Razorpay) return undefined
  const { Razorpay } = window
  return new Promise((done) => {
    new Razorpay({
      key,
      order_id,
      description,
      name: 'Dharti Agri Rentals',
      theme: { color: '#2b2412' },
      handler: (paid: { razorpay_payment_id: string; razorpay_signature: string }) => done({ payment_id: paid.razorpay_payment_id, signature: paid.razorpay_signature }),
      modal: { ondismiss: () => done(null) },
    }).open()
  })
}
