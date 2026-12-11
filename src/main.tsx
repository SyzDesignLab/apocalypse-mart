import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/global.css';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Missing #app root');
createRoot(root).render(<StrictMode><App /></StrictMode>);
