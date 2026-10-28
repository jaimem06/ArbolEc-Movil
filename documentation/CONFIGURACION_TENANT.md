# Configuración del tenant y preparación del teléfono

Revisión: 27 de octubre de 2026.

## Interfaz

Fondo claro, tarjetas blancas y acentos azul/verde de ArbolEC. La selección de tenants aparece siempre arriba en un panel oscuro con opciones visibles y el tenant activo resaltado en verde. Los conteos locales, la descarga y el envío automático aparecen directamente. Recursos y permisos se despliegan individualmente para conservar espacio. Se mantiene el desplazamiento para pantallas pequeñas, textos ampliados y detalles abiertos.

Se eliminó `paddingTop: insets.top` del contenedor: `ScreenHeader` ya aplica `SafeAreaView` superior. Esa duplicación generaba el espacio vacío sobre el título. La protección inferior se conserva.

## Datos y opciones

- Inventario: árboles activos locales del tenant. Pendientes, borradores y árboles con fotos pendientes: registros del dispositivo para ese tenant, sin atribuirlos a una cuenta.
- Catálogos: especies y familias compartidas; sitios vinculados al tenant. Un dato desconocido se muestra con un guion, sin convertir errores en cero.
- Preparación: fecha y versión guardadas localmente. Mapa: identidad, estilo, versión y estado nativo completo. Estas comprobaciones no certifican que todas las fotos o fichas remotas estén descargadas.
- Permisos: consulta de cámara y ubicación sin solicitudes automáticas. El usuario puede solicitarlos o abrir Ajustes.
- Espacio: capacidad libre del dispositivo, no tamaño ocupado por la app.
- Envío automático: misma preferencia persistente de Mis Registros. Puede usar Wi-Fi o datos móviles; desactivarlo no elimina registros ni impide guardarlos localmente.

La consulta del resumen no descarga, borra ni migra datos. La lista usa asignaciones guardadas cuando no hay Internet o falla el servidor. Cambiar o preparar un tenant requiere verificar sus asignaciones online. Las pruebas temporales mantienen bloqueadas estas acciones.

## Integración y protección

Las acciones comprueban preparación, colaboración y envíos en curso. Una reserva compartida con los servicios de sincronización impide iniciar accesos de datos durante la activación de otro tenant. Los pulls encolados para un contexto anterior deben reintentarse; no se aplican silenciosamente al nuevo.

Una descarga parcial compatible no se reutiliza como si estuviera completa. Los mapas de otros tenants se limpian solo después de completar el mapa nuevo; si falla su descarga se conserva el anterior. El contrato sigue conservando el mapa del tenant preparado.

Corrección de compatibilidad Android: Mapbox v11 entrega estados de descarga textuales (`complete`, `active`, etc.), aunque sus tipos TypeScript publicados indican números. La descarga y el resumen validan contra el enum nativo y admiten ambas representaciones. Se comprueba la reutilización de mapas completos, la recuperación de parciales y el rechazo de estados desconocidos sin eliminar mapas válidos. Los rechazos asíncronos al crear un paquete se propagan a la pantalla.

El selector usa filas horizontales completas: icono, nombre, etiquetas discretas «Activo»/«Principal» y control alineado a la derecha. Se eliminaron las estrellas y la repetición del cantón cuando coincide con el nombre del tenant.

En el backend local `ArbolEc-B.v1` se añadió `PUT /user-tenants/me/primary/:tenantId`: utiliza la identidad autenticada, valida asignación/tenant habilitados y cambia la preferencia en una transacción. No reemplaza el token actual. El login posterior incorpora el principal únicamente si hay una asignación válida y no ambigua. La ruta administrativa y el modo de pruebas mantienen sus contratos.

Estos cambios del backend necesitan ejecutarse o desplegarse con la nueva versión del servidor para surtir efecto. No se desplegó ni se modificó una base de datos real.

## Comprobaciones

- TypeScript y exportación Android mediante Metro.
- Pruebas aisladas de resumen SQLite de solo lectura, mapa completo/parcial/fallido, fallback offline, errores del servidor, permisos de acciones, regreso tras preparación en otra pantalla y bloqueo de contexto durante sincronización.
- Pruebas backend del principal propio y su incorporación al siguiente login, sin servicios ni base de datos reales.
- Vista de distribución con adaptadores de componentes y datos de ejemplo en anchos de 320 y 390 px. No equivale a una ejecución en teléfono.

La batería general de optimización detectó fallos de convergencia/fotografías en la cola colaborativa mientras esos archivos recibían cambios en paralelo. No se considera aprobada toda la batería P2P con esta revisión. Las pruebas específicas de esta mejora se ejecutaron por separado.
