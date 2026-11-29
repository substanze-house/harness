import { useSettings } from '@/stores/settings';
import { setUiLanguage } from './ui-locale';
/** Subscribe without remounting a view, so drafts and open dialogs survive. */
export function useUiLanguage() {
 const lang = useSettings(state => state.lang);
 setUiLanguage(lang);
 return lang;
}
