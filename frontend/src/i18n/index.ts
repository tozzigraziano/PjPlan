import { useCallback } from 'react';
import { useUiStore, type Lang } from '../stores/ui';
import { en } from './en';
import { it } from './it';

export type MessageKey = keyof typeof it;
export type Params = Record<string, string | number>;
export type Dictionary = Readonly<Partial<Record<string, string>>>;

export const DICTIONARIES: Record<Lang, Dictionary> = { it, en };
export const FALLBACK_LANG: Lang = 'it';

/**
 * Traduzione con fallback: lingua richiesta → lingua di fallback (IT) → chiave stessa.
 * I segnaposto {nome} vengono sostituiti con i parametri.
 */
export function translate(
  dictionaries: Partial<Record<string, Dictionary>>,
  lang: string,
  key: string,
  params?: Params,
  fallbackLang: string = FALLBACK_LANG,
): string {
  const template = dictionaries[lang]?.[key] ?? dictionaries[fallbackLang]?.[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

export function hasMessage(key: string, lang: string = FALLBACK_LANG): boolean {
  return DICTIONARIES[lang as Lang]?.[key] !== undefined || DICTIONARIES[FALLBACK_LANG][key] !== undefined;
}

export type Translate = (key: MessageKey, params?: Params) => string;

export function useI18n(): { t: Translate; lang: Lang } {
  const lang = useUiStore((state) => state.lang);
  const t = useCallback<Translate>((key, params) => translate(DICTIONARIES, lang, key, params), [lang]);
  return { t, lang };
}

/** Traduzione fuori dai componenti React (es. messaggi d'errore nei toast). */
export function tNow(key: string, params?: Params): string {
  return translate(DICTIONARIES, useUiStore.getState().lang, key, params);
}
