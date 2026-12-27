import './opening.css';
import { DEMON_FORM_VFX_ASSETS } from './art/demonFormVfxCatalog.js';

for (const { cssProperty, url } of Object.values(DEMON_FORM_VFX_ASSETS)) {
  document.documentElement.style.setProperty(cssProperty, `url("${url}")`);
}
