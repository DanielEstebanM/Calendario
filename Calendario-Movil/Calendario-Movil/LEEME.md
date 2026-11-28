# Calendario – versión móvil

Es una copia **independiente** de la app: no toca nada del proyecto del PC.
Funciona como PWA (una web que se instala en el móvil y va sin conexión).
Los datos se guardan en el propio móvil (no se sincronizan con el PC).

## Instalarla en el móvil

La carpeta `web/` es la app. Necesita estar en una dirección **https** para poder instalarse:

1. Sube la carpeta `web/` a un hosting gratuito, por ejemplo:
   - **Netlify Drop** (app.netlify.com/drop): arrastra la carpeta `web` y te da un enlace.
   - **GitHub Pages**: sube el contenido de `web/` a un repositorio y activa Pages.
2. Abre el enlace en el móvil.
   - **Android (Chrome):** menú ⋮ → *Instalar aplicación*.
   - **iPhone (Safari):** botón compartir → *Añadir a pantalla de inicio*.
3. Ábrela desde el icono. La primera vez necesita conexión; después funciona sin ella.

## Pasar tus datos entre el PC y el móvil

En el dispositivo de origen: menú de exportar → *Calendario completo (.json)*.
En el de destino: menú de importar → *Calendario completo (.json)* y elegir el archivo.

La app mira si el archivo es **el mismo calendario con cambios** o **uno distinto**:

- **Mismo calendario** (coinciden muchos eventos y documentos): te deja elegir
  - **Fusionar**: añade lo nuevo y actualiza lo que cambió, sin borrar nada. Si algo está en los dos
    sitios y es distinto, gana la versión más reciente (si no tiene fecha, la del archivo).
  - **Sobrescribir**: sustituye todos tus datos por los del archivo.
- **Calendario distinto** (casi no coincide nada): no se fusiona; solo se ofrece reemplazar.
- Si en este dispositivo no tienes datos, simplemente se carga.

Lo que borres en un dispositivo no se borra en el otro al fusionar. Los Word/PDF importados no viajan
en el .json: hay que importarlos de nuevo en cada dispositivo. Siempre puedes pulsar *Deshacer*.

## Actualizarla cuando cambies la app del PC

Desde esta carpeta, con Node instalado:

    node generar.js "C:\ruta\a\tu\proyecto\Calendario"

Vuelve a crear `web/` a partir del proyecto del PC (solo lo lee). Después súbela de nuevo al hosting.

## Diferencias con el PC

- "Abrir con otro programa" abre la hoja de compartir del móvil; los Word se descargan.
- Los avisos de recordatorio funcionan con la app abierta o en segundo plano reciente; el móvil puede
  dormirla, y entonces no avisa.
- No hay copias automáticas en carpeta: usa exportar para guardar copias.
- Los datos viven en el navegador: si borras los datos del sitio, se pierden. Exporta copias de vez en cuando.
