import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import '../../app/ui/style.css';
import './style.css';

createRoot(document.getElementById('app')).render(<App />);
