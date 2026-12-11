# Hermes Store

Catálogo público de aplicaciones para Android. Se publica en GitHub Pages y los APK se distribuyen mediante GitHub Releases. Los visitantes no necesitan cuenta para consultar y descargar. Los permisos de publicación pertenecen al repositorio de GitHub.

## Publicar una actualización desde el teléfono

Abre el panel de publicación de Hermes Store. Elige la aplicación, escribe su nueva versión y prepara las novedades. Copia la etiqueta propuesta y abre la publicación en GitHub. Crea la etiqueta, pega las novedades y adjunta el APK antes de publicar.

Para Planet, las etiquetas tienen el formato `planet-v0.37.27`. La versión debe coincidir con la que contiene el APK. El proceso de GitHub lee su manifiesto, calcula el tamaño y SHA-256, comprueba los datos y actualiza la tienda. Si algo falla, conserva la publicación anterior y muestra el error en Actions.

Los borradores no aparecen en la tienda. Si una versión se retira, el catálogo se reconstruye. Una beta permanece en el historial y la versión estable sigue siendo la descarga principal.

Las capturas muestran los recursos de interfaz originales de Planet 0.37.37 con una colección y letras de demostración. El vídeo es un montaje de esas vistas, no una prueba de ejecución en un teléfono. Cada APK se analiza con ClamAV durante la compilación. El informe identifica el archivo por SHA-256 y muestra fecha, versión del motor, firmas y registro. Si hay una alerta, un error o firmas antiguas, la ficha bloquea la descarga. Los análisis se repiten al reconstruir el catálogo. No se garantiza la ausencia de amenazas ni se sustituye Play Protect; tampoco se verifica la firma de Android.

## Preparación inicial

Crear un repositorio público llamado `hermes-store` en la cuenta del propietario y subir estos archivos. En Settings, Pages, seleccionar GitHub Actions como origen. El flujo `.github/workflows/pages.yml` publica el sitio. El valor de `GITHUB_REPOSITORY` configura la dirección del repositorio automáticamente durante la compilación.

Publicar el primer APK como release `planet-v0.37.27`. No hace falta subir el código fuente de Planet. Autorizar a Alejo como colaborador con permiso de escritura. Si el entorno `github-pages` está restringido a ramas, permitir también las etiquetas de las versiones para que los eventos de release puedan desplegar.

La dirección definitiva debe obtenerse de la publicación de Pages; no se presupone que una dirección o un nombre estén disponibles.

## Archivos

`web/` contiene la página, el panel y los recursos. `catalog/apps/` contiene las fichas. Para cambiar el icono o las capturas, subir las nuevas imágenes a `web/assets/` y actualizar la ficha. Las rutas deben empezar por `assets/`.

Las fichas y capturas no se suben a un servidor privado. Los archivos de este repositorio son públicos, al igual que los APK que se publiquen en Releases. No guardar contraseñas, tokens ni proyectos Android privados aquí.

## Desarrollo y revisión

Se utiliza Node 24, sin dependencias externas.

`npm test` comprueba la extracción de metadatos, borradores, etiquetas, paquetes, tamaño, huellas, versiones estables y beta, rutas y generación del sitio. El fixture de pruebas solo contiene metadatos y no es una aplicación instalable. Para probar con el APK real: `PLANET_APK_PATH=/ruta/Planet.apk npm test`.

`npm run preview:build` genera una revisión en `dist/` y un HTML autónomo con imágenes incluidas. Su descarga permanece pendiente hasta que exista una publicación real. `npm run build` consulta las publicaciones públicas de `GITHUB_REPOSITORY` y genera la tienda definitiva.

El flujo de publicación usa un token efímero de GitHub Actions solo para consultar la API. Nunca se incluye en la web. Los APK se descargan y leen durante la compilación; no se ejecutan. El límite actual del lector es 150 MB por archivo. El navegador de los visitantes solo necesita cargar el catálogo estático y las imágenes.

## Publicar desde un asistente con acceso autorizado

Una vez descargado el APK desde Drive y con GitHub autenticado, se puede usar:

```sh
node scripts/publish-release.mjs --repo propietario/hermes-store --app planet --apk /ruta/Planet.apk --notes /ruta/novedades.txt
```

El script crea un borrador, adjunta el APK y después publica. No sobrescribe versiones ya publicadas. Una subida a Drive por sí sola no inicia la publicación. Para una integración automática con Drive habría que añadir una conexión y un disparador autorizados.

La disponibilidad desde Cuba se debe comprobar en un teléfono conectado a esa red, tanto para la página como para el servidor de descargas de GitHub.

## Análisis gratuito de APK

GitHub Actions instala ClamAV desde los repositorios de Ubuntu y actualiza sus firmas oficiales con freshclam antes de preparar el catálogo. Una prueba con la muestra inofensiva EICAR comprueba que el motor detecta y que los errores no producen un resultado aprobado. No se requieren claves de VirusTotal ni se envían archivos a un servicio de análisis externo. Los informes HTML y JSON se publican en reports/ y el catálogo incluye sus rutas para la web y clientes Android. El registro completo se carga solo al abrir el informe.

Las descargas directas de GitHub Releases siguen siendo públicas. El bloqueo de una ficha no elimina ni pone en cuarentena el recurso de GitHub: una detección debe ser revisada por el equipo y, si corresponde, debe retirarse la publicación.


La ficha actual presenta Planet Music 0.37.37, Android 8+, con metadatos extraídos de la APK en cada publicación. El vídeo de un minuto usa la música proporcionada por el propietario, con el cambio de temas a los 36,5 segundos. Es H.264/AAC a 540 × 960, con portada local, sin autoplay ni descarga del MP4 antes de pulsar Play. Las ocho capturas se amplían en un diálogo y se cargan de manera diferida.

No se han añadido cuentas, Firebase ni un cliente APK de Hermes Store. Planet conserva únicamente Whisper como motor local opcional. Su modelo se descarga aparte (unos 60 MB) y requiere ARM64. Los motores Vosk y Spleeter se retiraron en 0.37.36. No publicar el proyecto Android privado en este repositorio.
