# Calendario de Adviento digital

Aplicación web con 24 puertas (del 1 al 24 de diciembre). Cada puerta se abre a medianoche
en la hora de Colombia (America/Bogota) y muestra un mensaje, fotos, videos, enlaces,
sorpresas y actividades. El panel de administración está protegido con contraseña.

## Qué incluye

- **Calendario**: las 24 puertas se ven desde el principio; las futuras muestran un candado.
  La puerta del día se destaca y las anteriores se pueden volver a abrir.
- **Seguridad del desbloqueo**: el servidor decide qué está abierto con la hora de Bogotá.
  El texto, las fotos y los videos de un día cerrado nunca salen del servidor, así que
  cambiar la hora del teléfono o la dirección no sirve para adelantar una puerta.
- **Panel `/admin`**: con contraseña. Permite editar cualquier día en cualquier momento
  (aunque esté bloqueado para ella). Cada día se guarda por separado.
- **Persistencia**: todo se guarda en la carpeta `data/`. Nada se pierde al recargar
  la página ni al cerrar el navegador.
- **Pensada para iPhone**: los videos se reproducen en Safari, el diseño es adaptable
  y no hace zoom automático al escribir.

## Antes de publicar

1. Elige una **contraseña larga** para el panel. Será la variable `ADMIN_PASSWORD`.
2. Revisa el año en `ADVENT_YEAR` (viene en 2026).
3. No definas `ADVENT_NOW`: solo sirve para pruebas.

Las variables están explicadas en `.env.example`.

## Probar en tu computador

Necesitas Node.js 18 o superior.

```bash
cd calendario-adviento
ADMIN_PASSWORD="tu-clave-de-prueba" node server.js
```

- Calendario: http://localhost:3000
- Panel: http://localhost:3000/admin

Para revisar cómo se verá en un día concreto sin esperar, usa una fecha simulada:

```bash
ADMIN_PASSWORD="tu-clave" ADVENT_NOW="2026-12-05T10:00:00-05:00" node server.js
```

Cuando termines, vuelve a arrancar **sin** `ADVENT_NOW`.

## Publicar en internet

La aplicación es un único servicio con Node.js y una carpeta de datos. Cualquier
servicio que ejecute un contenedor Docker o Node.js y tenga **disco persistente** sirve.
Estos son los pasos generales (en Render, Railway o Fly.io):

1. Sube esta carpeta a un repositorio de GitHub (o usa la opción de subir el código).
2. Crea un servicio web desde el repositorio. El `Dockerfile` ya está listo.
3. Agrega un **disco persistente o volumen** montado en `/data`.
4. Define las variables de entorno:
   - `ADMIN_PASSWORD` (la contraseña del panel)
   - `DATA_DIR=/data`
   - `NODE_ENV=production`
   - `TRUST_PROXY=1` (porque el servicio está detrás de un proxy de internet)
5. Despliega. El servicio te dará un enlace (por ejemplo `https://tu-calendario.onrender.com`).
   Ese enlace es el que le envías a ella. El panel queda en `https://…/admin`.
6. Comprueba que `https://…/healthz` responda `ok`.

> Nota: en los planes gratuitos muchos servicios no ofrecen disco persistente o se
> duermen. Para este proyecto conviene un plan de pago con disco, o un servidor pequeño
> propio con Docker, para que el contenido no se pierda.

## Cada día

1. Entra a `/admin` e inicia sesión.
2. Elige el día en la columna de la izquierda (el día de hoy aparece con un borde dorado).
3. Edita título, mensaje, sorpresa, actividad, enlaces o fotos y videos.
4. Pulsa **Guardar este día**. Los cambios se ven en cuanto ella abra esa puerta.

Puedes subir varias fotos o videos a la vez y cambiar su orden. Los videos pueden
pesar bastante; el límite por archivo es de 300 MB (configurable con `MAX_UPLOAD_MB`).

## Ilustraciones de Snoopy y Winnie the Pooh

No se incluyen dibujos de esos personajes porque tienen derechos de autor. Si tienes
imágenes propias o con licencia, colócalas en `public/img/personajes/` como
`snoopy.png` y `pooh.png`. Detalles en `public/img/personajes/LEEME.txt`.

## Copias de seguridad

Todo el contenido está en la carpeta de datos (`data/` en tu computador, o el disco
`/data` en la nube). Haz una copia de vez en cuando:

```bash
tar -czf copia-adviento-$(date +%F).tgz data
```

## Pruebas automáticas

```bash
npm test
```

Verifican el desbloqueo a medianoche de Bogotá, que el contenido de los días cerrados no
se envía, el control de acceso al panel, la protección contra peticiones de otros sitios,
la reproducción de videos por rangos y que los datos sobreviven a un reinicio.

## Estructura

```
server.js          arranque del servidor
lib/config.js      variables de entorno
lib/time.js        lógica de fechas en America/Bogota
lib/app.js         rutas de la API, calendario, panel y fotos/videos
lib/store.js       guardado del calendario en data/calendario.json
lib/media.js       subida y entrega de fotos y videos
lib/auth.js        contraseña, sesiones firmadas y límite de intentos
lib/validate.js    validación de lo que se guarda
public/            calendario (index.html) y panel (admin.html)
test/              pruebas automáticas
```
