/**
 * Costanti del tema condivise fra server e client.
 *
 * Stanno fuori da `lib/theme.ts` perché quel modulo è `'use client'`: un
 * componente server che ne importasse una stringa riceverebbe un riferimento
 * client, non il testo dello script.
 */

export const THEME_KEY = 'smart-meteo-theme';

/**
 * Lo script che gira nel <head>, prima dell'idratazione: scrive `data-theme`
 * prima del primo disegno, così chi ha scelto lo scuro non vede un lampo di
 * chiaro a ogni caricamento.
 */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}`;
