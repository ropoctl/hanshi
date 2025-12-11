import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import Loading from './pages/Loading';
import Practice from './pages/Practice';
import Lists from './pages/Lists';
import './App.css';

function App() {
  return (
    <Router>
      <div className="app-container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/loading/:jobId" element={<Loading />} />
          <Route path="/practice" element={<Practice />} />
          <Route path="/lists" element={<Lists />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;
