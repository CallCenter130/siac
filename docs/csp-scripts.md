# script-src sin unsafe-inline

`index.html` y `public/extensiones/index.html` no tienen scripts en línea. El build de Vite emite `<script type="module" src="/assets/…">`. Por eso `script-src` ya no lleva `'unsafe-inline'`.

Siguen permitidos los hosts de reCAPTCHA Enterprise y App Check: `https://www.google.com`, `https://www.gstatic.com`, `https://www.recaptcha.net`, `https://apis.google.com`, además de `script.google.com` (JSONP del Web App).

`style-src` conserva `'unsafe-inline'`: la página de la extensión trae un `<style>` y la UI usa estilos en el elemento. Este hallazgo no pedía quitarlo.

pdfobject 2.1.1 no está en el proyecto. Los PDF de ventanilla y supervisión los genera `jspdf`, empaquetado por Vite, sin CDN. No hay URL a la que poner `integrity`.
