/**
 * Kassa sababi/manbasi valyuta almashtirishni bildiradimi («Valyuta almashtirish», «Валюта айрибошлаш», …).
 * Bunday operatsiya oddiy Chiqim yoki Kirim bilan emas, faqat «Valyuta almashtirish» oynasida yoziladi:
 * u yerda bir valyutadan chiqim va ikkinchisiga kirim birga saqlanadi (cash_exchange).
 */
export function isCurrencyExchange(text: string): boolean {
  const s = text.trim().toLowerCase();
  return /(valyuta|valuta|валюта)/.test(s) && /(almash|alisht|ayirbosh|ayrbosh|алмаш|алишт|айирбош|айрибош|айрбош|обмен)/.test(s);
}
