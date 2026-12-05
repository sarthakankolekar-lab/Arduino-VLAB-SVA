import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { VirtualLabPage } from './pages/VirtualLabPage';

export function App() {
  return (
    <BrowserRouter>
      <div className="engineering-grid-bg min-h-screen text-[var(--text-main)]">
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/virtual-lab" element={<VirtualLabPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
