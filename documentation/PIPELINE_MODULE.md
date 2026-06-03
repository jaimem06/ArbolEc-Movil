# Módulo de Inventario Colaborativo en Pipeline (Multilote)

Este documento detalla la arquitectura, el flujo de trabajo y la implementación técnica del **Modo Pipeline (Multilote)**, una extensión avanzada del [Módulo de Registro Colaborativo P2P](./COLLABORATIVE_MODULE.md).

## 1. Visión General
El **Modo Pipeline** transforma el proceso de captura de datos en campo de un modelo "un árbol por sesión" a un modelo de "cola de producción continua". Este enfoque permite que los usuarios con roles tempranos (como el `Georreferencial`) avancen rápidamente registrando las bases de múltiples árboles, mientras que los roles posteriores (`Dasométrico`, `Fitosanitario`) procesan asíncronamente los árboles pendientes en la cola.

### Beneficios
- **Cero bloqueos por inactividad**: Nadie tiene que esperar a que otro termine su parte de un árbol para empezar el siguiente.
- **Eficiencia en Campo**: Optimiza el tiempo en zonas geográficas amplias, permitiendo la división de esfuerzos en forma de "cadena de montaje".
- **Persistencia en Bloque**: Reduce la carga de I/O de la base de datos permitiendo al Maestro guardar todos los registros terminados de una sola vez ("Guardar Lote").

## 2. Arquitectura de Datos (`treeQueue.ts` y `collabSlice.ts`)

La piedra angular del Modo Pipeline es la cola de árboles (`TreeQueueItem`), gestionada globalmente mediante Zustand.

### Interfaz del Elemento de Cola (`TreeQueueItem`)
Cada árbol en el pipeline mantiene un estado independiente:
```typescript
interface TreeQueueItem {
  queueId: string; // Identificador único temporal
  form: RegisterTreeForm; // Estado del formulario para este árbol
  stage: 'queued' | 'geo_pending' | 'completed'; // Estado visual
  label: string; // Etiqueta descriptiva (ej. "Árbol 1024")
  completedSections: {
    georreferencial: boolean;
    dasometrico: boolean;
    fitosanitario: boolean;
  };
  activeEditors: string[]; // IDs de los usuarios editando actualmente
  createdAt: number;
}
```

### Gestión del Estado (Zustand)
El `collabSlice.ts` se extiende para manejar:
- `treeQueue`: Arreglo de los árboles en el ciclo.
- `activeQueueId`: Identifica qué árbol de la cola está modificando actualmente el usuario local.
- `pipelineMode`: Booleano que activa/desactiva la lógica multilote.

## 3. Protocolo de Mensajería TCP Extendido

Para manejar la concurrencia en la cola sin sobrescribir el progreso de otros árboles, se han implementado nuevos mensajes P2P a través de `CollabManager`:

1. **`QUEUE_PUSH`**: 
   - **Emisor**: Usuario `Georreferencial` al crear un árbol base.
   - **Acción**: Inyecta un nuevo `TreeQueueItem` a la memoria de todos los pares conectados.
2. **`QUEUE_UPDATE`**:
   - **Emisor**: Motor de Sincronización (`CollabProvider`) cuando hay cambios en el formulario activo.
   - **Acción**: Actualiza un fragmento (chunk) del formulario en el árbol específico de la cola (`activeQueueId`).
3. **`QUEUE_EDIT_START` / `QUEUE_EDIT_END`**:
   - **Acción**: Notifica a la red que un usuario ha entrado o salido del modo de edición de un árbol específico, manejando bloqueos de interfaz para evitar colisiones.
4. **`QUEUE_SECTION_DONE`**:
   - **Emisor**: Un rol (ej. Fitosanitario) al enviar su revisión.
   - **Acción**: Marca la propiedad de su sección (`completedSections.fitosanitario = true`) para el árbol, notificando a todos.
5. **`BATCH_SAVE`**:
   - **Emisor**: Maestro.
   - **Acción**: Purga la cola, guarda los árboles en disco (SQLite local) y notifica a los trabajadores que el lote ha sido procesado.

## 4. Adaptaciones en Interfaz de Usuario

### 4.1. TreeQueueBar
Una barra de navegación persistente anclada en la parte superior del formulario de registro.
- **Visualización**: Muestra el progreso de cada árbol mediante colores y códigos de los roles faltantes.
- **Interacción**: Permite "saltar" entre árboles pendientes. Al seleccionar un árbol, el estado local del formulario asume la copia del árbol de la cola y despacha `QUEUE_EDIT_START`.
- **Botón Batch Save**: Exclusivo para el maestro; guarda todo el lote de forma atómica.

### 4.2. Stepper Adaptativo
En modo Pipeline, el Stepper oculta por completo las vistas (`StepViews`) en las que el usuario no tiene permisos de edición (basado en `specializedRole`).
- **Ejemplo**: Si el usuario es `Dasométrico`, el Stepper muestra `['Mediciones Avanzadas', 'Revisión de Datos']`. Ya no renderiza ni evalúa los campos Geográficos ni Fitosanitarios.

### 4.3. PipelineReviewStep
Reemplaza al `StepReview` original.
- **Filtrado Exclusivo**: Analiza el `specializedRole` del usuario actual y renderiza **exclusivamente** el sumario de los campos asignados a ese rol.
- Evita que un trabajador revise y asuma responsabilidad por datos que fueron digitados por roles anteriores o posteriores en la cadena.

## 5. Algoritmo de Guardado y Validación (Batch Save)

En el registro tradicional, la recolección detiene su progreso hasta validar la completitud de los datos. En el modo Pipeline:
1. **Validación Parcial**: Cada usuario evalúa solo la validación de sus campos asignados.
2. **Clasificación Automática de Borradores**: Al momento del **Guardar Lote** (`Batch Save`), el sistema itera sobre la cola.
   - Si `completedSections` tiene todos los roles en `true` -> Se guarda como `Tree` final (estado completo).
   - Si falta al menos una sección -> Se marca internamente y guarda en base de datos como `Borrador` (`isDraft: true`).
3. Esto garantiza que la información recolectada de emergencia jamás se pierda, posibilitando su completitud post-sesión.
