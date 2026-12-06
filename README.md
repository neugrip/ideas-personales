# Ideas personales

Una pequeña app para capturar ideas, añadirles una categoría y darles seguimiento sin distraerse con una configuración compleja.

## Empezar

Sirve esta carpeta desde `localhost` y abre la dirección que indique el servidor. Por ejemplo, con Python instalado puedes ejecutar `python3 -m http.server 8000` y visitar `http://localhost:8000`. No requiere instalar dependencias ni compilar archivos.

## Qué incluye

- Crear, editar y borrar ideas.
- Categorías y estados para ordenar lo que tienes en mente.
- Búsqueda rápida por título, descripción o categoría.
- Cifrado automático de las ideas en el almacenamiento local del navegador.
- Bloqueo manual para ocultar las ideas al terminar.
- Diseño adaptable para móvil y escritorio.

## Privacidad

Las ideas se cifran en el navegador con AES-GCM de 256 bits. La contraseña maestra deriva la clave con PBKDF2-HMAC-SHA-256 y una sal aleatoria. Elige una contraseña de al menos 12 caracteres; se recomienda una frase de 16 o más. La contraseña y la clave no se guardan; la clave permanece en memoria mientras la app está abierta y desbloqueada.

Las ideas no se envían a un servidor ni se sincronizan entre dispositivos. Si olvidas la contraseña maestra, no se pueden recuperar. Si borras los datos del navegador, también borrarás la colección cifrada. Bloquea la app cuando termines; mientras está desbloqueada, alguien con acceso a esa sesión del navegador puede ver las ideas. El cifrado no protege contra un dispositivo comprometido ni contra código malicioso que se ejecute en la página.

Si una versión anterior guardó ideas sin cifrar, la primera configuración las cifra y borra esa copia anterior.

## Próximos pasos posibles

- Exportar e importar una copia de seguridad.
- Añadir fechas objetivo y prioridades.
- Sincronizar entre dispositivos con una cuenta y un backend.

## Tecnología

HTML, CSS y JavaScript sin dependencias externas. El cifrado usa la Web Crypto API del navegador y requiere un contexto seguro, como HTTPS o localhost.

## Licencia

Este proyecto se distribuye bajo la licencia MIT. Consulta el archivo `LICENSE` para ver sus términos.
