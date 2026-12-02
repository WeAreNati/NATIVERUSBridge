import { mountBridgeWidget } from '../ui/bridgeWidget';
import { bootPage } from './common';

bootPage();
mountBridgeWidget(document.getElementById('bridge')!, { compact: true });
