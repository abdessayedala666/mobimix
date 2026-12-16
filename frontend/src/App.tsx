import { Navigate, Route, Routes } from "react-router-dom";
import { Header } from "./components/Header";
import { AccountPage } from "./pages/AccountPage";
import { HistoryPage } from "./pages/HistoryPage";
import { ResultsPage } from "./pages/ResultsPage";
import { SavedPage } from "./pages/SavedPage";
import { SearchPage } from "./pages/SearchPage";

export function App() {
  return (
    <div className="page">
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/results/:searchId" element={<ResultsPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/saved" element={<SavedPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/mixer" element={<Navigate to="/" replace />} />
          <Route path="/preferences" element={<Navigate to="/" replace />} />
          <Route path="/carnet" element={<Navigate to="/saved" replace />} />
          <Route path="*" element={<p className="empty">Cette page n'existe pas.</p>} />
        </Routes>
      </main>
      <footer className="footer">
        <span>MobiMix · projet universitaire, Nantes</span>
        <span>Données : Nantes Métropole Open Data · Naolib · IGN · Voi · ADEME</span>
      </footer>
    </div>
  );
}
