import { createRoot } from 'react-dom/client';
import { PwaInstallPrompt } from '../../src/components/ui/PwaInstallPrompt';
import './install.css';

const mount = document.getElementById('install-prompt');
if (mount) createRoot(mount).render(<PwaInstallPrompt />);
