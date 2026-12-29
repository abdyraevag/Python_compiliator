import {createRoot} from 'react-dom/client';
// Local offline fonts (Latin + Cyrillic + Kyrgyz extended glyphs)
import '@fontsource/manrope/cyrillic-ext-400.css';
import '@fontsource/manrope/cyrillic-ext-500.css';
import '@fontsource/manrope/cyrillic-ext-600.css';
import '@fontsource/manrope/cyrillic-ext-700.css';
import '@fontsource/manrope/cyrillic-400.css';
import '@fontsource/manrope/cyrillic-500.css';
import '@fontsource/manrope/cyrillic-600.css';
import '@fontsource/manrope/cyrillic-700.css';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/jetbrains-mono/cyrillic-ext-400.css';
import '@fontsource/jetbrains-mono/cyrillic-ext-500.css';
import '@fontsource/jetbrains-mono/cyrillic-ext-600.css';
import '@fontsource/jetbrains-mono/cyrillic-400.css';
import '@fontsource/jetbrains-mono/cyrillic-500.css';
import '@fontsource/jetbrains-mono/cyrillic-600.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
