# SISPLAN FORESTAL

[Aplicación publicada](https://jhonatanorellana89-hue.github.io/PRE/) · [Despliegues](https://github.com/jhonatanorellana89-hue/PRE/actions/workflows/deploy.yml)

Sistema de registro de plantaciones forestales en Perú. La versión web conserva intacto el archivo Python `ORELLANA` y adapta su tabla Este, Norte, Vertice, Titular y Observaciones, cierre de anillo, exportación de puntos y polígonos y transformación a WGS 84.

## Primer uso y seguridad

1. Abrir la URL en Chrome o Edge con conexión. Esperar la primera carga completa y volver a abrir. Desde el menú del navegador elegir Instalar aplicación o Añadir a pantalla de inicio. Para comprobar la disponibilidad local, desactivar la red y recargar.
2. Usar Nuevo expediente, agregar titulares y llenar predio y plantación. El área total del predio se declara en ha. La superficie plantada se calcula por coordenadas planas UTM. Cada expediente representa un polígono simple de plantación.
3. En Censo o Información geográfica elegir 17S, 18S o 19S **antes** de ingresar datos. Confirmar el datum y la zona con la fuente original. Una pareja numérica UTM no identifica por sí sola la zona. La zona se bloquea mientras existan filas. Descargar la plantilla XLSX para conocer el orden y los encabezados. También se acepta CSV o una tabla pegada. Las filas se agregan a las existentes.
4. Para SHP comprimir .shp, .shx, .dbf y .prj en un ZIP. Para KML, KMZ y GeoJSON usar longitud y latitud WGS 84. Importar puntos en Censo y un polígono sin huecos o vértices ordenados en Información geográfica. Editar los vértices en la tabla. Revisar los avisos de árboles exteriores. En Configuración verificar el factor de forma y el tipo de altura. El valor inicial 0,65 es ilustrativo. Un volumen manual prevalece sobre la fórmula.
5. Completar el membrete y revisar PDF o PNG en Planos. Se pueden agregar vías y centros poblados como GeoJSON FeatureCollection con LineString, Point y Polygon simple para predios, propiedad name o nombre. La vista usa los elementos dentro del encuadre. Los límites administrativos son orientativos y se consultan en el centroide. Verificar los datos políticos y la legibilidad de etiquetas en censos densos antes de imprimir al 100 %.
6. Adjuntar un solo archivo de DNI por titular desde Titulares o Documentos y añadir el sustento en Documentos. Al recuperar copias antiguas se conservan ambas caras en la misma categoría. Usar PDF sin contraseña o JPEG/PNG. Revisar el orden dentro de cada bloque y las rotaciones. La salida reúne registro, censo, un plano integrado, sustento y DNI. La franja adicional del folio conserva el espacio del contenido, por lo que el tamaño final de página aumenta. En Vista previa y PDF, completar los datos del Formato N.º 01, revisar el tipo de trámite, el lugar y la fecha y marcar los anexos que correspondan. Ver formato permite comprobar la salida antes de descargarla en PDF o Excel.
7. Revisar Vista previa y PDF. El indicador del panel mide pasos iniciados. La validación final se realiza al exportar. Si el navegador móvil no presenta PDF incrustados, descargar y abrir en un lector.

El almacenamiento IndexedDB pertenece al dispositivo, navegador, perfil y origen. No hay cuentas, sincronización ni servidor de expedientes. Evitar navegación privada y equipos compartidos. Borrar datos del sitio puede eliminar todos los registros. Las aplicaciones del mismo origen pueden compartir acceso al almacenamiento. Usar un perfil protegido y mantener bajo control los demás sitios del mismo dominio.

**Crear copia** guarda el expediente activo, incluidos originales retirados, en un archivo .sisplan sin cifrar. Protegerlo como información confidencial. En Historial, Restaurar copia crea un expediente independiente. Usar este intercambio para cambiar de navegador, pasar de la web al ejecutable o migrar de equipo. No subir archivos personales al repositorio, incidencias o registros de pruebas.

## Desarrollo, publicación y actualizaciones

Requiere Node.js 24 y pnpm 11.25.0. Desde la raíz del clon de main ejecutar

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm exec tsc
pnpm build
pnpm exec vite preview --port 4180
```

Con la vista previa abierta, ejecutar en otra terminal `pnpm test`. Usar CHROME para indicar la ruta del navegador Chromium y URL para probar una publicación distinta. La prueba genera datos ficticios en un perfil temporal y escribe /tmp/test.pdf en Linux. Revisar con pdftotext -layout. El código fuente está en app/. Vite usa /PRE/ y el servicio de caché incluye el paquete y los recursos locales. Cerrar todas las pestañas de la versión anterior y volver a abrir con conexión para actualizar.

Hacer cambios en app/, ejecutar las pruebas, confirmar solo código y recursos públicos y enviar a main. El workflow .github/workflows/deploy.yml compila y publica dist automáticamente. Para un despliegue exclusivamente por Actions, seleccionar **Settings → Pages → Build and deployment → Source → GitHub Actions** y verificar que Actions esté permitido. Si sigue activa la publicación desde main / (root), también se ejecutará el despliegue de rama. Mientras coexistan ambos, actualizar la copia estática de la raíz con `node sync-pages.mjs` después de compilar y antes del commit. Revisar el diff, confirmar y ejecutar `git push origin main`. Verificar ambas ejecuciones y la URL. Usar Run workflow para repetir el despliegue. No editar los archivos compilados a mano.

## Windows x64

El ejecutable independiente incluye dist, inicia un servidor solo en 127.0.0.1:43876 y abre el navegador predeterminado. Mantener la consola abierta durante el uso. Cerrar con Ctrl+C. El instalador por usuario agrega accesos directos y un desinstalador en %LOCALAPPDATA%\\SISPLAN. Los binarios no tienen firma digital. Windows puede mostrar una advertencia. Verificar procedencia y suma SHA-256 antes de usarlos. Para recompilar con Go y NSIS desde Linux después de pnpm build

```sh
GOOS=windows GOARCH=amd64 go build -ldflags="-s -w" -o ../SISPLAN.exe windows.go
makensis installer.nsi
```

## Fuentes

React, TypeScript, CSS adaptable, Leaflet, Proj4js, Turf, ExcelJS, jsPDF, PDF-lib y Workbox. Los límites de app/peru.json proceden de [juaneladio/peru-geojson](https://github.com/juaneladio/peru-geojson) bajo MPL 2.0 (app/public/LICENSE.txt). Se conservaron geometrías simplificadas y nombres de los tres niveles, excluyendo registros sin geometría. No constituyen una delimitación catastral.

## Formato N.º 01

El PDF independiente utiliza el fondo anonimizado del modelo suministrado. Respeta sus tres páginas de 1122,57 × 1588,75 puntos. El texto variable usa Helvetica con ajuste de tamaño. La declaración requiere revisión del solicitante. La plantilla no certifica que la versión sea la vigente ante la autoridad. No se genera ninguna firma. Se conservan en blanco las tablas específicas de sistemas agroforestales y los campos de actualización sin información. La inscripción es la opción inicial.

La tabla admite 13 pares de coordenadas incluido el cierre y 13 especies por página inicial. El PDF repite esa página si se necesitan más filas. El inventario coloca los primeros 24 árboles en la segunda página y añade grupos de 57 en las páginas siguientes. Se usa altura comercial, DAP convertido de centímetros a metros y el factor configurado. Se redondea cada volumen a tres decimales antes de sumar por especie. Los volúmenes manuales tienen prioridad. Revisar valores incompletos y especies antes de presentar el expediente.

El Excel conserva las cuatro hojas del modelo. Las celdas de resumen son una instantánea de la exportación. Para recalcular todos los resúmenes después de un cambio, editar el censo en SISPLAN y volver a exportar. Si se supera la capacidad impresa del Excel, consultar los vértices y cuadros auxiliares, la tabla lateral de FORMATO_2 y las páginas adicionales del PDF. Los archivos de app/formato01 son plantillas sin datos de solicitantes. Nunca sustituirlos por expedientes reales.

## Plano integrado y ajuste de límites

Planos genera una sola lámina PDF o PNG con dos escalas, mapa del Perú, provincia, distrito, censo por especie, cuadro UTM y membrete. A3 horizontal es el valor inicial para proyectos nuevos. En proyectos anteriores se respeta el tamaño guardado. Para mostrar límites de predios, cargar un GeoJSON WGS 84 con polígonos simples cerrados y elegir el predio principal. Las referencias son locales. Sin esta capa se muestra únicamente la geometría ingresada. El punto en los mapas de ubicación indica el centroide. Si no hay espacio para todas las etiquetas se conserva cada punto y se informa la cantidad de códigos omitidos.

Censo forestal, Información geográfica, Planos y Vista previa y PDF permiten revisar árboles exteriores. Alinear al límite calcula la proyección UTM más cercana sobre los segmentos del perímetro, incluidos los extremos. Verificar la zona, la medición y la distancia antes de confirmar. Los árboles en el borde cuentan como interiores. El ajuste no modifica el polígono ni acredita el lugar real de medición. La copia .sisplan conserva los originales. El censo PDF y Excel solo muestra las coordenadas vigentes. En Coordenadas ajustadas se puede restaurar una fila o todas. Las capas y el formato de registro usan las coordenadas actuales.

## Visor, catastro y datos automáticos

En Información geográfica y Planos, **Superponer capas** acepta GeoJSON o Shapefile en ZIP. También se pueden seleccionar juntos los archivos SHP, DBF, SHX, PRJ y CPG. Cada SHP del ZIP genera una capa. Se lee la proyección del PRJ y se admiten WGS 84 geográfico y UTM 17S a 19S. El visor usa coordenadas geográficas. Las mediciones del predio se hacen en la zona UTM del expediente. Revisar que corresponda al área de trabajo antes de usar los resultados.

Se pueden ocultar o retirar capas, encuadrarlas todas y seleccionar un predio desde su polígono o el desplegable. El centroide y área se calculan con las partes del predio seleccionado descontando huecos. El centroide geométrico puede quedar fuera de un predio cóncavo o multipartes. Ocultar la capa seleccionada desmarca el predio. Si existe superficie declarada, el registro la conserva y el visor avisa cuando difiere de la medida. En ausencia de superficie declarada se usa el área del polígono seleccionado. La superficie de la plantación proviene de sus propios vértices.

Planos → Ver encuadra la lámina completa. Usar + y −, rueda del ratón o dos dedos para ampliar, arrastrar para recorrer el plano y Ajustar a pantalla para recuperar la vista inicial.

El censo alimenta automáticamente especies y número de individuos. Las observaciones del árbol se dejan vacías en los documentos y exportaciones. Se conserva el campo Estado. El Formato N.º 01 en Excel y PDF redondea las coordenadas al metro. Los cálculos SIG conservan los decimales.

La selección de departamento, provincia y distrito funciona sin conexión. El catálogo de app/ubigeo.json se extrajo de [@perucode/ubigeo-peru 1.0.0](https://www.npmjs.com/package/@perucode/ubigeo-peru), con normalización de tildes. Incluye 25 departamentos y regiones, 196 provincias y 1893 distritos. Véase la [licencia MIT](app/UBIGEO-LICENSE.txt). Las listas y la cartografía simplificada son fuentes independientes.

### Registro rápido

El nombre del predio identifica el expediente salvo que se indique otro nombre. Para varios titulares se pueden reutilizar los datos de contacto. En el censo, activar «Repetir especie» para avanzar el código conservando la especie y dejando libres las coordenadas y mediciones. Revisar los datos antes de exportar.

En Titulares marca Casado/a para imprimir dos recuadros de firma en el plano. Por defecto se imprime uno. Cargar predio selecciona una parcela única. Si hay varias, elige el predio principal. En Superponer capas elige la etiqueta de cada capa mediante un atributo del DBF o GeoJSON. Para capas antiguas sin atributos guardados, vuelve a cargar el archivo. Los atributos se guardan localmente y se incluyen en la copia de seguridad.

### Asistente de registro

1. En el panel pulsa **Comenzar registro**. El asterisco identifica los datos básicos que comprueba la aplicación. El botón Siguiente permite dejar pasos pendientes y regresar después.
2. En Titulares escribe el nombre y DNI. Si indicas la condición de propietario, copropietario o posesionario, se sugiere el nombre correspondiente en el Formato 01. Una corrección manual tiene prioridad.
3. En Predio escribe el área declarada o usa **Calcular el área desde un archivo del predio**. La superficie de plantación se calcula por separado en Información geográfica.
4. En Plantación completa el año, distanciamiento y finalidad. En Censo forestal importa la tabla o pulsa **Guardar fila** para cada árbol. Si se deja vacío el código de una fila nueva, se usa el sugerido. Comprueba que coincida con el código de campo.
5. Registra los vértices en orden, revisa el plano y adjunta los documentos que faltan. En Vista previa y PDF pulsa un pendiente para abrir la sección correspondiente. El avance del panel mide los siete pasos de preparación. Revisa la declaración y los anexos antes de exportar.
