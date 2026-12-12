import { load } from 'cheerio';
import { mergeResults, parseJsonLdFrom, parseMicrodata, parseOpenGraph } from '../jsonld';
import { parsePrestaShop } from '../prestashop';
import { parseShopify } from '../shopify';
import { parseWooCommerce } from '../woocommerce';
import {
  NOT_ORDERABLE_RE,
  availabilityFromText,
  findReleaseDate,
  findStockAlertUrl,
  visibleText,
} from '../heuristics';
import type { ListingResult, RetailerAdapter } from '../types';

/**
 * Adaptateur générique : JSON-LD schema.org Product/Offer, puis microdonnées schema.org
 * (itemprop), puis structure PrestaShop
 * (très courante chez les boutiques de jeux), puis WooCommerce, puis Shopify (objet produit), puis OpenGraph, puis heuristiques textuelles.
 */
export function parseGeneric(html: string, url: string): ListingResult {
  const $ = load(html);
  const jsonLd = parseJsonLdFrom($, url);
  const microdata = parseMicrodata($, url);
  const { visibleOut, ...prestashop } = parsePrestaShop($);
  const woocommerce = parseWooCommerce($);
  const shopify = parseShopify($);
  const og = parseOpenGraph($, url);
  const main = $('main').first().length ? $('main').first() : $('body');
  const text = visibleText($, main);

  const fallback: Partial<ListingResult> = {};
  if (
    !jsonLd.availability &&
    !microdata.availability &&
    !prestashop.availability &&
    !woocommerce.availability &&
    !shopify.availability
  )
    fallback.availability = availabilityFromText(text);
  const releaseDate = findReleaseDate(text);
  if (releaseDate) fallback.releaseDate = releaseDate;
  const stockAlertUrl = findStockAlertUrl($, main, url);
  if (stockAlertUrl) fallback.stockAlertUrl = stockAlertUrl;

  // Rupture affichée sur la fiche PrestaShop : prioritaire sur le JSON-LD et les microdonnées.
  const shown: Partial<ListingResult> =
    visibleOut || NOT_ORDERABLE_RE.test(text) ? { availability: 'OUT_OF_STOCK' } : {};
  return mergeResults(shown, jsonLd, microdata, prestashop, woocommerce, shopify, og, fallback);
}

export const genericAdapter: RetailerAdapter = {
  key: 'jsonld',
  name: 'Générique (JSON-LD)',
  domains: [],
  parse: parseGeneric,
  async fetchListing(url, ctx) {
    return parseGeneric(await ctx.fetchHtml(url), url);
  },
};
