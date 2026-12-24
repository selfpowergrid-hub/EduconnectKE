// Every shared part on one page: http://localhost:5173/tools/ui-gallery/ while
// "npm run dev" is running. It is not part of the built app.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import { FeedbackProvider } from '../../src/ui';
import Gallery from './Gallery.jsx';

createRoot(document.getElementById('root')).render(<StrictMode><FeedbackProvider><Gallery /></FeedbackProvider></StrictMode>);
