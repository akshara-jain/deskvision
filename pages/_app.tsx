import '../styles/globals.css'
import type { AppProps } from 'next/app'
import { Toaster } from 'sonner'

function MyApp({ Component, pageProps }: AppProps) {
  return (
    <>
      <Component {...pageProps} />
      <Toaster theme="dark" closeButton position="top-right" />
    </>
  )
}

export default MyApp
