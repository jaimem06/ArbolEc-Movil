# Documentación de Edición de Árboles

## Índice
1. [Introducción](#introducción)
2. [Arquitectura General](#arquitectura-general)
3. [Flujo de Edición de un Árbol](#flujo-de-edición-de-un-árbol)
4. [Endpoints Utilizados](#endpoints-utilizados)
5. [Llenado de Campos del Formulario](#llenado-de-campos-del-formulario)
6. [Envío de Datos al Servidor](#envío-de-datos-al-servidor)
7. [Diagrama de Flujo](#diagrama-de-flujo)

---

## Introducción

Este documento describe en detalle cómo funciona la edición de árboles en la aplicación webGISTree-frontend. Se explica el flujo completo desde que el usuario accede a editar un árbol hasta que los cambios son guardados en la base de datos.

---

## Arquitectura General

La aplicación utiliza las siguientes tecnologías principales:

- **React 18** - Framework frontend
- **Redux Toolkit** - Gestión de estado global
- **Formik + Yup** - Manejo de formularios y validación
- **Axios** - Cliente HTTP para comunicación con API
- **Material-UI** - Componentes de interfaz de usuario

### Componentes Principales Involucrados

| Componente | Ubicación | Descripción |
|------------|-----------|-------------|
| `TreeManagement/index.jsx` | `src/components/TreeManagement/` | Componente contenedor principal de gestión de árbol |
| `TreeManagement/ItemsFormik.jsx` | `src/components/TreeManagement/` | Formulario principal de edición con Formik |
| `TreeManagement/datasetFormik.jsx` | `src/components/TreeManagement/` | Configuración del formulario para edición |
| `generalItems.jsx` | `src/components/TreeManagement/` | Campos de información general del árbol |
| `attributesItems.jsx` | `src/components/TreeManagement/` | Campos de atributos fenotípicos |
| `inconveniencesItems.jsx` | `src/components/TreeManagement/` | Campos de estado fitosanitario y problemas |

---

## Flujo de Edición de un Árbol

### Paso 1: Acceso a la Edición

El usuario accede a la edición de un árbol a través de la URL:
```
/management/tree/{treeId}
```

El componente `TreeManagement/index.jsx` recibe el `treeId` a través de `useParams()`:

```javascript
const { treeId } = useParams()
```

### Paso 2: Validación del Árbol

Se valida que el ID del árbol sea válido:

```javascript
// En TreeManagement/index.jsx
React.useEffect(() => {
  isVaidTree(treeId)
    .then(res => {
      if (!res.valid) showAlert(true)
    })
    .catch(err => console.log('Error :>> ', err))
}, [])
```

**Endpoint utilizado:**
```
GET /tree/is-valid/{treeId}
```

### Paso 3: Carga de Propiedades del Árbol

En `ItemsFormik.jsx`, se obtienen las propiedades completas del árbol:

```javascript
React.useEffect(() => {
  getPropertiesByID(treeId)
    .then(propsByID => {
      dispatch(
        updateFeatures({
          someId: getIndexOfFeature(treeId, _featuresState),
          someValue: propsByID,
        })
      )
    })
    .catch(err => console.log('Error :>> ', err.message))
}, [treeId])
```

**Endpoint utilizado:**
```
GET /feature/{treeId}
```

### Paso 4: Inicialización del Formulario

Una vez obtenidas las propiedades, se inicializa el formulario Formik con `setItemsFormik()`:

```javascript
React.useEffect(() => {
  if (Boolean(formik)) return
  if (!properties) return
  if (Object.keys(properties).length > PROPERTIES_DEFAULT)
    setItemsFormik(data).then(variables => {
      setFormik(variables)
      dispatch(changePopup(true))
    })
}, [properties])
```

---

## Endpoints Utilizados

### Endpoints de Lectura (GET)

| Endpoint | Función | Descripción |
|----------|---------|-------------|
| `GET /feature/{treeId}` | `getPropertiesByID()` | Obtiene todas las propiedades del árbol |
| `GET /tree/is-valid/{treeId}` | `isVaidTree()` | Valida si el ID del árbol es correcto |
| `GET /family` | `getFamilyAll()` | Obtiene todas las familias disponibles |
| `GET /specie` | `getSpecieAll()` | Obtiene todas las especies disponibles |
| `GET /parish` | `getParishAll()` | Obtiene todas las parroquias |
| `GET /site` | `getSiteNameAll()` | Obtiene todos los sitios |
| `GET /pseudonym` | `getPseudonymAll()` | Obtiene todos los nombres comunes |
| `GET /meta-feature` | `getMetaFeaturesAll()` | Obtiene metadatos de características |
| `GET /category-type` | `getCategoryTypeAll()` | Obtiene tipos de categorías |

### Endpoints de Escritura (POST/PUT)

| Endpoint | Función | Descripción |
|----------|---------|-------------|
| `PUT /tree/update-tree/{treeId}` | `updateTreeTable()` | Actualiza datos principales del árbol |
| `POST /site/register-site` | `createSiteTable()` | Crea o actualiza sitio |
| `POST /feature/update-feature/{treeId}` | `createFeaturesByKey()` | Actualiza características fenotípicas |
| `POST /inconvenience/update-inconvenience/{treeId}` | `createAndUpdateInconvenienceLog()` | Actualiza inconvenientes |
| `PUT /inconvenience/disable-inconvenience/{treeId}` | `disableInconveniences()` | Deshabilita inconvenientes |
| `POST /pseudonym/register-pseudonym-batch` | `createPseudonyms()` | Crea nombres comunes |
| `PUT /pseudonym/delete_pseudonym` | `deletePseudonymsOfSpecie()` | Elimina nombres comunes |

---

## Llenado de Campos del Formulario

### Estructura de Datos del Árbol

Cuando se obtienen las propiedades del árbol desde `getPropertiesByID()`, la respuesta tiene la siguiente estructura:

```javascript
{
  id: "abc123",
  code: "QU-001",
  alive: true,
  commit: "Comentario del registro",
  dateLog: "2024-01-15T10:30:00Z",
  recorded: "Nombre del colector",
  treeVerified: "Y",
  site: {
    id: 1,
    name: "Parque Central",
    parish: { id: 1, name: "Parroquia Norte" },
    section: "Sección A",
    type: "Parque",
    siteAcronym: "PC"
  },
  specie: {
    id: 5,
    name: "Quercus robur",
    family: { id: 2, name: "Fagaceae" },
    pseudonym: [
      { id: 1, name: "Roble" },
      { id: 2, name: "Encina" }
    ]
  },
  attributes: [
    { 
      value: "1850",
      metaFeature: { id: 1, key: "altitud", name: "Altitud" }
    },
    { 
      value: "45.5",
      metaFeature: { id: 4, key: "cap", name: "CAP" }
    }
    // ... más atributos
  ],
  inconveniences: [
    {
      id: 1,
      name: "Estado Fitosanitario",
      type: {
        id: 15,
        key: "calidadRaiz",
        description: "Calidad de Raíz",
        value: "Buena"
      },
      dateLog: "2024-01-15T10:30:00Z"
    }
    // ... más inconvenientes
  ]
}
```

### Campos de Información General (`generalItems.jsx`)

Los campos generales se configuran con la función `generalItems()`:

```javascript
export const generalItems = async properties => {
  const { alive, code, commit, dateLog, recorded, treeVerified, site, specie } =
    properties || {}
  const { name: siteName, parish, section, type: typeSite, siteAcronym } = site || {}
  const { family, pseudonym } = specie || {}
  
  // Obtención de opciones para los selectores
  const familyAll = await service.getFamilyAll()
  const specieAll = await service.getSpecieAll()
  const parishAll = await service.getParishAll()
  const siteNameAll = await service.getSiteNameAll()
  const pseudonymAll = await service.getPseudonymAll()
  const siteSectionAll = await service.getSiteSectionAll()
  const siteSiteAcronymAll = await service.getSiteAcronymAll()
  
  return [
    // Campo: Código (solo lectura)
    {
      x: 12, s: 5, m: 3,
      name: 'code_',
      initvalue: code,              // Se llena con el código actual
      label: 'Código',
      disabled: true                // No editable
    },
    // Campo: Familia (selector)
    {
      x: 12, s: 7, m: 4,
      name: 'family_',
      initvalue: family?.id ?? '#', // Se llena con el ID de familia actual
      label: 'Familia',
      options: { '#': 'Escoger Familia', ...familyAll }
    },
    // Campo: Especie (selector)
    {
      x: 12, s: 12, m: 5,
      name: 'specie_',
      initvalue: specie?.id ?? '#', // Se llena con el ID de especie actual
      label: 'Especie',
      options: { '#': 'Escoger Especie', ...specieAll }
    },
    // Campo: Nombre común (autocomplete múltiple)
    {
      x: 12, s: 12, m: 12,
      name: 'pseudonym_',
      data: pseudonym ?? [],        // Se llena con los pseudónimos actuales
      options: pseudonymAll,
      label: 'Nombre común',
      variant: 'standard'
    },
    // ... más campos como parroquia, tipo de sitio, sitio, etc.
    // Campo: Estado actual (Vivo/Muerto)
    {
      x: 12, s: 4, m: 3,
      name: 'alive_',
      initvalue: alive ? '1' : '0', // Convierte boolean a string
      label: 'Estado actual',
      options: { 0: 'Muerto', 1: 'Vivo' }
    },
    // Campo: Estado de registro (Verificado/No verificado)
    {
      x: 12, s: 6, m: 4,
      name: 'treeVerified_',
      initvalue: treeVerified === 'Y' ? '1' : '0',
      label: 'Estado de registro',
      options: { 0: 'No verificado', 1: 'Verificado' }
    }
    // ...
  ]
}
```

### Campos de Atributos Fenotípicos (`attributesItems.jsx`)

Los atributos se configuran dinámicamente basándose en los metadatos:

```javascript
export const attributesItems = async attributes => {
  const response = await getMetaFeaturesAll()
  const { res: metaFeatures } = response

  const items = metaFeatures.map(obj => {
    const { key: name, nombre: label, tipo_dato, u_medida } = obj
    
    let objToReturn = {
      x: 12, s: 6, m: 4,
      initvalue: '',
      name,                    // Ej: "altitud", "cap", "dap"
      label,                   // Ej: "Altitud", "CAP", "DAP"
      type: tipo_dato === 'entero' ? 'number' : undefined,
      placeholder: u_medida,   // Ej: "msnm", "cm"
      options: isAOptionType(name) ? getOptions(u_medida) : undefined
    }

    // Si hay atributos guardados, se busca el valor correspondiente
    if (attributes?.length) {
      const attributesAllName = _.map(attributes, o => o.metaFeature.key)
      if (_.includes(attributesAllName, name)) {
        const attrib = _.find(attributes, obj => obj.metaFeature.key === name)
        objToReturn.initvalue = attrib.value  // Se asigna el valor guardado
      }
    }
    return objToReturn
  })
  return items
}
```

### Campos de Inconvenientes (`inconveniencesItems.jsx`)

Los inconvenientes se organizan por categorías:

```javascript
export const inconveniencesItems = async inconveniences => {
  let items = []
  const response = await service.getCategoryTypeAll()
  const { res: ctgTypeAll } = response
  
  _.forEach(CATEGORY_IDS, catId => {
    const optionsForCategory = _.filter(ctgTypeAll, ['idCategoria', catId])
    const findIdCtgr = _.find(inconveniences, ['id', catId])
    const { attributes } = findIdCtgr ?? {}

    // Para categorías de tipo chip (selección múltiple)
    if (!_.includes([1, 7], catId)) {
      _.forEach(attributes, attrib => {
        const key = Object.keys(attrib)[0]
        items.push({
          name: key,
          category: catId,
          typecategory: attrib[key].id,
          initvalue: attrib[key].value,  // Valor guardado
          label: attrib[key].label,
          chip: true
        })
      })
      return
    }

    // Para categorías de tipo selector
    _.forEach(optionsForCategory, obj => {
      const options = getOptionFromTypeCategory(obj.key, ctgTypeAll)
      let objToReturn = {
        name: obj.key,
        category: catId,
        typecategory: obj.id_ctgT,
        initvalue: '',
        options: Object.keys(options).length ? options : null,
        label: obj.descripcion,
        chip: false
      }

      // Buscar valor guardado
      if (_.includes(keysAttributesAll, obj.key)) {
        const attrib = _.find(attributes, objAtt => Object.keys(objAtt)[0] === obj.key)
        objToReturn.initvalue = attrib[obj.key].id  // Valor guardado
      }
      items.push(objToReturn)
    })
  })
  return items
}
```

---

## Envío de Datos al Servidor

### Flujo de Guardado

Cuando el usuario guarda los cambios, se ejecuta el handler `handleSaveFormik()` en `formikUpdate.js`:

```javascript
// En ItemsFormik.jsx
<Formik
  initialValues={{ ...formik?.INITIAL_FORMIK_STATE }}
  validationSchema={formik?.FORM_VALIDATION}
  onSubmit={async values => {
    backdropRef?.current?.openAlert(true)
    backdropRef?.current?.loading(true)
    handleSaveFormik(
      values,           // Valores del formulario
      properties,       // Propiedades originales del árbol
      temporal,         // Datos temporales de chips
      formik?.ITEMS_INCONVENIENCE_FORMIK,
      groupFieldAutocomplete,
      lnglat,          // Coordenadas si se movió el marcador
      TOKEN            // Token de autenticación
    )
      .then(itsStored => {
        // Manejo del resultado
      })
  }}>
```

### Proceso de Guardado en `handleSaveFormik()`

```javascript
export async function handleSaveFormik(
  values,
  properties,
  temporal,
  stateInitial,
  groupsFields,
  coordinates,
  token
) {
  const { attributes: attr, id } = properties
  const mtFeature = await service.getMetaFeaturesAll()
  const { res: metafeatures } = mtFeature

  // =============================================
  // GRUPO 1: Datos de identidad del árbol
  // =============================================
  const listGeneralToStored = getListTreeIdentity(values, properties, groupsFields)
  
  // 1.1: Actualizar tabla Tree (especie, estado, verificado, etc.)
  const respoUpdateTree = await updateTreeTable(id, listGeneralToStored[0], token)
  // Endpoint: PUT /tree/update-tree/{treeId}
  
  // 1.2: Actualizar tabla Site (sitio, sección, parroquia, etc.)
  const respoUpdateSite = await updateSiteTable(id, listGeneralToStored[1], token)
  // Endpoint: POST /site/register-site
  
  // 1.3: Guardar nuevos pseudónimos
  const respoSavePsdnym = await savePseudonym(listGeneralToStored[2].new, scientificName, token)
  // Endpoint: POST /pseudonym/register-pseudonym-batch
  
  // 1.4: Eliminar pseudónimos removidos
  const respoRemvPsdnym = await deletePseudonym(listGeneralToStored[2].remove, token)
  // Endpoint: PUT /pseudonym/delete_pseudonym

  // =============================================
  // GRUPO 2: Características fenotípicas
  // =============================================
  const listFeatureToStored = getListChangeLogForFeature(metafeatures, attr, values, coordinates)
  const respAddFeatures = await addFeaturesToBD(id, listFeatureToStored, token)
  // Endpoint: POST /feature/update-feature/{treeId}

  // =============================================
  // GRUPO 3: Inconvenientes nuevos/actualizados
  // =============================================
  const listInconveToStored = getListToGeneralCondition(stateInitial, temporal, values)
  const respAddInconven = await addToDatabase(id, listInconveToStored, token)
  // Endpoint: POST /inconvenience/update-inconvenience/{treeId}

  // =============================================
  // GRUPO 4: Inconvenientes eliminados
  // =============================================
  const listToRemove = getListItemsToRemove(stateInitial, temporal, values)
  const respDeleteIncon = await removeInDatabase(id, listToRemove, token)
  // Endpoint: PUT /inconvenience/disable-inconvenience/{treeId}

  // Verificar resultados
  let resultSave = [
    respoUpdateTree, respoUpdateSite, respoSavePsdnym, respoRemvPsdnym,
    respAddFeatures, respAddInconven, respDeleteIncon
  ]

  if (_.every(resultSave, ['stored', null]))
    return { stored: false, message: 'No se registraron cambios' }
  if (_.some(resultSave, ['stored', false])) 
    return _.find(resultSave, ['stored', false])
  return { stored: true }
}
```

### Detección de Cambios

Solo se envían los campos que han cambiado:

```javascript
function getListChangeLogForFeature(metafeatures, attr, values, coodinates) {
  let objToCreation
  _.forEach(metafeatures, obj => {
    const currentValue = Boolean(values[obj.key]) ? values[obj.key] : null
    const stateInitial = _.find(attr, o => o.metaFeature.key === obj.key)
    const initialValue = Boolean(stateInitial?.value) ? stateInitial?.value : null

    // Solo incluir si el valor cambió
    if (initialValue !== currentValue) {
      let newObj = {}
      newObj[obj.key] = { id: obj.id_mc, value: currentValue, verified: null }
      objToCreation = { ...objToCreation, ...newObj }
    }
  })
  return objToCreation
}
```

---

## Diagrama de Flujo

```
┌─────────────────────────────────────────────────────────────────┐
│                    FLUJO DE EDICIÓN DE ÁRBOL                    │
└─────────────────────────────────────────────────────────────────┘

Usuario accede a /management/tree/{treeId}
                    │
                    ▼
┌─────────────────────────────────────────┐
│  1. TreeManagement/index.jsx            │
│     - Extrae treeId de la URL           │
│     - Valida el árbol (isVaidTree)      │
└─────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│  2. ItemsFormik.jsx                     │
│     - Obtiene propiedades completas     │
│       (getPropertiesByID)               │
│     - Almacena en Redux                 │
└─────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│  3. setItemsFormik() en datasetFormik   │
│     - Carga opciones de todos los       │
│       selectores desde el servidor      │
│     - Crea configuración de campos      │
│       con valores iniciales             │
└─────────────────────────────────────────┘
                    │
          ┌────────┴────────┐
          ▼                 ▼
┌─────────────────┐ ┌─────────────────┐
│ generalItems()  │ │ attributesItems │
│ - Código        │ │ - Altitud       │
│ - Familia       │ │ - CAP/DAP       │
│ - Especie       │ │ - Altura        │
│ - Sitio         │ │ - Copa          │
│ - Estado        │ │ - Madurez       │
│ - etc.          │ │ - etc.          │
└─────────────────┘ └─────────────────┘
          │                 │
          └────────┬────────┘
                   ▼
          ┌─────────────────┐
          │inconveniencesItems│
          │ - Estado Fitosanit│
          │ - Problemas       │
          │ - Riesgos         │
          │ - Recomendaciones │
          └─────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────┐
│  4. Renderizado del Formulario Formik   │
│     - ItemsContainer con cada campo     │
│     - TabsContainer para inconvenientes │
│     - Valores iniciales cargados        │
└─────────────────────────────────────────┘
                   │
         (Usuario modifica campos)
                   │
                   ▼
┌─────────────────────────────────────────┐
│  5. Usuario presiona "Guardar"          │
│     - Se ejecuta onSubmit de Formik     │
│     - Llama a handleSaveFormik()        │
└─────────────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────┐
│  6. handleSaveFormik() procesa:         │
│                                         │
│  GRUPO 1: Datos generales               │
│  ├─ updateTreeTable()    → PUT /tree    │
│  ├─ createSiteTable()    → POST /site   │
│  ├─ createPseudonyms()   → POST /pseudonym│
│  └─ deletePseudonyms()   → PUT /pseudonym │
│                                         │
│  GRUPO 2: Características               │
│  └─ createFeaturesByKey()→ POST /feature│
│                                         │
│  GRUPO 3: Inconvenientes nuevos         │
│  └─ createAndUpdateInconv→ POST /inconv │
│                                         │
│  GRUPO 4: Inconvenientes eliminados     │
│  └─ disableInconveniences→ PUT /inconv  │
└─────────────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────┐
│  7. Resultado del guardado              │
│     - Éxito: Muestra mensaje y backdrop │
│     - Error: Muestra mensaje de error   │
└─────────────────────────────────────────┘
```

---

## Resumen

El sistema de edición de árboles sigue un flujo claro:

1. **Carga de datos**: Se obtienen las propiedades del árbol usando `GET /feature/{treeId}`
2. **Configuración del formulario**: Los campos se configuran dinámicamente con los valores actuales
3. **Carga de opciones**: Se obtienen todas las opciones disponibles para selectores
4. **Edición**: El usuario modifica los campos necesarios
5. **Detección de cambios**: Solo se procesan los campos que cambiaron
6. **Guardado**: Se envían los cambios a múltiples endpoints según el tipo de dato
7. **Feedback**: Se muestra el resultado al usuario

La arquitectura permite:
- ✅ Edición parcial (solo campos modificados)
- ✅ Validación en tiempo real con Yup
- ✅ Manejo de múltiples tipos de datos
- ✅ Gestión de estado global con Redux
- ✅ Retroalimentación visual del proceso de guardado
