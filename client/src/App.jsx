import { Routes, Route } from 'react-router-dom';
import Home from './pages/Home.jsx';
import AdaptiveLesson from './pages/AdaptiveLesson.jsx';
import ChatbotWidget from './components/ChatbotWidget.jsx';
import './App.css';

function App() {
  return (
    <div className="app-shell">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/lesson/:disorder" element={<AdaptiveLesson />} />
      </Routes>
      <ChatbotWidget />
    </div>
  );
}

export default App;
