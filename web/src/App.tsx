import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { REGISTRY, addressUrl, short } from './lib/chain'
import Ack from './pages/Ack'
import Compare from './pages/Compare'
import Home from './pages/Home'
import Record from './pages/Record'
import Records from './pages/Records'
import Verify from './pages/Verify'

/** Her gezinmede kayıt sayfasını sıfırdan kurar (ör. teslimden sonra "İade kaydı yap"). */
function RecordRoute() {
  const location = useLocation()
  return <Record key={location.key} />
}

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand" end>
          <span className="brand-seal" aria-hidden="true" />
          Mühür
        </NavLink>
        <nav aria-label="Ana menü">
          <NavLink to="/kaydet">Kayıt yap</NavLink>
          <NavLink to="/kayitlarim">Kayıtlarım</NavLink>
          <NavLink to="/dogrula">Doğrula</NavLink>
        </nav>
      </header>
      <main className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/kaydet" element={<RecordRoute />} />
          <Route path="/kayitlarim" element={<Records />} />
          <Route path="/dogrula" element={<Verify />} />
          <Route path="/v/:sid" element={<Verify />} />
          <Route path="/onay/:sid" element={<Ack />} />
          <Route path="/karsilastir/:sid" element={<Compare />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <footer className="footer">
        <span>Monad testnet üzerinde çalışır</span>
        {REGISTRY && (
          <a className="num" href={addressUrl(REGISTRY)} target="_blank" rel="noreferrer">
            Kontrat {short(REGISTRY)}
          </a>
        )}
        <a href="https://github.com/pekby/FrameLock" target="_blank" rel="noreferrer">
          Kaynak kod
        </a>
      </footer>
    </div>
  )
}
