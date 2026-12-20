import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createServer } from "vite";
import { getLocaleI18n, SUPPORTED_LOCALES } from "../src/shared/i18n/index.js";

test("localized navigation links resolve to the equivalent page under the Pages base", async (t) => {
  // Use the same Vite module loader as the prerender, including JSON imports.
  const vite = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false,
    server: { middlewareMode: true, ws: false },
    appType: "custom",
    logLevel: "silent",
  });
  t.after(() => vite.close());

  const { SITE_ROUTES, routeHref, resolveRoute } = await vite.ssrLoadModule("/src/app/routes.js");
  assert.deepEqual(Object.keys(SITE_ROUTES).sort(), [...SUPPORTED_LOCALES].sort());

  const referencePages = Object.keys(SITE_ROUTES["pt-BR"]).sort();
  const links = new Set();
  for (const locale of SUPPORTED_LOCALES) {
    assert.deepEqual(Object.keys(SITE_ROUTES[locale]).sort(), referencePages, locale);
    for (const [page, route] of Object.entries(SITE_ROUTES[locale])) {
      const link = routeHref(locale, page);
      const expected = { locale, page, route };
      assert.match(link, /^\/3dXess\//, `${locale}/${page}: missing deployment base`);
      assert.ok(!links.has(link), `duplicate localized link: ${link}`);
      links.add(link);
      assert.deepEqual(resolveRoute(link), expected, link);
      assert.deepEqual(resolveRoute(link.replace(/\/$/, "")), expected, link);
      assert.deepEqual(resolveRoute("/" + route), expected, `SSR path for ${link}`);
    }
  }

  assert.equal(routeHref("en", "practice"), "/3dXess/en/practice/");
  assert.equal(routeHref("zh-CN", "practice"), "/3dXess/zh-cn/practice/");
  assert.equal(routeHref("unknown", "practice"), "/3dXess/");
  assert.equal(resolveRoute("/3dXess/en/no-such-page/"), null);
});

test("concurrent localized requests use independent translations and fall back to Portuguese", async () => {
  const expectedPlay = { "pt-BR": "Jogar", en: "Play", es: "Jugar", "zh-CN": "对弈" };
  const translations = await Promise.all([...SUPPORTED_LOCALES, "unavailable"].map(getLocaleI18n));
  const english = translations[SUPPORTED_LOCALES.indexOf("en")];
  const portuguese = translations[SUPPORTED_LOCALES.indexOf("pt-BR")];
  const fallback = translations.at(-1);

  assert.equal(fallback.t("play"), "Jogar");
  assert.equal(fallback.resolvedLanguage, "pt-BR");
  assert.equal(english.t("play"), "Play");
  for (const [index, locale] of SUPPORTED_LOCALES.entries()) {
    const i18n = translations[index];
    assert.equal(i18n.resolvedLanguage, locale);
    assert.equal(i18n.t("play"), expectedPlay[locale]);
    for (const namespace of ["common", "home", "account"]) {
      const requiredKeys = Object.keys(portuguese.getResourceBundle("pt-BR", namespace));
      for (const key of requiredKeys) {
        const value = i18n.getResource(locale, namespace, key);
        assert.ok(typeof value === "string" && value.trim().length, `${locale}:${namespace}.${key}`);
      }
    }
  }
});
