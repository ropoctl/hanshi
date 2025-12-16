import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Loading from './pages/Loading';
import Practice from './pages/Practice';
import Lists from './pages/Lists';
import Settings from './pages/Settings';
import Connect from './pages/Connect';
import { initAuth } from './api';
import './App.css';

const App: React.FC = () => {
  useEffect(() => {
    initAuth().catch(console.error);
  }, []);

  return (
    <Router>
      <div className="app-container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/loading/:jobId" element={<Loading />} />
          <Route path="/practice" element={<Practice />} />
          <Route path="/lists" element={<Lists />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/connect" element={<Connect />} />
        </Routes>
      </div>
    </Router>
  );
};

export default App;
