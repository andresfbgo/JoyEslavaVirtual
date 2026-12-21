# Puente JoyEslavaWEB-SERIA → Joy Eslava Virtual

Objetivo: enlazar la sala virtual desde la web principal sin romper estilos/SEO,
y medir qué Reel convierte a Fourvenues y WhatsApp 658 275 490. Cero precios.

## 1. Snippet listo para pegar (sección destacada)

Sustituye `https://joyeslavavirtual.example/` por el dominio real al desplegar.
Pégalo donde quieras la sección; usa clases con prefijo `joy-virtual-` para no
chocar con la web principal y no carga Three.js hasta que el usuario entra.

```html
<section class="joy-virtual-bridge" aria-label="Joy Eslava Virtual">
  <style>
    .joy-virtual-bridge{background:#07060a;color:#f3e9d2;border:1px solid #c9a24b66;
      border-radius:18px;padding:28px 20px;text-align:center;font-family:Georgia,serif}
    .joy-virtual-bridge h2{color:#c9a24b;letter-spacing:.28em;margin:0 0 8px}
    .joy-virtual-bridge p{font-family:system-ui,sans-serif;color:#d8c9a3;margin:0 auto 18px;max-width:560px}
    .joy-virtual-bridge a{display:inline-block;background:#c9a24b;color:#171106;font-family:system-ui,sans-serif;
      font-weight:700;text-decoration:none;padding:13px 22px;border-radius:999px}
    .joy-virtual-float{position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:40;
      background:#171106;color:#e8c877;border:1px solid #c9a24b;border-radius:999px;padding:11px 16px;
      font:600 14px system-ui,sans-serif;text-decoration:none;box-shadow:0 8px 28px #0009}
  </style>
  <h2>JOY ESLAVA VIRTUAL</h2>
  <p>Entra con tu Instagram, crea tu avatar y elige tu sitio en pista, reservado o palco.</p>
  <a href="https://joyeslavavirtual.example/?utm_source=web_seria&utm_medium=bridge&utm_campaign=virtual_launch&utm_content=seccion">Entrar en la sala virtual</a>
</section>
<a class="joy-virtual-float" href="https://joyeslavavirtual.example/?utm_source=web_seria&utm_medium=bridge&utm_campaign=virtual_launch&utm_content=flotante">Joy Virtual</a>
```

Si el botón flotante tapa el dock móvil de la web principal, déjalo solo en
la sección destacada o súbelo con `bottom` hasta despejar el dock.

## 2. UTM por Reel (medir conversión)

Cada Reel enlaza a la sala con su contenido; la sala conserva UTM en
`sessionStorage`, las añade a Fourvenues y mete `Ref:` en WhatsApp.

```text
https://joyeslavavirtual.example/?utm_source=instagram&utm_medium=reel&utm_campaign=virtual_launch&utm_content=estas_en_la_pista_01
https://joyeslavavirtual.example/?utm_source=instagram&utm_medium=reel&utm_campaign=virtual_launch&utm_content=palco_vs_pista_01
https://joyeslavavirtual.example/?utm_source=instagram&utm_medium=reel&utm_campaign=virtual_launch&utm_content=que_sesion_llena_01
https://joyeslavavirtual.example/?utm_source=instagram&utm_medium=reel&utm_campaign=virtual_launch&utm_content=radio_joy_01
```

Lectura: en Fourvenues/analítica filtra por `utm_content`; en WhatsApp busca
`Ref: virtual_launch/<contenido>`. No pongas datos personales en UTM.

## 3. SEO y rendimiento

- La web principal solo enlaza: no incrustes la sala en iframe (SEO, WebView y
  rendimiento salen perdiendo).
- Canonical y OpenGraph viven en `web/index.html`; al tener dominio real,
  sustituye `joyeslavavirtual.example` en canonical, `og:url`, `og:image`,
  Twitter Card y `web/config.js`.
- Preview WhatsApp/Instagram: `web/assets/og-cover.svg` 1200×630. Algunos
  clientes prefieren PNG: exporta ese SVG a `og-cover.png` al desplegar y
  cambia solo las URLs de imagen.
- Three.js y módulos secundarios cargan con `import()` dinámico y pantalla
  negro/dorado con progreso real por etapas; la web principal no paga ese peso.

## 4. Checklist antes de publicar el puente

- [ ] Dominio real de Joy Virtual con HTTPS y canonical actualizado.
- [ ] Supabase creado, migraciones aplicadas y `web/config.js` con URL+anon.
- [ ] Enlace de sección y flotante probados en móvil sin tapar dock/CTA.
- [ ] Un Reel de prueba con UTM llega a Fourvenues y WhatsApp con `Ref:`.
- [ ] Sin precios, sin horarios ni edades inventados; siempre Joy Eslava.
