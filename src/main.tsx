import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { countVisit } from './lib/metrics';
import './styles.css';

if (window.top === window.self) countVisit();

// GitHub Pages cannot set frame-ancestors. Keep the photo UI out of embedded pages.
ReactDOM.createRoot(document.getElementById('root')!).render(window.top === window.self ? <React.StrictMode><App /></React.StrictMode> :
  <main><h1>사이트를 직접 열어 주세요</h1><a href={new URL(import.meta.env.BASE_URL, window.location.href).href} target="_blank" rel="noopener noreferrer">ANIMAL VIBE LAB 열기</a></main>);
