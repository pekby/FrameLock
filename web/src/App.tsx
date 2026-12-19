import { NavLink, Route, Routes } from 'react-router-dom'
import { REGISTRY, addressUrl, short } from './lib/chain'
import Home from './pages/Home'
import Record from './pages/Record'
import Verify from './pages/Verify'

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand" end>
          <span className="seal" aria-hidden="true" />
          Mühür
        </NavLink>
        <nav>
          <NavLink to="/kaydet">Kaydet</NavLink>
          <NavLink to="/dogrula">Doğrula</NavLink>
        </nav>
      </header>
      <main className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/kaydet" element={<Record />} />
          <Route path="/dogrula" element={<Verify />} />
          <Route path="/v/:sid" element={<Verify />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <footer className="footer">
        <span>Monad testnet üzerinde çalışır.</span>
        {REGISTRY && (
          <a className="mono" href={addressUrl(REGISTRY)} target="_blank" rel="noreferrer">
            Kontrat {short(REGISTRY)}
          </a>
        )}
        <a href="https://github.com/pekby/FrameLock" target="_blank" rel="noreferrer">
          GitHub
        </a>
      </footer>
    </div>
  )
}
