# Informe: cómo funciona Locky Desktop

**Fecha:** 25 de noviembre de 2026

**Base del informe:** código y documentación de este repositorio. Se distingue entre el comportamiento implementado y el que todavía requiere validación en una instalación real.

## Resumen

Locky Desktop es una aplicación local de Windows que aplica restricciones en navegadores. Tiene dos mecanismos que conviene distinguir:

1. **Reglas de Locky:** una extensión de navegador bloquea dominios o rutas concretos. La aplicación de escritorio coordina las reglas, conserva el estado y muestra una pantalla de bloqueo sobre algunos navegadores después de un intento.
2. **Protección DNS de Windows:** un servicio separado filtra categorías de sitios mediante Cloudflare Families y mantiene políticas y reglas de red del sistema. Esta capa no usa la lista individual de reglas de Locky y puede afectar otros programas que consultan DNS.

La aplicación no requiere una cuenta ni sincroniza las reglas con un servidor. Guarda su estado localmente. Sí necesita conectividad para consultar una hora de referencia cuando inicia períodos de verificación o bloqueo.

## Componentes

| Componente | Función |
|---|---|
| Aplicación Electron | Muestra el panel, guarda el estado, administra reglas y temporizadores, y coordina las integraciones locales. |
| Motor de reglas | Normaliza dominios y rutas y determina si una dirección coincide con una regla. |
| Extensión Chromium | Aplica las reglas en Chrome, Brave y Edge antes de cargar páginas; informa a Locky de los intentos y de su estado. |
| Extensión Firefox | Conecta Firefox con el host local y aplica reglas. El complemento distribuido localmente es temporal y debe cargarse nuevamente después de reiniciar Firefox. |
| Host nativo | Puente en C# que recibe mensajes de Native Messaging del navegador y los reenvía a Locky. |
| Canalización con nombre | Canal local de Windows entre el host nativo y la aplicación de escritorio. No es un servicio web remoto. |
| Vigilante de navegadores | Detecta ventanas y procesos de Chrome, Brave y Edge; permite comprobar la integración y posicionar la pantalla superpuesta. |
| Servicio DNS | Servicio separado de Windows, ejecutado como `LocalSystem`, que mantiene la configuración DNS, el Firewall y ciertas políticas del navegador. |

## Cómo se bloquea una página con una regla de Locky

```mermaid
flowchart LR
  A[Se solicita una página] --> B[Extensión del navegador]
  B --> C{¿Coincide con una regla?}
  C -- No --> D[La navegación continúa]
  C -- Sí --> E[El navegador bloquea la navegación]
  E --> F[Extensión informa a Locky por Native Messaging]
  F --> G[Host nativo reenvía el evento por Named Pipe]
  G --> H[Locky inicia el bloqueo de 7 minutos]
  H --> I[Se muestra una ventana sobre el navegador compatible]
```

La extensión usa `declarativeNetRequest` para instalar reglas de bloqueo en el navegador y `webNavigation` para reconocer la navegación principal que coincide. La aplicación recibe el intento después de que el navegador ya puede bloquear la solicitud; no necesita inspeccionar el tráfico HTTPS.

Cuando la extensión no puede comunicarse con Locky, activa una regla temporal de emergencia que bloquea las navegaciones principales a páginas web HTTP y HTTPS. Al reconectarse y sincronizar correctamente las reglas, la extensión retira esa protección temporal. Si la integración deja de responder durante más de 45 segundos, o no completa el primer contacto dentro del margen de 15 segundos, Locky marca esa integración como defectuosa y puede cerrar solo el navegador afectado mientras haya reglas consolidadas.

## Tipos y ciclo de vida de las reglas

- **Regla de dominio:** cubre el dominio, sus subdominios y todas sus rutas. Por ejemplo, una regla para `ejemplo.com` también coincide con `www.ejemplo.com`.
- **Regla de ruta:** cubre una ruta específica y sus descendientes dentro de un dominio. No bloquea las demás rutas del dominio.
- Las direcciones se normalizan: los dominios quedan en minúsculas, se aceptan solo direcciones HTTP o HTTPS y se quitan barras finales innecesarias de las rutas.
- Las reglas añadidas manualmente permanecen **pendientes durante diez minutos**. Se pueden cancelar durante ese período. Después se consolidan y la interfaz ya no ofrece controles para editarlas o retirarlas.
- La lista inicial que trae el producto se aplica automáticamente como reglas consolidadas. La interfaz no muestra sus dominios ni pide aprobarlos uno por uno.

### Punto de código por revisar

`consolidateExpiredRules` en `src/domain/locky-state.js` devuelve, al consolidar reglas vencidas, un objeto con `rules` y `pendingRules`, pero no copia las demás propiedades del estado. Como `src/main.cjs` guarda ese objeto, una consolidación podría descartar campos como `browserHealth`, el bloqueo activo y los metadatos de la lista inicial. Este informe registra el comportamiento observado en el código; no se ejecutó una prueba de ese escenario.

El estado se guarda en un archivo JSON local. En la instalación observada durante esta revisión, el ejecutable está bajo `C:\Program Files\Locky Desktop` y el estado del usuario está en `%APPDATA%\locky-desktop\locky-state.json`. La ubicación puede variar si se configura otra ruta para el entorno de pruebas.

## Bloqueo del navegador y temporizadores

Al recibir un intento que coincide con una regla, Locky inicia un período compartido de **siete minutos**. Si ya hay un período activo, un nuevo intento no lo extiende. Cerrar los navegadores no cancela el temporizador. Locky supervisa las ventanas y vuelve a mostrar la pantalla sobre un navegador compatible que se abra mientras siga activo el período.

Esta pantalla es una ventana superpuesta al navegador; no bloquea la sesión de Windows ni todas las aplicaciones. El resto del escritorio sigue disponible. El botón para cerrar navegadores cierra los navegadores protegidos y oculta la superposición, pero el temporizador continúa.

Locky obtiene la hora de referencia mediante solicitudes HTTPS a Microsoft, Cloudflare o Google. No incluye las reglas ni el historial de navegación en esas solicitudes. Si no consigue confirmar la hora, no inicia períodos nuevos y mantiene el estado pendiente hasta poder comprobarla.

## Protección DNS de Windows

La protección DNS es independiente de las reglas individuales de Locky:

- El instalador configura el servicio `LockyDnsProtection` para iniciarse con Windows y ejecutarse como `LocalSystem`.
- El servicio dirige las consultas DNS a Cloudflare Families (`1.1.1.3` y `1.0.0.3`) y restaura esa configuración si detecta cambios de red o de ciertas políticas del Registro.
- Mantiene reglas del Firewall que restringen DNS clásico y DNS-over-TLS a otros destinos y aplica políticas de navegación privada y DNS de Chrome, Brave y Edge.
- Reacciona a cambios de red y del Registro, y realiza una comprobación de respaldo cada 45 segundos. Una tarea programada comprueba el servicio y puede repararlo.
- La configuración inicial del equipo se guarda para que el desinstalador administrativo pueda restaurarla.

Esta capa filtra por las categorías que reconoce Cloudflare Families; no convierte automáticamente cada regla personalizada de Locky en una regla DNS. El DNS-over-HTTPS genérico de aplicaciones sobre HTTPS queda fuera de la cobertura descrita. VPN, redes corporativas, portales cautivos, WSL, Docker y máquinas virtuales pueden necesitar excepciones de adaptador, que reducen la cobertura.

## Navegadores cubiertos y límites

- **Chrome, Brave y Edge:** comparten la extensión Chromium y son los navegadores para los que el repositorio implementa también la supervisión de ventanas y la superposición.
- **Firefox:** tiene extensión y host nativo, pero la cobertura completa del bloqueo visual requiere validación adicional. La extensión temporal debe recargarse después de reiniciar Firefox.
- **Opera:** no está configurado ni declarado como navegador protegido.
- Si la extensión no está presente o deja de responder, Locky puede cerrar el navegador afectado cuando hay reglas consolidadas. No intenta cerrar otras aplicaciones.
- Un administrador local puede modificar archivos, políticas, tareas o servicios de Windows, o desinstalar el programa. “Consolidada” significa que Locky no ofrece quitar esa regla desde su interfaz; no significa que Windows haga imposible modificarla.

## Instalación y arranque

El proyecto declara estos comandos:

- `pnpm start`: inicia Locky desde el repositorio.
- `pnpm setup:dev`: configura una integración de desarrollo para el usuario actual.
- `pnpm package:win`: prepara el paquete de Windows.
- `pnpm install:win`: instala o repara el paquete; el flujo administrativo configura también la protección DNS del sistema.

El instalador registra el host nativo para los navegadores, configura el inicio de Locky al iniciar sesión y aplica políticas de navegador. El paquete instalado puede estar bajo Program Files mientras que los registros de Native Messaging y parte de la configuración son específicos del usuario. En el flujo para una cuenta estándar, algunas políticas y el servicio DNS son de alcance del equipo, y las integraciones de navegador pueden requerir configuración separada para esa cuenta.

## Datos y privacidad

- Las reglas, los períodos y el estado de integración se guardan localmente en JSON.
- La extensión, el host nativo y Locky se comunican mediante interfaces locales de Windows.
- El código revisado no envía reglas ni historial de navegación a un servicio remoto para aplicar los bloqueos.
- Las solicitudes HTTPS de hora de referencia sí salen a Internet; se usan solo para obtener la cabecera de fecha.
- La protección DNS consulta servicios externos para resolver nombres y aplicar su filtrado por categorías.

## Qué se verificó y qué no

Este informe describe el código y los documentos del repositorio revisados el 25 de noviembre de 2026. Durante la revisión también se observó una instalación existente en `C:\Program Files\Locky Desktop` y un archivo de estado de usuario en `%APPDATA%\locky-desktop`. Esa observación confirma las rutas, pero no identifica por sí sola quién instaló Locky ni cuándo.

La revisión del repositorio no sustituye una prueba de navegación en cada navegador o red. En particular, Firefox, la detección de una extensión que deja de responder y la reparación automática del servicio DNS requieren validación en una instalación real. No se ejecutaron pruebas como parte de este informe.

## Referencias del repositorio

- `src/main.cjs`
- `src/domain/rules.js`
- `src/domain/locky-state.js`
- `src/main/state-store.cjs`
- `src/main/blocklist-provider.cjs`
- `extensions/chromium/service-worker.js`
- `extensions/firefox/service-worker.js`
- `install/windows/native-host-launcher.cs`
- `install/windows/register-browser-hosts.ps1`
- `install/windows/dns-protection/ProtectionService.cs`
- `install/windows/dns-protection/README.md`
- `docs/arquitectura.md`
- `docs/descripcion-de-locky-desktop.md`
